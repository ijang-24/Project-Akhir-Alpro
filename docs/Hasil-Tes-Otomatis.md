# Hasil Tes Otomatis

Dokumen ini memuat bukti pelaksanaan pengujian otomatis (smoke test) pada
Sistem Manajemen Peminjaman Alat Praktikum Laboratorium.

![Hasil smoke test 15/15 lulus](hasil-tes-otomatis.png)

## Ringkasan

| Item | Keterangan |
| --- | --- |
| Berkas uji | `tests/smoke_test.py` |
| Perintah | `python tests/smoke_test.py http://127.0.0.1:18080` |
| Server | Crow (C++17) di `http://127.0.0.1:18080` |
| Basis data | PostgreSQL 17 (Supabase) |
| Jumlah pemeriksaan | 15 |
| Hasil | **15/15 lulus** |

## Daftar Pemeriksaan

1. Tambah alat baru (stok awal 5)
2. Peminjaman mengurangi stok (5 -> 2)
3. Tolak peminjaman melebihi stok (409)
4. Tolak hapus alat yang punya riwayat (409)
5. Riwayat menampilkan transaksi aktif
6. Pengembalian memulihkan stok (2 -> 5)
7. Tolak pengembalian ganda (409)
8. Peminjaman kedua mengurangi stok (5 -> 1)
9. Pengembalian mencatat unit rusak (3 baik, 2 rusak)
10. Tolak pengembalian ID tidak ditemukan (404)
11. Stok akhir konsisten (3 tersedia, 2 rusak)
12. Riwayat DIKEMBALIKAN berisi waktu kembali
13. Konkurensi pinjam: tepat satu berhasil (201 + 409)
14. Stok setelah konkurensi tidak minus (= 1)
15. Konkurensi kembali: tepat satu berhasil (200 + 409), stok akhir 3

## Catatan

- Skrip memanggil API sungguhan, bukan unit test tiruan, sehingga menguji
  jalur lengkap: browser -> Crow -> libpq -> PostgreSQL.
- Pemeriksaan 13-15 mengirim permintaan secara paralel untuk membuktikan
  stok tidak pernah menjadi negatif saat terjadi peminjaman bersamaan.
- Skrip membuat data uji dengan kode berawalan `TEST-`. Data tersebut
  dihapus kembali setelah pengujian agar basis data tetap bersih.
