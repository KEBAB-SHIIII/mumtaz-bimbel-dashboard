import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Role } from '@mumtaz/contracts';
import { cn } from '../../../lib/cn';
import { queryKeys } from '../../../lib/query-keys';
import { useNotification } from '../../ui/feedback/notification-provider';

interface RefreshButtonProps {
  role: Role;
  disabled?: boolean;
}

/**
 * Mengembalikan daftar root query key yang perlu disegarkan untuk role aktif.
 * Mencakup seluruh cache namespace role, lookup kelas saat absensi, dan profil sesi.
 */
export function getRoleRefreshQueryKeys(role: Role): readonly (readonly unknown[])[] {
  return [[role], ['attendance-grade', role], queryKeys.me];
}

/**
 * Memeriksa apakah masih ada query aktif pada daftar key yang berakhir dengan error setelah refresh.
 */
function hasFailedActiveQuery(
  queryClient: QueryClient,
  keys: readonly (readonly unknown[])[],
): boolean {
  return keys.some((queryKey) =>
    queryClient
      .getQueryCache()
      .findAll({ queryKey, type: 'active' })
      .some((query) => query.state.error !== null),
  );
}

/**
 * Tombol muat ulang global di header atas untuk menyegarkan seluruh data aktif portal
 * Admin, Tutor, maupun Orang Tua tanpa memuat ulang halaman browser.
 */
export function RefreshButton({ role, disabled = false }: RefreshButtonProps) {
  const queryClient = useQueryClient();
  const notify = useNotification();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const refreshingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  /**
   * Memicu invalidasi seluruh query milik role aktif lalu memberi umpan balik hasil refresh.
   */
  const handleRefresh = async () => {
    if (disabled || refreshingRef.current) return;
    refreshingRef.current = true;
    setIsRefreshing(true);

    const keys = getRoleRefreshQueryKeys(role);
    try {
      await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      if (!mountedRef.current) return;

      if (hasFailedActiveQuery(queryClient, keys)) {
        notify({
          status: 'error',
          title: 'Sebagian data gagal dimuat ulang',
          description: 'Periksa koneksi lalu coba lagi.',
        });
      } else {
        notify({
          status: 'success',
          title: 'Data berhasil diperbarui',
        });
      }
    } finally {
      refreshingRef.current = false;
      if (mountedRef.current) {
        setIsRefreshing(false);
      }
    }
  };

  return (
    <button
      type="button"
      aria-label="Muat ulang data"
      aria-busy={isRefreshing}
      disabled={disabled || isRefreshing}
      title={disabled ? 'Ganti password di Profil untuk memuat ulang data' : 'Muat ulang data dashboard'}
      onClick={() => void handleRefresh()}
      className={cn(
        'flex shrink-0 items-center gap-2 rounded-md text-text transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none',
        // HP: tombol ikon ringkas (44px di layar sentuh). >= 768px: tombol sejajar tinggi dengan kolom pencarian header.
        'max-md:size-10 max-md:justify-center max-md:enabled:hover:bg-surface max-md:pointer-coarse:size-11',
        'md:h-9 md:border md:border-border md:bg-surface md:px-3 md:enabled:hover:border-muted/40 md:enabled:hover:bg-surface-muted/60 md:pointer-coarse:h-11',
      )}
    >
      <RefreshCw
        aria-hidden="true"
        className={cn(
          'size-4.5 shrink-0 text-muted md:size-4',
          isRefreshing && 'animate-spin text-primary motion-reduce:animate-none',
        )}
      />
      <span className="hidden text-sm font-medium md:inline">Muat ulang</span>
    </button>
  );
}
