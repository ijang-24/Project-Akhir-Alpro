cmake_minimum_required(VERSION 3.20)
project(peminjaman_lab LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

find_package(Crow CONFIG REQUIRED)
find_package(PostgreSQL REQUIRED)

add_executable(peminjaman_lab src/main.cpp src/database.cpp src/alat.cpp src/peminjaman.cpp)
target_include_directories(peminjaman_lab PRIVATE include)
target_link_libraries(peminjaman_lab PRIVATE Crow::Crow PostgreSQL::PostgreSQL)
target_compile_definitions(peminjaman_lab PRIVATE WEB_DIR="${CMAKE_CURRENT_SOURCE_DIR}/web")
