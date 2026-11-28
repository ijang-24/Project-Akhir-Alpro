-- Run once in the Supabase SQL Editor. Re-running preserves existing rows.
-- Backend connects with a trusted PostgreSQL role; browser never connects directly.
create table if not exists public.alat (
    id bigint generated always as identity primary key,
    kode text not null unique check (length(btrim(kode)) > 0),
    nama text not null check (length(btrim(nama)) > 0),
    stok_tersedia integer not null default 0 check (stok_tersedia >= 0),
    stok_rusak integer not null default 0 check (stok_rusak >= 0),
    gambar text
);

create table if not exists public.peminjaman (
    id bigint generated always as identity primary key,
    alat_id bigint not null references public.alat(id) on delete restrict,
    nama_peminjam text not null check (length(btrim(nama_peminjam)) > 0),
    kelas text not null check (length(btrim(kelas)) > 0),
    jam_pinjam text not null check (length(btrim(jam_pinjam)) > 0),
    nim text,
    jumlah integer not null check (jumlah > 0),
    status text not null default 'DIPINJAM' check (status in ('DIPINJAM', 'DIKEMBALIKAN')),
    waktu_pinjam timestamptz not null default now(),
    waktu_kembali timestamptz,
    jam_kembali text,
    jumlah_rusak integer not null default 0,
    constraint peminjaman_kembali_valid check (
        jumlah_rusak >= 0 and jumlah_rusak <= jumlah and
        ((status = 'DIPINJAM' and waktu_kembali is null and jumlah_rusak = 0 and jam_kembali is null)
        or (status = 'DIKEMBALIKAN' and waktu_kembali is not null))
    )
);

-- Existing deployments created before the borrower identity changed: add columns and relax nim.
alter table public.peminjaman add column if not exists nama_peminjam text;
alter table public.peminjaman add column if not exists kelas text;
alter table public.peminjaman add column if not exists jam_pinjam text;
alter table public.peminjaman add column if not exists jam_kembali text;
alter table public.peminjaman alter column nim drop not null;

create index if not exists peminjaman_alat_id_idx on public.peminjaman(alat_id);
create index if not exists peminjaman_status_id_idx on public.peminjaman(status, id desc);

-- public is exposed to Supabase Data API on many projects. Deny direct browser access.
alter table public.alat enable row level security;
alter table public.peminjaman enable row level security;
revoke all on table public.alat, public.peminjaman from anon, authenticated;
revoke all on sequence public.alat_id_seq, public.peminjaman_id_seq from anon, authenticated;
