// POST /api/generations/:id/regenerate — PRD §15.
// Generate ulang SATU gambar dalam sebuah set, tanpa mengulang seluruh set.
//
// - role "utama"/"angle" -> ulangi generate dari nol lewat Nano Banana Pro
//   ("Opsi B", Agustus 2026 — lihat catatan lengkap di
//   app/api/generate-set/route.ts & lib/prompts/nano-banana-generate.ts),
//   pakai pose_id yang tersimpan di baris generation itu sendiri. REVISI #9
//   (Agustus 2026 — REVISI #8 "angle pakai pose sama + instruksi teks"
//   terbukti tidak reliable, hasil "angle" malah keluar foto depan lagi):
//   baris "angle" yang baru dibuat lewat generate-set/route.ts sekarang
//   menyimpan pose_id milik pose yang ditandai "Pose Belakang"
//   (ai_poses.is_back_view, lihat app/poses/page.tsx) — foto referensi ASLI
//   yang menunjukkan belakang model, BUKAN lagi pose yang sama dgn "utama".
//   isBackView tetap dikirim sbg reinforcement teks tambahan di prompt.
//   CATATAN kompatibilitas: baris "angle" LAMA (dibuat sebelum REVISI #9,
//   saat pose_id-nya masih sama dgn "utama") akan tetap regenerate pakai
//   pose depan itu lagi kalau di-regenerate lewat endpoint ini — kalau ada
//   set lama begini, generate ulang seluruh set dari awal drpd regenerate
//   satu-satu.
//   CATATAN: kalau utama diregenerate, foto detail/seri yang lain jadi tidak
//   sinkron lagi (masih diturunkan/pakai data dari utama versi lama) —
//   regenerate juga detail/seri terkait setelahnya kalau perlu.
// - role "detail" -> diturunkan ulang dari foto UTAMA yang aktif saat ini
//   lewat Kontext crop/zoom, sama seperti alur generate-set.
// - role "seri" -> REVISI Agustus 2026 (final, hemat-foto): BUKAN recolor
//   dari foto utama, dan BUKAN lagi 7 slot foto per warna — generate ulang
//   FULL & independen lewat Nano Banana Pro, pakai SEMUA foto warna utama
//   set ini (set.product_images, referensi bentuk/tekstur/bordir) + SATU
//   foto full-body warna itu sendiri yang tersimpan di
//   variant_product_images.image (baris generation itu sendiri, referensi
//   warna) + pose UTAMA set ini (set.pose_id), sama seperti alur
//   generate-set/route.ts. Prompt dikasih flag isColorVariant=true supaya
//   AI tahu cara membedakan referensi warna vs referensi konstruksi (lihat
//   klausa 2b di lib/prompts/nano-banana-generate.ts).
// - role "seri_angle" (BARU Desember 2026, admin: "dibagian tambah warna
//   seri, gak hanya bagian depan, jadi ngebuat bagian belakang juga") ->
//   belakang dari sebuah "seri". Diperlakukan SAMA dgn "seri" (isColorVariant,
//   garmentReferences + foto warna target), TAPI pose & isBackView-nya ikut
//   "angle" — pose_id baris ini sendiri sudah berisi pose "Pose Belakang"
//   model (diisi saat dibuat, lihat app/api/generate-set/route.ts &
//   app/api/generation-sets/[id]/add-seri/route.ts), jadi tidak perlu
//   fallback ke set.pose_id seperti "seri" depan.
// - role "kolase_gabungan"/"kolase_detail" (BARU Agustus 2026, "4 foto
//   tetap", lihat app/api/generate-set/route.ts REVISI #7) -> BUKAN
//   panggilan AI, cuma disusun ULANG (next/og) dari foto utama/angle yang
//   SEDANG AKTIF di set ini. kolase_gabungan butuh utama+angle; kolase_detail
//   generate ulang 2 crop close-up dari utama (Kontext) lalu disusun ulang
//   — 2 crop itu TIDAK disimpan sbg baris sendiri (konsisten dgn alur
//   generate-set awal).
// - role "kolase_warna" (BARU Agustus 2026, REVISI BESAR — lihat
//   types/database.ts & app/api/generation-sets/[id]/color-lineup/route.ts
//   utk latar belakang lengkap pivot ke AI): PANGGILAN AI (Nano Banana Pro,
//   via runColorLineupGenerate) — foto ASLI warna utama (set.product_images)
//   + tiap baris "seri" milik set ini yang SEDANG AKTIF dikirim sbg
//   REFERENCE images, AI menyusun 1 scene baru berisi semua warna sekaligus
//   (gantungan/fanned), lalu caption nama warna ditempel via next/og. cost
//   COST_FULL_PASS, sama seperti utama/angle/seri.
//
// REVISI (Agustus 2026 — admin regenerate D-024-HMS berkali-kali tapi hasil
// masih belum sesuai, tanya "bisa ga kita kasih prompt lagi buat benerin
// dibandingkan generate dari awal?"): sebelumnya endpoint ini SELALU re-roll
// dgn prompt yang PERSIS SAMA setiap kali diregenerate (cuma seed acak yang
// beda) — kalau masalahnya spesifik, admin cuma bisa coba-coba & berharap
// random seed kebetulan lebih baik. Body request sekarang boleh berisi
// `note` (opsional, diisi lewat dialog di History — lihat components/ui/
// PromptDialog.tsx & app/history/page.tsx handleRegenerate) yang diteruskan
// sbg `correctionNote` ke runNanoBananaGenerate — ditempel prioritas TINGGI
// di awal prompt (lihat lib/prompts/nano-banana-generate.ts). Cuma berlaku
// utk role "utama"/"angle"/"seri" (full re-render lewat Nano Banana Pro) —
// TIDAK utk kolase_gabungan/kolase_detail/detail (crop/composite, bukan
// re-render, jadi tidak relevan dikasih instruksi konten).
//
// REVISI (Agustus 2026 — admin: "di bagian generate ulang juga cuma bisa
// upload 1 image aja, lebih bagus bisa banyak, dan ada reference dari hasil
// yang di generate sebelumnya, dan AI menggunakan foto reference beserta
// image baru yang diupload untuk menyesuaikan hasil ditambah prompt juga"):
// `referenceImageUrl` (singular) diganti `referenceImageUrls` (array, sampai
// 3, lihat components/ui/PromptDialog.tsx). Selain itu, SEBELUM baris `gen`
// ditimpa dgn hasil baru, `gen.output_image_url` (hasil percobaan
// SEBELUMNYA milik baris yang sedang diregenerate) otomatis diteruskan sbg
// `previousResultUrl` ke runNanoBananaGenerate — admin tidak perlu upload
// manual, AI langsung dikasih lihat persis apa yg dihasilkan terakhir kali
// utk dibandingkan dgn correctionNote (lihat lib/prompts/
// nano-banana-generate.ts).
//
// REVISI BESAR (Agustus 2026, sepaket dgn rewrite prompt — lihat header
// lib/prompts/nano-banana-generate.ts): dua perubahan besar —
// (1) collectGarmentUrls() lokal diganti collectGarmentReferences() +
//     prioritizeUrl() diganti prioritizeReference() (label per-foto, sama
//     seperti generate-set/route.ts).
// (2) `lockGarment` (BARU, dari checkbox "Kunci Produk" di dialog regenerate
//     — components/ui/PromptDialog.tsx): kalau true DAN ada `note` DAN baris
//     ini sudah punya output_image_url, TIDAK panggil runNanoBananaGenerate
//     (yg regenerate ulang dari flat-lay) sama sekali — panggil
//     runNanoBananaRefine() sbg gantinya (garment/model/background hasil
//     SEBELUMNYA dikunci, AI cuma boleh ubah apa yg diminta di note). Kalau
//     lockGarment false (default) atau baris belum pernah generate, behavior
//     LAMA tetap jalan (full regenerate dari flat-lay).
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { setUsesPin } from "@/lib/prompts/brand-pin-clauses";
import {
  runNanoBananaGenerate,
  runNanoBananaRefine,
  prioritizeReference,
  collectGarmentReferences,
  type ProductImagesShape,
} from "@/lib/prompts/nano-banana-generate";
import {
  runColorLineupGenerate,
  orderColorReferences,
  type ColorLineupReference,
} from "@/lib/prompts/color-lineup-generate";
import { runDetailCrop } from "@/lib/prompts/stage2";
import { composeBackground, type BackgroundMode } from "@/lib/prompts/background-composer";
import { renderKolaseGabunganPng, renderKolaseDetailPng } from "@/lib/image-template/set-collage";
import { renderColorLineupPng } from "@/lib/image-template/color-lineup";
import { uploadBufferToStorage } from "@/lib/r2/storage-server";
import { makeThumbnailUrl } from "@/lib/images/mirror-output";
import type { BackgroundPresetRow, Generation } from "@/types/database";

// BUG FIX (Agustus 2026 — admin: klik "Generate Ulang", status baris tetap
// "processing" selamanya walau diulang lagi, foto di panel Video juga tidak
// nambah krn baris itu tidak pernah dianggap "completed"): lihat catatan
// lengkap di app/api/generate-set/route.ts — root cause-nya SAMA, endpoint
// ini juga panggil fal.subscribe scr sinkron tanpa `maxDuration` eksplisit,
// jadi bisa di-kill platform di tengah jalan (setelah status di-set
// "processing" tapi sebelum update akhir jalan), meninggalkan baris stuck
// permanen. `maxDuration = 300` memberi jatah waktu jauh lebih longgar.
export const maxDuration = 300;

const requestSchema = z.object({
  note: z.string().trim().max(500).optional(),
  // REVISI — foto referensi tambahan opsional (lihat catatan
  // correctionReferenceUrls di lib/prompts/nano-banana-generate.ts &
  // components/ui/PromptDialog.tsx). Maks 3 sesuai jumlah slot di dialog.
  referenceImageUrls: z.array(z.string().url()).max(3).optional(),
  // REVISI BESAR — lihat catatan (2) di atas.
  lockGarment: z.boolean().optional().default(false),
  // REVISI (admin: mau bisa pilih background Auto/Preset langsung di dialog
  // "Generate Ulang", bukan cuma ikut background_mode/background_preset_id
  // tersimpan dari generate-set awal) — opsional, dari dialog di History
  // (lihat components/ui/PromptDialog.tsx & app/history/page.tsx
  // handleRegenerate). Kalau tidak dikirim, fallback ke background set
  // seperti perilaku lama. HANYA relevan utk full regenerate (role
  // "utama"/"angle"/"seri"), diabaikan di mode refine (lockGarment+note).
  backgroundMode: z.enum(["auto", "preset"]).optional(),
  backgroundPresetId: z.string().uuid().optional(),
  usePin: z.boolean().optional(),
});

const DETAIL_FOCUS_AREAS = [
  "collar and neckline embroidery",
  "sleeve cuff and sleeve embroidery detail",
  "fabric texture and embroidery pattern on the torso",
];
// Sama seperti generate-set/route.ts — jumlah foto pose lain dari model yang
// sama dipakai sbg penguat identitas.
const IDENTITY_REFERENCE_COUNT = 2;

// Estimasi Rp — Nano Banana Pro $0.15/gambar (resolusi 1K) ~ Rp2.700.
const COST_FULL_PASS = 2700;
const COST_DERIVED = 640;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  // Body opsional — endpoint ini dulu tidak pernah baca body sama sekali,
  // jadi terima juga request tanpa body/JSON kosong dgn aman.
  const rawBody = await req.json().catch(() => ({}));
  const parsedBody = requestSchema.safeParse(rawBody);
  const note = parsedBody.success ? parsedBody.data.note : undefined;
  const referenceImageUrls = parsedBody.success ? parsedBody.data.referenceImageUrls : undefined;
  const lockGarment = parsedBody.success ? parsedBody.data.lockGarment : false;
  const backgroundModeOverride = parsedBody.success ? parsedBody.data.backgroundMode : undefined;
  const backgroundPresetIdOverride = parsedBody.success ? parsedBody.data.backgroundPresetId : undefined;
  const usePinOverride = parsedBody.success ? parsedBody.data.usePin : undefined;
  const supabase = await createClient();

  const { data: gen, error: genError } = await supabase
    .from("ai_generations")
    .select("*, ai_generation_sets(*)")
    .eq("id", id)
    .single();
  if (genError || !gen) {
    return NextResponse.json({ error: "Generation tidak ditemukan" }, { status: 404 });
  }

  const set = gen.ai_generation_sets as {
    id: string;
    product_kode: string;
    model_id: string;
    pose_id: string;
    product_images: ProductImagesShape;
    background_mode: BackgroundMode;
    background_preset_id: string | null;
    product_warna: string | null;
    lineup_color_refs: { warna: string; image: string }[];
    lineup_color_order: string[];
  };

  const usePin = usePinOverride ?? setUsesPin(set.product_images);
  if (usePinOverride !== undefined && usePinOverride !== setUsesPin(set.product_images)) {
    await supabase
      .from("ai_generation_sets")
      .update({ product_images: { ...set.product_images, usePin: usePinOverride } })
      .eq("id", set.id);
  }

  await supabase.from("ai_generations").update({ status: "processing" }).eq("id", id);

  try {
    if (
      gen.image_role === "utama" ||
      gen.image_role === "angle" ||
      gen.image_role === "seri" ||
      gen.image_role === "seri_angle"
    ) {
      // REVISI BESAR — mode REFINE/KOREKSI: admin centang "Kunci Produk" di
      // dialog (components/ui/PromptDialog.tsx), garment/model/background
      // hasil SEBELUMNYA dikunci, TIDAK regenerate ulang dari flat-lay sama
      // sekali — cuma edit foto yang sudah ada via runNanoBananaRefine().
      // Return awal SEBELUM fetch pose/identity/background (tidak perlu
      // di mode ini). Kalau lockGarment true tapi tidak ada note ATAU baris
      // ini belum pernah punya output_image_url, fallback diam-diam ke
      // full-regenerate biasa di bawah (aman, tidak ada gambar utk dikunci).
      if (lockGarment && note && gen.output_image_url) {
        const result = await runNanoBananaRefine({
          previousResultUrl: gen.output_image_url,
          correctionNote: note,
          correctionReferenceUrls: referenceImageUrls?.length ? referenceImageUrls : undefined,
          usePin,
        });

        await supabase
          .from("ai_generations")
          .update({
            vto_image_url: null,
            output_image_url: result.imageUrl,
          output_thumb_url: result.thumbUrl,
            status: "completed",
            generation_time_ms: result.generationTimeMs,
            cost: COST_FULL_PASS,
          })
          .eq("id", id);

        return NextResponse.json({ status: "completed", imageUrl: result.imageUrl });
      }

      const isSeri = gen.image_role === "seri";
      // REVISI (Desember 2026 — "seri_angle": belakang seri warna, sama
      // perlakuan isColorVariant/garmentReferences dgn "seri", TAPI pose &
      // isBackView-nya ikut "angle" — lihat isSeriAny di bawah).
      const isSeriAngle = gen.image_role === "seri_angle";
      const isSeriAny = isSeri || isSeriAngle;
      const variantImages = gen.variant_product_images as Record<string, string> | null;
      if (isSeriAny && !variantImages?.image) {
        throw new Error(
          "Baris seri ini tidak punya foto warna (variant_product_images.image) — tidak bisa di-regenerate"
        );
      }

      // Seri (depan) selalu pakai pose UTAMA set ini (bukan pose_id sendiri,
      // kolom itu null utk role seri) — konsisten dgn generate-set/route.ts.
      // seri_angle MENYIMPAN pose_id sendiri (pose "Pose Belakang" milik
      // model ini, diisi saat baris dibuat) — jadi lewat cabang
      // `gen.pose_id ?? set.pose_id` seperti "angle", bukan cabang isSeri ini.
      const poseId = isSeri ? set.pose_id : gen.pose_id ?? set.pose_id; // fallback utk baris utama/angle lama sebelum kolom pose_id ada
      const { data: pose } = await supabase
        .from("ai_poses")
        .select("reference_image_url")
        .eq("id", poseId)
        .single();

      const { data: identityPoolRaw } = await supabase
        .from("ai_poses")
        .select("reference_image_url")
        .eq("model_id", set.model_id)
        .eq("is_active", true)
        .order("created_at", { ascending: true })
        .limit(IDENTITY_REFERENCE_COUNT + 3);
      const identityReferenceUrls = (identityPoolRaw ?? [])
        .map((p) => p.reference_image_url)
        .filter((url) => url !== pose!.reference_image_url)
        .slice(0, IDENTITY_REFERENCE_COUNT);

      const { data: presetsRaw } = await supabase
        .from("ai_background_presets")
        .select("*")
        .eq("is_active", true);

      // REVISI (admin: foto depan & belakang harus di lokasi yang SAMA) —
      // utk role "angle"/"seri", pakai foto HASIL JADI "utama" set ini sbg
      // sceneReferenceImageUrl (lihat nano-banana-generate.ts) supaya AI
      // meniru scene itu persis alih-alih mengarang ulang dari teks yang
      // sama. "utama" sendiri tidak dikasih acuan ini — dialah yang jadi
      // anchor scene utk shot lain di set ini.
      let sceneReferenceImageUrl: string | undefined;
      if (gen.image_role !== "utama") {
        const { data: utamaGen } = await supabase
          .from("ai_generations")
          .select("output_image_url")
          .eq("generation_set_id", set.id)
          .eq("image_role", "utama")
          .maybeSingle();
        sceneReferenceImageUrl = utamaGen?.output_image_url ?? undefined;
      }

      const background = composeBackground({
        mode: backgroundModeOverride ?? set.background_mode,
        productWarna: set.product_warna ?? undefined,
        presets: (presetsRaw ?? []) as BackgroundPresetRow[],
        forcedPresetId:
          backgroundModeOverride === "preset"
            ? backgroundPresetIdOverride
            : backgroundModeOverride === "auto"
              ? undefined
              : set.background_preset_id ?? undefined,
      });

      // REVISI hemat-foto: utk seri, garmentReferences = SEMUA foto warna
      // utama (referensi bentuk/tekstur/bordir) + SATU foto warna target itu
      // sendiri (referensi warna) — sama seperti generate-set/route.ts.
      // REVISI BESAR — sekarang tiap entri bawa label perannya (lihat
      // collectGarmentReferences di lib/prompts/nano-banana-generate.ts).
      let garmentReferences = isSeriAny
        ? [
            ...collectGarmentReferences(set.product_images),
            {
              url: variantImages!.image,
              label: `TARGET COLOR FULL-BODY FLAT-LAY ("${gen.variant_warna ?? ""}") — this is the specific colorway being generated in this photo; use ONLY to determine color/fabric shade, not construction (see clause 2b)`,
            },
          ]
        : collectGarmentReferences(set.product_images);
      // REVISI (fidelity, Agustus 2026) — sama seperti generate-set/route.ts:
      // utk "angle"/"seri_angle" (back view), foto "Belakang" (kalau ada)
      // dipindah jadi gambar produk PERTAMA supaya klausa BACK VIEW
      // REFERENCE PRIORITY di prompt lebih kuat.
      if (gen.image_role === "angle" || isSeriAngle) {
        garmentReferences = prioritizeReference(
          prioritizeReference(garmentReferences, set.product_images.detailBack),
          set.product_images.back
        );
      }

      const result = await runNanoBananaGenerate({
        usePin,
        poseImageUrl: pose!.reference_image_url,
        identityReferenceUrls,
        garmentReferences,
        backgroundDescription: background.description,
        backgroundReferenceImageUrl: background.referenceImageUrl,
        sceneReferenceImageUrl,
        productWarna: isSeriAny ? gen.variant_warna ?? undefined : set.product_warna ?? undefined,
        isColorVariant: isSeriAny,
        // REVISI #8 — "angle" pakai pose YANG SAMA dgn utama (poseId di atas
        // sudah fallback ke set.pose_id), dibedakan lewat flag ini supaya AI
        // merender ulang scene yang sama dari sisi belakang model.
        // "seri_angle" ikut flag ini juga — belakang seri warna.
        isBackView: gen.image_role === "angle" || isSeriAngle,
        correctionNote: note || undefined,
        // previousResultUrl & correctionReferenceUrls HANYA relevan kalau
        // ada `note` — di buildPrompt() keduanya cuma dijelaskan di dalam
        // klausa CORRECTION yang digerbang oleh correctionNote. Tanpa note
        // (regenerate biasa, cuma re-roll seed), jangan kirim gambar
        // tambahan tanpa konteks teks — bisa membingungkan model krn
        // dianggap referensi tak dijelaskan. `gen` diambil di awal request,
        // SEBELUM baris ini ditimpa hasil baru — output_image_url di sini
        // masih hasil percobaan SEBELUMNYA.
        previousResultUrl: note && gen.output_image_url ? gen.output_image_url : undefined,
        correctionReferenceUrls:
          note && referenceImageUrls?.length ? referenceImageUrls : undefined,
      });

      await supabase
        .from("ai_generations")
        .update({
          vto_image_url: null,
          output_image_url: result.imageUrl,
          output_thumb_url: result.thumbUrl,
          status: "completed",
          generation_time_ms: result.generationTimeMs,
          cost: COST_FULL_PASS,
        })
        .eq("id", id);

      return NextResponse.json({ status: "completed", imageUrl: result.imageUrl });
    }

    // role "kolase_gabungan" — susun ULANG dari foto utama+angle yang SEDANG
    // AKTIF di set ini (bukan panggilan AI, cost tetap 0).
    if (gen.image_role === "kolase_gabungan") {
      const { data: utamaRow } = await supabase
        .from("ai_generations")
        .select("output_image_url")
        .eq("generation_set_id", set.id)
        .eq("image_role", "utama")
        .single();
      const { data: angleRow } = await supabase
        .from("ai_generations")
        .select("output_image_url")
        .eq("generation_set_id", set.id)
        .eq("image_role", "angle")
        .single();

      if (!utamaRow?.output_image_url || !angleRow?.output_image_url) {
        throw new Error(
          "Foto utama/angle pada set ini belum ada/gagal — regenerate utama & angle dulu"
        );
      }

      const buffer = await renderKolaseGabunganPng({
        portraitUrl: utamaRow.output_image_url,
        fullBodyUrl: angleRow.output_image_url,
      });
      const url = await uploadBufferToStorage(buffer, "generated-collages", "image/png");

      await supabase
        .from("ai_generations")
        .update({
          vto_image_url: null,
          output_image_url: url,
          output_thumb_url: null,
          status: "completed",
          generation_time_ms: null,
          cost: 0,
        })
        .eq("id", id);

      return NextResponse.json({ status: "completed", imageUrl: url });
    }

    // role "kolase_detail" — generate ulang 2 crop close-up dari foto utama
    // yang SEDANG AKTIF (Kontext, sama seperti alur generate-set awal), lalu
    // susun ulang jadi kolase. 2 crop itu TIDAK disimpan sbg baris sendiri.
    if (gen.image_role === "kolase_detail") {
      const { data: utamaRow } = await supabase
        .from("ai_generations")
        .select("output_image_url")
        .eq("generation_set_id", set.id)
        .eq("image_role", "utama")
        .single();

      if (!utamaRow?.output_image_url) {
        throw new Error("Foto utama pada set ini belum ada/gagal — regenerate utama dulu");
      }

      const [crop1, crop2] = await Promise.all([
        runDetailCrop({ baseImageUrl: utamaRow.output_image_url, focusArea: DETAIL_FOCUS_AREAS[0] }),
        runDetailCrop({ baseImageUrl: utamaRow.output_image_url, focusArea: DETAIL_FOCUS_AREAS[1] }),
      ]);

      const buffer = await renderKolaseDetailPng({
        mainUrl: utamaRow.output_image_url,
        detailUrl1: crop1.imageUrl,
        detailUrl2: crop2.imageUrl,
      });
      const url = await uploadBufferToStorage(buffer, "generated-collages", "image/png");

      await supabase
        .from("ai_generations")
        .update({
          vto_image_url: null,
          output_image_url: url,
          output_thumb_url: null,
          status: "completed",
          generation_time_ms: (crop1.generationTimeMs ?? 0) + (crop2.generationTimeMs ?? 0),
          // 2 crop tersembunyi tetap pakai fal.ai (Kontext) — cost regenerate
          // ini mencerminkan biaya nyata, beda dgn kolase_gabungan yg murni 0.
          cost: COST_DERIVED * 2,
        })
        .eq("id", id);

      return NextResponse.json({ status: "completed", imageUrl: url });
    }

    // role "kolase_warna" (REVISI BESAR Agustus 2026 — lihat types/database.ts
    // & app/api/generation-sets/[id]/color-lineup/route.ts utk latar
    // belakang lengkap pivot ke AI) — panggilan AI (Nano Banana Pro) yang
    // mengambil set.lineup_color_refs (foto flat-lay ASLI per warna, dikelola
    // langsung dari halaman Lineup Warna — lihat app/api/generation-sets/
    // [id]/lineup-color-refs/route.ts) sbg REFERENCE, lalu AI menyusun ULANG
    // 1 scene baru. `note` (opsional, dari dialog regenerate) diteruskan sbg
    // styleNote tambahan ke AI — mis. "background lebih terang".
    // set.product_images/product_warna TIDAK dipakai di sini (Oktober 2026 —
    // lihat color-lineup/route.ts utk alasan lengkap foto utama dihapus dari
    // fitur ini).
    if (gen.image_role === "kolase_warna") {
      const references: ColorLineupReference[] = orderColorReferences(
        (set.lineup_color_refs ?? []).map((r) => ({ warna: r.warna, ref: { url: r.image, label: r.warna } })),
        set.lineup_color_order
      );

      if (references.length < 2) {
        throw new Error("Belum ada warna tambahan utk produk ini — tambah minimal 1 warna dulu");
      }

      const generated = await runColorLineupGenerate({
        references,
        productKode: set.product_kode,
        styleNote: note || undefined,
      });

      const buffer = await renderColorLineupPng({
        heroImageUrl: generated.imageUrl,
        productKode: set.product_kode,
        colorLabels: references.map((r) => r.label),
      });
      const url = await uploadBufferToStorage(buffer, "generated-collages", "image/png");
      const thumbUrl = await makeThumbnailUrl(buffer, "generated-collages");

      // Auto-sync ke products.warna_images (yang sempat ada di sini) DIHAPUS
      // Oktober 2026 — admin: "abis upload di katalog muncul perwarna
      // mentahan". lineup_color_refs cuma foto REFERENSI mentah dikirim ke
      // AI, bukan foto katalog — lihat catatan lengkap di
      // app/api/generation-sets/[id]/color-lineup/route.ts. warna_images
      // sekarang cuma diisi lewat publish/route.ts (foto "seri" hasil AI).

      await supabase
        .from("ai_generations")
        .update({
          vto_image_url: null,
          output_image_url: url,
          output_thumb_url: thumbUrl,
          status: "completed",
          generation_time_ms: generated.generationTimeMs,
          cost: COST_FULL_PASS,
        })
        .eq("id", id);

      return NextResponse.json({ status: "completed", imageUrl: url });
    }

    // role "detail" — turunkan ulang dari foto utama yang sedang aktif
    const { data: utama } = await supabase
      .from("ai_generations")
      .select("output_image_url")
      .eq("generation_set_id", set.id)
      .eq("image_role", "utama")
      .single();

    if (!utama?.output_image_url) {
      throw new Error("Foto utama pada set ini belum ada/gagal — regenerate utama dulu");
    }

    const { data: siblings } = await supabase
      .from("ai_generations")
      .select("id, created_at")
      .eq("generation_set_id", set.id)
      .eq("image_role", "detail")
      .order("created_at", { ascending: true });
    const index = (siblings as Pick<Generation, "id" | "created_at">[] | null)?.findIndex(
      (g) => g.id === id
    );
    const focusArea =
      index !== undefined && index >= 0 && index < DETAIL_FOCUS_AREAS.length
        ? DETAIL_FOCUS_AREAS[index]
        : DETAIL_FOCUS_AREAS[0];

    const crop = await runDetailCrop({ baseImageUrl: utama.output_image_url, focusArea });

    await supabase
      .from("ai_generations")
      .update({
        vto_image_url: null,
        output_image_url: crop.imageUrl,
        output_thumb_url: null,
        status: "completed",
        generation_time_ms: crop.generationTimeMs,
        cost: COST_DERIVED,
      })
      .eq("id", id);

    return NextResponse.json({ status: "completed", imageUrl: crop.imageUrl });
  } catch (err) {
    await supabase
      .from("ai_generations")
      .update({ status: "failed", error_message: (err as Error).message })
      .eq("id", id);
    return NextResponse.json({ error: "Regenerate gagal" }, { status: 500 });
  }
}
