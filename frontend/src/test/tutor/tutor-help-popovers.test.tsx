import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LEARNING_NOTES_MIN, MAX_SUBJECTS_PER_SESSION, PASSWORD_MIN_LENGTH } from '@mumtaz/contracts';
import { TEST_ONLY_CREDENTIALS } from '@mumtaz/contracts/fixtures';
import { loginStaff, openAt, renderApp, useFakeBackend } from '../render';

const tutorPassword = TEST_ONLY_CREDENTIALS.tutorPassword;
const adminPassword = TEST_ONLY_CREDENTIALS.adminPassword;

describe('Helper Popover Portal Tutor', () => {
  it('Dashboard Tutor menampilkan 3 helper; klik ? pada stretched-link tidak menavigasi keluar Dashboard', async () => {
    useFakeBackend();
    const user = await openAt('/tutor?period=2026-10', 'farhan', tutorPassword);
    await screen.findByRole('heading', { name: 'Halo, Farhan!', level: 2 });

    const netBtn = await screen.findByRole('button', { name: 'Bantuan: Pendapatan bersih' });
    await user.click(netBtn);
    expect(await screen.findByText(/sesi berstatus Disetujui \(Valid\)/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Halo, Farhan!', level: 2 })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Honor Saya', level: 1 })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(netBtn).toHaveAttribute('aria-expanded', 'false'));

    const totalBtn = screen.getByRole('button', { name: 'Bantuan: Total sesi' });
    await user.click(totalBtn);
    expect(await screen.findByText(/Hijau: Disetujui/i)).toBeInTheDocument();
    expect(screen.getByText(/Merah: Ditolak/i)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Riwayat Mengajar', level: 1 })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(totalBtn).toHaveAttribute('aria-expanded', 'false'));

    expect(screen.getByRole('heading', { name: 'Sesi terbaru', level: 2 })).toBeInTheDocument();
    const recentBtn = screen.getByRole('button', { name: 'Bantuan: Sesi terbaru' });
    await user.click(recentBtn);
    expect(await screen.findByText(/alasan revisi dari Admin/i)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(recentBtn).toHaveAttribute('aria-expanded', 'false'));
  });

  it('Form Absensi menampilkan 3 helper type="button" tanpa men-submit form atau mengubah nama group fieldset', async () => {
    useFakeBackend();
    const user = await openAt('/tutor/absensi', 'farhan', tutorPassword);
    await screen.findByRole('heading', { name: 'Form Absensi', level: 1 });

    expect(await screen.findByRole('group', { name: '1. Siswa & jadwal' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: '2. Materi & catatan belajar' })).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Panduan singkat' })).toBeInTheDocument();

    const step1Btn = screen.getByRole('button', { name: 'Bantuan: Data siswa dan jadwal' });
    expect(step1Btn).toHaveAttribute('type', 'button');
    await user.click(step1Btn);
    expect(
      await screen.findByText(new RegExp(`1 sampai ${MAX_SUBJECTS_PER_SESSION} mata pelajaran`)),
    ).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(step1Btn).toHaveAttribute('aria-expanded', 'false'));

    const step2Btn = screen.getByRole('button', { name: 'Bantuan: Materi dan catatan belajar' });
    expect(step2Btn).toHaveAttribute('type', 'button');
    await user.click(step2Btn);
    expect(
      await screen.findByText(new RegExp(`minimal ${LEARNING_NOTES_MIN} karakter akan dibaca oleh orang tua`)),
    ).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(step2Btn).toHaveAttribute('aria-expanded', 'false'));

    const guideBtn = screen.getByRole('button', { name: 'Bantuan: Panduan absensi' });
    expect(guideBtn).toHaveAttribute('type', 'button');
    await user.click(guideBtn);
    expect(await screen.findByText(/dicek otomatis setelah dikirim/i)).toBeInTheDocument();
    expect(screen.queryByText(/Wajib diisi/i)).not.toBeInTheDocument();
  });

  it('Admin Data Absensi (Tambah sesi) tidak merender HelpPopover milik mode grouped', async () => {
    useFakeBackend();
    renderApp('/login/admin');
    const user = await loginStaff('admin.demo', adminPassword);
    await user.click(await screen.findByRole('link', { name: 'Data Absensi' }));
    await screen.findByRole('heading', { name: 'Data Absensi', level: 1 });

    const addBtn = screen.getAllByRole('button', { name: 'Tambah sesi' })[0];
    if (!addBtn) throw new Error('Tombol Tambah sesi tidak ditemukan');
    await user.click(addBtn);
    const dialog = await screen.findByRole('dialog', { name: 'Tambah sesi' });
    await within(dialog).findByLabelText(/Nama murid/);

    expect(within(dialog).queryByRole('button', { name: 'Bantuan: Data siswa dan jadwal' })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Bantuan: Materi dan catatan belajar' })).not.toBeInTheDocument();
  });

  it('Riwayat Mengajar menampilkan helper Status dan filter riwayat', async () => {
    useFakeBackend();
    const user = await openAt('/tutor/riwayat?period=2026-10', 'farhan', tutorPassword);
    await screen.findByRole('heading', { name: 'Riwayat Mengajar', level: 1 });

    const btn = await screen.findByRole('button', { name: 'Bantuan: Status dan filter riwayat' });
    await user.click(btn);
    expect(await screen.findByText(/perbaiki lewat tombol Revisi/i)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(btn).toHaveAttribute('aria-expanded', 'false'));
  });

  it('Honor Saya menampilkan 3 helper tanpa mengubah struktur <dl>', async () => {
    useFakeBackend();
    const user = await openAt('/tutor/honor?period=2026-10', 'noreen', tutorPassword);
    await screen.findByRole('heading', { name: 'Honor Saya', level: 1 });

    const netBtn = await screen.findByRole('button', { name: 'Bantuan: Pendapatan bersih' });
    await user.click(netBtn);
    expect(await screen.findByText(/Status pencairan diperbarui oleh Admin/i)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(netBtn).toHaveAttribute('aria-expanded', 'false'));

    const compBtn = screen.getByRole('button', { name: 'Bantuan: Komposisi sesi' });
    await user.click(compBtn);
    expect(await screen.findByText(/Sesi Ditolak tidak dihitung ke honor/i)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(compBtn).toHaveAttribute('aria-expanded', 'false'));

    const linesBtn = screen.getByRole('button', { name: 'Bantuan: Rincian honor' });
    await user.click(linesBtn);
    expect(
      await screen.findByText(new RegExp(`1 sampai ${MAX_SUBJECTS_PER_SESSION} mapel dalam satu sesi tetap dihitung 1 sesi`)),
    ).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(linesBtn).toHaveAttribute('aria-expanded', 'false'));
  });

  it('Profil Tutor menampilkan helper Data akun dan Ganti password bertipe button', async () => {
    useFakeBackend();
    const user = await openAt('/tutor/profil', 'farhan', tutorPassword);
    await screen.findByRole('heading', { name: 'Profil', level: 1 });

    const accountBtn = await screen.findByRole('button', { name: 'Bantuan: Data akun' });
    expect(accountBtn).toHaveAttribute('type', 'button');
    await user.click(accountBtn);
    expect(await screen.findByText(/identitas dan kontak tutor dikelola oleh Admin/i)).toBeInTheDocument();
    expect(screen.getByText(/melakukan reset password/i)).toBeInTheDocument();
    await user.keyboard('{Escape}');

    const passwordBtn = screen.getByRole('button', { name: 'Bantuan: Ganti password' });
    expect(passwordBtn).toHaveAttribute('type', 'button');
    await user.click(passwordBtn);
    expect(
      await screen.findByText(new RegExp(`Minimal ${PASSWORD_MIN_LENGTH} karakter dengan gabungan huruf besar, angka, dan simbol serta tanpa spasi`)),
    ).toBeInTheDocument();
    expect(screen.getByText(/sesi di perangkat lain otomatis dikeluarkan/i)).toBeInTheDocument();
    expect(screen.queryByText(/wajib diisi/i)).not.toBeInTheDocument();
  });
});
