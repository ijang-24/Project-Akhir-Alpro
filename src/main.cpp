#include "alat.hpp"
#include "peminjaman.hpp"

#include <cstdlib>
#include <fstream>
#include <functional>
#include <iterator>

static crow::response serve_file(const char* filename, const char* type) {
    std::ifstream file(std::string(WEB_DIR) + "/" + filename, std::ios::binary);
    if (!file) return error_response(500, "File halaman tidak ditemukan.");
    crow::response response(200, std::string(std::istreambuf_iterator<char>(file), std::istreambuf_iterator<char>()));
    response.set_header("Content-Type", type);
    return response;
}

template <typename F>
static crow::response api(F action) {
    try {
        Database db; // One connection per request; never share a PGconn across Crow threads.
        return action(db);
    } catch (const ApiError& error) {
        return error_response(error.status, error.what());
    } catch (const std::exception&) {
        return error_response(500, "Kesalahan internal server.");
    }
}

int main() {
    crow::SimpleApp app;
    CROW_ROUTE(app, "/")([] { return serve_file("index.html", "text/html; charset=utf-8"); });
    CROW_ROUTE(app, "/app.js")([] { return serve_file("app.js", "text/javascript; charset=utf-8"); });
    CROW_ROUTE(app, "/logo-pnj.png")([] { return serve_file("logo-pnj.png", "image/png"); });

    CROW_ROUTE(app, "/api/alat").methods(crow::HTTPMethod::Get)([] {
        return api([](Database& db) { return json_response(200, daftar_alat(db)); });
    });
    CROW_ROUTE(app, "/api/alat").methods(crow::HTTPMethod::Post)([](const crow::request& request) {
        return api([&](Database& db) { return json_response(201, tambah_alat(db, body_json(request))); });
    });
    CROW_ROUTE(app, "/api/alat/<int>").methods(crow::HTTPMethod::Patch)([](const crow::request& request, int id) {
        return api([&](Database& db) { return json_response(200, ubah_alat(db, id, body_json(request))); });
    });
    CROW_ROUTE(app, "/api/alat/<int>").methods(crow::HTTPMethod::Delete)([](int id) {
        return api([&](Database& db) {
            hapus_alat(db, id);
            crow::json::wvalue response;
            response["message"] = "Alat berhasil dihapus.";
            return json_response(200, std::move(response));
        });
    });
    CROW_ROUTE(app, "/api/peminjaman").methods(crow::HTTPMethod::Get)([](const crow::request& request) {
        return api([&](Database& db) {
            const char* status = request.url_params.get("status");
            return json_response(200, daftar_peminjaman(db, status ? status : "SEMUA"));
        });
    });
    CROW_ROUTE(app, "/api/peminjaman").methods(crow::HTTPMethod::Post)([](const crow::request& request) {
        return api([&](Database& db) { return json_response(201, pinjam(db, body_json(request))); });
    });
    CROW_ROUTE(app, "/api/peminjaman/<int>/pengembalian").methods(crow::HTTPMethod::Post)([](const crow::request& request, int id) {
        return api([&](Database& db) { return json_response(200, kembalikan(db, id, body_json(request))); });
    });

    int port = 18080;
    if (const char* configured = std::getenv("PORT")) {
        try { port = std::stoi(configured); } catch (...) { return 1; }
        if (port < 1 || port > 65535) return 1;
    }
    app.bindaddr("127.0.0.1").port(static_cast<unsigned short>(port)).multithreaded().run();
}
