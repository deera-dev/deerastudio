// POST /api/generation-sets/:id/add-seri — Agustus 2026.
// Tambah SATU/BEBERAPA warna seri baru ke generation set yang SUDAH ADA
// (biasanya foto utama-nya sudah completed & bahkan sudah dipublish), TANPA
// re-generate foto utama/angle sama sekali — beda dari POST /api/generate-set
// yang selalu generate utama dari nol.
//
// LATAR BELAKANG: kalau foto utama sebuah produk sudah jadi & sudah
// dipublish, lalu admin baru mau nambahin warna lain belakangan, submit
// ulang lewat form Generate akan boros — form itu selalu generate ulang
// utama (dan angle kalau ada) juga, padahal sudah tidak perlu.
//
// Endpoint ini reuse SEMUANYA yang sudah tersimpan di generation set itu:
// foto flat-lay warna utama (set.product_images, jadi referensi bentuk/
// tekstur/bordir — sama seperti REVISI hemat-foto di generate-set/route.ts),
// pose utama (set.pose_id), model (set.model_id), background
// (set.background_description, dibuat SEKALI saat set ini dibuat, TIDAK
// dihitung ulang), dan aksesoris (set.accessory_preset_ids). Admin cukup
// upload SATU foto full-body per warna baru — biaya cuma Rp2.700/warna,
// tanpa nyentuh baris "utama" sama sekali.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { setUsesPin } from "@/lib/prompts/brand-pin-clauses";
import {
  runNanoBananaGenerate,
  collectGarmentReferences,
  prioritizeReference,
  type ProductImagesShape,
} from "@/lib/prompts/nano-banana-generate";
import type { AccessoryPresetRow } from "@/types/database";

// REVISI (Desember 2026 — admin: "dibagian tambah warna seri, gak hanya
// bagian depan, jadi ngebuat bagian belakang juga"): dulu endpoint ini CUMA
// generate 1 foto per warna (depan/full-body). Sekarang tiap warna generate
// SEPASANG baris — "seri" (depan, logic tetap) + "seri_angle" (belakang,
// pakai pose model bertanda "Pose Belakang", sama persis spt foto "angle"
// utk warna utama di app/api/generate-set/route.ts) — butuh backPose yang
// endpoint ini SEBELUMNYA tidak pernah ambil sama sekali (hanya "add-seri",
// yang sifatnya nambah ke set yg SUDAH ADA & sudah lolos requirement
// backPose ini saat generate-set awal, jadi aman mengasumsikan sudah ada).

// BUG FIX (Agustus 2026) — sama seperti app/api/generate-set/route.ts &
// app/api/generations/[id]/regenerate/route.ts: endpoint ini juga panggil
// fal.subscribe scr sinkron per warna dalam 1 request tanpa `maxDuration`
// eksplisit, berisiko sama (baris stuck di "processing" kalau function
// di-kill platform di tengah jalan).
export const maxDuration = 300;

const requestSchema = z.object({
  seriEntries: z
    .array(z.object({ warna: z.string(), image: z.string().url() }))
    .min(1)
    .max(6),
  usePin: z.boolean().optional(),
});

// Sama seperti generate-set/route.ts & regenerate/route.ts.
const IDENTITY_REFERENCE_COUNT = 2;
const COST_FULL_PASS = 2700;

type SetShape = {
  id: string;
  product_kode: string;
  model_id: string;
  pose_id: string;
  product_images: ProductImagesShape;
  product_warna: string | null;
  background_description: string | null;
  accessory_preset_ids: string[] | null;
  total_cost: number | null;
  status: "queued" | "processing" | "completed" | "partial" | "failed";
};

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = requestSchema.safeParse(await req.json());
  if (!body.success) {
    return NextResponse.json({ error: body.error.flatten() }, { status: 400 });
  }

  const supabase = await createClient();

  const { data: setRaw, error: setError } = await supabase
    .from("ai_generation_sets")
    .select("*")
    .eq("id", id)
    .single();
  if (setError || !setRaw) {
    return NextResponse.json({ error: "Generation set tidak ditemukan" }, { status: 404 });
  }
  const set = setRaw as SetShape;
  const usePin = body.data.usePin ?? setUsesPin(set.product_images);
  if (body.data.usePin !== undefined && body.data.usePin !== setUsesPin(set.product_images)) {
    await supabase
      .from("ai_generation_sets")
      .update({ product_images: { ...set.product_images, usePin: body.data.usePin } })
      .eq("id", set.id);
  }

  const primaryGarmentReferences = collectGarmentReferences(set.product_images);
  if (primaryGarmentReferences.length === 0) {
    return NextResponse.json(
      { error: "Set ini tidak punya foto warna utama tersimpan — tidak bisa tambah seri" },
      { status: 400 }
    );
  }

  const { data: pose } = await supabase
    .from("ai_poses")
    .select("reference_image_url")
    .eq("id", set.pose_id)
    .single();
  if (!pose) {
    return NextResponse.json({ error: "Pose utama set ini tidak ditemukan" }, { status: 404 });
  }

  // Pose belakang model ini — sama seperti "angle" utk warna utama (lihat
  // app/api/generate-set/route.ts). Set ini sudah lolos requirement ini saat
  // generate-set awal (gagal lebih dulu kalau belum ada), jadi harusnya
  // selalu ada di sini — tapi tetap dicek eksplisit drpd diam-diam skip foto
  // belakang kalau ternyata tidak ada (mis. model lama sebelum requirement
  // ini ditambah, atau pose belakangnya dinonaktifkan belakangan).
  const { data: backPose } = await supabase
    .from("ai_poses")
    .select("id, reference_image_url")
    .eq("model_id", set.model_id)
    .eq("is_back_view", true)
    .eq("is_active", true)
    .maybeSingle();
  if (!backPose) {
    return NextResponse.json(
      {
        error:
          "Model ini belum punya pose yang ditandai sbg \"Pose Belakang\" — tandai satu pose di halaman Poses dulu sebelum tambah warna seri.",
      },
      { status: 400 }
    );
  }

  // Penguat identitas — foto pose LAIN dari model yang sama, sama seperti
  // pemanggilan Nano Banana Pro lainnya di app ini. Dihitung per-pose (depan
  // vs belakang) persis seperti generate-set/route.ts, supaya pose target
  // itu sendiri tidak ikut kepakai dobel sbg penguat identitas.
  const { data: identityPoolRaw } = await supabase
    .from("ai_poses")
    .select("reference_image_url")
    .eq("model_id", set.model_id)
    .eq("is_active", true)
    .order("created_at", { ascending: true })
    .limit(IDENTITY_REFERENCE_COUNT + 3);
  const identityPool = (identityPoolRaw ?? []).map((p) => p.reference_image_url);
  const frontIdentityReferenceUrls = identityPool
    .filter((url) => url !== pose.reference_image_url)
    .slice(0, IDENTITY_REFERENCE_COUNT);
  const backIdentityReferenceUrls = identityPool
    .filter((url) => url !== backPose.reference_image_url)
    .slice(0, IDENTITY_REFERENCE_COUNT);

  const { data: accessoriesRaw } = set.accessory_preset_ids?.length
    ? await supabase.from("ai_accessory_presets").select("*").in("id", set.accessory_preset_ids)
    : { data: [] as AccessoryPresetRow[] };
  const accessories = (accessoriesRaw ?? []) as AccessoryPresetRow[];

  let addedCost = 0;
  let anyFailed = false;
  const created: {
    warna: string;
    role: "seri" | "seri_angle";
    generationId: string;
    imageUrl: string | null;
  }[] = [];

  // Satu warna = sepasang baris: "seri" (depan) lalu "seri_angle" (belakang)
  // — lihat REVISI Desember 2026 di header file ini.
  async function runSeriPass(
    role: "seri" | "seri_angle",
    warna: string,
    image: string,
    poseIdToStore: string | null,
    poseImageUrl: string,
    identityReferenceUrls: string[],
    garmentReferences: ReturnType<typeof collectGarmentReferences>,
    isBackView: boolean
  ) {
    const { data: gen } = await supabase
      .from("ai_generations")
      .insert({
        generation_set_id: set.id,
        image_role: role,
        pose_id: poseIdToStore,
        variant_warna: warna,
        variant_product_images: { image },
        status: "processing",
      })
      .select()
      .single();

    try {
      const result = await runNanoBananaGenerate({
        poseImageUrl,
        identityReferenceUrls,
        garmentReferences,
        // Background yang SAMA dgn foto utama set ini — dibuat sekali saat
        // set dibuat, TIDAK dihitung ulang lewat composeBackground() lagi
        // supaya scene tetap konsisten dgn foto utama/angle yang sudah ada.
        backgroundDescription: set.background_description ?? "",
        productWarna: warna,
        accessoryPromptFragments: accessories.map((a) => a.prompt_fragment),
        isColorVariant: true,
        isBackView,
        usePin,
      });

      addedCost += COST_FULL_PASS;

      await supabase
        .from("ai_generations")
        .update({
          output_image_url: result.imageUrl,
          output_thumb_url: result.thumbUrl,
          has_stage2: true,
          status: "completed",
          generation_time_ms: result.generationTimeMs,
          cost: COST_FULL_PASS,
        })
        .eq("id", gen!.id);

      created.push({ warna, role, generationId: gen!.id, imageUrl: result.imageUrl });
    } catch (err) {
      anyFailed = true;
      await supabase
        .from("ai_generations")
        .update({ status: "failed", error_message: (err as Error).message })
        .eq("id", gen!.id);
      created.push({ warna, role, generationId: gen!.id, imageUrl: null });
    }
  }

  for (const entry of body.data.seriEntries) {
    const colorTargetReference = {
      url: entry.image,
      label: `TARGET COLOR FULL-BODY FLAT-LAY ("${entry.warna}") — this is the specific colorway being generated in this photo; use ONLY to determine color/fabric shade, not construction (see clause 2b)`,
    };

    await runSeriPass(
      "seri",
      entry.warna,
      entry.image,
      null,
      pose.reference_image_url,
      frontIdentityReferenceUrls,
      [...primaryGarmentReferences, colorTargetReference],
      false
    );

    await runSeriPass(
      "seri_angle",
      entry.warna,
      entry.image,
      backPose.id,
      backPose.reference_image_url,
      backIdentityReferenceUrls,
      prioritizeReference(
        prioritizeReference([...primaryGarmentReferences, colorTargetReference], set.product_images.detailBack),
        set.product_images.back
      ),
      true
    );
  }

  // Status set HANYA diturunkan (completed -> partial) kalau ada yang gagal
  // — tidak pernah dinaikkan otomatis, karena status merefleksikan hasil
  // utama/angle/detail ASLI, bukan seri yang ditambahkan belakangan.
  const newStatus = anyFailed && set.status === "completed" ? "partial" : set.status;

  await supabase
    .from("ai_generation_sets")
    .update({
      total_cost: (set.total_cost ?? 0) + addedCost,
      status: newStatus,
    })
    .eq("id", set.id);

  return NextResponse.json({ created, anyFailed });
}
