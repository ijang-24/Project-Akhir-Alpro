#include "peminjaman.hpp"

crow::json::wvalue daftar_peminjaman(Database& db, const std::string& status) {
    if (status != "SEMUA" && status != "DIPINJAM" && status != "DIKEMBALIKAN")
        throw ApiError(400, "Filter status tidak valid.");
    auto result = db.query(
        "SELECT p.id, COALESCE(p.nama_peminjam, ''), COALESCE(p.kelas, ''), COALESCE(p.jam_pinjam, ''), "
        "a.nama, p.jumlah, p.waktu_pinjam, p.waktu_kembali, p.status, p.jumlah_rusak, "
        "COALESCE(p.jam_kembali, ''), COALESCE(p.nim, '') "
        "FROM public.peminjaman p JOIN public.alat a ON a.id = p.alat_id "
        "WHERE ($1 = 'SEMUA' OR p.status = $1) ORDER BY p.id DESC", {status});
    crow::json::wvalue::list items;
    for (int row = 0; row < result.rows(); ++row) {
        crow::json::wvalue item;
        item["id"] = std::stoll(result.get(row, 0));
        item["nomor_transaksi"] = "P-" + result.get(row, 0);
        item["nama_peminjam"] = result.get(row, 1);
        item["kelas"] = result.get(row, 2);
        item["jam_pinjam"] = result.get(row, 3);
        item["nama_alat"] = result.get(row, 4);
        item["jumlah"] = std::stoi(result.get(row, 5));
        item["waktu_pinjam"] = result.get(row, 6);
        if (result.null(row, 7)) item["waktu_kembali"] = nullptr;
        else item["waktu_kembali"] = result.get(row, 7);
        item["status"] = result.get(row, 8);
        item["jumlah_rusak"] = std::stoi(result.get(row, 9));
        item["jam_kembali"] = result.get(row, 10);
        item["nim"] = result.get(row, 11);
        items.push_back(std::move(item));
    }
    return crow::json::wvalue(std::move(items));
}

crow::json::wvalue pinjam(Database& db, const crow::json::rvalue& body) {
    int alat_id = required_positive(body, "alat_id");
    auto nama = required_text(body, "nama_peminjam");
    auto kelas = required_text(body, "kelas");
    auto jam = required_text(body, "jam_pinjam");
    if (jam.size() > 40) throw ApiError(400, "jam_pinjam terlalu panjang.");
    int jumlah = required_positive(body, "jumlah");
    std::string nim;
    if (body.has("nim") && body["nim"].t() == crow::json::type::String) nim = body["nim"].s();
    Transaction transaction(db);
    // Conditional UPDATE atomically checks stock; row lock is held until COMMIT.
    auto stock = db.query("UPDATE public.alat SET stok_tersedia = stok_tersedia - $2 "
                          "WHERE id = $1 AND stok_tersedia >= $2 RETURNING stok_tersedia",
                          {std::to_string(alat_id), std::to_string(jumlah)});
    if (!stock.rows()) {
        auto existing = db.query("SELECT EXISTS (SELECT 1 FROM public.alat WHERE id = $1)", {std::to_string(alat_id)});
        throw ApiError(existing.get(0, 0) == "t" ? 409 : 404,
                       existing.get(0, 0) == "t" ? "Stok alat tidak mencukupi." : "Alat tidak ditemukan.");
    }
    auto loan = db.query("INSERT INTO public.peminjaman(alat_id, nim, nama_peminjam, kelas, jam_pinjam, jumlah) "
                         "VALUES ($1, NULLIF($2, ''), $3, $4, $5, $6) RETURNING id",
                         {std::to_string(alat_id), nim, nama, kelas, jam, std::to_string(jumlah)});
    crow::json::wvalue result;
    result["id"] = std::stoll(loan.get(0, 0));
    result["nomor_transaksi"] = "P-" + loan.get(0, 0);
    result["status"] = "DIPINJAM";
    result["stok_tersedia"] = std::stoi(stock.get(0, 0));
    transaction.commit();
    return result;
}

crow::json::wvalue kembalikan(Database& db, int id, const crow::json::rvalue& body) {
    if (id <= 0) throw ApiError(400, "Nomor transaksi tidak valid.");
    int rusak = required_nonnegative(body, "jumlah_rusak");
    std::string jam_kembali;
    if (body.has("jam_kembali") && body["jam_kembali"].t() == crow::json::type::String) jam_kembali = body["jam_kembali"].s();
    if (jam_kembali.size() > 40) throw ApiError(400, "jam_kembali terlalu panjang.");
    Transaction transaction(db);
    // Lock the equipment first (same lock order as borrowing), then the loan.
    auto alat = db.query("SELECT a.id FROM public.alat a JOIN public.peminjaman p ON p.alat_id = a.id "
                         "WHERE p.id = $1 FOR UPDATE OF a", {std::to_string(id)});
    if (!alat.rows()) throw ApiError(404, "Transaksi tidak ditemukan.");
    auto loan = db.query("SELECT jumlah, status FROM public.peminjaman WHERE id = $1 FOR UPDATE", {std::to_string(id)});
    if (loan.get(0, 1) != "DIPINJAM") throw ApiError(409, "Transaksi sudah dikembalikan.");
    int jumlah = std::stoi(loan.get(0, 0));
    if (rusak > jumlah) throw ApiError(400, "Jumlah rusak melebihi jumlah dipinjam.");
    db.query("UPDATE public.peminjaman SET status = 'DIKEMBALIKAN', jumlah_rusak = $2, "
             "jam_kembali = COALESCE(NULLIF($3, ''), jam_kembali), waktu_kembali = now() "
             "WHERE id = $1 AND status = 'DIPINJAM'",
             {std::to_string(id), std::to_string(rusak), jam_kembali});
    auto stock = db.query("UPDATE public.alat SET stok_tersedia = stok_tersedia + $2, stok_rusak = stok_rusak + $3 "
                          "WHERE id = $1 RETURNING stok_tersedia, stok_rusak",
                          {alat.get(0, 0), std::to_string(jumlah - rusak), std::to_string(rusak)});
    crow::json::wvalue result;
    result["id"] = id;
    result["nomor_transaksi"] = "P-" + std::to_string(id);
    result["status"] = "DIKEMBALIKAN";
    result["stok_tersedia"] = std::stoi(stock.get(0, 0));
    result["stok_rusak"] = std::stoi(stock.get(0, 1));
    transaction.commit();
    return result;
}