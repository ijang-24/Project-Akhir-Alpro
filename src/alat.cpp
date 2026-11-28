#include "alat.hpp"

static crow::json::wvalue alat_json(const Result& result, int row) {
    crow::json::wvalue item;
    item["id"] = std::stoll(result.get(row, 0));
    item["kode"] = result.get(row, 1);
    item["nama"] = result.get(row, 2);
    item["stok_tersedia"] = std::stoi(result.get(row, 3));
    item["stok_rusak"] = std::stoi(result.get(row, 4));
    if (result.null(row, 5)) item["gambar"] = nullptr;
    else item["gambar"] = result.get(row, 5);
    return item;
}

static std::string optional_image(const crow::json::rvalue& body) {
    if (!body.has("gambar") || body["gambar"].t() == crow::json::type::Null) return {};
    if (body["gambar"].t() != crow::json::type::String) throw ApiError(400, "gambar harus teks data URL.");
    std::string value = body["gambar"].s();
    if (value.size() > 400000) throw ApiError(400, "Ukuran gambar terlalu besar.");
    if (!value.empty() && value.rfind("data:image/", 0) != 0) throw ApiError(400, "gambar harus berupa data URL.");
    return value;
}

crow::json::wvalue daftar_alat(Database& db) {
    auto result = db.query("SELECT id, kode, nama, stok_tersedia, stok_rusak, gambar FROM public.alat ORDER BY kode");
    crow::json::wvalue::list items;
    for (int row = 0; row < result.rows(); ++row) items.push_back(alat_json(result, row));
    return crow::json::wvalue(std::move(items));
}

crow::json::wvalue tambah_alat(Database& db, const crow::json::rvalue& body) {
    auto kode = required_text(body, "kode");
    auto nama = required_text(body, "nama");
    int stok = required_nonnegative(body, "stok_awal");
    auto result = db.query("INSERT INTO public.alat(kode, nama, stok_tersedia, gambar) VALUES ($1, $2, $3, $4) "
                           "RETURNING id, kode, nama, stok_tersedia, stok_rusak, gambar",
                           {kode, nama, std::to_string(stok), optional_image(body)});
    return alat_json(result, 0);
}

crow::json::wvalue ubah_alat(Database& db, int id, const crow::json::rvalue& body) {
    if (id <= 0) throw ApiError(400, "ID alat tidak valid.");
    auto kode = required_text(body, "kode");
    auto nama = required_text(body, "nama");
    // Omitted "gambar" keeps the existing image; null or empty clears it.
    bool keep_image = !body.has("gambar");
    auto result = keep_image
        ? db.query("UPDATE public.alat SET kode = $1, nama = $2 WHERE id = $3 "
                   "RETURNING id, kode, nama, stok_tersedia, stok_rusak, gambar",
                   {kode, nama, std::to_string(id)})
        : db.query("UPDATE public.alat SET kode = $1, nama = $2, gambar = NULLIF($4, '') WHERE id = $3 "
                   "RETURNING id, kode, nama, stok_tersedia, stok_rusak, gambar",
                   {kode, nama, std::to_string(id), optional_image(body)});
    if (!result.rows()) throw ApiError(404, "Alat tidak ditemukan.");
    return alat_json(result, 0);
}

void hapus_alat(Database& db, int id) {
    if (id <= 0) throw ApiError(400, "ID alat tidak valid.");
    // FK RESTRICT also prevents concurrent inserts from racing this deletion.
    auto result = db.query("DELETE FROM public.alat WHERE id = $1 "
                           "AND NOT EXISTS (SELECT 1 FROM public.peminjaman WHERE alat_id = $1) RETURNING id", {std::to_string(id)});
    if (result.rows()) return;
    auto existing = db.query("SELECT EXISTS (SELECT 1 FROM public.alat WHERE id = $1)", {std::to_string(id)});
    throw ApiError(existing.get(0, 0) == "t" ? 409 : 404,
                   existing.get(0, 0) == "t" ? "Alat tidak dapat dihapus karena memiliki riwayat peminjaman." : "Alat tidak ditemukan.");
}