import { LockKeyhole } from 'lucide-react';
import { NavLink, useLocation } from 'react-router';
import { cn } from '../../lib/cn';
import { NAVIGATION } from './navigation';

/** Hanya tab utama anak (Beranda, Catatan, Tagihan); menu Profil & Keluar diakses lewat avatar di header. */
const ITEMS = NAVIGATION.parent[0]?.items ?? [];
/** Label ringkas untuk tab bawah HP (ruang sempit). */
const SHORT_LABEL: Record<string, string> = { 'Catatan Belajar': 'Catatan' };

/**
 * Tab bawah portal Orang Tua di layar < lg (pengganti drawer). Query (`student_id`, `period`) ikut dibawa
 * agar anak & bulan terpilih tidak hilang saat berpindah tab. Saat wajib ganti ID Akses, tab dikunci.
 */
export function ParentBottomNav({ locked = false }: { locked?: boolean }) {
  const { search } = useLocation();
  return (
    <nav aria-label="Navigasi bawah" className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="mx-auto grid max-w-md grid-cols-3">
        {ITEMS.map((item) => {
          const label = SHORT_LABEL[item.label] ?? item.label;
          return (
            <li key={item.to}>
              {locked ? (
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  aria-label={label}
                  title="Ganti ID Akses di Profil untuk membuka menu ini"
                  className="flex min-h-14 w-full cursor-not-allowed flex-col items-center justify-center gap-0.5 text-[0.6875rem] font-medium text-muted opacity-60"
                >
                  <LockKeyhole aria-hidden className="size-5" />
                  {label}
                </button>
              ) : (
                <NavLink
                  to={{ pathname: item.to, search }}
                  end={item.end ?? false}
                  className={({ isActive }) => cn(
                    'flex min-h-14 flex-col items-center justify-center gap-0.5 text-[0.6875rem] font-medium transition-colors duration-150 motion-reduce:transition-none',
                    isActive ? 'text-primary' : 'text-muted hover:text-text',
                  )}
                >
                  <item.icon aria-hidden className="size-5" />
                  {label}
                </NavLink>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
