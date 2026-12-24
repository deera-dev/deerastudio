// Foto pin brand DEERA asli yang ikut dikirim ke AI saat generate foto
// produk, supaya bentuk pin di hasil foto tidak berubah-ubah. Disimpan di
// Cloudinary dgn public_id tetap; ganti foto lewat halaman Presets > Pin
// Brand (app/api/brand-pin/route.ts). Server-only.
import { cloudinary } from "./cloudinary/client";

export const BRAND_PIN_PUBLIC_ID = "deera/studio/brand/pin";

const CACHE_MS = 5 * 60 * 1000;
const MISS_CACHE_MS = 60 * 1000;

let cached: { url: string | null; expiresAt: number } | null = null;

type ResourceInfo = { version: number };

function buildPinUrl(version: number): string {
  return cloudinary.url(BRAND_PIN_PUBLIC_ID, {
    secure: true,
    version,
    format: "jpg",
    transformation: [{ width: 1600, crop: "limit", quality: "auto:good" }],
  });
}

// null = pin belum diupload / Cloudinary gagal; generate tetap jalan tanpa pin.
export async function getBrandPinUrl(): Promise<string | null> {
  if (cached && cached.expiresAt > Date.now()) return cached.url;
  try {
    const info = (await cloudinary.api.resource(BRAND_PIN_PUBLIC_ID)) as ResourceInfo;
    const url = buildPinUrl(info.version);
    cached = { url, expiresAt: Date.now() + CACHE_MS };
    return url;
  } catch (err) {
    console.warn("[brand-pin] foto pin tidak tersedia:", err instanceof Error ? err.message : err);
    cached = { url: null, expiresAt: Date.now() + MISS_CACHE_MS };
    return null;
  }
}

export async function uploadBrandPin(buffer: Buffer): Promise<string> {
  const result = await new Promise<ResourceInfo>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        public_id: BRAND_PIN_PUBLIC_ID,
        overwrite: true,
        invalidate: true,
        resource_type: "image",
      },
      (error, res) => {
        if (error || !res) reject(error ?? new Error("Upload pin gagal"));
        else resolve(res as ResourceInfo);
      }
    );
    stream.end(buffer);
  });
  const url = buildPinUrl(result.version);
  cached = { url, expiresAt: Date.now() + CACHE_MS };
  return url;
}
