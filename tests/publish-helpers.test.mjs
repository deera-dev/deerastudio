import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeWarnaImages } from "../lib/publish/warnaImages.ts";
import { deleteBlockReason } from "../lib/publish/deleteGeneration.ts";

test("mergeWarnaImages menimpa warna yang sama dan menjaga warna dari set lain", () => {
  const out = mergeWarnaImages(
    { HITAM: { image: "old-hitam" }, MERAH: { image: "set-lain" } },
    { HITAM: "old-hitam" },
    [{ warna: "HITAM", url: "new-hitam" }]
  );
  assert.deepEqual(out, { HITAM: { image: "new-hitam" }, MERAH: { image: "set-lain" } });
});

test("mergeWarnaImages membuang warna lama dari set ini yang sudah tidak ada", () => {
  const out = mergeWarnaImages(
    { HITAM: { image: "a" }, MERAH: { image: "b" } },
    { HITAM: "a", MERAH: "b" },
    [{ warna: "HITAM", url: "a2" }]
  );
  assert.deepEqual(out, { HITAM: { image: "a2" } });
});

test("mergeWarnaImages tidak membuang warna yang sudah ditimpa set lain", () => {
  const out = mergeWarnaImages({ MERAH: { image: "dari-set-lain" } }, { MERAH: "lama" }, []);
  assert.deepEqual(out, { MERAH: { image: "dari-set-lain" } });
});

test("mergeWarnaImages aman tanpa data lama", () => {
  assert.deepEqual(mergeWarnaImages(null, null, [{ warna: "X", url: "u" }]), { X: { image: "u" } });
});

test("deleteBlockReason melarang foto utama dan foto yang masih diproses", () => {
  assert.ok(deleteBlockReason({ image_role: "utama", status: "completed" }));
  assert.ok(deleteBlockReason({ image_role: "kolase_pilihan", status: "processing" }));
  assert.ok(deleteBlockReason({ image_role: "angle", status: "queued" }));
  assert.equal(deleteBlockReason({ image_role: "kolase_pilihan", status: "completed" }), null);
  assert.equal(deleteBlockReason({ image_role: "seri", status: "failed" }), null);
});
