#pragma once

#include "database.hpp"

crow::json::wvalue daftar_alat(Database& db);
crow::json::wvalue tambah_alat(Database& db, const crow::json::rvalue& body);
crow::json::wvalue ubah_alat(Database& db, int id, const crow::json::rvalue& body);
void hapus_alat(Database& db, int id);
