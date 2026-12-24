"use client";
import { useEffect, useRef, useState } from "react";
import { ImageIcon, Upload } from "lucide-react";
import { toast } from "sonner";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { FieldHint } from "@/components/ui/Field";

export function BrandPinPanel() {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/brand-pin", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { url?: string | null }) => setUrl(data.url ?? null))
      .catch(() => toast.error("Gagal memuat foto pin"))
      .finally(() => setLoading(false));
  }, []);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/brand-pin", { method: "POST", body: form });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error ?? "Upload pin gagal");
      setUrl(data.url);
      toast.success("Foto pin diganti. Generate berikutnya pakai pin ini.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload pin gagal");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Pin Brand</CardTitle>
      </CardHeader>
      <CardBody className="flex flex-col gap-4">
        <FieldHint>
          Foto pin asli ini ikut dikirim ke AI setiap generate foto produk, supaya bentuk pin di
          hasil foto sama persis dengan aslinya. AI juga dilarang menambah logo atau tulisan lain.
          Pakai foto pin saja dengan latar polos.
        </FieldHint>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-32 w-72 items-center justify-center overflow-hidden rounded-lg border border-border bg-surface-2">
            {loading ? (
              <span className="text-sm text-text-muted">Memuat…</span>
            ) : url ? (
              <img src={url} alt="Pin brand" className="h-full w-full object-contain" />
            ) : (
              <span className="flex flex-col items-center gap-1 text-sm text-text-muted">
                <ImageIcon className="h-5 w-5" />
                Belum ada foto pin
              </span>
            )}
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          <Button type="button" loading={uploading} onClick={() => inputRef.current?.click()}>
            <Upload className="h-4 w-4" />
            {url ? "Ganti Foto Pin" : "Upload Foto Pin"}
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}
