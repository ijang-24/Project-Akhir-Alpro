# Sistem Manajemen Peminjaman Alat Praktikum Laboratorium

Satu transaksi = satu jenis alat, beberapa unit; semua unit dikembalikan sekaligus. Crow menyajikan halaman dan API dari `127.0.0.1:18080`. Browser tidak mengakses Supabase secara langsung. Backend dipercaya untuk satu laboratorium dan **tidak menyediakan autentikasi**: jangan buka port server ke jaringan publik tanpa autentikasi dan HTTPS.

## Prasyarat Windows / VS Code

- Visual Studio 2022 Build Tools atau Visual Studio dengan **Desktop development with C++** (MSVC), CMake, Git, dan VS Code CMake Tools. Gunakan satu arsitektur `x64` untuk semua paket. Compiler MinGW lama (misalnya GCC 4.9) tidak mendukung C++17.
- [vcpkg](https://learn.microsoft.com/en-us/vcpkg/get_started/get-started) dengan manifest `vcpkg.json` (Crow, libpq, dan dependensi transitif). Visual Studio Build Tools 2022 biasanya menyertakan vcpkg di `C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\vcpkg`; jika tidak ada, pasang vcpkg secara terpisah. Paket harus memakai triplet `x64-windows`.
- Akses ke Supabase Database dan koneksi jaringan. CDN Tailwind perlu internet saat demo; API dan HTML tetap dari Crow.

Di terminal **Developer PowerShell for VS 2022**, dari folder `peminjaman-lab` (manifest mengunci versi registry vcpkg):

```powershell
$env:VCPKG_ROOT = 'C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\vcpkg'
& "$env:VCPKG_ROOT\vcpkg.exe" install --triplet x64-windows
cmake -S . -B build -A x64 -DCMAKE_TOOLCHAIN_FILE="$env:VCPKG_ROOT\scripts\buildsystems\vcpkg.cmake"
cmake --build build --config Debug
```

Jika `find_package(PostgreSQL)` tidak menemukan libpq, atur `-DPostgreSQL_ROOT=<path instalasi PostgreSQL>` atau `-DPostgreSQL_LIBRARY=<path libpq.lib> -DPostgreSQL_INCLUDE_DIR=<path include>` sesuai instalasi. Di VS Code buka folder **`peminjaman-lab`** (bukan folder induk), pilih kit Visual Studio x64 melalui CMake Tools, masukkan `CMAKE_TOOLCHAIN_FILE` pada konfigurasi CMake, kemudian **Configure**, **Build**. Ekstensi C/C++ mungkin perlu diubah dari konfigurasi `.vscode` lama di folder induk yang menunjuk VS 18; jangan gunakan path tersebut jika tidak terpasang.

## Supabase

1. Buka **SQL Editor** di dashboard proyek. Jalankan `supabase/schema.sql`, lalu `supabase/seed.sql`. Seed memakai `ON CONFLICT DO NOTHING` sehingga stok yang berubah tidak direset. Tabel `public` diaktifkan RLS tanpa policy dan akses `anon`/`authenticated` dicabut; backend memakai koneksi PostgreSQL tepercaya. Jangan menambahkan policy terbuka demi frontend.
2. Buka **Connect** di dashboard. Untuk Windows/IPv4 pilih **Session pooler** pada port **5432**, salin host dan username persis dari dashboard (`postgres.<project-ref>`), bukan host direct `db.<project-ref>.supabase.co` kecuali koneksi IPv6 tersedia. Port `6543` adalah transaction pooler, bukan session pooler. Pilih URL `postgresql://.../postgres?sslmode=require`; persentase-encode password khusus (`@` menjadi `%40`, `#` menjadi `%23`). Untuk verifikasi identitas server, unduh CA root dari dashboard dan pakai `sslmode=verify-full&sslrootcert=<path-ter-encode>`.
3. Simpan URL **hanya** di environment backend, bukan di JavaScript atau Git. `.env.example` adalah contoh tanpa kredensial nyata. Pada PowerShell saat ini:

```powershell
$env:DATABASE_URL = 'postgresql://postgres.PROJECT_REF:PASSWORD_TER_ENCODE@HOST_SESSION_POOLER:5432/postgres?sslmode=require'
$env:PORT = '18080'
& .\build\Debug\peminjaman_lab.exe
```

Atau buat `.env` lokal (diabaikan Git) lalu muat ke PowerShell secara manual: `$env:DATABASE_URL = ((Get-Content .env | Where-Object { $_ -match '^DATABASE_URL=' }) -replace '^DATABASE_URL=', '')`. Program **tidak** memuat `.env` otomatis. Jangan tempel URL asli di issue, log, chat, atau screenshot. Kalau executable gagal mencari `libpq.dll`, tambahkan folder `bin` instalasi vcpkg ke `PATH` sesi PowerShell, atau gunakan DLL yang ditempatkan CMake di sebelah executable.
4. Buka http://127.0.0.1:18080/ . Tanpa `DATABASE_URL`, HTML tetap disajikan; API mengembalikan pesan konfigurasi (HTTP 500).

## API

Seluruh input JSON (`Content-Type: application/json`). Balasan kesalahan: `{"error":"Alasan dalam bahasa Indonesia."}`; HTTP `400` input salah, `404` data tidak ditemukan, `409` stok/duplikat/riwayat/pengembalian ganda, `503` koneksi gagal. ID transaksi pada URL adalah angka, sedangkan nomor yang ditampilkan adalah `P-<id>`.

| Rute | Contoh body / query | Respons berhasil |
| --- | --- | --- |
| `GET /api/alat` | — | `200 [{"id":1,"kode":"A01","nama":"Tang Crimping","stok_tersedia":8,"stok_rusak":0}]` |
| `POST /api/alat` | `{"kode":"A04","nama":"Kabel","stok_awal":6}` | `201` objek alat baru |
| `PATCH /api/alat/1` | `{"kode":"A01","nama":"Tang Crimping Baru"}` | `200` objek alat, stok tidak berubah |
| `DELETE /api/alat/1` | — | `200 {"message":"Alat berhasil dihapus."}`; `409` jika ada riwayat |
| `GET /api/peminjaman?status=SEMUA` | Filter: `SEMUA`, `DIPINJAM`, `DIKEMBALIKAN` | `200 [{"id":1,"nomor_transaksi":"P-1","nim":"001234","nama_alat":"Tang Crimping","jumlah":2,"waktu_pinjam":"...","waktu_kembali":null,"status":"DIPINJAM","jumlah_rusak":0}]` |
| `POST /api/peminjaman` | `{"alat_id":1,"nim":"001234","jumlah":2}` | `201 {"id":1,"nomor_transaksi":"P-1","status":"DIPINJAM","stok_tersedia":6}` |
| `POST /api/peminjaman/1/pengembalian` | `{"jumlah_rusak":1}` | `200 {"id":1,"nomor_transaksi":"P-1","status":"DIKEMBALIKAN","stok_tersedia":7,"stok_rusak":1}` |

Frontend mengambil ulang tabel alat dan riwayat dari API sesudah perubahan. `nim` **harus string**, termasuk nol di depan. API menolak stok/jumlah negatif dan desimal. Rute `PATCH` hanya untuk kode dan nama. Peminjaman memakai `UPDATE ... WHERE stok_tersedia >= ... RETURNING` dalam satu transaksi; pengembalian mengunci baris alat lalu transaksi, mencegah pemrosesan ganda. Kegagalan membatalkan transaksi.

## Uji dan demo

Gunakan database uji terpisah: script berikut membuat riwayat permanen.

```powershell
python tests/smoke_test.py http://127.0.0.1:18080
```

Script memeriksa pinjam berhasil, stok kurang, kembali seluruhnya baik, sebagian rusak, pengembalian ganda, nomor tak ditemukan, hapus alat ber-riwayat, dan filter. Demo manual: buka halaman, tambah alat, pinjam dua unit, catat `P-...`, cek stok, kembalikan satu rusak, cek stok tersedia/rusak dan filter riwayat. Hapus alat contoh yang pernah dipinjam untuk memperlihatkan alasan penolakan.

Untuk presentasi flowchart: `src/main.cpp` memetakan URL ke fungsi; `src/alat.cpp::tambah_alat/ubah_alat/hapus_alat` menangani data alat; `src/peminjaman.cpp::pinjam` memvalidasi stok dan membuat transaksi; `src/peminjaman.cpp::kembalikan` menghitung unit baik (`jumlah - rusak`), mengubah stok/status, mencegah ganda; `src/database.cpp::Transaction` memastikan commit/rollback.
