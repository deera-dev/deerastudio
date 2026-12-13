// GET /api/fal-billing — sisa kredit & pemakaian bulan ini langsung dari
// fal.ai (lihat lib/fal/billing.ts). Kunci admin TIDAK PERNAH dikirim ke
// browser; route ini hanya mengembalikan angka.
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getFalBillingSummary } from "@/lib/fal/billing";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Harus login" }, { status: 401 });
  }

  const summary = await getFalBillingSummary({ key: process.env.FAL_ADMIN_KEY, fetchImpl: fetch });
  return NextResponse.json(summary, { headers: { "Cache-Control": "no-store" } });
}
