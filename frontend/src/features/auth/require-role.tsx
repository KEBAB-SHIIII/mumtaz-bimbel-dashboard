import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import type { Role } from '@mumtaz/contracts';
import { AppShellSkeleton } from '../../components/layout/route-skeleton';
import { ErrorState } from '../../components/ui/feedback/states';
import { CurrentUserProvider, ROLE_HOME, ROLE_LOGIN, profilePathFor, useSession } from './session';

/**
 * Guard UI per role. Hanya mengatur navigasi; otorisasi sesungguhnya tetap
 * diperiksa backend pada setiap request.
 */
export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const session = useSession();
  const location = useLocation();

  // Refresh: tampilkan kerangka aplikasi role ini (bukan teks "memeriksa sesi") sampai sesi terjawab.
  if (session.isPending) return <AppShellSkeleton role={role} pathname={location.pathname} />;
  if (session.isError) return <ErrorState error={session.error} onRetry={() => void session.refetch()} />;

  const user = session.data;
  if (!user) {
    return <Navigate to={ROLE_LOGIN[role]} replace state={{ from: location.pathname + location.search }} />;
  }
  if (user.role !== role) return <Navigate to={ROLE_HOME[user.role]} replace />;
  const mandatoryProfilePath = profilePathFor(user.role);
  if (mandatoryProfilePath && user.must_change_password && location.pathname !== mandatoryProfilePath) {
    return <Navigate to={mandatoryProfilePath} replace />;
  }
  return <CurrentUserProvider user={user}>{children}</CurrentUserProvider>;
}

/**
 * `/` → dashboard sesuai role. Tanpa sesi → login Orang Tua: satu-satunya portal yang ditautkan
 * landing page; Admin/Tutor membuka `/login/admin` atau `/login/tutor` langsung.
 */
export function HomeRedirect() {
  const session = useSession();
  if (session.isPending) return <AppShellSkeleton pathname="/" />;
  if (session.isError) return <ErrorState error={session.error} onRetry={() => void session.refetch()} />;
  return <Navigate to={session.data ? ROLE_HOME[session.data.role] : ROLE_LOGIN.parent} replace />;
}
