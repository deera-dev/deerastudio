-- "Tambah Warna Seri" (baik lewat generate-set awal maupun add-seri belakangan)
-- cuma pernah generate SATU foto per warna varian (full-body DEPAN) — admin:
-- "dibagian tambah warna seri, gak hanya bagian depan, jadi ngebuat bagian
-- belakang juga". Tambah role baru 'seri_angle' (pasangan "angle"/belakang
-- utk setiap baris "seri"/depan, dibedakan lewat variant_warna yang sama)
-- supaya tiap warna seri sekarang otomatis dapat foto depan + belakang,
-- konsisten dgn foto utama yang dari awal sudah selalu dapat keduanya
-- ("utama" + "angle"). Lihat app/api/generate-set/route.ts & app/api/
-- generation-sets/[id]/add-seri/route.ts.
alter table public.ai_generations drop constraint ai_generations_image_role_check;
alter table public.ai_generations add constraint ai_generations_image_role_check
  check (image_role = any (array[
    'utama'::text,
    'detail'::text,
    'seri'::text,
    'seri_angle'::text,
    'angle'::text,
    'kolase_gabungan'::text,
    'kolase_detail'::text,
    'kolase_warna'::text,
    'kolase_pilihan'::text
  ]));
