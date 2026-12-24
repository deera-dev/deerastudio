// GET  /api/brand-pin — URL foto pin brand yang sedang dipakai generate.
// POST /api/brand-pin — ganti foto pin (form field "file"), lihat lib/brand-pin.ts.
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getBrandPinUrl, uploadBrandPin } from "@/lib/brand-pin";

export const dynamic = "force-dynamic";

const MAX_BYTES = 10 * 1024 * 1024;

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

export async function GET() {
  if (!(await requireUser())) {
    return NextResponse.json({ error: "Harus login" }, { status: 401 });
  }
  const url = await getBrandPinUrl();
  return NextResponse.json({ url }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  if (!(await requireUser())) {
    return NextResponse.json({ error: "Harus login" }, { status: 401 });
  }
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "File foto pin wajib diisi" }, { status: 400 });
  }
  if (!file.type.startsWith("image/")) {
    return NextResponse.json({ error: "File harus berupa gambar" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Ukuran foto maksimal 10 MB" }, { status: 400 });
  }
  try {
    const url = await uploadBrandPin(Buffer.from(await file.arrayBuffer()));
    return NextResponse.json({ url });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload pin gagal" },
      { status: 500 }
    );
  }
}
