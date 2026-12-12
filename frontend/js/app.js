import { API_BASE_URL } from './config.js';
import { apiFetch, ApiError } from './api.js';

const $ = (id) => document.getElementById(id);
const state = { page: 1, lastPage: 1, editingId: null };

// Class sesuai desain Stitch
const BTN_BASE = 'inline-flex items-center justify-center min-h-[44px] px-gutter-lg py-gutter-sm border-[3px] border-border rounded shadow-[4px_4px_0_#000000] transition-transform duration-press ease-press active:translate-x-1 active:translate-y-1 active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border';
const BTN_SECONDARY = `${BTN_BASE} bg-surface-card text-on-surface-card`;
const BTN_DESTRUCTIVE = `${BTN_BASE} bg-error text-on-error`;
const CARD_BOOK = 'bg-secondary text-on-secondary border-[3px] border-border rounded shadow-[4px_4px_0_#000000] p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md';
const BADGE_OK = 'inline-flex items-center px-gutter-sm py-gutter-xs bg-success text-on-success border-[3px] border-border rounded-sm';
const BADGE_NO = 'inline-flex items-center px-gutter-sm py-gutter-xs bg-error text-on-error border-[3px] border-border rounded-sm';

// Tampilkan atau sembunyikan pesan. Teks kosong otomatis menyembunyikan elemen.
function setText(el, text) {
  el.textContent = text ?? '';
  el.hidden = !text;
}

// Ubah teks tombol (di dalam <span>) dan nonaktifkan saat request berjalan
function setBusy(button, busy, busyLabel, idleLabel) {
  button.disabled = busy;
  const label = button.querySelector('span') ?? button;
  label.textContent = busy ? busyLabel : idleLabel;
}

function makeButton(label, disabled, onClick, className = BTN_SECONDARY) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = disabled ? `${className} opacity-50 cursor-not-allowed` : className;
  btn.disabled = disabled;

  const span = document.createElement('span');
  span.className = 'font-label text-label-lg uppercase';
  span.textContent = label;
  btn.appendChild(span);

  btn.addEventListener('click', onClick);
  return btn;
}

// ---------- Auth ----------

function isLoggedIn() {
  return Boolean(localStorage.getItem('token'));
}

function isAdmin() {
  return isLoggedIn() && localStorage.getItem('userRole') === 'admin';
}

function updateAuthUI() {
  const loggedIn = isLoggedIn();
  const role = localStorage.getItem('userRole');

  // Kalau user tidak lagi admin saat sedang edit, batalkan mode edit
  if (!isAdmin() && state.editingId !== null) {
    cancelEdit();
  }

  $('auth-status').textContent = loggedIn
    ? `Login sebagai ${role ?? 'user'}${isAdmin() ? '' : ' (hanya bisa melihat katalog)'}`
    : 'Belum login. Login sebagai admin untuk menambah atau menghapus buku.';
  $('login-form').hidden = loggedIn;
  $('logout-btn').hidden = !loggedIn;
  $('add-section').hidden = !isAdmin();
}

async function handleLogin(event) {
  event.preventDefault();
  const form = event.target;
  const button = $('login-btn');
  const message = $('login-message');
  setText(message, '');
  setBusy(button, true, 'Memproses...', 'Login');

  try {
    // Login memakai fetch manual karena belum ada token yang bisa dilampirkan.
    const response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: form.elements.email.value,
        password: form.elements.password.value,
      }),
    });
    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      setText(message, result.message ?? 'Login gagal. Periksa email dan password.');
      return;
    }

    // Respons login hanya berisi token, jadi role diambil dari /auth/me.
    localStorage.setItem('token', result.token);
    const me = await apiFetch('/auth/me');
    localStorage.setItem('userRole', me.role ?? 'user');

    form.reset();
    updateAuthUI();
    loadBooks(state.page);
  } catch (err) {
    localStorage.removeItem('token');
    localStorage.removeItem('userRole');
    setText(
      message,
      err instanceof ApiError
        ? err.message
        : 'Tidak bisa terhubung ke server. Cek php artisan serve dan config/cors.php.'
    );
  } finally {
    setBusy(button, false, 'Memproses...', 'Login');
  }
}

async function handleLogout() {
  const button = $('logout-btn');
  button.disabled = true;
  try {
    await apiFetch('/auth/logout', { method: 'POST' });
  } catch {
    // Token tetap dihapus walaupun request logout gagal.
  } finally {
    localStorage.removeItem('token');
    localStorage.removeItem('userRole');
    button.disabled = false;
    updateAuthUI();
    loadBooks(state.page);
  }
}

// ---------- Katalog (GET) ----------

function showBooksError(message) {
  setText($('books-error'), message);
}

async function loadBooks(page = 1) {
  state.page = page;
  $('books-loading').hidden = false;
  showBooksError('');
  $('book-list').innerHTML = '';
  $('pagination').innerHTML = '';

  try {
    const body = await apiFetch(`/books?page=${page}`);
    const books = body.data ?? body;
    renderBooks(books);
    renderPagination(body.meta);
  } catch (err) {
    showBooksError(`Gagal memuat katalog: ${err.message}`);
  } finally {
    $('books-loading').hidden = true;
  }
}

function renderBooks(books) {
  const list = $('book-list');

  if (books.length === 0) {
    const box = document.createElement('div');
    box.className = 'bg-surface border-[3px] border-border rounded p-gutter-xl text-center';
    const p = document.createElement('p');
    p.className = 'font-body text-body-md text-on-surface-card';
    p.textContent = 'Belum ada buku.';
    box.appendChild(p);
    list.appendChild(box);
    return;
  }

  for (const book of books) {
    const article = document.createElement('article');
    article.className = CARD_BOOK;

    // textContent, bukan innerHTML, supaya judul dari database tidak dijalankan sebagai HTML (aman dari XSS).
    const info = document.createElement('div');
    info.className = 'flex flex-col gap-gutter-xs';

    const title = document.createElement('h3');
    title.className = 'font-title text-title-md text-on-secondary';
    title.textContent = book.title ?? '-';

    const author = document.createElement('p');
    author.className = 'font-body text-body-sm text-on-surface-muted';
    author.textContent = book.author ?? '-';

    info.append(title, author);

    const actions = document.createElement('div');
    actions.className = 'flex items-center justify-between sm:justify-end gap-gutter-md shrink-0';

    const badge = document.createElement('span');
    badge.setAttribute('role', 'status');
    badge.className = book.is_available ? BADGE_OK : BADGE_NO;
    const badgeText = document.createElement('span');
    badgeText.className = 'font-label text-label-sm uppercase';
    badgeText.textContent = book.is_available ? 'Tersedia' : 'Dipinjam';
    badge.appendChild(badgeText);
    actions.appendChild(badge);

    if (isAdmin()) {
      actions.appendChild(makeButton('Edit', false, () => startEdit(book), BTN_SECONDARY));
      actions.appendChild(makeButton('Hapus', false, () => handleDeleteBook(book.id, book.title), BTN_DESTRUCTIVE));
    }

    article.append(info, actions);
    list.appendChild(article);
  }
}

function renderPagination(meta) {
  const nav = $('pagination');
  nav.innerHTML = '';
  if (!meta) return;

  state.lastPage = meta.last_page;

  nav.appendChild(
    makeButton('← Sebelumnya', meta.current_page <= 1, () => loadBooks(meta.current_page - 1))
  );

  const label = document.createElement('span');
  label.className = 'font-body text-body-sm text-on-surface-card text-center tabular-nums';
  label.textContent = `Halaman ${meta.current_page} dari ${meta.last_page}`;
  nav.appendChild(label);

  nav.appendChild(
    makeButton('Berikutnya →', meta.current_page >= meta.last_page, () => loadBooks(meta.current_page + 1))
  );
}

// ---------- Form tambah dan edit buku (POST / PATCH) ----------

const addButtonIdle = () => (state.editingId !== null ? 'Simpan Perubahan' : 'Simpan Buku');

function clearFormMessages() {
  document.querySelectorAll('[data-error-for]').forEach((p) => setText(p, ''));
  setText($('form-general-error'), '');
  setText($('form-success'), '');
}

// Tampilkan error 422 di bawah field yang sesuai. Error tanpa field tampil di pesan umum.
function showValidationErrors(errors) {
  const unmatched = [];

  for (const [field, messages] of Object.entries(errors)) {
    const target = document.querySelector(`[data-error-for="${field}"]`);
    if (target) {
      setText(target, messages[0]);
    } else {
      unmatched.push(...messages);
    }
  }

  if (unmatched.length > 0) {
    setText($('form-general-error'), unmatched.join(' '));
  }
}

// Mengisi form dengan data buku yang dipilih, lalu mengubah form menjadi mode edit
function startEdit(book) {
  state.editingId = book.id;
  const form = $('add-form');
  form.elements.title.value = book.title ?? '';
  form.elements.author.value = book.author ?? '';

  clearFormMessages();
  $('form-heading').textContent = 'EDIT BUKU (ADMIN)';
  setBusy($('add-btn'), false, 'Menyimpan...', addButtonIdle());
  $('cancel-edit-btn').hidden = false;

  $('add-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
  form.elements.title.focus();
}

// Kembali ke mode tambah buku
function cancelEdit() {
  state.editingId = null;
  $('add-form').reset();
  clearFormMessages();
  $('form-heading').textContent = 'TAMBAH BUKU (ADMIN)';
  setBusy($('add-btn'), false, 'Menyimpan...', addButtonIdle());
  $('cancel-edit-btn').hidden = true;
}

async function handleSubmitBook(event) {
  event.preventDefault();
  const form = event.target;
  const button = $('add-btn');
  const editing = state.editingId !== null;
  clearFormMessages();

  const payload = {
    title: form.elements.title.value.trim(),
    author: form.elements.author.value.trim(),
  };

  // Pada PATCH, field kosong tetap lolos validasi backend dan tersimpan sebagai string kosong.
  // Karena itu dicek dulu di frontend.
  if (editing) {
    if (!payload.title) {
      setText($('judul-error'), 'Judul buku wajib diisi');
      return;
    }
    if (!payload.author) {
      setText($('penulis-error'), 'Nama penulis wajib diisi');
      return;
    }
  }

  setBusy(button, true, 'Menyimpan...', addButtonIdle());

  try {
    if (editing) {
      await apiFetch(`/books/${state.editingId}`, { method: 'PATCH', body: payload });
      cancelEdit();
      setText($('form-success'), 'Buku berhasil diperbarui.');
      await loadBooks(state.page);
    } else {
      await apiFetch('/books', { method: 'POST', body: payload });
      form.reset();
      setText($('form-success'), 'Buku berhasil ditambahkan.');
      await loadBooks(state.lastPage);
    }
  } catch (err) {
    if (err.status === 422) {
      showValidationErrors(err.data?.errors ?? {});
    } else if (err.status === 404 && editing) {
      cancelEdit();
      setText($('form-general-error'), 'Buku sudah tidak ada. Daftar dimuat ulang.');
      await loadBooks(state.page);
    } else if (err.status === 401 || err.status === 403) {
      setText($('form-general-error'), 'Anda belum login sebagai admin, atau token sudah kedaluwarsa. Silakan login ulang.');
      updateAuthUI();
    } else {
      setText($('form-general-error'), err.message);
    }
  } finally {
    setBusy(button, false, 'Menyimpan...', addButtonIdle());
  }
}

// ---------- Hapus buku (DELETE) ----------

async function handleDeleteBook(id, title) {
  if (!confirm(`Hapus buku "${title ?? id}"? Tindakan ini tidak bisa dibatalkan.`)) {
    return; // dibatalkan: tidak ada request yang dikirim
  }

  // Jika buku yang sedang diedit dihapus, keluar dari mode edit
  if (state.editingId === id) {
    cancelEdit();
  }

  try {
    await apiFetch(`/books/${id}`, { method: 'DELETE' });
    await loadBooks(state.page);
  } catch (err) {
    if (err.status === 404) {
      await loadBooks(state.page);
      showBooksError('Buku sudah tidak ada. Daftar dimuat ulang.');
    } else if (err.status === 401 || err.status === 403) {
      showBooksError('Anda belum login sebagai admin, atau token sudah kedaluwarsa.');
      updateAuthUI();
    } else {
      showBooksError(`Gagal menghapus buku: ${err.message}`);
    }
  }
}

// ---------- Init ----------

document.addEventListener('DOMContentLoaded', () => {
  $('login-form').addEventListener('submit', handleLogin);
  $('logout-btn').addEventListener('click', handleLogout);
  $('add-form').addEventListener('submit', handleSubmitBook);
  $('cancel-edit-btn').addEventListener('click', cancelEdit);

  updateAuthUI();
  loadBooks(1);
});
