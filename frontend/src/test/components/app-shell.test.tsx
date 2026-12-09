import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { STUDENT_IDS, SUBJECT_IDS, TEST_ONLY_CREDENTIALS } from '@mumtaz/contracts/fixtures';
import { apiClient } from '../../lib/api-client';
import { createFakeBackend, type FakeBackend } from '../fake-api/fake-backend';
import { choosePeriod, loginStaff, renderApp, useFakeBackend } from '../render';

let backend: FakeBackend;

async function loginAdmin() {
  renderApp('/login/admin');
  const user = await loginStaff('admin.demo', TEST_ONLY_CREDENTIALS.adminPassword);
  await screen.findByRole('heading', { name: 'Dashboard' });
  return user;
}

async function loginParentA(route = '/login/orang-tua') {
  renderApp(route);
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText(/ID Akses Orang Tua/), 'MUMTAZ-DEMO-PARENT-ACCESS-ONLY');
  await user.click(screen.getByRole('button', { name: 'Masuk' }));
  return user;
}

const mainNav = () => screen.getByRole('navigation', { name: 'Navigasi utama' });

beforeEach(() => {
  backend = useFakeBackend();
});
afterEach(() => localStorage.clear());

describe('AppShell: sidebar berkelompok', () => {
  it('menampilkan label grup per role', async () => {
    await loginAdmin();
    const nav = mainNav();
    for (const group of ['Utama', 'Operasional', 'Pengaturan']) {
      expect(within(nav).getByText(group)).toBeInTheDocument();
    }
    expect(within(nav).getByRole('list', { name: 'Operasional' })).toHaveTextContent('Data AbsensiPenagihanHonor Tutor');
  });

  it('judul halaman dirender di header sebagai h1 tunggal', async () => {
    await loginAdmin();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('banner')).toContainElement(screen.getByRole('heading', { name: 'Dashboard' }));
  });

  it('menampilkan logo Mumtaz pada sidebar tutor', async () => {
    renderApp('/login/tutor');
    await loginStaff('farhan', TEST_ONLY_CREDENTIALS.tutorPassword);
    await screen.findByRole('heading', { name: 'Halo, Farhan!' });

    const sidebar = document.querySelector('aside');
    expect(sidebar?.querySelector('img[src="/favicon.svg"]')).toBeInTheDocument();
  });
});

describe('AppShell: submenu Master Data', () => {
  it('tertutup di luar Master Data dan bisa dibuka lewat tombol chevron', async () => {
    const user = await loginAdmin();
    const toggle = within(mainNav()).getByRole('button', { name: 'Submenu Master Data' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(within(mainNav()).queryByRole('link', { name: 'Siswa' })).not.toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await user.click(within(mainNav()).getByRole('link', { name: 'Siswa' }));
    expect(await screen.findByRole('heading', { name: 'Master Data' })).toBeInTheDocument();
    expect(within(mainNav()).getByRole('link', { name: 'Siswa' })).toHaveAttribute('aria-current', 'page');

    await user.click(toggle);
    await waitFor(() => expect(within(mainNav()).queryByRole('link', { name: 'Siswa' })).not.toBeInTheDocument());
  });

  it('terbuka otomatis saat rute aktif berada di dalamnya', async () => {
    const user = await loginAdmin();
    await user.click(within(mainNav()).getByRole('link', { name: 'Master Data' }));
    expect(await screen.findByRole('heading', { name: 'Master Data' })).toBeInTheDocument();
    expect(within(mainNav()).getByRole('button', { name: 'Submenu Master Data' })).toHaveAttribute('aria-expanded', 'true');
    // `/admin/master-data` dialihkan ke submenu pertama (Tutor) lewat <Navigate>.
    await waitFor(() => expect(within(mainNav()).getByRole('link', { name: 'Tutor' })).toHaveAttribute('aria-current', 'page'));
  });
});

describe('AppShell: collapse sidebar', () => {
  it('menyimpan status di localStorage dan tetap memberi nama aksesibel pada tautan', async () => {
    const user = await loginAdmin();
    await user.click(screen.getByRole('button', { name: 'Ciutkan sidebar' }));
    expect(localStorage.getItem('mumtaz:sidebar-collapsed')).toBe('1');
    expect(screen.getByRole('button', { name: 'Lebarkan sidebar' })).toHaveAttribute('aria-expanded', 'false');
    // Label disembunyikan secara visual, tetapi tetap menjadi nama tautan; submenu disembunyikan saat ciut.
    expect(within(mainNav()).getByRole('link', { name: 'Data Absensi' })).toBeInTheDocument();
    expect(within(mainNav()).queryByRole('button', { name: 'Submenu Master Data' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Lebarkan sidebar' }));
    expect(localStorage.getItem('mumtaz:sidebar-collapsed')).toBe('0');
  });

  it('membaca status collapse tersimpan saat aplikasi dibuka', async () => {
    localStorage.setItem('mumtaz:sidebar-collapsed', '1');
    await loginAdmin();
    expect(screen.getByRole('button', { name: 'Lebarkan sidebar' })).toBeInTheDocument();
  });
});

describe('AppShell: drawer HP/tablet', () => {
  it('membuka navigasi di drawer dan menutupnya setelah memilih menu', async () => {
    const user = await loginAdmin();
    await user.click(screen.getByRole('button', { name: 'Buka menu' }));
    const drawer = await screen.findByRole('dialog', { name: 'Menu navigasi' });
    // Drawer selalu lebar penuh: tidak ada tombol ciutkan, ada tombol tutup.
    expect(within(drawer).queryByRole('button', { name: 'Ciutkan sidebar' })).not.toBeInTheDocument();
    expect(within(drawer).getByRole('button', { name: 'Tutup menu' })).toBeInTheDocument();

    await user.click(within(drawer).getByRole('link', { name: 'Data Absensi' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Menu navigasi' })).not.toBeInTheDocument());
    expect(await screen.findByRole('heading', { name: 'Data Absensi' })).toBeInTheDocument();
  });

  it('tombol Tutup menu menutup drawer', async () => {
    const user = await loginAdmin();
    await user.click(screen.getByRole('button', { name: 'Buka menu' }));
    const drawer = await screen.findByRole('dialog', { name: 'Menu navigasi' });
    await user.click(within(drawer).getByRole('button', { name: 'Tutup menu' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Menu navigasi' })).not.toBeInTheDocument());
  });
});

describe('AppShell: header', () => {
  const expectStickyHeaderAndMobileSpacing = () => {
    const header = screen.getByRole('banner');
    const classes = header.className.split(/\s+/);
    expect(classes).toContain('sticky');
    expect(classes).toContain('top-0');
    expect(classes).toContain('backdrop-blur-md');
    expect(classes).toContain('border-b');
    expect(classes).toContain('lg:border-b-0');
    expect(classes).not.toContain('lg:sticky');
    expect(classes).not.toContain('lg:top-0');

    const mainClasses = screen.getByRole('main').className.split(/\s+/);
    expect(mainClasses).toContain('pt-4');
    expect(mainClasses).toContain('sm:pt-5');
    expect(mainClasses).toContain('lg:pt-0');
  };

  it('tetap sticky di mobile dan tablet (< 1024px) pada dashboard Admin', async () => {
    await loginAdmin();
    expectStickyHeaderAndMobileSpacing();
  });

  it('tetap sticky di mobile dan tablet (< 1024px) pada dashboard Tutor', async () => {
    renderApp('/login/tutor');
    await loginStaff('farhan', TEST_ONLY_CREDENTIALS.tutorPassword);
    await screen.findByRole('heading', { name: 'Halo, Farhan!' });
    expectStickyHeaderAndMobileSpacing();
  });

  it('tetap sticky di mobile dan tablet (< 1024px) pada dashboard Orang Tua', async () => {
    await loginParentA();
    await screen.findByRole('heading', { name: 'Beranda', level: 1 });
    expectStickyHeaderAndMobileSpacing();
  });

  it('pencarian menu melompat ke halaman yang dipilih, termasuk submenu', async () => {
    const user = await loginAdmin();
    await user.click(screen.getByRole('button', { name: 'Cari menu' }));
    const dialog = await screen.findByRole('dialog', { name: 'Cari menu' });
    await user.type(within(dialog).getByRole('combobox', { name: 'Cari menu' }), 'mata pel');
    await user.click(within(dialog).getByRole('option', { name: /Mata Pelajaran/ }));
    expect(await screen.findByRole('heading', { name: 'Master Data' })).toBeInTheDocument();
    expect(within(mainNav()).getByRole('link', { name: 'Mata Pelajaran' })).toHaveAttribute('aria-current', 'page');
  });

  it('pencarian tanpa hasil memberi pesan yang jelas', async () => {
    const user = await loginAdmin();
    await user.keyboard('{Control>}k{/Control}');
    const dialog = await screen.findByRole('dialog', { name: 'Cari menu' });
    await user.type(within(dialog).getByRole('combobox', { name: 'Cari menu' }), 'zzz');
    expect(within(dialog).getByRole('status')).toHaveTextContent('Tidak ada halaman yang cocok dengan “zzz”.');
  });

  it('menu akun Tutor berisi Profil dan Keluar', async () => {
    renderApp('/login/tutor');
    const user = await loginStaff('farhan', TEST_ONLY_CREDENTIALS.tutorPassword);
    await screen.findByRole('heading', { name: 'Halo, Farhan!' });
    await user.click(screen.getByRole('button', { name: /^Menu akun/ }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: 'Profil' })).toBeInTheDocument();
    await user.click(within(menu).getByRole('menuitem', { name: 'Keluar' }));
    expect(await screen.findByRole('heading', { name: 'Selamat Datang, Tutor!' })).toBeInTheDocument();
  });
});

describe('AppShell: tombol muat ulang data', () => {
  it('menyegarkan seluruh data dashboard Admin tanpa reload browser', async () => {
    const user = await loginAdmin();
    await screen.findByRole('heading', { name: 'Halo, Admin!' });

    const refreshBtn = within(screen.getByRole('banner')).getByRole('button', { name: 'Muat ulang data' });
    const calls = { summary: 0 };
    const baseAdapter = apiClient.defaults.adapter;
    apiClient.defaults.adapter = async (config) => {
      if (config.url?.includes('/admin/dashboard/summary')) calls.summary += 1;
      if (typeof baseAdapter !== 'function') throw new Error('Adapter tidak tersedia');
      return baseAdapter(config);
    };

    backend.seedApprovedSession({
      student_id: STUDENT_IDS.murid1,
      subject_ids: [SUBJECT_IDS.matematika],
      lesson_date: '2026-11-16',
      learning_material: 'Persiapan ulangan matematika',
    });

    await user.click(refreshBtn);

    expect(await screen.findByText('Data berhasil diperbarui')).toBeInTheDocument();
    expect(calls.summary).toBeGreaterThanOrEqual(1);
    expect(refreshBtn).toBeEnabled();
  });

  it('menyegarkan data dashboard Tutor dan memperbarui sesi terbaru', async () => {
    renderApp('/login/tutor');
    const user = await loginStaff('farhan', TEST_ONLY_CREDENTIALS.tutorPassword);
    await screen.findByRole('heading', { name: 'Halo, Farhan!' });
    await choosePeriod('2026-11');

    const fiqihId = backend.addSubject('Fiqih');
    backend.seedApprovedSession({
      student_id: STUDENT_IDS.murid1,
      subject_ids: [fiqihId],
      lesson_date: '2026-11-18',
      learning_material: 'Latihan fiqih ibadah',
    });

    const refreshBtn = within(screen.getByRole('banner')).getByRole('button', { name: 'Muat ulang data' });
    await user.click(refreshBtn);

    expect(await screen.findByText('Data berhasil diperbarui')).toBeInTheDocument();
    const recentList = await screen.findByRole('list', { name: 'Lima sesi terbaru' });
    expect(await within(recentList).findByText('Fiqih')).toBeInTheDocument();
  });

  it('menonaktifkan tombol muat ulang saat Tutor wajib mengganti password', async () => {
    backend = useFakeBackend(createFakeBackend({ passwordRequired: true }));
    renderApp('/login/tutor');
    await loginStaff('farhan', TEST_ONLY_CREDENTIALS.tutorPassword);
    await screen.findByText('Ganti password untuk melanjutkan');

    const refreshBtn = within(screen.getByRole('banner')).getByRole('button', { name: 'Muat ulang data' });
    expect(refreshBtn).toBeDisabled();
  });

  it('menyegarkan data Beranda Orang Tua dan memperbarui jumlah sesi anak', async () => {
    const user = await loginParentA();
    await screen.findByRole('heading', { name: 'Beranda', level: 1 });
    await choosePeriod('2026-10');

    const stats = await screen.findByRole('list', { name: 'Ringkasan bulan ini' });
    await waitFor(() => expect(stats).toHaveTextContent(/Sesi belajar\s*2\s*sesi/));

    backend.seedApprovedSession({
      student_id: STUDENT_IDS.murid1,
      subject_ids: [SUBJECT_IDS.matematika],
      lesson_date: '2026-10-25',
      learning_material: 'Latihan perkalian susun',
    });

    const refreshBtn = within(screen.getByRole('banner')).getByRole('button', { name: 'Muat ulang data' });
    await user.click(refreshBtn);

    expect(await screen.findByText('Data berhasil diperbarui')).toBeInTheDocument();
    await waitFor(() => expect(stats).toHaveTextContent(/Sesi belajar\s*3\s*sesi/));
  });

  it('menampilkan notifikasi error dan mengaktifkan kembali tombol saat sebagian query gagal dimuat ulang', async () => {
    const user = await loginAdmin();
    await screen.findByRole('heading', { name: 'Halo, Admin!' });

    const baseAdapter = apiClient.defaults.adapter;
    apiClient.defaults.adapter = async (config) => {
      if (config.url?.includes('/admin/dashboard/summary')) {
        throw new Error('Koneksi terputus');
      }
      if (typeof baseAdapter !== 'function') throw new Error('Adapter tidak tersedia');
      return baseAdapter(config);
    };

    const refreshBtn = within(screen.getByRole('banner')).getByRole('button', { name: 'Muat ulang data' });
    await user.click(refreshBtn);

    expect(await screen.findByText('Sebagian data gagal dimuat ulang')).toBeInTheDocument();
    expect(refreshBtn).toBeEnabled();
  });
});
