$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$env:DATABASE_URL = ((Get-Content .env | Where-Object { $_ -match '^DATABASE_URL=' }) -replace '^DATABASE_URL=', '')
if (-not $env:DATABASE_URL) { throw 'DATABASE_URL tidak ada di .env' }
if (-not $env:PORT) { $env:PORT = '18080' }
& "$PSScriptRoot\build\Release\peminjaman_lab.exe"