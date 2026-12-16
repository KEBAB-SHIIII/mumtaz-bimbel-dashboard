import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { PARENT_ACCESS_CODE_MIN_LENGTH } from '@mumtaz/contracts';
import { choosePeriod, renderApp, useFakeBackend } from '../render';

async function loginParentA(route = '/login/orang-tua') {
  renderApp(route);
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText(/ID Akses Orang Tua/), 'MUMTAZ-DEMO-PARENT-ACCESS-ONLY');
  await user.click(screen.getByRole('button', { name: 'Masuk' }));
  await screen.findByRole('heading', { name: 'Beranda', level: 1 });
  return user;
}

describe('Helper Popover Portal Orang Tua', () => {
  it('Beranda menampilkan 4 helper kontekstual serta membuka & menutup tiap popover tanpa merusak region', async () => {
    useFakeBackend();
    const user = await loginParentA();
    await choosePeriod('2026-10');

    expect(await screen.findByRole('list', { name: 'Ringkasan bulan ini' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Ringkasan tutor Oktober' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Sesi terakhir' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Pelajaran bulan ini' })).toBeInTheDocument();

    const cases: Array<[string, RegExp]> = [
      ['Bantuan: Ringkasan bulan ini', /hanya menghitung sesi yang sudah diverifikasi/i],
      ['Bantuan: Ringkasan tutor bulanan', /Perbarui ringkasan/i],
      ['Bantuan: Sesi terakhir', /5 sesi terverifikasi terbaru/i],
      ['Bantuan: Pelajaran bulan ini', /panjang garis/i],
    ];

    for (const [buttonName, pattern] of cases) {
      const btn = screen.getByRole('button', { name: buttonName });
      await user.click(btn);
      expect(await screen.findByText(pattern)).toBeInTheDocument();
      await user.keyboard('{Escape}');
      await waitFor(() => expect(btn).toHaveAttribute('aria-expanded', 'false'));
    }
  });

  it('Catatan Belajar menampilkan helper Semua sesi', async () => {
    useFakeBackend();
    const user = await loginParentA();
    const nav = screen.getByRole('navigation', { name: 'Navigasi utama' });
    await user.click(within(nav).getByRole('link', { name: 'Catatan Belajar' }));
    await screen.findByRole('heading', { name: 'Catatan Belajar', level: 1 });
    await choosePeriod('2026-10');

    expect(await screen.findByRole('heading', { name: 'Semua sesi', level: 2 })).toBeInTheDocument();
    const btn = screen.getByRole('button', { name: 'Bantuan: Semua sesi' });
    await user.click(btn);
    expect(await screen.findByText(/membaca poin kelebihan, hal yang perlu dilatih, dan fokus berikutnya/i)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(btn).toHaveAttribute('aria-expanded', 'false'));
  });

  it('Tagihan menampilkan helper Tagihan bulanan dan Rincian sesi', async () => {
    useFakeBackend();
    const user = await loginParentA();
    const nav = screen.getByRole('navigation', { name: 'Navigasi utama' });
    await user.click(within(nav).getByRole('link', { name: 'Tagihan' }));
    await screen.findByRole('heading', { name: 'Tagihan', level: 1 });
    await choosePeriod('2026-10');

    await screen.findByRole('table', { name: 'Rincian tagihan Aisyah Oktober 2026' });

    const monthlyBtn = screen.getByRole('button', { name: 'Bantuan: Tagihan bulanan' });
    await user.click(monthlyBtn);
    expect(await screen.findByText(/pembayaran resmi melalui Admin/i)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(monthlyBtn).toHaveAttribute('aria-expanded', 'false'));

    const linesBtn = screen.getByRole('button', { name: 'Bantuan: Rincian sesi' });
    await user.click(linesBtn);
    expect(await screen.findByText(/jenjang kelas anak saat sesi berlangsung/i)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(linesBtn).toHaveAttribute('aria-expanded', 'false'));
  });

  it('Profil Orang Tua menampilkan helper Data akun dan Ganti ID Akses dengan tombol type="button"', async () => {
    useFakeBackend();
    const user = await loginParentA();
    const nav = screen.getByRole('navigation', { name: 'Navigasi utama' });
    await user.click(within(nav).getByRole('link', { name: 'Profil' }));
    await screen.findByRole('heading', { name: 'Profil', level: 1 });

    expect(screen.getByRole('heading', { name: 'Data akun', level: 2 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ganti ID Akses', level: 2 })).toBeInTheDocument();

    const accountBtn = screen.getByRole('button', { name: 'Bantuan: Data akun' });
    expect(accountBtn).toHaveAttribute('type', 'button');
    await user.click(accountBtn);
    expect(await screen.findByText(/rotasi ID Akses/i)).toBeInTheDocument();
    await user.keyboard('{Escape}');

    const codeBtn = screen.getByRole('button', { name: 'Bantuan: Ganti ID Akses' });
    expect(codeBtn).toHaveAttribute('type', 'button');
    await user.click(codeBtn);
    expect(
      await screen.findByText(new RegExp(`Minimal ${PARENT_ACCESS_CODE_MIN_LENGTH} karakter dengan gabungan huruf besar`)),
    ).toBeInTheDocument();
    // Tidak memicu error validasi submit form saat tombol ? diklik.
    expect(screen.queryByText(/wajib diisi/i)).not.toBeInTheDocument();
  });
});
