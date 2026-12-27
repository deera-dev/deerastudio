import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { deleteBlockReason } from "@/lib/publish/deleteGeneration";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: gen } = await supabase
    .from("ai_generations")
    .select("id, image_role, status")
    .eq("id", id)
    .single();
  if (!gen) {
    return NextResponse.json({ error: "Foto tidak ditemukan" }, { status: 404 });
  }

  const reason = deleteBlockReason(gen);
  if (reason) {
    return NextResponse.json({ error: reason }, { status: 400 });
  }

  const { error } = await supabase.from("ai_generations").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: "Gagal hapus foto" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
