#include "database.hpp"

#include <climits>
#include <cmath>
#include <cstdlib>
#include <utility>

Result::Result(PGresult* value) : value_(value) {
    if (!value_) throw ApiError(500, "Database tidak merespons.");
    auto status = PQresultStatus(value_);
    if (status != PGRES_TUPLES_OK && status != PGRES_COMMAND_OK) {
        std::string code = PQresultErrorField(value_, PG_DIAG_SQLSTATE) ? PQresultErrorField(value_, PG_DIAG_SQLSTATE) : "";
        std::string message = code == "23505" ? "Kode alat sudah digunakan." :
                              code == "23503" ? "Alat tidak dapat dihapus karena memiliki riwayat peminjaman." :
                              code == "23514" ? "Data melanggar batas yang diizinkan." :
                              "Operasi database gagal.";
        PQclear(value_);
        value_ = nullptr;
        throw ApiError(code == "23505" || code == "23503" ? 409 : code == "23514" ? 400 : 500, message);
    }
}
Result::~Result() { if (value_) PQclear(value_); }
Result::Result(Result&& other) noexcept : value_(std::exchange(other.value_, nullptr)) {}
Result& Result::operator=(Result&& other) noexcept {
    if (this != &other) {
        if (value_) PQclear(value_);
        value_ = std::exchange(other.value_, nullptr);
    }
    return *this;
}
int Result::rows() const { return PQntuples(value_); }
std::string Result::get(int row, int column) const { return PQgetvalue(value_, row, column); }
bool Result::null(int row, int column) const { return PQgetisnull(value_, row, column); }

Database::Database() : connection_(nullptr) {
    const char* url = std::getenv("DATABASE_URL");
    if (!url || !*url) throw ApiError(500, "DATABASE_URL belum diatur di server.");
    connection_ = PQconnectdb(url);
    if (!connection_ || PQstatus(connection_) != CONNECTION_OK) {
        if (connection_) PQfinish(connection_);
        connection_ = nullptr;
        throw ApiError(503, "Koneksi database gagal. Periksa DATABASE_URL dan jaringan server.");
    }
}
Database::~Database() { if (connection_) PQfinish(connection_); }
Result Database::query(const std::string& sql, const std::vector<std::string>& params) {
    std::vector<const char*> values;
    values.reserve(params.size());
    for (const auto& param : params) values.push_back(param.c_str());
    return Result(PQexecParams(connection_, sql.c_str(), static_cast<int>(values.size()), nullptr,
                               values.empty() ? nullptr : values.data(), nullptr, nullptr, 0));
}
Transaction::Transaction(Database& db) : db_(db) { db_.query("BEGIN"); }
Transaction::~Transaction() { if (!committed_) { try { db_.query("ROLLBACK"); } catch (...) {} } }
void Transaction::commit() { db_.query("COMMIT"); committed_ = true; }

crow::json::rvalue body_json(const crow::request& request) {
    auto body = crow::json::load(request.body);
    if (!body || body.t() != crow::json::type::Object) throw ApiError(400, "Body harus objek JSON yang valid.");
    return body;
}
std::string required_text(const crow::json::rvalue& body, const char* key) {
    if (!body.has(key) || body[key].t() != crow::json::type::String) throw ApiError(400, std::string(key) + " harus teks.");
    std::string value = body[key].s();
    if (value.empty() || value.find_first_not_of(" \t\r\n") == std::string::npos)
        throw ApiError(400, std::string(key) + " tidak boleh kosong.");
    return value;
}
static int integer_field(const crow::json::rvalue& body, const char* key, bool zero_allowed) {
    if (!body.has(key) || body[key].t() != crow::json::type::Number)
        throw ApiError(400, std::string(key) + " harus bilangan bulat.");
    double value = body[key].d();
    if (!std::isfinite(value) || value > INT_MAX || value < (zero_allowed ? 0 : 1) || value != std::trunc(value))
        throw ApiError(400, std::string(key) + (zero_allowed ? " harus bilangan bulat >= 0." : " harus bilangan bulat > 0."));
    return static_cast<int>(value);
}
int required_positive(const crow::json::rvalue& body, const char* key) { return integer_field(body, key, false); }
int required_nonnegative(const crow::json::rvalue& body, const char* key) { return integer_field(body, key, true); }
crow::response json_response(int status, crow::json::wvalue value) {
    crow::response response(status, value.dump());
    response.set_header("Content-Type", "application/json; charset=utf-8");
    return response;
}
crow::response error_response(int status, const std::string& message) {
    crow::json::wvalue body;
    body["error"] = message;
    return json_response(status, std::move(body));
}
