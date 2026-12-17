import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TEST_ONLY_CREDENTIALS } from '@mumtaz/contracts/fixtures';
import { apiClient } from '../../lib/api-client';
import { createFakeAdapter } from '../fake-api/fake-adapter';
import { loginStaff, renderApp, useFakeBackend } from '../render';

describe('Dashboard Admin: grafik dimuat paralel', () => {
  it('grafik mulai dimuat dan tampil tanpa menunggu ringkasan selesai', async () => {
    const backend = useFakeBackend();
    const inner = createFakeAdapter(backend);
    let releaseSummary: (() => void) | undefined;
    const summaryGate = new Promise<void>((resolve) => {
      releaseSummary = resolve;
    });
    apiClient.defaults.adapter = async (config) => {
      if ((config.url ?? '').endsWith('/admin/dashboard/summary')) await summaryGate;
      return inner(config);
    };

    renderApp('/login/admin');
    await loginStaff('admin.demo', TEST_ONLY_CREDENTIALS.adminPassword);
    await screen.findByRole('heading', { name: 'Halo, Admin!', level: 2 });

    const revenueHeading = await screen.findByRole('heading', { name: 'Pendapatan per bulan' });
    const revenueSection = revenueHeading.closest('section');
    if (!revenueSection) throw new Error('Bagian grafik pendapatan tidak ada');
    await waitFor(() =>
      expect(within(revenueSection).getByRole('figure')).toHaveAccessibleName(/pendapatan bersih bimbel/),
    );
    // Ringkasan belum selesai → kartu metrik belum ada, tetapi grafik sudah memuat datanya.
    expect(screen.queryByRole('link', { name: 'Total omzet kotor' })).not.toBeInTheDocument();

    releaseSummary?.();
    expect(await screen.findByRole('link', { name: 'Total omzet kotor' })).toBeInTheDocument();
  });
});
