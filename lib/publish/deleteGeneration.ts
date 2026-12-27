export function deleteBlockReason(gen: { image_role: string; status: string }): string | null {
  if (gen.image_role === "utama") return "Foto utama tidak bisa dihapus. Generate ulang saja kalau hasilnya kurang pas.";
  if (gen.status === "queued" || gen.status === "processing") return "Foto ini masih diproses. Tunggu selesai dulu.";
  return null;
}
