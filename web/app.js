const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);
const Toast = Swal.mixin({
  toast: true, position: 'top-end', showConfirmButton: false,
  timer: 3000, timerProgressBar: true,
  didOpen: (toast) => {
    toast.addEventListener('mouseenter', Swal.stopTimer);
    toast.addEventListener('mouseleave', Swal.resumeTimer);
  },
});

const PAGES = {
  alat: { judul: 'Data Alat', sub: 'Kelola inventaris dan stok alat laboratorium.' },
  pinjam: { judul: 'Peminjaman', sub: 'Catat peminjaman alat oleh mahasiswa.' },
  riwayat: { judul: 'Riwayat', sub: 'Pantau transaksi dan proses pengembalian.' },
};

let alat = [];
let page = 'alat';

function showPage(name) {
  page = name;
  for (const section of $$('.page')) section.classList.toggle('hidden', section.id !== `page-${name}`);
  for (const btn of $$('.menu-btn')) {
    const active = btn.dataset.page === name;
    const sidebar = btn.closest('aside') !== null;
    btn.classList.toggle('bg-blue-600', active);
    btn.classList.toggle('text-white', active);
    btn.classList.toggle('text-slate-400', !active && sidebar);
    btn.classList.toggle('hover:bg-white/5', !active && sidebar);
    btn.classList.toggle('hover:text-white', !active && sidebar);
    btn.classList.toggle('text-slate-600', !active && !sidebar);
    btn.classList.toggle('bg-slate-100', !active && !sidebar);
  }
  const info = PAGES[name];
  if (info) {
    $('#judul-halaman').textContent = info.judul;
    $('#subjudul-halaman').textContent = info.sub;
  }
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Permintaan gagal.');
  return data;
}

const sukses = (title) => Toast.fire({ icon: 'success', title });
const gagal = (title) => Toast.fire({ icon: 'error', title });

function cell(row, text, extra = '') {
  const td = row.insertCell();
  td.className = `px-5 py-4 align-top text-sm text-slate-700 ${extra}`;
  td.textContent = text;
  return td;
}

function stackedCell(row, primary, secondary = '', primaryClass = '', secondaryClass = 'text-xs text-slate-500') {
  const td = row.insertCell();
  td.className = 'px-5 py-4 align-top text-sm text-slate-700';
  const first = document.createElement('div');
  first.className = primaryClass;
  first.textContent = primary;
  td.append(first);
  if (secondary) {
    const second = document.createElement('div');
    second.className = `mt-0.5 ${secondaryClass}`;
    second.textContent = secondary;
    td.append(second);
  }
  return td;
}

function emptyRow(table, text, colspan) {
  const row = table.insertRow();
  const td = row.insertCell();
  td.colSpan = colspan;
  td.className = 'px-5 py-14 text-center text-sm text-slate-400';
  td.textContent = text;
  return row;
}

function previewGambar(src, judul) {
  return Swal.fire({
    title: judul || 'Preview Gambar',
    imageUrl: src,
    imageAlt: judul || 'Gambar alat',
    imageWidth: 360,
    width: 440,
    showConfirmButton: false,
    showCloseButton: true,
    padding: '1rem',
  });
}

function imageCell(row, src, judul) {
  const td = row.insertCell();
  td.className = 'px-5 py-4';
  if (src) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'block rounded-xl ring-1 ring-slate-200 overflow-hidden transition hover:ring-2 hover:ring-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500';
    button.title = 'Lihat gambar';
    const img = document.createElement('img');
    img.src = src;
    img.alt = judul || '';
    img.loading = 'lazy';
    img.className = 'h-11 w-11 object-cover';
    button.append(img);
    button.addEventListener('click', () => previewGambar(src, judul));
    td.append(button);
  } else {
    const box = document.createElement('div');
    box.className = 'h-11 w-11 rounded-xl bg-slate-100 ring-1 ring-slate-200 grid place-items-center text-slate-300';
    box.innerHTML = '<svg class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="1.6" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 16l4.6-4.6a2 2 0 012.8 0L16 16m-2-2l1.6-1.6a2 2 0 012.8 0L20 14M4 5h16a1 1 0 011 1v12a1 1 0 01-1 1H4a1 1 0 01-1-1V6a1 1 0 011-1z"/></svg>';
    td.append(box);
  }
  return td;
}

function badgeCell(row, status) {
  const td = row.insertCell();
  td.className = 'px-5 py-4 align-top';
  const span = document.createElement('span');
  const dipinjam = status === 'DIPINJAM';
  span.className = `inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
    dipinjam ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-200' : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'}`;
  span.innerHTML = `<span class="h-1.5 w-1.5 rounded-full ${dipinjam ? 'bg-amber-500' : 'bg-emerald-500'}"></span>${dipinjam ? 'Dipinjam' : 'Dikembalikan'}`;
  td.append(span);
  return td;
}

function actionCell(row) {
  const td = row.insertCell();
  td.className = 'px-4 py-4 align-top text-right whitespace-nowrap';
  return td;
}

function button(label, action, tone = 'blue') {
  const tones = {
    blue: 'bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50',
    rose: 'bg-white text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50',
    emerald: 'bg-white text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50',
  };
  const el = document.createElement('button');
  el.type = 'button';
  el.className = `inline-flex items-center rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${tones[tone]}`;
  el.textContent = label;
  el.addEventListener('click', action);
  return el;
}

function inputModal({ title, html, confirmText = 'Simpan', confirmColor = '#2563eb', preConfirm, didOpen }) {
  return Swal.fire({
    title, html, focusConfirm: false, confirmButtonText: confirmText,
    confirmButtonColor: confirmColor, cancelButtonText: 'Batal', showCancelButton: true,
    reverseButtons: true, preConfirm, didOpen,
  });
}

function updateStats() {
  const jenis = alat.length;
  const tersedia = alat.reduce((sum, item) => sum + item.stok_tersedia, 0);
  const rusak = alat.reduce((sum, item) => sum + item.stok_rusak, 0);
  $('#stat-jenis').textContent = jenis;
  $('#stat-tersedia').textContent = tersedia;
  $('#stat-rusak').textContent = rusak;
}

async function refreshAlat() {
  alat = await api('/api/alat');
  updateStats();

  const table = $('#tabel-alat');
  table.replaceChildren();
  if (!alat.length) {
    emptyRow(table, 'Belum ada alat. Tambahkan melalui tombol Tambah Alat.', 6);
  }
  for (const item of alat) {
    const row = table.insertRow();
    row.className = 'hover:bg-slate-50/70 transition';
    imageCell(row, item.gambar, `${item.kode} — ${item.nama}`);
    cell(row, item.kode, 'font-semibold text-slate-900');
    cell(row, item.nama);
    cell(row, item.stok_tersedia, 'text-right tabular-nums font-medium text-emerald-600');
    cell(row, item.stok_rusak, 'text-right tabular-nums font-medium text-rose-600');
    const actions = actionCell(row);
    actions.append(button('Edit', () => modalEditAlat(item)));
    actions.append(document.createTextNode(' '));
    actions.append(button('Hapus', () => hapusAlat(item), 'rose'));
  }

  const pinjamTable = $('#tabel-pinjam');
  pinjamTable.replaceChildren();
  if (!alat.length) {
    emptyRow(pinjamTable, 'Belum ada alat. Tambahkan melalui menu Data Alat.', 5);
  }
  for (const item of alat) {
    const row = pinjamTable.insertRow();
    row.className = 'hover:bg-slate-50/70 transition';
    imageCell(row, item.gambar, `${item.kode} — ${item.nama}`);
    cell(row, item.kode, 'font-semibold text-slate-900');
    cell(row, item.nama);
    cell(row, item.stok_tersedia, 'text-right tabular-nums font-medium text-emerald-600');
    cell(row, item.stok_rusak, 'text-right tabular-nums font-medium text-rose-600');
  }
}

function imageFieldHTML(current) {
  return `
    <div class="space-y-2 text-left">
      <label class="block text-sm font-medium text-slate-700">Gambar alat (opsional)
        <input id="sw-file" type="file" accept="image/*" class="mt-1 block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-slate-700"></label>
      <img id="sw-preview" alt="" class="h-24 w-24 rounded-xl object-cover ring-1 ring-slate-200 ${current ? '' : 'hidden'}" ${current ? `src="${current}"` : ''}>
      <label class="flex items-center gap-2 text-xs text-slate-600 ${current ? '' : 'hidden'}">
        <input id="sw-hapus-gambar" type="checkbox" class="rounded border-slate-300"> Hapus gambar
      </label>
      <p id="sw-gambar-info" class="text-xs text-slate-500"></p>
    </div>`;
}

function resizeImage(file, max = 400) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gambar tidak dapat dibaca.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Berkas bukan gambar yang valid.'));
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function wireImageInput() {
  const file = $('#sw-file');
  const preview = $('#sw-preview');
  const info = $('#sw-gambar-info');
  const hapus = $('#sw-hapus-gambar');
  preview.classList.add('cursor-zoom-in');
  preview.addEventListener('click', () => {
    if (!preview.src || preview.classList.contains('hidden')) return;
    previewGambar(preview.src, preview.alt || 'Preview Gambar');
  });
  file.addEventListener('change', async () => {
    const picked = file.files[0];
    if (!picked) return;
    try {
      const data = await resizeImage(picked);
      preview.src = data;
      preview.classList.remove('hidden');
      if (hapus) { hapus.checked = false; hapus.parentElement.classList.remove('hidden'); }
      info.textContent = `Gambar siap diunggah (${Math.round(data.length / 1024)} KB).`;
    } catch (error) {
      info.textContent = '';
      file.value = '';
      gagal(error.message);
    }
  });
}

function pickedImage() {
  const preview = $('#sw-preview');
  const hapus = $('#sw-hapus-gambar');
  if (hapus && hapus.checked) return '';
  if (preview.classList.contains('hidden')) return undefined;
  return preview.getAttribute('src') || '';
}

function modalTambahAlat() {
  inputModal({
    title: 'Tambah Alat',
    html: `
      <div class="space-y-3 text-left">
        <label class="block text-sm font-medium text-slate-700">Kode alat
          <input id="sw-kode" class="swal2-input !mt-1 !w-full !mx-0" placeholder="A04"></label>
        <label class="block text-sm font-medium text-slate-700">Nama alat
          <input id="sw-nama" class="swal2-input !mt-1 !w-full !mx-0" placeholder="Nama alat"></label>
        <label class="block text-sm font-medium text-slate-700">Stok awal
          <input id="sw-stok" type="number" min="0" step="1" value="0" class="swal2-input !mt-1 !w-full !mx-0"></label>
        ${imageFieldHTML(null)}
      </div>`,
    didOpen: wireImageInput,
    preConfirm: () => {
      const kode = $('#sw-kode').value.trim();
      const nama = $('#sw-nama').value.trim();
      const stok = Number($('#sw-stok').value);
      if (!kode) { Swal.showValidationMessage('Kode alat wajib diisi.'); return false; }
      if (!nama) { Swal.showValidationMessage('Nama alat wajib diisi.'); return false; }
      if (!Number.isInteger(stok) || stok < 0) { Swal.showValidationMessage('Stok awal harus bilangan bulat >= 0.'); return false; }
      const body = { kode, nama, stok_awal: stok };
      const gambar = pickedImage();
      if (gambar) body.gambar = gambar;
      return body;
    },
  }).then(async (result) => {
    if (!result.isConfirmed) return;
    try {
      await api('/api/alat', { method: 'POST', body: JSON.stringify(result.value) });
      sukses('Alat berhasil ditambahkan.');
      await refreshAlat();
    } catch (error) { gagal(error.message); }
  });
}

function modalEditAlat(item) {
  inputModal({
    title: 'Edit Alat',
    html: `
      <div class="space-y-3 text-left">
        <label class="block text-sm font-medium text-slate-700">Kode alat
          <input id="sw-kode" class="swal2-input !mt-1 !w-full !mx-0" value="${item.kode}"></label>
        <label class="block text-sm font-medium text-slate-700">Nama alat
          <input id="sw-nama" class="swal2-input !mt-1 !w-full !mx-0" value="${item.nama}"></label>
        ${imageFieldHTML(item.gambar)}
        <p class="text-xs text-slate-500">Stok tidak dapat diubah di sini.</p>
      </div>`,
    didOpen: wireImageInput,
    preConfirm: () => {
      const kode = $('#sw-kode').value.trim();
      const nama = $('#sw-nama').value.trim();
      if (!kode) { Swal.showValidationMessage('Kode alat wajib diisi.'); return false; }
      if (!nama) { Swal.showValidationMessage('Nama alat wajib diisi.'); return false; }
      const body = { kode, nama };
      const gambar = pickedImage();
      if (gambar !== undefined) body.gambar = gambar;
      return body;
    },
  }).then(async (result) => {
    if (!result.isConfirmed) return;
    try {
      await api(`/api/alat/${item.id}`, { method: 'PATCH', body: JSON.stringify(result.value) });
      sukses('Alat berhasil diperbarui.');
      await refreshAlat();
    } catch (error) { gagal(error.message); }
  });
}

async function hapusAlat(item) {
  const confirm = await Swal.fire({
    title: 'Hapus alat?', html: `<b>${item.kode}</b> — ${item.nama}`,
    icon: 'warning', showCancelButton: true, confirmButtonText: 'Hapus',
    cancelButtonText: 'Batal', confirmButtonColor: '#e11d48', reverseButtons: true,
  });
  if (!confirm.isConfirmed) return;
  try {
    await api(`/api/alat/${item.id}`, { method: 'DELETE' });
    sukses('Alat berhasil dihapus.');
    await refreshAlat();
  } catch (error) { gagal(error.message); }
}

function modalPinjam() {
  if (!alat.length) return gagal('Belum ada alat untuk dipinjam.');
  const options = alat.map((item) =>
    `<option value="${item.id}">${item.kode} — ${item.nama} (tersedia ${item.stok_tersedia})</option>`).join('');
  inputModal({
    title: 'Pinjam Alat',
    html: `
      <div class="space-y-3 text-left">
        <label class="block text-sm font-medium text-slate-700">Alat
          <select id="sw-alat" class="swal2-select !mt-1 !w-full !mx-0">${options}</select></label>
        <label class="block text-sm font-medium text-slate-700">Nama peminjam
          <input id="sw-nama-peminjam" class="swal2-input !mt-1 !w-full !mx-0" placeholder="Nama lengkap"></label>
        <label class="block text-sm font-medium text-slate-700">Kelas
          <input id="sw-kelas" class="swal2-input !mt-1 !w-full !mx-0" placeholder="2A Teknik Informatika"></label>
        <label class="block text-sm font-medium text-slate-700">Jam pinjam
          <input id="sw-jam-pinjam" class="swal2-input !mt-1 !w-full !mx-0" placeholder="08:00-10:00"></label>
        <label class="block text-sm font-medium text-slate-700">Jumlah
          <input id="sw-jumlah" type="number" min="1" step="1" value="1" class="swal2-input !mt-1 !w-full !mx-0"></label>
      </div>`,
    confirmText: 'Pinjam',
    preConfirm: () => {
      const nama = $('#sw-nama-peminjam').value.trim();
      const kelas = $('#sw-kelas').value.trim();
      const jam = $('#sw-jam-pinjam').value.trim();
      const jumlah = Number($('#sw-jumlah').value);
      if (!nama) { Swal.showValidationMessage('Nama peminjam wajib diisi.'); return false; }
      if (!kelas) { Swal.showValidationMessage('Kelas wajib diisi.'); return false; }
      if (!jam) { Swal.showValidationMessage('Jam pinjam wajib diisi (contoh 08:00-10:00).'); return false; }
      if (!Number.isInteger(jumlah) || jumlah < 1) { Swal.showValidationMessage('Jumlah harus bilangan bulat > 0.'); return false; }
      return { alat_id: Number($('#sw-alat').value), nama_peminjam: nama, kelas, jam_pinjam: jam, jumlah };
    },
  }).then(async (result) => {
    if (!result.isConfirmed) return;
    try {
      const loan = await api('/api/peminjaman', { method: 'POST', body: JSON.stringify(result.value) });
      sukses(`${loan.nomor_transaksi} dipinjam. Stok tersedia: ${loan.stok_tersedia}.`);
      await refreshAll();
    } catch (error) { gagal(error.message); }
  });
}

function modalKembali(transaksi = null) {
  const nomor = typeof transaksi === 'string' ? transaksi : (transaksi?.nomor_transaksi || '');
  const info = transaksi && typeof transaksi === 'object'
    ? `<div class="rounded-xl bg-slate-100 p-3 text-left text-xs text-slate-600 space-y-1">
         <p><span class="font-semibold text-slate-800">Peminjam:</span> ${transaksi.nama_peminjam || transaksi.nim || '—'}</p>
         <p><span class="font-semibold text-slate-800">Kelas:</span> ${transaksi.kelas || '—'}</p>
         <p><span class="font-semibold text-slate-800">Jam pinjam:</span> ${transaksi.jam_pinjam || '—'}</p>
         <p><span class="font-semibold text-slate-800">Alat:</span> ${transaksi.nama_alat || '—'} (${transaksi.jumlah || 0} unit)</p>
       </div>`
    : '';
  const jamSekarang = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  inputModal({
    title: 'Proses Pengembalian',
    html: `
      <div class="space-y-3 text-left">
        ${info}
        <label class="block text-sm font-medium text-slate-700">Nomor transaksi
          <input id="sw-nomor" class="swal2-input !mt-1 !w-full !mx-0" placeholder="P-1" value="${nomor}"></label>
        <label class="block text-sm font-medium text-slate-700">Jam kembali
          <input id="sw-jam-kembali" class="swal2-input !mt-1 !w-full !mx-0" value="${jamSekarang}"></label>
        <label class="block text-sm font-medium text-slate-700">Jumlah rusak
          <input id="sw-rusak" type="number" min="0" step="1" value="0" class="swal2-input !mt-1 !w-full !mx-0"></label>
        <p class="text-xs text-slate-500">Periksa seluruh unit sebelum mencatat jumlah rusak.</p>
      </div>`,
    confirmText: 'Kembalikan',
    confirmColor: '#059669',
    preConfirm: () => {
      const nomor = $('#sw-nomor').value.trim();
      const jam = $('#sw-jam-kembali').value.trim();
      const rusak = Number($('#sw-rusak').value);
      if (!/^[Pp]?-?\d+$/.test(nomor)) { Swal.showValidationMessage('Nomor transaksi harus seperti P-1 atau 1.'); return false; }
      if (!jam) { Swal.showValidationMessage('Jam kembali wajib diisi.'); return false; }
      if (!Number.isInteger(rusak) || rusak < 0) { Swal.showValidationMessage('Jumlah rusak harus bilangan bulat >= 0.'); return false; }
      return { id: Number(nomor.replace(/^[Pp]-?/, '')), jam_kembali: jam, jumlah_rusak: rusak };
    },
  }).then(async (result) => {
    if (!result.isConfirmed) return;
    try {
      const { id, jam_kembali, jumlah_rusak } = result.value;
      const back = await api(`/api/peminjaman/${id}/pengembalian`, {
        method: 'POST', body: JSON.stringify({ jam_kembali, jumlah_rusak }),
      });
      sukses(`${back.nomor_transaksi} dikembalikan. Tersedia: ${back.stok_tersedia}; rusak: ${back.stok_rusak}.`);
      await Promise.all([refreshAlat(), refreshRiwayat()]);
    } catch (error) { gagal(error.message); }
  });
}

function tanggal(value) {
  return value ? new Date(value).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
}

async function refreshRiwayat() {
  const status = $('#filter-status').value;
  const daftar = await api(`/api/peminjaman?status=${encodeURIComponent(status)}`);
  const table = $('#tabel-riwayat');
  table.replaceChildren();
  if (!daftar.length) {
    emptyRow(table, 'Belum ada transaksi untuk filter ini.', 9);
  }
  for (const item of daftar) {
    const row = table.insertRow();
    row.className = 'hover:bg-slate-50/70 transition';
    cell(row, item.nomor_transaksi, 'font-semibold text-slate-900 tabular-nums whitespace-nowrap');
    stackedCell(row, item.nama_peminjam || item.nim || '—', item.kelas ? `Kelas ${item.kelas}` : '', 'font-medium text-slate-800');
    cell(row, item.nama_alat);
    stackedCell(row, item.jam_pinjam || '—', item.jam_kembali ? `→ ${item.jam_kembali}` : '');
    cell(row, item.jumlah, 'text-right tabular-nums');
    stackedCell(row, tanggal(item.waktu_pinjam), item.waktu_kembali ? `Kembali ${tanggal(item.waktu_kembali)}` : 'Belum kembali');
    badgeCell(row, item.status);
    cell(row, item.jumlah_rusak, 'text-right tabular-nums font-medium text-rose-600');
    const actions = actionCell(row);
    if (item.status === 'DIPINJAM') actions.append(button('Kembalikan', () => modalKembali(item), 'emerald'));
  }
}

async function refreshAll() {
  await Promise.all([refreshAlat(), refreshRiwayat()]);
}

$('#tambah-alat').addEventListener('click', modalTambahAlat);
$('#tambah-pinjam').addEventListener('click', modalPinjam);
$('#tambah-kembali').addEventListener('click', () => modalKembali());
$('#filter-status').addEventListener('change', () => refreshRiwayat().catch((e) => gagal(e.message)));
for (const btn of $$('.menu-btn')) btn.addEventListener('click', () => showPage(btn.dataset.page));
const halamanAwal = new URLSearchParams(location.search).get('page');
showPage(PAGES[halamanAwal] ? halamanAwal : 'alat');
refreshAll().catch((e) => gagal(e.message));