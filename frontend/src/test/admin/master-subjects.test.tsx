import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TEST_ONLY_CREDENTIALS } from '@mumtaz/contracts/fixtures';
import { loginStaff, renderApp, useFakeBackend } from '../render';

/** Membuka halaman Master Data → Mata Pelajaran sebagai Admin. */
async function openSubjects() {
  renderApp('/login/admin');
  const user = await loginStaff('admin.demo', TEST_ONLY_CREDENTIALS.adminPassword);
  await user.click(await screen.findByRole('link', { name: 'Master Data' }));
  await screen.findByRole('heading', { name: 'Master Data', level: 1 });
  const submenu = await screen.findByRole('navigation', { name: 'Submenu Master Data' });
  await user.click(within(submenu).getByRole('link', { name: 'Mata Pelajaran' }));
  await screen.findByRole('button', { name: 'Tambah mapel' });
  await screen.findByText('Matematika');
  return user;
}

describe('Master Data Mata Pelajaran: kategori / section terstruktur', () => {
  it('menampilkan kolom Kategori dengan label bahasa Indonesia untuk mapel bawaan', async () => {
    useFakeBackend();
    await openSubjects();

    const table = screen.getByRole('table', { name: 'Daftar mata pelajaran' });
    expect(within(table).getByRole('columnheader', { name: 'Kategori' })).toBeInTheDocument();

    const mathRow = within(table).getByText('Matematika').closest('tr');
    expect(mathRow).not.toBeNull();
    expect(within(mathRow as HTMLTableRowElement).getByText('Mata Pelajaran Umum')).toBeInTheDocument();

    const englishRow = within(table).getByText('Bahasa Inggris').closest('tr');
    expect(englishRow).not.toBeNull();
    expect(within(englishRow as HTMLTableRowElement).getByText('Bahasa')).toBeInTheDocument();
  });

  it('menambah mapel baru mewajibkan pilihan kategori dan menampilkan error validasi', async () => {
    useFakeBackend();
    const user = await openSubjects();

    await user.click(screen.getByRole('button', { name: 'Tambah mapel' }));
    const dialog = await screen.findByRole('dialog', { name: 'Tambah mata pelajaran' });
    await user.type(within(dialog).getByLabelText(/^Nama mata pelajaran/), 'Mengaji');
    await user.click(within(dialog).getByRole('button', { name: 'Simpan' }));

    expect(await within(dialog).findByText('Pilih kategori mata pelajaran')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Tambah mata pelajaran' })).toBeInTheDocument();
  });

  it('menambah mapel baru menyimpannya dan langsung muncul di Data Absensi → Tambah sesi pada section kategorinya', async () => {
    useFakeBackend();
    renderApp('/login/admin');
    const user = await loginStaff('admin.demo', TEST_ONLY_CREDENTIALS.adminPassword);

    // Priming cache attendanceOptions Admin lebih dulu agar invalidasi cache benar-benar teruji.
    await user.click(await screen.findByRole('link', { name: 'Data Absensi' }));
    const initialToolbar = await screen.findByRole('search', { name: 'Filter data absensi' });
    await user.click(within(initialToolbar).getByRole('button', { name: 'Tambah sesi' }));
    const initialSessionDialog = await screen.findByRole('dialog', { name: 'Tambah sesi' });
    await within(initialSessionDialog).findByRole('checkbox', { name: 'Matematika' });
    expect(within(initialSessionDialog).queryByRole('group', { name: 'Agama & Mengaji' })).not.toBeInTheDocument();
    await user.click(within(initialSessionDialog).getByRole('button', { name: 'Batal' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Tambah sesi' })).not.toBeInTheDocument());

    // Buka Master Data → Mata Pelajaran, lalu tambahkan Mengaji di kategori Agama & Mengaji.
    await user.click(screen.getByRole('link', { name: 'Master Data' }));
    const submenu = await screen.findByRole('navigation', { name: 'Submenu Master Data' });
    await user.click(within(submenu).getByRole('link', { name: 'Mata Pelajaran' }));
    await screen.findByText('Matematika');

    await user.click(screen.getByRole('button', { name: 'Tambah mapel' }));
    const dialog = await screen.findByRole('dialog', { name: 'Tambah mata pelajaran' });
    await user.type(within(dialog).getByLabelText(/^Nama mata pelajaran/), 'Mengaji');
    await user.click(within(dialog).getByLabelText(/^Kategori/));
    await user.click(await screen.findByRole('option', { name: 'Agama & Mengaji' }));
    await user.click(within(dialog).getByRole('button', { name: 'Simpan' }));

    expect(await screen.findByText('Mata pelajaran berhasil ditambahkan')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Tambah mata pelajaran' })).not.toBeInTheDocument());

    const table = screen.getByRole('table', { name: 'Daftar mata pelajaran' });
    const mengajiRow = (await within(table).findByText('Mengaji')).closest('tr');
    expect(mengajiRow).not.toBeNull();
    expect(within(mengajiRow as HTMLTableRowElement).getByText('Agama & Mengaji')).toBeInTheDocument();

    // Kembali ke Data Absensi → Tambah sesi: Mengaji harus langsung muncul di dalam section Agama & Mengaji.
    await user.click(screen.getByRole('link', { name: 'Data Absensi' }));
    const updatedToolbar = await screen.findByRole('search', { name: 'Filter data absensi' });
    await user.click(within(updatedToolbar).getByRole('button', { name: 'Tambah sesi' }));
    const updatedSessionDialog = await screen.findByRole('dialog', { name: 'Tambah sesi' });
    const religionSection = await within(updatedSessionDialog).findByRole('group', { name: 'Agama & Mengaji' });
    expect(within(religionSection).getByRole('checkbox', { name: 'Mengaji' })).toBeInTheDocument();
  });

  it('mengubah kategori mata pelajaran tersimpan dan memperbarui kolom Kategori di tabel', async () => {
    useFakeBackend();
    const user = await openSubjects();

    await user.click(screen.getByRole('button', { name: 'Ubah Matematika' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ubah mata pelajaran' });
    await user.click(within(dialog).getByLabelText(/^Kategori/));
    await user.click(await screen.findByRole('option', { name: 'Lainnya' }));
    await user.click(within(dialog).getByRole('button', { name: 'Simpan' }));

    expect(await screen.findByText('Mata pelajaran berhasil diperbarui')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ubah mata pelajaran' })).not.toBeInTheDocument());

    const table = screen.getByRole('table', { name: 'Daftar mata pelajaran' });
    const mathRow = within(table).getByText('Matematika').closest('tr');
    expect(mathRow).not.toBeNull();
    expect(within(mathRow as HTMLTableRowElement).getByText('Lainnya')).toBeInTheDocument();
  });
});
