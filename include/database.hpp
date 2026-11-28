#pragma once

#include <crow.h>
#include <libpq-fe.h>
#include <stdexcept>
#include <string>
#include <vector>

struct ApiError : std::runtime_error {
    int status;
    ApiError(int code, const std::string& message) : std::runtime_error(message), status(code) {}
};

class Result {
public:
    explicit Result(PGresult* value);
    ~Result();
    Result(const Result&) = delete;
    Result& operator=(const Result&) = delete;
    Result(Result&& other) noexcept;
    Result& operator=(Result&& other) noexcept;
    int rows() const;
    std::string get(int row, int column) const;
    bool null(int row, int column) const;
private:
    PGresult* value_;
};

class Database {
public:
    Database();
    ~Database();
    Database(const Database&) = delete;
    Database& operator=(const Database&) = delete;
    Result query(const std::string& sql, const std::vector<std::string>& params = {});
private:
    PGconn* connection_;
};

class Transaction {
public:
    explicit Transaction(Database& db);
    ~Transaction();
    void commit();
private:
    Database& db_;
    bool committed_ = false;
};

crow::json::rvalue body_json(const crow::request& request);
std::string required_text(const crow::json::rvalue& body, const char* key);
int required_positive(const crow::json::rvalue& body, const char* key);
int required_nonnegative(const crow::json::rvalue& body, const char* key);
crow::response json_response(int status, crow::json::wvalue value);
crow::response error_response(int status, const std::string& message);
