import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { SidebarNav } from '../../components/layout/sidebar/sidebar';
import { apiClient } from '../../lib/api-client';

afterEach(() => {
  delete apiClient.defaults.adapter;
});

describe('Sidebar Admin: badge temuan anomali', () => {
  it('memakai endpoint hitung ringan /admin/attendance/anomaly-count dan polling 60 detik', async () => {
    const requests: { url: string | undefined; params?: unknown }[] = [];
    apiClient.defaults.adapter = async (config) => {
      requests.push({ url: config.url, params: config.params });
      return {
        data: { count: 3 },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as never,
      };
    };

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/admin?period=2026-10']}>
          <SidebarNav role="admin" />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByLabelText(/^3 sesi dengan temuan anomali · Oktober 2026$/)).toBeInTheDocument();
    expect(requests).toHaveLength(1);
    expect(requests[0]?.url).toBe('/admin/attendance/anomaly-count');
    expect(requests[0]?.params).toEqual({ period: '2026-10' });

    const query = queryClient.getQueryCache().find({
      queryKey: ['admin', 'attendance', 'anomaly-count', '2026-10'],
    });
    await waitFor(() => expect(query?.observers[0]?.options.refetchInterval).toBe(60_000));
    expect(query?.observers[0]?.options.refetchInterval).toBe(60_000);
  });
});
