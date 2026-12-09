import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { TEST_ONLY_CREDENTIALS } from '@mumtaz/contracts/fixtures';
import { createFakeBackend } from '../fake-api/fake-backend';
import { loginStaff, renderApp, useFakeBackend } from '../render';

async function submitParentLogin(code: string, route = '/login/orang-tua') {
  renderApp(route);
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText(/ID Akses Orang Tua/), code);
  await user.click(screen.getByRole('button', { name: 'Masuk' }));
  return user;
}

describe('Wajib ganti ID Akses Orang Tua saat login pertama', () => {
  it('mengunci menu sidebar, tab bawah, pencarian & muat ulang lalu membuka Beranda setelah ID Akses pribadi disimpan', async () => {
    useFakeBackend(createFakeBackend({ passwordRequired: true }));
    const user = await submitParentLogin('MUMTAZ-DEMO-PARENT-ACCESS-ONLY');

    expect(await screen.findByText('Ganti ID Akses untuk melanjutkan')).toBeInTheDocument();

    const sidebarNav = screen.getByRole('navigation', { name: 'Navigasi utama' });
    for (const name of ['Beranda', 'Catatan Belajar', 'Tagihan']) {
      expect(within(sidebarNav).getByRole('button', { name })).toBeDisabled();
    }
    expect(within(sidebarNav).getByRole('link', { name: 'Profil' })).toBeInTheDocument();

    const bottomNav = screen.getByRole('navigation', { name: 'Navigasi bawah' });
    for (const name of ['Beranda', 'Catatan', 'Tagihan']) {
      expect(within(bottomNav).getByRole('button', { name })).toBeDisabled();
    }

    const banner = screen.getByRole('banner');
    expect(within(banner).getByRole('button', { name: 'Cari menu' })).toBeDisabled();
    expect(within(banner).getByRole('button', { name: 'Muat ulang data' })).toBeDisabled();

    // Konfirmasi tidak cocok -> tetap terkunci.
    await user.type(screen.getByLabelText(/^ID Akses saat ini/), 'MUMTAZ-DEMO-PARENT-ACCESS-ONLY');
    await user.type(screen.getByLabelText(/^ID Akses baru/), 'Sari@2026');
    await user.type(screen.getByLabelText(/^Konfirmasi ID Akses baru/), 'Berbeda@2026');
    const submit = screen.getByRole('button', { name: 'Simpan dan lanjutkan ke Beranda' });
    await user.click(submit);
    expect(await screen.findByText('Konfirmasi ID Akses tidak sama')).toBeInTheDocument();
    expect(within(sidebarNav).getByRole('button', { name: 'Beranda' })).toBeDisabled();

    // Perbaiki konfirmasi -> berhasil, pindah ke Beranda & semua menu terbuka.
    await user.clear(screen.getByLabelText(/^Konfirmasi ID Akses baru/));
    await user.type(screen.getByLabelText(/^Konfirmasi ID Akses baru/), 'Sari@2026');
    await user.click(submit);

    expect(await screen.findByRole('heading', { name: 'Beranda', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('ID Akses berhasil diganti')).toBeInTheDocument();
    expect(within(screen.getByRole('navigation', { name: 'Navigasi utama' })).getByRole('link', { name: 'Beranda' })).toBeInTheDocument();
    expect(within(screen.getByRole('navigation', { name: 'Navigasi bawah' })).getByRole('link', { name: 'Beranda' })).toBeInTheDocument();
  });

  it('validasi aturan format, kode saat ini salah, dan benturan dengan wali lain tetap di Profil; sesi dicabut kembali ke login', async () => {
    const backend = useFakeBackend(
      createFakeBackend({
        passwordRequired: true,
        parentAccessCodes: { 'other-parent-id': 'Budi@2026' },
      }),
    );
    const user = await submitParentLogin('MUMTAZ-DEMO-PARENT-ACCESS-ONLY');
    await screen.findByText('Ganti ID Akses untuk melanjutkan');

    const currentInput = screen.getByLabelText(/^ID Akses saat ini/);
    const nextInput = screen.getByLabelText(/^ID Akses baru/);
    const confirmInput = screen.getByLabelText(/^Konfirmasi ID Akses baru/);
    const submit = screen.getByRole('button', { name: 'Simpan dan lanjutkan ke Beranda' });

    // Format lemah (tanpa simbol).
    await user.type(currentInput, 'SALAH-KODE');
    await user.type(nextInput, 'Sari2026');
    await user.type(confirmInput, 'Sari2026');
    await user.click(submit);
    expect(await screen.findByText(/ID Akses baru harus mengandung minimal 1 simbol/i)).toBeInTheDocument();

    // ID Akses saat ini salah -> 422 dari server.
    await user.clear(nextInput);
    await user.clear(confirmInput);
    await user.type(nextInput, 'Sari@2026');
    await user.type(confirmInput, 'Sari@2026');
    await user.click(submit);
    expect(await screen.findByText('ID Akses saat ini tidak sesuai')).toBeInTheDocument();

    // Duplikat dengan wali lain -> 409 CONFLICT pada field new_access_code.
    await user.clear(currentInput);
    await user.clear(nextInput);
    await user.clear(confirmInput);
    await user.type(currentInput, 'MUMTAZ-DEMO-PARENT-ACCESS-ONLY');
    await user.type(nextInput, 'Budi@2026');
    await user.type(confirmInput, 'Budi@2026');
    await user.click(submit);
    expect(await screen.findByText('ID Akses tidak dapat digunakan. Pilih kombinasi lain.')).toBeInTheDocument();

    // Sesi dicabut -> kembali ke halaman login Orang Tua.
    backend.revokeSession();
    await user.clear(nextInput);
    await user.clear(confirmInput);
    await user.type(nextInput, 'Sari@2026');
    await user.type(confirmInput, 'Sari@2026');
    await user.click(submit);
    expect(await screen.findByLabelText(/ID Akses Orang Tua/)).toBeInTheDocument();
  });
});

describe('Ganti ID Akses mandiri dari Sidebar dan Menu Akun Orang Tua', () => {
  it('dapat membuka Profil dari Sidebar dan Menu Akun, mengganti ID Akses, lalu login ulang dengan ID baru', async () => {
    useFakeBackend();
    const user = await submitParentLogin('MUMTAZ-DEMO-PARENT-ACCESS-ONLY');
    await screen.findByRole('heading', { name: 'Beranda', level: 1 });

    // 1. Akses lewat Menu Akun di header.
    await user.click(screen.getByRole('button', { name: /^Menu akun/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Profil' }));
    expect(await screen.findByRole('heading', { name: 'Profil', level: 1 })).toBeInTheDocument();

    // 2. Kembali ke Beranda lalu buka lewat Sidebar.
    const sidebarNav = screen.getByRole('navigation', { name: 'Navigasi utama' });
    await user.click(within(sidebarNav).getByRole('link', { name: 'Beranda' }));
    await screen.findByRole('heading', { name: 'Beranda', level: 1 });
    await user.click(within(sidebarNav).getByRole('link', { name: 'Profil' }));
    expect(await screen.findByRole('heading', { name: 'Profil', level: 1 })).toBeInTheDocument();

    // 3. Ganti ID Akses secara mandiri.
    await user.type(screen.getByLabelText(/^ID Akses lama/), 'MUMTAZ-DEMO-PARENT-ACCESS-ONLY');
    await user.type(screen.getByLabelText(/^ID Akses baru/), 'IbuSari#26');
    await user.type(screen.getByLabelText(/^Konfirmasi ID Akses baru/), 'IbuSari#26');
    await user.click(screen.getByRole('button', { name: 'Simpan ID Akses' }));

    expect(await screen.findByText('ID Akses berhasil diganti')).toBeInTheDocument();

    // 4. Keluar lalu masuk kembali memakai ID Akses baru.
    await user.click(screen.getByRole('button', { name: /^Menu akun/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Keluar' }));
    await user.type(await screen.findByLabelText(/ID Akses Orang Tua/), 'IbuSari#26');
    await user.click(screen.getByRole('button', { name: 'Masuk' }));
    expect(await screen.findByRole('heading', { name: 'Beranda', level: 1 })).toBeInTheDocument();
  });
});

describe('Admin Master Data Orang Tua: informasi wajib ganti ID Akses', () => {
  it('dialog rotasi ID Akses menampilkan kode baru dan menjelaskan kewajiban membuat ID Akses pribadi saat login', async () => {
    useFakeBackend();
    renderApp('/login/admin');
    const user = await loginStaff('admin.demo', TEST_ONLY_CREDENTIALS.adminPassword);
    await user.click(await screen.findByRole('link', { name: 'Master Data' }));
    await screen.findByRole('heading', { name: 'Master Data', level: 1 });
    const submenu = await screen.findByRole('navigation', { name: 'Submenu Master Data' });
    await user.click(within(submenu).getByRole('link', { name: 'Orang Tua/Wali' }));

    await user.click(await screen.findByRole('button', { name: 'Rotasi ID akses Sari' }));
    const confirm = await screen.findByRole('dialog', { name: 'Rotasi ID Akses?' });
    await user.click(within(confirm).getByRole('button', { name: 'Rotasi kode' }));

    const issued = await screen.findByRole('dialog', { name: 'ID Akses Orang Tua' });
    expect(within(issued).getByText(/wajib membuat ID Akses pribadi di menu Profil/i)).toBeInTheDocument();
    await user.click(within(issued).getByRole('button', { name: 'Saya sudah menyimpan kode' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
