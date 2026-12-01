import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { STUDENT_IDS } from '@mumtaz/contracts/fixtures';
import { renderApp, useFakeBackend } from '../render';

async function openParentBilling(accessCode = 'MUMTAZ-DEMO-PARENT-ACCESS-ONLY') {
  renderApp('/login/orang-tua');
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText(/ID Akses Orang Tua/), accessCode);
  await user.click(screen.getByRole('button', { name: 'Masuk' }));
  await screen.findByRole('heading', { name: 'Beranda', level: 1 });
  const nav = screen.getByRole('navigation', { name: 'Navigasi utama' });
  await user.click(within(nav).getByRole('link', { name: 'Tagihan' }));
  await screen.findByRole('heading', { name: 'Tagihan', level: 1 });
  return user;
}

const card = (month: string) => {
  const section = screen.getByRole('heading', { name: month, level: 2 }).closest('section');
  if (!section) throw new Error(`kartu ${month} tidak ada`);
  return section;
};

describe('Tagihan Orang Tua (tab Belum lunas / Lunas)', () => {
  it('tab Belum lunas berisi tagihan per bulan (terbaru dulu); rincian sesi dimuat saat dibuka; tanpa pemilih periode', async () => {
    useFakeBackend();
    const user = await openParentBilling();
    expect(await screen.findByRole('tab', { name: 'Belum lunas (2)' })).toHaveAttribute('aria-selected', 'true');
    const months = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(months).toEqual(['November 2026', 'Oktober 2026']);
    expect(screen.queryByLabelText('Periode')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Unduh/ })).not.toBeInTheDocument();

    const october = card('Oktober 2026');
    expect(october).toHaveTextContent(/Rp\s?180\.000/);
    expect(within(october).getByText('Belum lunas')).toBeInTheDocument();
    await user.click(within(october).getByRole('button', { name: /Rincian sesi/ }));
    const table = await screen.findByRole('table', { name: 'Rincian tagihan Aisyah Oktober 2026' });
    expect(within(table).getAllByRole('row')).toHaveLength(4); // header + 2 sesi + total

    await user.click(screen.getByRole('tab', { name: 'Lunas (0)' }));
    expect(await screen.findByText('Belum ada tagihan lunas')).toBeInTheDocument();
  });

  it('bulan yang sudah ditandai lunas pindah ke tab Lunas dengan tanggal bayar', async () => {
    const backend = useFakeBackend();
    backend.markPaid(STUDENT_IDS.murid1, '2026-10', '2026-11-03');
    const user = await openParentBilling();
    expect(await screen.findByRole('tab', { name: 'Belum lunas (1)' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Oktober 2026', level: 2 })).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Lunas (1)' }));
    await waitFor(() => expect(card('Oktober 2026')).toHaveTextContent('Lunas · 3 Nov 2026'));
  });

  it('sesi masih menunggu validasi ditampilkan tanpa nominal', async () => {
    useFakeBackend();
    await openParentBilling('MUMTAZ-DEMO-PARENT-B-ACCESS-ONLY');
    await screen.findByRole('tab', { name: /Belum lunas/ });
    expect(card('Oktober 2026')).toHaveTextContent('2 sesi masih menunggu validasi');
  });
});
