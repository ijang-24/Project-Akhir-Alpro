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


def call(method, path, payload=None):
    body = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(base + path, data=body, method=method,
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=10) as response:
            return response.status, json.load(response)
    except urllib.error.HTTPError as error:
        return error.code, json.load(error)


code = "TEST-" + uuid.uuid4().hex[:12]
status, item = call("POST", "/api/alat", {"kode": code, "nama": "Alat uji", "stok_awal": 5})
assert status == 201 and item["stok_tersedia"] == 5, (status, item)
aid = item["id"]
status, loan = call("POST", "/api/peminjaman", {"alat_id": aid, "nama_peminjam": "Uji Satu", "kelas": "2A", "jam_pinjam": "08:00-10:00", "jumlah": 3})
assert status == 201 and loan["stok_tersedia"] == 2, (status, loan)
lid = loan["id"]
status, error = call("POST", "/api/peminjaman", {"alat_id": aid, "nama_peminjam": "Uji Satu", "kelas": "2A", "jam_pinjam": "08:00-10:00", "jumlah": 3})
assert status == 409 and "Stok" in error["error"], (status, error)
status, error = call("DELETE", f"/api/alat/{aid}")
assert status == 409 and "riwayat" in error["error"], (status, error)
status, active = call("GET", "/api/peminjaman?status=DIPINJAM")
assert status == 200 and any(x["id"] == lid and x["nama_peminjam"] == "Uji Satu" for x in active)
status, returned = call("POST", f"/api/peminjaman/{lid}/pengembalian", {"jam_kembali": "10:00", "jumlah_rusak": 0})
assert status == 200 and returned["stok_tersedia"] == 5, (status, returned)
status, error = call("POST", f"/api/peminjaman/{lid}/pengembalian", {"jam_kembali": "10:00", "jumlah_rusak": 0})
assert status == 409, (status, error)
status, loan2 = call("POST", "/api/peminjaman", {"alat_id": aid, "nama_peminjam": "Uji Dua", "kelas": "2B", "jam_pinjam": "10:00-12:00", "jumlah": 4})
assert status == 201 and loan2["stok_tersedia"] == 1, (status, loan2)
status, returned = call("POST", f"/api/peminjaman/{loan2['id']}/pengembalian", {"jam_kembali": "12:00", "jumlah_rusak": 2})
assert status == 200 and returned["stok_tersedia"] == 3 and returned["stok_rusak"] == 2, (status, returned)
status, error = call("POST", "/api/peminjaman/2147483647/pengembalian", {"jam_kembali": "10:00", "jumlah_rusak": 0})
assert status == 404, (status, error)
status, items = call("GET", "/api/alat")
assert status == 200 and any(x["id"] == aid and x["stok_tersedia"] == 3 and x["stok_rusak"] == 2 for x in items)
status, history = call("GET", "/api/peminjaman?status=DIKEMBALIKAN")
assert status == 200 and any(x["id"] == lid and x["waktu_kembali"] for x in history)

# Both clients compete for the final unit. Exactly one may commit.
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    futures = [pool.submit(call, "POST", "/api/peminjaman",
                           {"alat_id": aid, "nama_peminjam": "Uji Tiga", "kelas": "2C", "jam_pinjam": "13:00-15:00", "jumlah": 2}) for _ in range(2)]
    outcomes = [future.result() for future in futures]
assert sorted(status for status, _ in outcomes) == [201, 409], outcomes
status, items = call("GET", "/api/alat")
assert next(x for x in items if x["id"] == aid)["stok_tersedia"] == 1
winner = next(data["id"] for status, data in outcomes if status == 201)
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    futures = [pool.submit(call, "POST", f"/api/peminjaman/{winner}/pengembalian",
                           {"jam_kembali": "10:00", "jumlah_rusak": 0}) for _ in range(2)]
    outcomes = [future.result() for future in futures]
assert sorted(status for status, _ in outcomes) == [200, 409], outcomes
status, items = call("GET", "/api/alat")
assert next(x for x in items if x["id"] == aid)["stok_tersedia"] == 3
print("LULUS: pinjam, stok kurang, kembali baik/rusak, ganda, tidak ditemukan, riwayat, konkurensi.")
