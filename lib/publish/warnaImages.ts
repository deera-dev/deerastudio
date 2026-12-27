export type WarnaImages = Record<string, { image: string }>;

export function mergeWarnaImages(
  existing: WarnaImages | null | undefined,
  previousFromSet: Record<string, string> | null | undefined,
  uploads: { warna: string; url: string }[]
): WarnaImages {
  const merged: WarnaImages = { ...(existing ?? {}) };
  const now = new Set(uploads.map((u) => u.warna));
  for (const [warna, url] of Object.entries(previousFromSet ?? {})) {
    if (!now.has(warna) && merged[warna]?.image === url) delete merged[warna];
  }
  for (const u of uploads) merged[u.warna] = { image: u.url };
  return merged;
}
