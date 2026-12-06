"""Run against a disposable Supabase project with the Crow server already running.

Usage: python tests/smoke_test.py http://127.0.0.1:18080
This creates persistent history; never run against production data.
"""
import concurrent.futures
import json
import sys
import urllib.error
import urllib.request
import uuid

base = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else "http://127.0.0.1:18080"
TOTAL = 15
passed = 0


def call(method, path, payload=None):
    body = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(base + path, data=body, method=method,
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=10) as response:
            return response.status, json.load(response)
    except urllib.error.HTTPError as error:
        return error.code, json.load(error)


def check(name, condition, detail=""):
    global passed
    passed += 1
    if not condition:
        print(f"[{passed:2d}/{TOTAL}] GAGAL  {name}")
        if detail:
            print(f"          detail: {detail}")
        raise SystemExit(1)
    print(f"[{passed:2d}/{TOTAL}] LULUS  {name}")


print(f"Menjalankan smoke test ke {base}")
print("-" * 60)

code = "TEST-" + uuid.uuid4().hex[:12]
status, item = call("POST", "/api/alat", {"kode": code, "nama": "Alat uji", "stok_awal": 5})
check("Tambah alat baru (stok awal 5)", status == 201 and item["stok_tersedia"] == 5, (status, item))
aid = item["id"]

status, loan = call("POST", "/api/peminjaman", {"alat_id": aid, "nama_peminjam": "Uji Satu", "kelas": "2A", "jam_pinjam": "08:00-10:00", "jumlah": 3})
check("Peminjaman mengurangi stok (5 -> 2)", status == 201 and loan["stok_tersedia"] == 2, (status, loan))
lid = loan["id"]

status, error = call("POST", "/api/peminjaman", {"alat_id": aid, "nama_peminjam": "Uji Satu", "kelas": "2A", "jam_pinjam": "08:00-10:00", "jumlah": 3})
check("Tolak peminjaman melebihi stok (409)", status == 409 and "Stok" in error["error"], (status, error))

status, error = call("DELETE", f"/api/alat/{aid}")
check("Tolak hapus alat yang punya riwayat (409)", status == 409 and "riwayat" in error["error"], (status, error))

status, active = call("GET", "/api/peminjaman?status=DIPINJAM")
check("Riwayat menampilkan transaksi aktif",
      status == 200 and any(x["id"] == lid and x["nama_peminjam"] == "Uji Satu" for x in active), (status, active))

status, returned = call("POST", f"/api/peminjaman/{lid}/pengembalian", {"jam_kembali": "10:00", "jumlah_rusak": 0})
check("Pengembalian memulihkan stok (2 -> 5)", status == 200 and returned["stok_tersedia"] == 5, (status, returned))

status, error = call("POST", f"/api/peminjaman/{lid}/pengembalian", {"jam_kembali": "10:00", "jumlah_rusak": 0})
check("Tolak pengembalian ganda (409)", status == 409, (status, error))

status, loan2 = call("POST", "/api/peminjaman", {"alat_id": aid, "nama_peminjam": "Uji Dua", "kelas": "2B", "jam_pinjam": "10:00-12:00", "jumlah": 4})
check("Peminjaman kedua mengurangi stok (5 -> 1)", status == 201 and loan2["stok_tersedia"] == 1, (status, loan2))

status, returned = call("POST", f"/api/peminjaman/{loan2['id']}/pengembalian", {"jam_kembali": "12:00", "jumlah_rusak": 2})
check("Pengembalian mencatat unit rusak (3 baik, 2 rusak)",
      status == 200 and returned["stok_tersedia"] == 3 and returned["stok_rusak"] == 2, (status, returned))

status, error = call("POST", "/api/peminjaman/2147483647/pengembalian", {"jam_kembali": "10:00", "jumlah_rusak": 0})
check("Tolak pengembalian ID tidak ditemukan (404)", status == 404, (status, error))

status, items = call("GET", "/api/alat")
check("Stok akhir konsisten (3 tersedia, 2 rusak)",
      status == 200 and any(x["id"] == aid and x["stok_tersedia"] == 3 and x["stok_rusak"] == 2 for x in items), (status, items))

status, history = call("GET", "/api/peminjaman?status=DIKEMBALIKAN")
check("Riwayat DIKEMBALIKAN berisi waktu kembali",
      status == 200 and any(x["id"] == lid and x["waktu_kembali"] for x in history), (status, history))

# Both clients compete for the final unit. Exactly one may commit.
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    futures = [pool.submit(call, "POST", "/api/peminjaman",
                           {"alat_id": aid, "nama_peminjam": "Uji Tiga", "kelas": "2C", "jam_pinjam": "13:00-15:00", "jumlah": 2}) for _ in range(2)]
    outcomes = [future.result() for future in futures]
check("Konkurensi pinjam: tepat satu berhasil (201 + 409)",
      sorted(status for status, _ in outcomes) == [201, 409], outcomes)

status, items = call("GET", "/api/alat")
check("Stok setelah konkurensi tidak minus (= 1)",
      next(x for x in items if x["id"] == aid)["stok_tersedia"] == 1, items)

winner = next(data["id"] for status, data in outcomes if status == 201)
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    futures = [pool.submit(call, "POST", f"/api/peminjaman/{winner}/pengembalian",
                           {"jam_kembali": "10:00", "jumlah_rusak": 0}) for _ in range(2)]
    outcomes = [future.result() for future in futures]
status, items = call("GET", "/api/alat")
check("Konkurensi kembali: tepat satu berhasil (200 + 409), stok akhir 3",
      sorted(status for status, _ in outcomes) == [200, 409]
      and next(x for x in items if x["id"] == aid)["stok_tersedia"] == 3, outcomes)

print("-" * 60)
print(f"SEMUA {TOTAL} TES LULUS.")
