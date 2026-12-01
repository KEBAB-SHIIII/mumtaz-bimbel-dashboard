import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { TEST_ONLY_CREDENTIALS } from '@mumtaz/contracts/fixtures';
import { loginStaff, renderApp, useFakeBackend } from '../render';

const HEADING = { name: 'Halaman Tidak Ditemukan', level: 1 } as const;

describe('Halaman 404', () => {
  it('salah ketik alamat login → 404, bukan dialihkan ke login Orang Tua', async () => {
    useFakeBackend();
    for (const route of ['/login/admn', '/logn', '/login/ortu']) {
      renderApp(route);
      expect(await screen.findByRole('heading', HEADING)).toBeInTheDocument();
      cleanup();
    }
  });

  it('tanpa sesi: tautan ke landing page & login Orang Tua saja, tanpa portal Admin/Tutor', async () => {
    useFakeBackend();
    renderApp('/alamat-asal');
    await screen.findByRole('heading', HEADING);
    expect(await screen.findByRole('link', { name: 'Masuk sebagai Orang Tua' })).toHaveAttribute('href', '/login/orang-tua');
    expect(screen.getByRole('link', { name: 'Kembali ke beranda' })).toHaveAttribute('href', expect.stringContaining('mumtaz-bimbel-landing-page'));
    expect(screen.queryByRole('link', { name: /admin|tutor/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Cari halaman' })).not.toBeInTheDocument();
  });

  it('sudah login: cari halaman milik role lalu buka; ada tautan kembali ke dashboard', async () => {
    useFakeBackend();
    renderApp('/login/admin');
    await loginStaff('admin.demo', TEST_ONLY_CREDENTIALS.adminPassword);
    await screen.findByRole('heading', { name: 'Dashboard', level: 1 });
    cleanup();

    renderApp('/admin/halaman-lama');
    await screen.findByRole('heading', HEADING);
    expect(await screen.findByRole('link', { name: 'Kembali ke Dashboard' })).toHaveAttribute('href', '/admin');
    // URL diketik langsung: tidak ada halaman sebelumnya di aplikasi.
    expect(screen.queryByRole('button', { name: 'Halaman sebelumnya' })).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.type(screen.getByRole('combobox', { name: 'Cari halaman' }), 'honor');
    await user.click(await screen.findByRole('option', { name: /Honor Tutor/ }));
    expect(await screen.findByRole('heading', { name: 'Honor Tutor', level: 1 })).toBeInTheDocument();
  });
});
