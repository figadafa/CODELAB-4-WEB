import { API_BASE_URL } from './config.js';

export class ApiError extends Error {
  constructor(status, data, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

// Satu-satunya fungsi untuk semua request ke backend.
// Token, base URL, Accept header, dan pengecekan response.ok ditulis di sini saja.
export async function apiFetch(endpoint, options = {}) {
  const headers = { Accept: 'application/json', ...options.headers };

  const token = localStorage.getItem('token');
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const init = { ...options, headers };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(options.body);
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, init);
  } catch {
    // Biasanya server belum jalan atau CORS belum diatur.
    throw new ApiError(0, null, 'Tidak bisa terhubung ke server. Cek php artisan serve dan config/cors.php.');
  }

  const data = await response.json().catch(() => null);

  if (response.status === 401) {
    // Token tidak valid atau kedaluwarsa: hapus supaya UI kembali ke kondisi belum login.
    localStorage.removeItem('token');
    localStorage.removeItem('userRole');
  }

  if (!response.ok) {
    throw new ApiError(response.status, data, data?.message ?? `Permintaan gagal (${response.status})`);
  }

  return data;
}
