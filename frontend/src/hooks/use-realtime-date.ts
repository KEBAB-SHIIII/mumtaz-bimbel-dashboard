import { useEffect, useState } from 'react';

/**
 * Waktu saat ini yang diperbarui berkala (tiap menit & saat tab aktif kembali) agar
 * label relatif ("Hari ini", "Kemarin", "2 hari lalu") selalu sesuai tanggal berjalan.
 */
export function useRealtimeDate(): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const refresh = () => setNow(new Date());
    const id = window.setInterval(refresh, 60_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return now;
}
