#pragma once

#include "database.hpp"

crow::json::wvalue daftar_peminjaman(Database& db, const std::string& status);
crow::json::wvalue pinjam(Database& db, const crow::json::rvalue& body);
crow::json::wvalue kembalikan(Database& db, int id, const crow::json::rvalue& body);
