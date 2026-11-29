import type { Role } from '@mumtaz/contracts';

/**
 * Tema halaman publik (login & 404): palet landing page (biru), kecuali Admin yang memakai hijau dashboard Admin
 * sebagai pembeda. Tipografi landing (Inter + judul Manrope) dipakai semua portal.
 */
export const themeOf = (role: Role) => (role === 'admin' ? 'theme-landing theme-landing-admin' : 'theme-landing');
