import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { SESSION_IDS, STUDENT_IDS } from '@mumtaz/contracts/fixtures';
import { choosePeriod, renderApp, useFakeBackend } from '../render';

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

describe('Tagihan Orang Tua', () => {
  it('menampilkan total, jumlah sesi, dan rincian sesi anak sendiri', async () => {
    useFakeBackend();
    await openParentBilling();
    await choosePeriod('2026-10');

    const table = await screen.findByRole('table', { name: 'Rincian tagihan Aisyah Oktober 2026' });
    expect(within(table).getAllByRole('row')).toHaveLength(4); // header + 2 sesi + total
    expect(within(table).getByText('2 sesi')).toBeInTheDocument();
    const remainingCard = screen.getByText('Sisa tagihan').closest('div');
    expect(remainingCard).toHaveTextContent(/Rp\s?180\.000/);
    expect(remainingCard).toHaveTextContent('Belum lunas');
    expect(remainingCard).toHaveTextContent(/Subtotal Rp\s?180\.000/);
    const paidCard = screen.getByText('Sudah dibayar').closest('div');
    expect(paidCard).toHaveTextContent(/Rp\s?0/);
    expect(paidCard).toHaveTextContent('Belum ada pembayaran');
    // Bulan lalu tanpa sesi tertunda: tidak ada label sementara.
    expect(screen.queryByText(/masih sementara/)).not.toBeInTheDocument();
    // Tanpa unduh invoice untuk orang tua.
    expect(screen.queryByRole('button', { name: /Unduh/ })).not.toBeInTheDocument();
  });

  it('memberi tahu sesi yang masih menunggu validasi (tanpa nominal)', async () => {
    useFakeBackend();
    await openParentBilling('MUMTAZ-DEMO-PARENT-B-ACCESS-ONLY');
    await choosePeriod('2026-10');
    expect(await screen.findByText('2 sesi masih menunggu validasi dan belum masuk tagihan.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Sisa tagihan').closest('div')).toHaveTextContent(/Rp\s?80\.000/));
  });

  it('bulan berjalan: label tagihan sementara; tanpa sesi tampil keadaan kosong', async () => {
    useFakeBackend();
    await openParentBilling();
    expect(await screen.findByText('Tagihan bulan ini masih sementara')).toBeInTheDocument();
    expect(screen.getByText('Tagihan sementara')).toBeInTheDocument();
    expect(screen.getByText('Belum ada tagihan')).toBeInTheDocument();
  });

  it('bulan yang sudah ditandai lunas menampilkan status lunas dan tanggal bayar', async () => {
    const backend = useFakeBackend();
    backend.markPaid(STUDENT_IDS.murid1, '2026-10', '2026-11-03');
    await openParentBilling();
    await choosePeriod('2026-10');
    const remainingCard = screen.getByText('Sisa tagihan').closest('div');
    await waitFor(() => expect(remainingCard).toHaveTextContent('Lunas · 3 Nov 2026'));
    expect(remainingCard).toHaveTextContent(/Rp\s?0/);
    expect(remainingCard).toHaveTextContent(/Subtotal Rp\s?180\.000/);
    const paidCard = screen.getByText('Sudah dibayar').closest('div');
    expect(paidCard).toHaveTextContent(/Rp\s?180\.000/);
    expect(paidCard).toHaveTextContent('Terakhir 3 Nov 2026');
  });

  it('bulan tanpa sesi ditagihkan tidak menampilkan status lunas', async () => {
    useFakeBackend();
    await openParentBilling();
    await screen.findByText('Belum ada tagihan');
    expect(screen.queryByText('Belum lunas')).not.toBeInTheDocument();
  });

  it('sebagian sesi lunas menampilkan sisa tagihan, sudah dibayar, dan status per sesi', async () => {
    const backend = useFakeBackend();
    backend.markPaid(STUDENT_IDS.murid1, '2026-10', '2026-11-03', [SESSION_IDS.s01]);
    await openParentBilling();
    await choosePeriod('2026-10');

    const remainingCard = screen.getByText('Sisa tagihan').closest('div');
    await waitFor(() => expect(remainingCard).toHaveTextContent('1/2 lunas'));
    expect(remainingCard).toHaveTextContent(/Rp\s?90\.000/);
    expect(remainingCard).toHaveTextContent(/Subtotal Rp\s?180\.000/);

    const paidCard = screen.getByText('Sudah dibayar').closest('div');
    expect(paidCard).toHaveTextContent(/Rp\s?90\.000/);
    expect(paidCard).toHaveTextContent('Terakhir 3 Nov 2026');

    const sessionCard = screen.getByText('Sesi ditagihkan').closest('div');
    expect(sessionCard).toHaveTextContent('1 lunas · 1 belum');

    const table = screen.getByRole('table', { name: 'Rincian tagihan Aisyah Oktober 2026' });
    expect(within(table).getByText('Lunas · 3 Nov 2026')).toBeInTheDocument();
    expect(within(table).getByText('Belum lunas')).toBeInTheDocument();
  });
});
