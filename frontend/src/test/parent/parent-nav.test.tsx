import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderApp, useFakeBackend } from '../render';

async function loginParent(route = '/login/orang-tua') {
  renderApp(route);
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText(/ID Akses Orang Tua/), 'MUMTAZ-DEMO-PARENT-ACCESS-ONLY');
  await user.click(screen.getByRole('button', { name: 'Masuk' }));
  await screen.findByRole('heading', { name: 'Beranda', level: 1 });
  return user;
}

beforeEach(() => {
  useFakeBackend();
});

describe('Navigasi portal Orang Tua (sidebar + drawer)', () => {
  it('sidebar berisi Beranda, Catatan Belajar, Tagihan & Profil dengan tema parent', async () => {
    await loginParent();
    const nav = screen.getByRole('navigation', { name: 'Navigasi utama' });
    expect(within(nav).getAllByRole('link').map((link) => link.textContent)).toEqual(['Beranda', 'Catatan Belajar', 'Tagihan', 'Profil']);
    expect(document.documentElement.dataset.appRole).toBe('parent');
  });

  it('HP/tablet memakai tombol Buka menu drawer seperti Admin/Tutor dan tanpa navigasi bawah', async () => {
    const user = await loginParent();
    expect(screen.queryByRole('navigation', { name: 'Navigasi bawah' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Buka menu' }));
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Beranda',
      'Catatan Belajar',
      'Tagihan',
      'Profil',
    ]);
    await user.click(within(drawer).getByRole('link', { name: 'Catatan Belajar' }));
    expect(await screen.findByRole('heading', { name: 'Catatan Belajar', level: 1 })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('keluar lewat menu avatar di header', async () => {
    const user = await loginParent();
    await user.click(screen.getByRole('button', { name: /^Menu akun/ }));
    expect(await screen.findByRole('menuitem', { name: 'Profil' })).toBeInTheDocument();
    await user.click(await screen.findByRole('menuitem', { name: 'Keluar' }));
    expect(await screen.findByLabelText(/ID Akses Orang Tua/)).toBeInTheDocument();
  });

  it('tautan lama /mata-pelajaran dialihkan ke Beranda dengan query utuh', async () => {
    await loginParent('/orang-tua-murid/mata-pelajaran?period=2026-10');
    await waitFor(() => expect(screen.getByLabelText('Periode')).toHaveTextContent('Oktober 2026'));
  });
});
