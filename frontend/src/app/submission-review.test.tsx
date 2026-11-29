import { screen, waitFor, within } from '@testing-library/react';
import { AxiosError, type AxiosAdapter } from 'axios';
import { describe, expect, it } from 'vitest';
import { TEST_ONLY_CREDENTIALS } from '@mumtaz/contracts/fixtures';
import { createFakeAdapter } from '../test/fake-api/fake-adapter';
import { createFakeBackend } from '../test/fake-api/fake-backend';
import { apiClient } from '../lib/api-client';
import { chooseFilter, choosePeriod, loginStaff, openAt, renderApp, useFakeBackend } from '../test/render';

const tutorPassword = TEST_ONLY_CREDENTIALS.tutorPassword;
const rowsOf = () => within(screen.getByRole('table')).getAllByRole('row').slice(1);

async function openHistory(username: string, period: string) {
  renderApp('/login/tutor');
  const user = await loginStaff(username, tutorPassword);
  await user.click(await screen.findByRole('link', { name: 'Riwayat Mengajar' }));
  await screen.findByRole('heading', { name: 'Riwayat Mengajar', level: 1 });
  await choosePeriod(period);
  return user;
}

describe('Tutor: revisi sesi Perlu revisi → menunggu validasi ulang', () => {
  it('melihat pesan Admin, merevisi jam & mapel, lalu sesi divalidasi ulang', async () => {
    useFakeBackend();
    // Noreen punya sesi Citra 5 Oktober 2026 berstatus "Perlu revisi" (fixture s03).
    const user = await openHistory('noreen', '2026-10');

    await user.click(await screen.findByRole('button', { name: 'Revisi sesi Citra 5 Oktober 2026' }));
    const dialog = await screen.findByRole('dialog', { name: 'Detail sesi' });
    expect(within(dialog).getByText(/Durasi tidak sesuai jadwal; mohon periksa kembali\./)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Revisi sesi' }));
    const form = await screen.findByRole('dialog', { name: 'Revisi sesi' });
    // Form terisi dari data sesi; nama tutor dari akun login (wajib, tidak bisa diubah).
    expect(within(form).getByLabelText(/^Nama tutor \(wajib\)/)).toHaveValue('Noreen');
    expect(within(form).getByRole('checkbox', { name: 'IPA' })).toBeChecked();
    // Sesi lama belum punya jam → Tutor mengisi jam mulai & selesai; durasi dihitung otomatis.
    await user.type(within(form).getByLabelText(/^Jam mulai/), '15:00');
    await user.type(within(form).getByLabelText(/^Jam selesai/), '16:00');
    expect(within(form).getByText('60 menit')).toBeInTheDocument();
    await user.click(within(form).getByRole('checkbox', { name: 'Matematika' }));
    await user.click(within(form).getByRole('button', { name: 'Kirim revisi' }));

    expect(await screen.findByText('Revisi terkirim')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tutup' }));
    // Daftar ikut diperbarui: tidak ada lagi sesi yang perlu revisi.
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Revisi sesi Citra 5 Oktober 2026' })).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Detail sesi Citra 5 Oktober 2026' })).toBeInTheDocument();
  });

  it('validasi revisi di dekat field (materi wajib), revisi tidak terkirim', async () => {
    useFakeBackend();
    const user = await openHistory('noreen', '2026-10');
    await user.click(await screen.findByRole('button', { name: 'Revisi sesi Citra 5 Oktober 2026' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Detail sesi' })).getByRole('button', { name: 'Revisi sesi' }));
    const form = await screen.findByRole('dialog', { name: 'Revisi sesi' });
    await user.clear(within(form).getByLabelText(/^Materi pembelajaran/));
    await user.click(within(form).getByRole('button', { name: 'Kirim revisi' }));
    expect(await within(form).findByText('Wajib diisi')).toBeInTheDocument();
    expect(within(form).getByLabelText(/^Materi pembelajaran/)).toHaveAttribute('aria-invalid', 'true');
  });

  it('sesi yang tidak perlu revisi hanya bisa dilihat (tanpa tombol revisi)', async () => {
    useFakeBackend();
    const user = await openHistory('farhan', '2026-10');
    await user.click(await screen.findByRole('button', { name: 'Detail sesi Aisyah 1 Oktober 2026' }));
    const dialog = await screen.findByRole('dialog', { name: 'Detail sesi' });
    expect(within(dialog).getByText('Valid')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Revisi sesi' })).not.toBeInTheDocument();
  });
});

describe('Tutor: Riwayat Mengajar', () => {
  it('periode memakai tanggal les: sesi 31 Okt yang disubmit November masuk Oktober, bukan November', async () => {
    useFakeBackend();
    await openHistory('farhan', '2026-10');
    expect(await screen.findByText('31 Okt 2026')).toBeInTheDocument();

    await choosePeriod('2026-11');
    await waitFor(() => expect(screen.queryByText('31 Okt 2026')).not.toBeInTheDocument());
    expect(screen.getByText('1 Nov 2026')).toBeInTheDocument();
  });

  it('filter siswa hanya menampilkan siswa yang dipilih', async () => {
    useFakeBackend();
    await openHistory('farhan', '2026-10');
    await screen.findByRole('table');
    await chooseFilter('Siswa', 'Bima');
    await waitFor(() => expect(rowsOf().every((row) => within(row).queryByText('Bima') !== null)).toBe(true));
    expect(rowsOf().length).toBeGreaterThan(0);
  });

  it('empty state saat tidak ada sesi pada periode', async () => {
    useFakeBackend();
    // Dropdown Periode hanya berisi bulan yang punya sesi; bulan kosong dibuka lewat URL.
    await openAt('/tutor/riwayat?period=2026-08', 'farhan', tutorPassword);
    expect(await screen.findByText('Belum ada sesi')).toBeInTheDocument();
  });

  it('error state dengan pesan aman dan tombol coba lagi saat API gagal', async () => {
    useFakeBackend();
    const demo = createFakeAdapter(createFakeBackend({ now: () => new Date('2026-11-15T03:00:00Z') }));
    const failing: AxiosAdapter = async (config) => {
      if (config.url === '/tutor/me/attendance') {
        const response = { data: { error: { code: 'INTERNAL_ERROR', message: 'Terjadi kesalahan pada server' } }, status: 500, statusText: '500', headers: {}, config };
        throw new AxiosError('error', AxiosError.ERR_BAD_RESPONSE, config, null, response);
      }
      return demo(config);
    };
    apiClient.defaults.adapter = failing;

    await openHistory('farhan', '2026-10');
    expect(await screen.findByText('Data gagal dimuat')).toBeInTheDocument();
    expect(screen.getByText('Terjadi kesalahan pada server')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Coba lagi' })).toBeInTheDocument();
  });
});

describe('Admin: status analisis tidak ditampilkan', () => {
  it('tidak ada kolom/filter/badge status analisis; validitas tetap terlihat', async () => {
    useFakeBackend();
    renderApp('/login/admin');
    const user = await loginStaff('admin.demo', TEST_ONLY_CREDENTIALS.adminPassword);
    await user.click(await screen.findByRole('link', { name: 'Data Absensi' }));
    await screen.findByRole('heading', { name: 'Data Absensi', level: 1 });
    await choosePeriod('2026-10');
    await screen.findByRole('table');

    expect(screen.queryByRole('columnheader', { name: /analisis/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/analisis/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Analisis (gagal|selesai|menunggu)|Tidak dianalisis/)).not.toBeInTheDocument();
    expect(screen.getAllByText('Ditolak').length).toBeGreaterThan(0);
  });
});

describe('Admin: tab detail dan permintaan revisi', () => {
  it('mempertahankan draft antar-tab, menolak pesan kosong, dan mengirim permintaan revisi', async () => {
    useFakeBackend();
    renderApp('/login/admin');
    const user = await loginStaff('admin.demo', TEST_ONLY_CREDENTIALS.adminPassword);
    await user.click(await screen.findByRole('link', { name: 'Data Absensi' }));
    await choosePeriod('2026-10');
    await user.click(await screen.findByRole('button', { name: /Detail sesi .*12 Oktober 2026/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Detail sesi' });
    const detailTab = await within(dialog).findByRole('tab', { name: 'Detail sesi' });
    expect(detailTab).toHaveAttribute('aria-selected', 'true');
    const findingsTab = within(dialog).getByRole('tab', { name: /Temuan anomali/ });
    await user.click(findingsTab);
    expect(within(dialog).queryByRole('button', { name: 'Hapus' })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /Minta revisi|Ubah pesan revisi/ }));
    const message = within(dialog).getByLabelText(/^Pesan untuk tutor/);
    await user.clear(message);
    await user.click(within(dialog).getByRole('button', { name: 'Kirim permintaan revisi' }));
    expect(await within(dialog).findByText('Tuliskan apa yang perlu diperbaiki tutor.')).toBeInTheDocument();
    await user.type(message, 'Mohon koreksi jam selesai sesuai sesi sebenarnya.');
    await user.click(detailTab);
    await user.click(findingsTab);
    expect(within(dialog).getByLabelText(/^Pesan untuk tutor/)).toHaveValue('Mohon koreksi jam selesai sesuai sesi sebenarnya.');
    await user.click(within(dialog).getByRole('button', { name: 'Kirim permintaan revisi' }));
    expect(await screen.findByText('Permintaan revisi tersimpan')).toBeInTheDocument();
    expect(within(dialog).getByText('Mohon koreksi jam selesai sesuai sesi sebenarnya.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Tutup' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: /Detail sesi .*12 Oktober 2026/ }));
    expect(await screen.findByRole('tab', { name: 'Detail sesi' })).toHaveAttribute('aria-selected', 'true');
  });
});

describe('Admin: notifikasi hapus data', () => {
  it('batal tidak menampilkan toast; hapus berhasil menampilkan satu toast', async () => {
    useFakeBackend();
    renderApp('/login/admin');
    const user = await loginStaff('admin.demo', TEST_ONLY_CREDENTIALS.adminPassword);
    await user.click(await screen.findByRole('link', { name: 'Data Absensi' }));
    await choosePeriod('2026-10');
    const remove = (await screen.findAllByRole('button', { name: /^Hapus sesi / }))[0];
    if (!remove) throw new Error('Fixture sesi ditolak tidak ditemukan');
    const removeLabel = remove.getAttribute('aria-label') ?? '';
    await user.click(remove);
    await user.click(within(await screen.findByRole('dialog', { name: 'Hapus sesi?' })).getByRole('button', { name: 'Batal' }));
    expect(screen.queryByText('Absensi berhasil dihapus')).not.toBeInTheDocument();
    await user.click(remove);
    await user.click(within(await screen.findByRole('dialog', { name: 'Hapus sesi?' })).getByRole('button', { name: 'Hapus' }));
    expect(await screen.findByText('Absensi berhasil dihapus')).toBeInTheDocument();
    expect(screen.getAllByText('Absensi berhasil dihapus')).toHaveLength(1);
    await waitFor(() => expect(screen.queryByRole('button', { name: removeLabel })).not.toBeInTheDocument());
  });
});
