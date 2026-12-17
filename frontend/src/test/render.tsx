import { QueryClient } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { formatPeriod } from '../lib/format';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { AppRoutes } from '../app/app-routes';
import { AppProviders } from '../app/providers';
import { createFakeAdapter } from './fake-api/fake-adapter';
import { createFakeBackend, type FakeBackend } from './fake-api/fake-backend';
import { apiClient, setCsrfToken } from '../lib/api-client';

// Modul rute lazy dimuat lebih awal di helper test: di Vitest/jsdom, transform on-demand chunk
// berat (mis. grafik Admin + recharts) bisa memakan batas waktu test saat suite berjalan paralel.
import '../features/admin/attendance/attendance-page';
import '../features/admin/dashboard/admin-dashboard-page';
import '../features/admin/master-data/master-data-shared';
import '../features/admin/master-data/parents-page';
import '../features/admin/master-data/students-page';
import '../features/admin/master-data/subjects-page';
import '../features/admin/master-data/tutors-page';
import '../features/admin/payroll/payroll-page';
import '../features/admin/billing/billing-page';
import '../features/parent/parent-billing-page';
import '../features/parent/parent-pages';
import '../features/parent/parent-profile-page';
import '../features/tutor/attendance-form-page';
import '../features/tutor/tutor-dashboard-page';
import '../features/tutor/tutor-history-page';
import '../features/tutor/tutor-payroll-page';
import '../features/tutor/tutor-profile-page';

/** Pasang fake API adapter (data sintetis) pada client Axios bersama. */
export function useFakeBackend(backend: FakeBackend = createFakeBackend({ now: () => new Date('2026-11-15T03:00:00Z') })) {
  setCsrfToken(null);
  apiClient.defaults.adapter = createFakeAdapter(backend);
  return backend;
}

/** Render seluruh aplikasi (router + providers) pada route tertentu. */
export function renderApp(route: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY }, mutations: { retry: false } },
  });
  return render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <AppRoutes />
      </MemoryRouter>
    </AppProviders>,
  );
}

/** Login Admin/Tutor lewat form (alur pengguna sebenarnya). */
export async function loginStaff(username: string, password: string) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText(/^Username/), username);
  await user.type(screen.getByLabelText(/^Password/), password);
  await user.click(screen.getByRole('button', { name: 'Masuk' }));
  return user;
}

/**
 * Buka URL terlindungi langsung (mis. `/admin/absensi?period=2026-12`): diarahkan ke login, lalu
 * kembali ke URL tersebut. Dipakai untuk periode tanpa sesi, yang tidak muncul di pemilih Periode.
 */
export async function openAt(route: string, username: string, password: string) {
  renderApp(route);
  return loginStaff(username, password);
}

/** Pilih periode (`YYYY-MM`) dari popover grid bulan 4x3 pada `PeriodSelector`, seperti pengguna memilih bulan. */
export async function choosePeriod(period: string) {
  const user = userEvent.setup();
  await user.click(await screen.findByLabelText('Periode'));
  const targetYear = period.slice(0, 4);
  for (let guard = 0; guard < 10; guard++) {
    const group = await screen.findByRole('group', { name: /^Bulan tahun \d{4}$/ });
    const currentYear = group.getAttribute('aria-label')?.slice(-4) ?? '';
    if (currentYear === targetYear) break;
    const navButton = screen.getByRole('button', { name: targetYear < currentYear ? 'Tahun sebelumnya' : 'Tahun berikutnya' });
    if ((navButton as HTMLButtonElement).disabled) break;
    await user.click(navButton);
  }
  await user.click(await screen.findByRole('button', { name: formatPeriod(period) }));
}

/** Pilih opsi dari chip filter (`FilterSelect`), mis. `chooseFilter('Validitas', 'Perlu revisi')`. */
export async function chooseFilter(label: string, option: string) {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: new RegExp(`^${label}`) }));
  await user.click(await screen.findByRole('option', { name: option }));
}
