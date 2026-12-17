import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { PeriodSelector } from '../../components/ui/forms/period-selector';
import { CurrentUserProvider } from '../../features/auth/session';
import { apiClient } from '../../lib/api-client';

const adminUser = {
  id: '00000000-0000-4000-8000-000000000001',
  role: 'admin' as const,
  full_name: 'Admin Demo',
  must_change_password: false,
};

function renderSelector(periods: string[], initial = '2026-10', onChangeSpy?: (next: string) => void) {
  apiClient.defaults.adapter = async () => ({
    data: { periods },
    status: 200,
    statusText: 'OK',
    headers: {},
    config: {} as never,
  });

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  function Harness() {
    const [period, setPeriod] = useState(initial);
    return (
      <PeriodSelector
        value={period}
        onChange={(next) => {
          setPeriod(next);
          onChangeSpy?.(next);
        }}
      />
    );
  }

  return { queryClient, ...render(
    <QueryClientProvider client={queryClient}>
      <CurrentUserProvider user={adminUser}>
        <Harness />
      </CurrentUserProvider>
    </QueryClientProvider>,
  ) };
}

afterEach(() => {
  delete apiClient.defaults.adapter;
});

describe('PeriodSelector (grid bulan 4x3 per tahun)', () => {
  it('menampilkan grid 4x3 bulan singkat per tahun, menyorot bulan aktif, menonaktifkan bulan kosong, dan memilih bulan menutup panel', async () => {
    const user = userEvent.setup();
    const changes: string[] = [];
    renderSelector(['2026-12', '2026-11', '2026-10', '2026-09'], '2026-10', (next) => changes.push(next));

    const trigger = screen.getByLabelText('Periode');
    expect(trigger).toHaveTextContent('Oktober 2026');
    expect(document.querySelector('input[type="month"]')).toBeNull();

    await user.click(trigger);

    const grid = await screen.findByRole('group', { name: 'Bulan tahun 2026' });
    expect(grid.className).toContain('grid-cols-4');
    const monthButtons = within(grid).getAllByRole('button');
    expect(monthButtons).toHaveLength(12);

    const octButton = within(grid).getByRole('button', { name: 'Oktober 2026' });
    expect(octButton).toHaveAttribute('aria-pressed', 'true');
    expect(octButton).toHaveTextContent('Okt');

    const janButton = within(grid).getByRole('button', { name: 'Januari 2026' });
    expect(janButton).toBeDisabled();

    const decButton = within(grid).getByRole('button', { name: 'Desember 2026' });
    expect(decButton).toBeEnabled();
    expect(decButton).toHaveAttribute('aria-pressed', 'false');

    await user.click(decButton);
    expect(changes).toEqual(['2026-12']);
    expect(trigger).toHaveTextContent('Desember 2026');
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Bulan tahun 2026' })).not.toBeInTheDocument());
  });

  it('mendukung navigasi multi-tahun dan menutup panel dengan Escape sambil memulihkan fokus', async () => {
    const user = userEvent.setup();
    renderSelector(['2026-10', '2025-12', '2025-11'], '2026-10');

    const trigger = screen.getByLabelText('Periode');
    await user.click(trigger);

    await screen.findByRole('group', { name: 'Bulan tahun 2026' });
    const prevYear = screen.getByRole('button', { name: 'Tahun sebelumnya' });
    const nextYear = screen.getByRole('button', { name: 'Tahun berikutnya' });
    expect(prevYear).toBeEnabled();
    expect(nextYear).toBeDisabled();

    await user.click(prevYear);
    const grid2025 = await screen.findByRole('group', { name: 'Bulan tahun 2025' });
    expect(screen.getByRole('button', { name: 'Tahun sebelumnya' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Tahun berikutnya' })).toBeEnabled();
    expect(within(grid2025).getByRole('button', { name: 'November 2025' })).toBeEnabled();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Bulan tahun 2025' })).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it('tidak idle polling: daftar periode segar 5 menit tanpa refetchInterval', async () => {
    const { queryClient } = renderSelector(['2026-10'], '2026-10');
    await waitFor(() => expect(queryClient.getQueryData(['admin', 'periods'])).toEqual(['2026-10']));
    const query = queryClient.getQueryCache().find({ queryKey: ['admin', 'periods'] });
    expect(query?.observers[0]?.options.staleTime).toBe(5 * 60_000);
    expect(query?.observers[0]?.options.refetchInterval).toBeUndefined();
  });

  it('menampilkan state kosong dan state gagal memuat periode dengan pesan informatif', async () => {
    const user = userEvent.setup();
    renderSelector([], '2026-10');
    await user.click(screen.getByLabelText('Periode'));
    expect(await screen.findByText(/Belum ada data sesi/)).toBeInTheDocument();

    apiClient.defaults.adapter = async () => {
      throw new Error('Network down');
    };
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <CurrentUserProvider user={adminUser}>
          <PeriodSelector value="2026-10" onChange={() => undefined} />
        </CurrentUserProvider>
      </QueryClientProvider>,
    );
    const triggers = screen.getAllByLabelText('Periode');
    const secondTrigger = triggers[1];
    if (!secondTrigger) throw new Error('Expected second PeriodSelector trigger');
    await user.click(secondTrigger);
    expect(await screen.findByText(/Gagal memuat periode/)).toBeInTheDocument();
  });
});
