import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { Menu } from 'lucide-react';
import { Suspense, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { ROLE_LABEL, ROLE_LOGIN, profilePathFor, useLogoutMutation, useSession } from '../../features/auth/session';
import { cn } from '../../lib/cn';
import { PageSkeleton } from '../ui/feedback/skeleton';
import { RouteSkeletonContent } from './route-skeleton';
import { AccountMenu } from './header/account-menu';
import { ParentBottomNav } from './parent-bottom-nav';
import { HeaderSlotContext } from './header/header-slot';
import { NavSearch } from './header/nav-search';
import { RefreshButton } from './header/refresh-button';
import { Sidebar } from './sidebar/sidebar';
import { useSidebarCollapsed } from './sidebar/use-sidebar-collapsed';

/** Sama dengan breakpoint `lg` Tailwind: di atasnya sidebar tetap, di bawahnya drawer. */
const DESKTOP_QUERY = '(min-width: 64rem)';

/**
 * Shell aplikasi per role (docs/design/03-layout.md): sidebar berkelompok yang bisa diciutkan (≥ 1024px)
 * atau drawer (< 1024px), header sticky di atas area konten utama, frame konten utama, serta slot sidebar kanan
 * setinggi layar penuh (`h-dvh`) yang menempel di tepi kanan untuk panel detail non-modal di desktop.
 */
export function AppShell() {
  const user = useSession().data;
  const role = user?.role;
  // Set before paint; reset on logout/unmount so other roles and login keep their own colors.
  useLayoutEffect(() => {
    if (!role) return;
    document.documentElement.dataset.appRole = role;
    return () => { delete document.documentElement.dataset.appRole; };
  }, [role]);
  const logout = useLogoutMutation();
  const navigate = useNavigate();
  const location = useLocation();
  const { collapsed, toggle } = useSidebarCollapsed();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [titleSlot, setTitleSlot] = useState<HTMLElement | null>(null);
  const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null);
  const [rightPanelSlot, setRightPanelSlot] = useState<HTMLElement | null>(null);
  const slots = useMemo(
    () => ({ title: titleSlot, actions: actionsSlot, rightPanel: rightPanelSlot }),
    [titleSlot, actionsSlot, rightPanelSlot],
  );

  // Drawer modal yang tertinggal terbuka saat jendela dilebarkan akan mengunci halaman: tutup otomatis.
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(DESKTOP_QUERY);
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setDrawerOpen(false);
    };
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const handleLogout = () => {
    const loginPath = ROLE_LOGIN[user?.role ?? 'parent'];
    logout.mutate(undefined, { onSettled: () => navigate(loginPath, { replace: true }) });
  };

  // Sesi baru saja berakhir (logout/401): route guard sedang mengarahkan ke login, jangan render shell.
  if (!user) return null;
  const isParent = user.role === 'parent';
  const credentialRequired = Boolean(profilePathFor(user.role) && user.must_change_password);
  const searchLockHint = isParent
    ? 'Ganti ID Akses di Profil untuk membuka pencarian menu'
    : 'Ganti password di Profil untuk membuka pencarian menu';

  const sidebarProps = {
    passwordRequired: credentialRequired,
    role: user.role,
    userId: user.id,
    fullName: user.full_name,
    roleLabel: ROLE_LABEL[user.role],
    onLogout: handleLogout,
    logoutPending: logout.isPending,
  };

  return (
    <HeaderSlotContext value={slots}>
      <div className="min-h-dvh bg-background lg:flex">
        <div className="pointer-events-none fixed inset-s-3 top-3 z-60">
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:pointer-events-auto focus:inline-block focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-md"
          >
            Lewati ke konten
          </a>
        </div>

        <aside
          className={cn(
            'sticky top-0 z-40 hidden h-dvh shrink-0 transition-[width] duration-200 ease-out motion-reduce:transition-none lg:block',
            collapsed ? 'w-16' : 'w-60',
          )}
        >
          <Sidebar {...sidebarProps} variant="desktop" collapsed={collapsed} onToggleCollapse={toggle} />
        </aside>

        <Dialog open={drawerOpen} onClose={setDrawerOpen} className="relative z-50 lg:hidden">
          <DialogBackdrop
            transition
            className="fixed inset-0 bg-overlay transition-opacity duration-300 ease-out data-closed:opacity-0 data-leave:duration-200 motion-reduce:transition-none"
          />
          <DialogPanel
            transition
            className="fixed inset-y-0 inset-s-0 w-[min(18rem,85vw)] bg-background pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] ps-[env(safe-area-inset-left)] shadow-lg transition duration-300 ease-out data-closed:-translate-x-full data-leave:duration-200 data-leave:ease-in motion-reduce:transition-none"
          >
            <DialogTitle className="sr-only">Menu navigasi</DialogTitle>
            <Sidebar {...sidebarProps} variant="drawer" onClose={() => setDrawerOpen(false)} />
          </DialogPanel>
        </Dialog>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b border-border/70 bg-background/90 px-3 backdrop-blur-md sm:gap-3 sm:px-6 lg:border-b-0 lg:bg-background/85 lg:ps-2 lg:pe-4">
            {/* Orang Tua memakai tab bawah di HP, bukan drawer. */}
            {!isParent && (
              <button
                type="button"
                aria-label="Buka menu"
                onClick={() => setDrawerOpen(true)}
                className="grid size-10 shrink-0 place-items-center rounded-md text-text transition-colors duration-150 hover:bg-surface pointer-coarse:size-11 motion-reduce:transition-none lg:hidden"
              >
                <Menu aria-hidden className="size-5" />
              </button>
            )}
            {/* Judul halaman (h1) dirender di sini oleh PageHeader lewat portal. */}
            {/* Kosong selama halaman dimuat: tampilkan bar skeleton judul agar header tidak terlihat bolong. */}
            <div
              ref={setTitleSlot}
              className="min-w-0 flex-1 empty:before:block empty:before:h-6 empty:before:w-40 empty:before:animate-pulse-soft empty:before:rounded-md empty:before:bg-surface-muted motion-reduce:empty:before:animate-none"
            />
            <div ref={setActionsSlot} className="hidden items-center gap-2 lg:flex lg:empty:hidden" />
            {credentialRequired ? (
              <button type="button" disabled aria-label="Cari menu" title={searchLockHint} className="cursor-not-allowed rounded-md border border-border px-3 py-2 text-sm text-muted opacity-60">Cari menu…</button>
            ) : <NavSearch role={user.role} />}
            <RefreshButton role={user.role} disabled={credentialRequired} />
            <AccountMenu userId={user.id} fullName={user.full_name} role={user.role} roleLabel={ROLE_LABEL[user.role]} onLogout={handleLogout} />
          </header>

          <main
            id="main"
            tabIndex={-1}
            className={cn(
              'flex min-w-0 flex-1 flex-col px-4 pt-4 focus:outline-none sm:px-6 sm:pt-5 lg:ps-2 lg:pe-4 lg:pt-0 lg:pb-8',
              isParent ? 'pb-[calc(5.5rem+env(safe-area-inset-bottom))]' : 'pb-8',
            )}
          >
            <div className="mx-auto flex w-full max-w-360 flex-1 flex-col gap-4 lg:ms-0 lg:rounded-xl lg:border lg:border-border lg:bg-surface lg:p-6 lg:shadow-sm">
              {/* Pindah halaman: isi frame memudar + naik 6px (keyframe), sidebar & header diam. */}
              <div key={location.pathname} className="flex flex-1 flex-col gap-4">
                <Suspense
                  fallback={
                    <PageSkeleton>
                      <RouteSkeletonContent pathname={location.pathname} />
                    </PageSkeleton>
                  }
                >
                  <Outlet />
                </Suspense>
              </div>
            </div>
          </main>
        </div>

        {/* Slot sidebar kanan (desktop ≥ 1024px): penuh dari tepi atas hingga bawah (`h-dvh`), menempel di tepi kanan sejajar sidebar kiri, dan otomatis hilang saat kosong (`empty:hidden`). */}
        <div
          ref={setRightPanelSlot}
          className="sticky top-0 z-40 hidden h-dvh shrink-0 lg:block lg:empty:hidden"
        />

        {isParent && <ParentBottomNav locked={credentialRequired} />}
      </div>
    </HeaderSlotContext>
  );
}
