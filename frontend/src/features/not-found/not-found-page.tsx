import { Combobox, ComboboxInput, ComboboxOption, ComboboxOptions } from '@headlessui/react';
import { ChevronRight, Search } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import type { Role } from '@mumtaz/contracts';
import { Skeleton } from '../../components/ui/feedback/skeleton';
import { listDestinations, type NavDestination } from '../../components/layout/navigation';
import { LANDING_URL } from '../../lib/links';
import { themeOf } from '../auth/auth-theme';
import { ROLE_HOME, ROLE_LOGIN, useSession } from '../auth/session';
import { NotFoundIllustration } from './not-found-illustration';

const ACTION = 'group inline-flex min-h-11 items-center gap-1 text-base font-semibold text-primary sm:min-h-0';
const CHEVRON = <ChevronRight aria-hidden className="size-4.5 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" />;

function normalize(text: string) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

/** Pencarian halaman milik role (sama dengan "Cari menu" di header), langsung di halaman 404. */
function PageSearch({ role }: { role: Role }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const destinations = useMemo(() => listDestinations(role), [role]);
  const needle = normalize(query.trim());
  const results = needle ? destinations.filter((d) => normalize(`${d.label} ${d.context}`).includes(needle)) : destinations;

  return (
    <Combobox<NavDestination | null> value={null} onChange={(destination) => destination && navigate(destination.to)}>
      <div className="relative w-full">
        <Search aria-hidden className="pointer-events-none absolute inset-y-0 start-4 my-auto size-4.5 text-muted" />
        <ComboboxInput
          aria-label="Cari halaman"
          placeholder="Cari halaman, mis. Honor"
          autoComplete="off"
          onChange={(event) => setQuery(event.target.value)}
          className="h-12 w-full rounded-lg border border-border-strong bg-surface ps-11 pe-4 text-base text-text shadow-xs placeholder:text-muted hover:border-text/50 focus-visible:border-primary"
        />
      </div>
      <ComboboxOptions
        anchor="bottom"
        transition
        className="z-50 max-h-64 w-(--input-width) overflow-y-auto overscroll-contain rounded-lg border border-border bg-surface p-1.5 shadow-md transition duration-150 ease-out [--anchor-gap:0.375rem] empty:invisible data-closed:opacity-0 motion-reduce:transition-none"
      >
        {results.length === 0 ? (
          <p role="status" className="px-3 py-4 text-center text-sm text-muted">
            Tidak ada halaman yang cocok dengan “{query.trim()}”.
          </p>
        ) : (
          results.map((destination) => (
            <ComboboxOption key={destination.to} value={destination} className="flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 text-start data-focus:bg-surface-muted">
              <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-md bg-primary-subtle text-primary">
                <destination.icon className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-text">{destination.label}</span>
                <span className="block truncate text-meta text-muted">{destination.context}</span>
              </span>
            </ComboboxOption>
          ))
        )}
      </ComboboxOptions>
    </Combobox>
  );
}

/**
 * Halaman 404 (alamat salah ketik / tidak ada). Sudah login: cari halaman + kembali ke dashboard role.
 * Belum login: masuk sebagai Orang Tua atau kembali ke landing page — portal Admin/Tutor sengaja tidak ditautkan.
 */
export function NotFoundPage() {
  const session = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const role = session.data?.role;
  // `default` = halaman pertama di tab ini (mis. URL diketik langsung): tidak ada halaman sebelumnya di aplikasi.
  const hasHistory = location.key !== 'default';

  useEffect(() => {
    document.title = 'Halaman Tidak Ditemukan · Mumtaz Bimbel';
  }, []);

  let actions: ReactNode;
  if (session.isPending) {
    actions = (
      <div aria-hidden className="flex w-full flex-col items-center gap-8">
        <Skeleton className="h-12 w-full rounded-lg" />
        <Skeleton className="h-5 w-64" />
      </div>
    );
  } else if (role) {
    actions = (
      <>
        <PageSearch role={role} />
        <nav aria-label="Tautan bantuan" className="flex flex-wrap items-center justify-center gap-x-10 gap-y-2">
          <Link to={ROLE_HOME[role]} className={ACTION}>
            Kembali ke Dashboard {CHEVRON}
          </Link>
          {hasHistory && (
            <button type="button" onClick={() => void navigate(-1)} className={ACTION}>
              Halaman sebelumnya {CHEVRON}
            </button>
          )}
        </nav>
      </>
    );
  } else {
    actions = (
      <nav aria-label="Tautan bantuan" className="flex flex-wrap items-center justify-center gap-x-10 gap-y-2">
        <a href={LANDING_URL} className={ACTION}>
          Kembali ke beranda {CHEVRON}
        </a>
        <Link to={ROLE_LOGIN.parent} className={ACTION}>
          Masuk sebagai Orang Tua {CHEVRON}
        </Link>
      </nav>
    );
  }

  return (
    <main className={`${themeOf(role ?? 'parent')} flex min-h-dvh items-center justify-center bg-surface px-4 py-12`}>
      <div className="flex w-full max-w-[42rem] animate-fade-up flex-col items-center text-center motion-reduce:animate-none">
        <NotFoundIllustration className="w-72 max-w-full sm:w-80" />
        <h1 className="mt-8 font-display text-[2.25rem]/tight font-extrabold tracking-tight text-balance text-text sm:text-[3rem]/tight">
          Halaman Tidak Ditemukan
        </h1>
        <p className="mt-5 max-w-[30rem] text-base text-pretty text-muted sm:text-lg">
          Kami tidak dapat menemukan halaman yang Anda cari. Periksa kembali alamat URL-nya, lalu coba lagi.
        </p>
        <div className="mt-9 flex w-full max-w-[34rem] flex-col items-center gap-9">{actions}</div>
      </div>
    </main>
  );
}
