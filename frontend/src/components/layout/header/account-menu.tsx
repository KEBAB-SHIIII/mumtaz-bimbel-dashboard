import { Menu, MenuButton, MenuItem, MenuItems, MenuSeparator } from '@headlessui/react';
import { LogOut, UserRound } from 'lucide-react';
import { Link } from 'react-router';
import type { Role } from '@mumtaz/contracts';
import { profilePathFor } from '../../../features/auth/session';
import { Avatar } from '../../ui/data-display/avatar';

const MENU_ITEM =
  'flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-sm text-text data-focus:bg-surface-muted pointer-coarse:h-11';

interface AccountMenuProps {
  userId: string;
  fullName: string;
  role: Role;
  roleLabel: string;
  onLogout: () => void;
}

/** Avatar di header: identitas pengguna + pintasan Profil (Tutor & Orang Tua) dan Keluar. */
export function AccountMenu({ userId, fullName, role, roleLabel, onLogout }: AccountMenuProps) {
  const profilePath = profilePathFor(role);
  return (
    <Menu>
      <MenuButton
        aria-label={`Menu akun ${fullName}`}
        className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full transition-colors duration-150 hover:bg-surface data-open:bg-surface pointer-coarse:size-11 motion-reduce:transition-none"
      >
        <Avatar seed={userId} name={fullName} decorative />
      </MenuButton>
      <MenuItems
        transition
        anchor="bottom end"
        className="z-50 w-64 origin-top-right rounded-lg border border-border bg-surface p-1.5 shadow-md [--anchor-gap:0.5rem] focus:outline-none transition duration-150 ease-out data-closed:scale-95 data-closed:opacity-0 motion-reduce:transition-none"
      >
        <div className="flex items-center gap-2.5 px-2.5 py-2">
          <Avatar seed={userId} name={fullName} size={40} decorative />
          <div className="min-w-0">
            <p className="text-sm font-medium break-words text-text">{fullName}</p>
            <p className="truncate text-meta text-muted">{roleLabel}</p>
          </div>
        </div>
        <MenuSeparator className="my-1 h-px bg-border" />
        {profilePath && (
          <MenuItem>
            <Link to={profilePath} className={MENU_ITEM}>
              <UserRound aria-hidden className="size-4 text-muted" />
              Profil
            </Link>
          </MenuItem>
        )}
        <MenuItem>
          <button type="button" onClick={onLogout} className={MENU_ITEM}>
            <LogOut aria-hidden className="size-4 text-muted" />
            Keluar
          </button>
        </MenuItem>
      </MenuItems>
    </Menu>
  );
}
