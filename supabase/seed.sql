-- Insert examples only when the code does not exist; never overwrite modified stock.
insert into public.alat(kode, nama, stok_tersedia) values
    ('A01', 'Tang Crimping', 8),
    ('A02', 'LAN Tester', 5),
    ('A03', 'Obeng Set', 10)
on conflict (kode) do nothing;
