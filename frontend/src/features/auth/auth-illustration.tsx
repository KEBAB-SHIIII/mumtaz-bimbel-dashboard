import type { Role } from '@mumtaz/contracts';
import loginAdminIllustration from '../../assets/illustrations/login-admin.webp';
import loginParentIllustration from '../../assets/illustrations/login-parent.webp';
import loginTutorIllustration from '../../assets/illustrations/login-tutor.webp';
import { cn } from '../../lib/cn';

const ILLUSTRATIONS: Record<Role, string> = {
  admin: loginAdminIllustration,
  tutor: loginTutorIllustration,
  parent: loginParentIllustration,
};

/**
 * Ilustrasi karakter halaman login per role (dekoratif, `aria-hidden`):
 * - Admin: pengelola bimbel & dasbor validasi (tema hijau sage–lime).
 * - Tutor: tutor mengajar & mencatat sesi les (tema biru).
 * - Orang Tua: orang tua mendampingi belajar & progres anak (tema biru).
 */
export function AuthIllustration({ role, className }: { role: Role; className?: string }) {
  return (
    <img
      src={ILLUSTRATIONS[role]}
      alt=""
      aria-hidden="true"
      width={960}
      height={880}
      decoding="async"
      fetchPriority="high"
      draggable={false}
      className={cn('object-contain select-none', className)}
    />
  );
}
