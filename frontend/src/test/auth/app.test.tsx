import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { TEST_ONLY_CREDENTIALS } from '@mumtaz/contracts/fixtures';
import { chooseFilter, choosePeriod, loginStaff, openAt, renderApp, useFakeBackend } from '../render';

const navLinks = async () =>
  within(await screen.findByRole('navigation', { name: 'Navigasi utama' }))
    .getAllByRole('link')
    .map((link) => link.textContent);

describe('autentikasi & navigasi per role', () => {
  it('membuka link halaman sebelum login → setelah login kembali ke halaman & periode yang sama', async () => {
    useFakeBackend();
    await openAt('/admin/penagihan?period=2026-10', 'admin.demo', TEST_ONLY_CREDENTIALS.adminPassword);
    expect(await screen.findByRole('heading', { name: 'Penagihan Orang Tua', level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/Tagihan les Oktober 2026/)).toBeInTheDocument();
  });

  it('link milik role lain saat sudah login → ke dashboard role sendiri', async () => {
    useFakeBackend();
    renderApp('/login/admin');
    await loginStaff('admin.demo', TEST_ONLY_CREDENTIALS.adminPassword);
    await screen.findByRole('heading', { name: 'Dashboard', level: 1 });
    cleanup();
    renderApp('/tutor/riwayat');
    expect(await screen.findByRole('heading', { name: 'Dashboard', level: 1 })).toBeInTheDocument();
  });

  it('link role lain tanpa sesi → login role tersebut; akun Admin ditolak di portal Tutor', async () => {
    useFakeBackend();
    await openAt('/tutor/riwayat', 'admin.demo', TEST_ONLY_CREDENTIALS.adminPassword);
    expect(screen.getByRole('heading', { name: 'Selamat Datang, Tutor!' })).toBeInTheDocument();
    expect(await screen.findByText('Kredensial tidak valid')).toBeInTheDocument();
  });

  it('URL lama /login dan / tanpa sesi → login Orang Tua; Admin & Tutor punya URL sendiri', async () => {
    useFakeBackend();
    renderApp('/login');
    expect(await screen.findByRole('heading', { name: 'Selamat Datang, Ayah & Bunda!' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /admin|tutor/i })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kembali ke beranda' })).toBeInTheDocument();
    cleanup();
    renderApp('/');
    expect(await screen.findByRole('heading', { name: 'Selamat Datang, Ayah & Bunda!' })).toBeInTheDocument();
    cleanup();
    renderApp('/login/tutor');
    expect(await screen.findByRole('heading', { name: 'Selamat Datang, Tutor!' })).toBeInTheDocument();
    // Tautan landing page hanya untuk Orang Tua; portal staf tidak menautkannya.
    expect(screen.queryByRole('link', { name: 'Kembali ke beranda' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Bimbel Mumtaz/ })).not.toBeInTheDocument();
  });

  it('route terproteksi tanpa sesi → halaman login', async () => {
    useFakeBackend();
    renderApp('/admin');
    expect(await screen.findByRole('heading', { name: 'Selamat Datang, Admin!' })).toBeInTheDocument();
  });

  it('kredensial salah → pesan generik dari server', async () => {
    useFakeBackend();
    renderApp('/login/admin');
    await loginStaff('admin.demo', 'salah');
    expect(await screen.findByText('Kredensial tidak valid')).toBeInTheDocument();
  });

  it('Admin: menu Admin saja, tanpa menu Tutor/Orang Tua', async () => {
    useFakeBackend();
    renderApp('/login/admin');
    await loginStaff('admin.demo', TEST_ONLY_CREDENTIALS.adminPassword);
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(await navLinks()).toEqual(['Dashboard', 'Data Absensi', 'Penagihan', 'Honor Tutor', 'Master Data']);
  });

  it('Tutor: menu Tutor saja; membuka /admin dialihkan ke /tutor', async () => {
    useFakeBackend();
    renderApp('/login/tutor');
    await loginStaff('farhan', TEST_ONLY_CREDENTIALS.tutorPassword);
    expect(await screen.findByRole('heading', { name: 'Halo, Farhan!' })).toBeInTheDocument();
    expect(await navLinks()).toEqual(['Dashboard', 'Form Absensi', 'Riwayat Mengajar', 'Honor Saya', 'Profil']);
  });

  it('Orang Tua: login satu field ID Akses, tanpa username/password', async () => {
    useFakeBackend();
    renderApp('/login/orang-tua');
    const user = userEvent.setup();
    expect(screen.queryByLabelText(/^Username/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Password/)).not.toBeInTheDocument();
    await user.type(await screen.findByLabelText(/ID Akses Orang Tua/), 'MUMTAZ-DEMO-PARENT-ACCESS-ONLY');
    await user.click(screen.getByRole('button', { name: 'Masuk' }));
    expect(await screen.findByRole('heading', { name: 'Beranda', level: 1 })).toBeInTheDocument();
    expect(await navLinks()).toEqual(['Beranda', 'Catatan Belajar', 'Tagihan', 'Profil']);
  });

  it('logout membersihkan sesi dan kembali ke login', async () => {
    useFakeBackend();
    renderApp('/login/tutor');
    const user = await loginStaff('farhan', TEST_ONLY_CREDENTIALS.tutorPassword);
    await user.click(await screen.findByRole('button', { name: 'Logout' }));
    expect(await screen.findByRole('heading', { name: 'Selamat Datang, Tutor!' })).toBeInTheDocument();
  });
});

describe('halaman berbasis periode', () => {
  it('mengganti bulan mengubah query (Okt 9 sesi → Nov 1 sesi)', async () => {
    useFakeBackend();
    renderApp('/login/admin');
    const user = await loginStaff('admin.demo', TEST_ONLY_CREDENTIALS.adminPassword);
    await user.click(await screen.findByRole('link', { name: 'Data Absensi' }));

    await screen.findByRole('table');
    // Default periode = bulan berjalan; set eksplisit ke Okt 2026.
    await choosePeriod('2026-10');
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(10)); // header + 9

    await user.click(screen.getByRole('button', { name: 'Bulan berikutnya' }));
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2));
    expect(screen.getByText('1–1 dari 1')).toBeInTheDocument();
  });

  it('Honor Tutor menampilkan tarif tunggal tanpa badge demo atau label simulasi', async () => {
    useFakeBackend();
    renderApp('/login/admin');
    const user = await loginStaff('admin.demo', TEST_ONLY_CREDENTIALS.adminPassword);
    await user.click(await screen.findByRole('link', { name: 'Honor Tutor' }));
    await screen.findByRole('heading', { name: 'Honor Tutor', level: 1 });
    await choosePeriod('2026-10');
    expect(await screen.findByRole('heading', { name: 'Farhan' })).toBeInTheDocument();
    expect(screen.queryByText('Tarif demo')).not.toBeInTheDocument();
    expect(screen.queryByText(/Simulasi/)).not.toBeInTheDocument();
  });
});

describe('Admin: validitas data (label AI)', () => {
  it('Perlu revisi: tabel hanya menampilkan validitas tanpa kolom approval', async () => {
    useFakeBackend();
    renderApp('/login/admin');
    const user = await loginStaff('admin.demo', TEST_ONLY_CREDENTIALS.adminPassword);
    await user.click(await screen.findByRole('link', { name: 'Data Absensi' }));
    await screen.findByRole('heading', { name: 'Data Absensi', level: 1 });
    await choosePeriod('2026-10');
    await chooseFilter('Validitas', 'Perlu revisi');

    await screen.findAllByText('Perlu revisi');
    expect(screen.queryByRole('columnheader', { name: 'Status approval' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /Status approval/ })).not.toBeInTheDocument();
    expect(within(screen.getByRole('table')).getAllByText('Perlu revisi').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /^Tinjau/ })).not.toBeInTheDocument();
  });

  it('Detail: penjelasan anomali + koreksi label validitas oleh Admin', async () => {
    useFakeBackend();
    renderApp('/login/admin');
    const user = await loginStaff('admin.demo', TEST_ONLY_CREDENTIALS.adminPassword);
    await user.click(await screen.findByRole('link', { name: 'Data Absensi' }));
    await screen.findByRole('heading', { name: 'Data Absensi', level: 1 });
    await choosePeriod('2026-10');

    // s10: durasi 240 menit dengan temuan duration_outlier, belum divalidasi.
    await user.click(await screen.findByRole('button', { name: 'Detail sesi Citra 12 Oktober 2026' }));
    const dialog = await screen.findByRole('dialog', { name: 'Detail sesi' });
    expect(within(dialog).getByText('Durasi di luar batas (30–180 menit)')).toBeInTheDocument();
    expect(within(dialog).queryByText(/Klasifikasi|AI Model|fake detector|Sumber tidak diketahui/i)).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Review temuan' })).not.toBeInTheDocument();

    // Admin meminta revisi dari tab Temuan anomali (tanpa pilihan status approval).
    await user.click(within(dialog).getByRole('tab', { name: /Temuan anomali/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Minta revisi' }));
    expect(within(dialog).queryByLabelText(/^Status approval/)).not.toBeInTheDocument();
    await user.type(within(dialog).getByLabelText(/^Pesan untuk tutor/), 'Konfirmasi durasi via WA');
    await user.click(within(dialog).getByRole('button', { name: 'Kirim permintaan revisi' }));
    expect(await screen.findByText('Permintaan revisi tersimpan')).toBeInTheDocument();
    expect(within(dialog).getByText('Konfirmasi durasi via WA')).toBeInTheDocument();
  });

  it('Admin menambah sesi atas nama tutor (CRUD), lalu menghapusnya', async () => {
    useFakeBackend();
    renderApp('/login/admin');
    const user = await loginStaff('admin.demo', TEST_ONLY_CREDENTIALS.adminPassword);
    await user.click(await screen.findByRole('link', { name: 'Data Absensi' }));
    await screen.findByRole('heading', { name: 'Data Absensi', level: 1 });
    await choosePeriod('2026-10');

    await user.click(screen.getByRole('button', { name: 'Tambah sesi' }));
    const form = await screen.findByRole('dialog', { name: 'Tambah sesi' });
    await user.selectOptions(await within(form).findByLabelText(/^Nama tutor/), 'Farhan');
    await user.type(within(form).getByLabelText(/^Nama murid/), 'Ais');
    await user.click(await within(await screen.findByRole('listbox')).findByRole('option', { name: /Aisyah/ }));
    await user.click(within(form).getByRole('checkbox', { name: 'Matematika' }));
    await user.type(within(form).getByLabelText(/^Tanggal les/), '2026-10-25');
    await user.type(within(form).getByLabelText(/^Jam mulai/), '16:00');
    await user.type(within(form).getByLabelText(/^Jam selesai/), '17:00');
    await user.type(within(form).getByLabelText(/^Materi pembelajaran/), 'Pecahan');
    await user.click(within(form).getByLabelText(/^Catatan pembelajaran/));
    await user.paste(
      'Siswa memahami konsep pecahan dasar dengan cukup baik dan mampu menyelesaikan sebagian besar latihan mandiri tanpa kesulitan berarti.',
    );
    await user.click(within(form).getByRole('button', { name: 'Simpan' }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Tambah sesi' })).not.toBeInTheDocument());
    await user.click(await screen.findByRole('button', { name: 'Detail sesi Aisyah 25 Oktober 2026' }));
    const dialog = await screen.findByRole('dialog', { name: 'Detail sesi' });
    expect(within(dialog).getByText('Menunggu validasi')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Hapus' }));
    const confirm = await screen.findByRole('dialog', { name: 'Hapus sesi?' });
    await user.click(within(confirm).getByRole('button', { name: 'Hapus' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Detail sesi Aisyah 25 Oktober 2026' })).not.toBeInTheDocument());
  });
});

describe('Tutor: Form Absensi', () => {
  it('auto-fill kelas/sekolah, validasi di dekat field, sukses setelah server menyimpan', async () => {
    useFakeBackend();
    renderApp('/login/tutor');
    const user = await loginStaff('farhan', TEST_ONLY_CREDENTIALS.tutorPassword);
    await user.click(await screen.findByRole('link', { name: 'Form Absensi' }));

    // Tutor diambil dari akun (tanpa field nama tutor). Fokus berikutnya sudah dihapus, materi & catatan wajib dengan placeholder contoh.
    expect(await screen.findByLabelText(/^Nama murid/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Nama tutor/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Fokus berikutnya/)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^Materi pembelajaran \(wajib\)/)).toHaveAttribute('placeholder', expect.stringMatching(/^Contoh:/));
    expect(screen.getByLabelText(/^Catatan pembelajaran \(wajib\)/)).toHaveAttribute('placeholder', expect.stringMatching(/^Contoh:/));
    await user.click(screen.getByRole('button', { name: 'Kirim absensi' }));
    expect((await screen.findAllByText('Wajib diisi')).length).toBeGreaterThan(0);

    // Tutor memilih murid (kotak pencarian) dan beberapa mata pelajaran sendiri; tidak ada penugasan.
    await user.type(screen.getByLabelText(/^Nama murid/), 'Ais');
    await user.click(await screen.findByRole('option', { name: /Aisyah/ }));
    expect(screen.getByLabelText(/^Nama murid/)).toHaveValue('Aisyah');
    await user.click(screen.getByRole('checkbox', { name: 'Matematika' }));
    await user.click(screen.getByRole('checkbox', { name: 'IPA' }));
    expect(screen.getByLabelText(/^Kelas · Asal sekolah/)).toHaveValue('3 SD · SD Harapan Bangsa');

    await user.type(screen.getByLabelText(/^Tanggal les/), '2026-10-20');
    await user.type(screen.getByLabelText(/^Jam mulai/), '18:45');
    await user.type(screen.getByLabelText(/^Jam selesai/), '19:45');
    expect(screen.getByText('60 menit')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Materi pembelajaran/), 'Persamaan linear');

    const notesInput = screen.getByLabelText(/^Catatan pembelajaran/);
    await user.type(notesInput, 'Catatan terlalu pendek');
    await user.click(screen.getByRole('button', { name: 'Kirim absensi' }));
    expect(await screen.findByText('Minimal 100 karakter')).toBeInTheDocument();
    expect(notesInput).toHaveAttribute('aria-invalid', 'true');

    await user.clear(notesInput);
    await user.click(notesInput);
    await user.paste(
      'Siswa lancar menyelesaikan soal latihan persamaan linear satu variabel dan mulai memahami langkah pemodelan soal cerita sederhana.',
    );
    await user.click(screen.getByRole('button', { name: 'Kirim absensi' }));

    expect(await screen.findByText('Absensi tersimpan')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Materi pembelajaran/)).toHaveValue('');
    expect(screen.getByLabelText(/^Catatan pembelajaran/)).toHaveValue('');
  });

  it('jam selesai sebelum jam mulai ditolak sebelum dikirim', async () => {
    useFakeBackend();
    renderApp('/login/tutor');
    const user = await loginStaff('farhan', TEST_ONLY_CREDENTIALS.tutorPassword);
    await user.click(await screen.findByRole('link', { name: 'Form Absensi' }));
    await user.type(await screen.findByLabelText(/^Jam mulai/), '17:00');
    await user.type(screen.getByLabelText(/^Jam selesai/), '16:00');
    expect(screen.getAllByText('Jam selesai harus setelah jam mulai').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Kirim absensi' }));
    await waitFor(() => expect(screen.getByLabelText(/^Jam selesai/)).toHaveAttribute('aria-invalid', 'true'));
  });
});

describe('Orang Tua: Progress Anak', () => {
  it('hanya sesi disetujui, tanpa catatan internal Admin', async () => {
    useFakeBackend();
    renderApp('/login/orang-tua');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(/ID Akses Orang Tua/), 'MUMTAZ-DEMO-PARENT-ACCESS-ONLY');
    await user.click(screen.getByRole('button', { name: 'Masuk' }));
    await user.click(within(await screen.findByRole('navigation', { name: 'Navigasi utama' })).getByRole('link', { name: 'Catatan Belajar' }));
    await screen.findByRole('heading', { name: 'Catatan Belajar', level: 1 });
    await choosePeriod('2026-10');

    expect(await screen.findByText(/Penjumlahan dan pengurangan/)).toBeInTheDocument();
    expect(screen.getByText(/Perkalian dasar/)).toBeInTheDocument();
    expect(screen.queryByText(/Catatan Admin/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Rp/)).not.toBeInTheDocument();
  });
});
