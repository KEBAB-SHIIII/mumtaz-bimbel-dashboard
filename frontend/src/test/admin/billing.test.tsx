import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TEST_ONLY_CREDENTIALS } from '@mumtaz/contracts/fixtures';
import { choosePeriod, loginStaff, openAt, renderApp, useFakeBackend } from '../render';

async function openBilling(period: string) {
  renderApp('/login/admin');
  const user = await loginStaff('admin.demo', TEST_ONLY_CREDENTIALS.adminPassword);
  await user.click(await screen.findByRole('link', { name: 'Penagihan' }));
  await screen.findByRole('heading', { name: 'Penagihan Orang Tua', level: 1 });
  await choosePeriod(period);
  return user;
}

afterEach(() => vi.restoreAllMocks());

describe('Penagihan Orang Tua', () => {
  it('kartu per orang tua: nama orang tua, anak terhubung, subtotal per anak, dan total keseluruhan', async () => {
    useFakeBackend();
    const user = await openBilling('2026-10');
    const card = (await screen.findByRole('heading', { name: 'Sari', level: 2 })).closest('section');
    if (!card) throw new Error('kartu tagihan Sari tidak ada');
    expect(within(card).getByText(/Anak:\s*Aisyah/)).toBeInTheDocument();
    expect(within(card).queryByRole('table')).not.toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: /Rincian sesi/ }));

    // Tunggu data Oktober (data bulan sebelumnya tampil sementara saat periode diganti).
    const table = await screen.findByRole('table', { name: 'Rincian tagihan Aisyah Oktober 2026' });
    expect(screen.getByRole('heading', { name: 'Aisyah', level: 3 })).toBeInTheDocument();
    expect(within(table).getAllByRole('row')).toHaveLength(4); // header + 2 sesi + subtotal
    expect(within(table).getByText('2 sesi')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Wati', level: 2 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Budi', level: 2 })).toBeInTheDocument();
    expect(screen.getByText('Total tagihan').closest('div')).toHaveTextContent(/Rp\s?340\.000/);
    expect(screen.getByText('Orang tua ditagih').closest('div')).toHaveTextContent('3');
  });

  it('filter mencari nama anak maupun orang tua dan hanya menampilkan kartu keluarga itu', async () => {
    useFakeBackend();
    await openBilling('2026-10');
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Sari', level: 2 });
    const filter = screen.getByRole('combobox', { name: 'Orang tua atau anak' });
    // Mengetik nama anak menemukan kartu orang tuanya.
    await user.click(filter);
    await user.keyboard('Bima');
    await user.click(await screen.findByRole('option', { name: /Wati/ }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Sari', level: 2 })).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'Wati', level: 2 })).toBeInTheDocument();
    // Mengetik nama orang tua juga bisa.
    await user.click(filter);
    await user.keyboard('Budi');
    await user.click(await screen.findByRole('option', { name: /Budi/ }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Wati', level: 2 })).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'Budi', level: 2 })).toBeInTheDocument();
  });

  it('Unduh PDF mengunduh invoice dengan nama file dari server', async () => {
    useFakeBackend();
    const createUrl = vi.fn(() => 'blob:invoice');
    Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe('Tagihan Sari - Oktober 2026.pdf');
    });
    const user = await openBilling('2026-10');
    await screen.findByRole('heading', { name: 'Sari', level: 2 });
    await user.click(screen.getByRole('button', { name: 'Unduh invoice PDF Sari' }));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect(createUrl).toHaveBeenCalledTimes(1);
  });

  it('tandai lunas lewat dialog → badge Lunas & filter Lunas; batalkan lunas → kembali Belum lunas', async () => {
    useFakeBackend();
    const user = await openBilling('2026-10');
    const sari = () => {
      const section = screen.getByRole('heading', { name: 'Sari', level: 2 }).closest('section');
      if (!section) throw new Error('kartu Sari tidak ada');
      return section;
    };
    await screen.findByRole('heading', { name: 'Sari', level: 2 });
    expect(within(sari()).getByText('Belum lunas')).toBeInTheDocument();

    await user.click(within(sari()).getByRole('button', { name: 'Tandai lunas Sari' }));
    const dialog = await screen.findByRole('dialog', { name: 'Tandai lunas' });
    expect(within(dialog).getByLabelText(/Tanggal bayar/)).toHaveValue(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date()));
    await user.click(within(dialog).getByRole('button', { name: 'Tandai lunas' }));
    await waitFor(() => expect(within(sari()).getByText(/^Lunas · /)).toBeInTheDocument());

    await user.click(screen.getByRole('radio', { name: 'Lunas' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Wati', level: 2 })).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'Sari', level: 2 })).toBeInTheDocument();

    await user.click(within(sari()).getByRole('button', { name: 'Batalkan lunas Sari' }));
    const confirm = await screen.findByRole('dialog', { name: 'Batalkan status lunas?' });
    await user.click(within(confirm).getByRole('button', { name: 'Batalkan lunas' }));
    // Filter Lunas aktif: kartu Sari hilang setelah dibatalkan.
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Sari', level: 2 })).not.toBeInTheDocument());
    await user.click(screen.getByRole('radio', { name: 'Belum lunas' }));
    await waitFor(() => expect(within(sari()).getByText('Belum lunas')).toBeInTheDocument());
  });

  it('periode tanpa sesi yang ditagihkan → empty state', async () => {
    useFakeBackend();
    // Dropdown Periode hanya berisi bulan yang punya sesi; bulan kosong dibuka lewat URL.
    await openAt('/admin/penagihan?period=2026-08', 'admin.demo', TEST_ONLY_CREDENTIALS.adminPassword);
    expect(await screen.findByText('Belum ada tagihan')).toBeInTheDocument();
  });

  it('kartu Total omzet kotor di Dashboard membuka Penagihan periode yang sama', async () => {
    useFakeBackend();
    renderApp('/login/admin');
    const user = await loginStaff('admin.demo', TEST_ONLY_CREDENTIALS.adminPassword);
    await screen.findByRole('heading', { name: 'Dashboard', level: 1 });
    await choosePeriod('2026-10');
    await user.click(await screen.findByRole('link', { name: 'Total omzet kotor' }));
    expect(await screen.findByRole('heading', { name: 'Penagihan Orang Tua', level: 1 })).toBeInTheDocument();
    // Rincian sesi tertutup secara default; buka untuk memastikan periodenya sama (Oktober 2026).
    const card = (await screen.findByRole('heading', { name: 'Sari', level: 2 })).closest('section');
    if (!card) throw new Error('kartu tagihan Sari tidak ada');
    await user.click(within(card).getByRole('button', { name: /Rincian sesi/ }));
    expect(await screen.findByRole('table', { name: 'Rincian tagihan Aisyah Oktober 2026' })).toBeInTheDocument();
  });

  it('pelunasan sebagian per sesi langsung dari baris, PDF belum lunas vs lunas penuh, dan batalkan satu sesi', async () => {
    useFakeBackend();
    const downloads: string[] = [];
    const createUrl = vi.fn(() => 'blob:invoice');
    Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      downloads.push(this.download);
    });

    const user = await openBilling('2026-10');
    const sari = () => {
      const section = screen.getByRole('heading', { name: 'Sari', level: 2 }).closest('section');
      if (!section) throw new Error('kartu Sari tidak ada');
      return section;
    };

    await screen.findByRole('heading', { name: 'Sari', level: 2 });
    await user.click(within(sari()).getByRole('button', { name: /Rincian sesi/ }));
    const table = await screen.findByRole('table', { name: 'Rincian tagihan Aisyah Oktober 2026' });
    expect(within(table).queryByRole('checkbox')).not.toBeInTheDocument();

    await user.click(within(table).getByRole('button', { name: /Tandai lunas sesi 1 Oktober 2026/ }));
    const markDialog = await screen.findByRole('dialog', { name: 'Tandai lunas' });
    await user.click(within(markDialog).getByRole('button', { name: 'Tandai lunas' }));

    await waitFor(() => expect(within(sari()).getByText('1/2 lunas')).toBeInTheDocument());
    expect(within(sari()).getByText(/Sisa/)).toHaveTextContent(/Sisa Rp\s?90\.000/);
    expect(within(sari()).getByText(/Terbayar Rp\s?90\.000/)).toBeInTheDocument();
    expect(within(sari()).getByRole('button', { name: 'Lunasi sisa Sari' })).toHaveTextContent('Lunasi sisa (1)');
    expect(within(sari()).queryByRole('button', { name: /Unduh PDF semua sesi/ })).not.toBeInTheDocument();
    const [, firstRow, secondRow] = within(table).getAllByRole('row');
    if (!firstRow || !secondRow) throw new Error('baris sesi Sari tidak lengkap');
    expect(within(firstRow).getByText(/^Lunas · /)).toBeInTheDocument();
    expect(within(secondRow).getByText('Belum lunas')).toBeInTheDocument();

    // Status partial tetap muncul di filter Belum lunas.
    await user.click(screen.getByRole('radio', { name: 'Belum lunas' }));
    expect(screen.getByRole('heading', { name: 'Sari', level: 2 })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Semua' }));

    await user.click(within(sari()).getByRole('button', { name: 'Unduh invoice PDF Sari' }));
    await waitFor(() => expect(downloads).toContain('Tagihan Sari (Belum Lunas) - Oktober 2026.pdf'));

    await user.click(within(sari()).getByRole('button', { name: 'Lunasi sisa Sari' }));
    const payRestDialog = await screen.findByRole('dialog', { name: 'Tandai lunas' });
    await user.click(within(payRestDialog).getByRole('button', { name: 'Tandai lunas' }));
    await waitFor(() => expect(within(sari()).getByRole('button', { name: 'Batalkan lunas Sari' })).toBeInTheDocument());
    expect(within(table).getAllByText(/^Lunas · /)).toHaveLength(2);

    await user.click(within(sari()).getByRole('button', { name: 'Unduh invoice PDF Sari' }));
    await waitFor(() => expect(downloads).toContain('Tagihan Sari - Oktober 2026.pdf'));
    expect(click).toHaveBeenCalledTimes(2);
    expect(createUrl).toHaveBeenCalledTimes(2);

    await user.click(within(table).getByRole('button', { name: /Batalkan lunas sesi 1 Oktober 2026/ }));
    const cancelOneDialog = await screen.findByRole('dialog', { name: 'Batalkan status lunas sesi?' });
    await user.click(within(cancelOneDialog).getByRole('button', { name: 'Batalkan lunas' }));
    await waitFor(() => expect(within(sari()).getByText('1/2 lunas')).toBeInTheDocument());
    expect(within(sari()).getByText(/Sisa/)).toHaveTextContent(/Sisa Rp\s?90\.000/);
  });
});
