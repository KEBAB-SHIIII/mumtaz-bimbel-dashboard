import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TEST_ONLY_CREDENTIALS, TUTOR_IDS } from '@mumtaz/contracts/fixtures';
import { choosePeriod, loginStaff, openAt, renderApp, useFakeBackend } from '../render';

afterEach(() => vi.restoreAllMocks());

async function openAs(username: string, password: string, menu: string, period: string) {
  renderApp(username === 'admin.demo' ? '/login/admin' : '/login/tutor');
  const user = await loginStaff(username, password);
  await user.click(await screen.findByRole('link', { name: menu }));
  // Tunggu halaman tujuan (lazy route) agar dropdown Periode bukan milik Dashboard.
  await screen.findByRole('heading', { name: menu, level: 1 });
  await choosePeriod(period);
  return user;
}

describe('Honor Tutor (Admin)', () => {
  it('tiga metrik bulan ini + rincian per tutor: sesi valid, kotor, potongan admin, bersih', async () => {
    useFakeBackend();
    const user = await openAs('admin.demo', TEST_ONLY_CREDENTIALS.adminPassword, 'Honor Tutor', '2026-10');

    // Fixture Okt: kotor Rp340.000, potongan Rp50.000 (2 × Rp15.000 + 2 × Rp10.000), gaji Rp290.000.
    const metric = async (label: string) => (await screen.findByText(label)).closest('div');
    expect(await metric('Total pendapatan kotor')).toHaveTextContent(/Rp\s?340\.000/);
    expect(await metric('Total pendapatan bersih')).toHaveTextContent(/Rp\s?50\.000/);
    expect(await metric('Total gaji yang harus dibayarkan')).toHaveTextContent(/Rp\s?290\.000/);

    const farhan = (await screen.findByRole('heading', { name: 'Farhan' })).closest('section');
    if (!farhan) throw new Error('kartu Farhan tidak ada');
    // Farhan: 2 × Rp90.000 + Rp80.000 = Rp260.000; potongan Rp40.000; bersih Rp220.000.
    expect(within(farhan).getByText('Total pendapatan bersih tutor').parentElement).toHaveTextContent(/Rp\s?220\.000/);
    expect(within(farhan).getByText('Jumlah sesi valid').parentElement).toHaveTextContent('3 sesi');
    expect(within(farhan).getByText('Subtotal (kotor)').parentElement).toHaveTextContent(/Rp\s?260\.000/);
    expect(within(farhan).getByText('Potongan admin').parentElement).toHaveTextContent(/Rp\s?40\.000/);

    await user.click(within(farhan).getByRole('button', { name: /Rincian sesi \(5\)/ }));
    const table = within(farhan).getByRole('table', { name: 'Rincian sesi Farhan' });
    expect(within(table).getAllByRole('row').slice(1)).toHaveLength(5);
    // Kolom tarif = tarif les (kotor); tidak ada kolom "Nilai".
    expect(within(table).getByRole('columnheader', { name: 'Tarif (kotor)' })).toBeInTheDocument();
    expect(within(table).queryByRole('columnheader', { name: 'Nilai' })).not.toBeInTheDocument();
    expect(within(table).getAllByText('Tidak dihitung')).toHaveLength(2);
    // Nama siswa dan kelas lengkap tampil bersama, mis. "Aisyah (3 SD)".
    for (const row of within(table).getAllByRole('row').slice(1)) {
      expect((row as HTMLTableRowElement).cells[1]).toHaveTextContent(/^.+ \((PAUD|TK|[1-6] (SD|SMP|SMA))\)$/);
    }
    // Tampilan mobile (< md): daftar kartu per sesi dengan nomor urut, siswa, mapel, validitas, dan nominal.
    const mobileList = within(farhan).getByRole('list', { name: 'Rincian sesi Farhan' });
    expect(mobileList).toHaveClass('md:hidden');
    expect(within(mobileList).getAllByRole('listitem')).toHaveLength(5);
    expect(within(mobileList).getByText('#1')).toBeInTheDocument();
    expect(within(mobileList).getAllByText('Tarif (kotor)')).toHaveLength(5);
    expect(within(mobileList).getAllByText('Tidak dihitung')).toHaveLength(2);
  });

  it('tandai dibayarkan -> badge Sudah dibayarkan & filter; batalkan pembayaran -> kembali Belum dibayarkan', async () => {
    useFakeBackend();
    const user = await openAs('admin.demo', TEST_ONLY_CREDENTIALS.adminPassword, 'Honor Tutor', '2026-10');
    const farhan = () => {
      const section = screen.getByRole('heading', { name: 'Farhan' }).closest('section');
      if (!section) throw new Error('kartu Farhan tidak ada');
      return section;
    };

    await screen.findByRole('heading', { name: 'Farhan' });
    expect(within(farhan()).getByText('Belum dibayarkan')).toBeInTheDocument();

    await user.click(within(farhan()).getByRole('button', { name: 'Tandai dibayarkan Farhan' }));
    const dialog = await screen.findByRole('dialog', { name: 'Tandai gaji sudah dibayarkan' });
    expect(within(dialog).getByLabelText(/Tanggal bayar/)).toHaveValue(
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date()),
    );
    await user.click(within(dialog).getByRole('button', { name: 'Tandai dibayarkan' }));
    await waitFor(() => expect(within(farhan()).getByText(/^Sudah dibayarkan · /)).toBeInTheDocument());

    const netCard = screen.getByText('Total gaji yang harus dibayarkan').closest('div');
    expect(netCard).toHaveTextContent(/Dibayarkan\s+Rp\s?220\.000/);
    expect(netCard).toHaveTextContent(/Sisa\s+Rp\s?70\.000/);

    await user.click(screen.getByRole('radio', { name: 'Sudah dibayarkan' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Noreen' })).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'Farhan' })).toBeInTheDocument();

    await user.click(within(farhan()).getByRole('button', { name: 'Batalkan pembayaran Farhan' }));
    const confirm = await screen.findByRole('dialog', { name: 'Batalkan status dibayarkan?' });
    await user.click(within(confirm).getByRole('button', { name: 'Batalkan pembayaran' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Farhan' })).not.toBeInTheDocument());

    await user.click(screen.getByRole('radio', { name: 'Semua' }));
    expect(await screen.findByRole('heading', { name: 'Farhan' })).toBeInTheDocument();
    expect(within(farhan()).getByText('Belum dibayarkan')).toBeInTheDocument();
  });

  it('Admin dapat mengunduh slip gaji PDF bersih meskipun status masih Belum dibayarkan', async () => {
    useFakeBackend();
    const createUrl = vi.fn(() => 'blob:slip-admin');
    Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe('Slip Gaji Farhan - Oktober 2026.pdf');
    });

    const user = await openAs('admin.demo', TEST_ONLY_CREDENTIALS.adminPassword, 'Honor Tutor', '2026-10');
    const farhan = (await screen.findByRole('heading', { name: 'Farhan' })).closest('section');
    if (!farhan) throw new Error('kartu Farhan tidak ada');
    expect(within(farhan).getByText('Belum dibayarkan')).toBeInTheDocument();

    await user.click(within(farhan).getByRole('button', { name: 'Unduh slip gaji PDF Farhan' }));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect(createUrl).toHaveBeenCalledTimes(1);
  });
});

describe('Honor Saya (Tutor)', () => {
  it('hanya pendapatan bersih milik tutor login (tanpa tarif kotor & potongan)', async () => {
    useFakeBackend();
    await openAs('noreen', TEST_ONLY_CREDENTIALS.tutorPassword, 'Honor Saya', '2026-10');
    // Noreen Okt: 1 sesi valid → Rp80.000 − Rp10.000 = Rp70.000.
    expect((await screen.findByText('Pendapatan bersih bulan ini')).closest('div')).toHaveTextContent(/Rp\s?70\.000/);
    const table = await screen.findByRole('table', { name: 'Rincian honor per sesi' });
    expect(within(table).getAllByRole('row').slice(1)).toHaveLength(4);
    expect(within(table).getByRole('columnheader', { name: 'Honor (bersih)' })).toBeInTheDocument();
    const mobileList = screen.getByRole('list', { name: 'Rincian honor per sesi' });
    expect(mobileList).toHaveClass('md:hidden');
    expect(within(mobileList).getAllByRole('listitem')).toHaveLength(4);
    expect(within(mobileList).getByText('#1')).toBeInTheDocument();
    expect(within(mobileList).getAllByText('Honor (bersih)')).toHaveLength(4);
    expect(within(mobileList).getByText(/Rp\s?70\.000/)).toBeInTheDocument();
    expect(within(mobileList).getAllByText('Tidak dihitung')).toHaveLength(3);
    expect(screen.queryByText(/80\.000|kotor|Potongan/)).not.toBeInTheDocument();
    expect(screen.queryByText('Farhan')).not.toBeInTheDocument();
  });

  it('Opsi 1: sebelum dibayarkan tombol Unduh slip gaji belum tampil di Dashboard maupun Honor Saya', async () => {
    useFakeBackend();
    const user = await openAt('/tutor?period=2026-10', 'noreen', TEST_ONLY_CREDENTIALS.tutorPassword);
    await screen.findByRole('heading', { name: 'Dashboard', level: 1 });
    expect(await screen.findByText('Belum dibayarkan')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Unduh slip gaji/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Honor Saya' }));
    await screen.findByRole('heading', { name: 'Honor Saya', level: 1 });
    await choosePeriod('2026-10');
    expect(await screen.findByText('Belum dibayarkan')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Unduh slip gaji/i })).not.toBeInTheDocument();
  });

  it('Opsi 1: setelah Admin menandai dibayarkan, Tutor melihat status dan dapat mengunduh Slip Gaji PDF dari Dashboard & Honor Saya', async () => {
    const backend = useFakeBackend();
    backend.markPayrollPaid(TUTOR_IDS.tutorB, '2026-10', '2026-11-02');
    const createUrl = vi.fn(() => 'blob:slip-tutor');
    Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe('Slip Gaji Noreen - Oktober 2026.pdf');
    });

    const user = await openAt('/tutor?period=2026-10', 'noreen', TEST_ONLY_CREDENTIALS.tutorPassword);
    await screen.findByRole('heading', { name: 'Dashboard', level: 1 });
    expect(await screen.findByText(/^Sudah dibayarkan · 2 Nov 2026$/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Unduh slip gaji/i }));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Honor Saya' }));
    await screen.findByRole('heading', { name: 'Honor Saya', level: 1 });
    await choosePeriod('2026-10');
    expect(await screen.findByText(/^Sudah dibayarkan · 2 Nov 2026$/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Unduh slip gaji/i }));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(2));
    expect(createUrl).toHaveBeenCalledTimes(2);
  });
});
