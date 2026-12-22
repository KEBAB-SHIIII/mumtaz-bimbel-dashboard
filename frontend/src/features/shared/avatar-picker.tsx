import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Pencil, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import type { AuthUser } from '@mumtaz/contracts';
import { Button } from '../../components/ui/actions/button';
import { Avatar, avatarSeedOf, randomAvatarSeed } from '../../components/ui/data-display/avatar';
import { useNotification } from '../../components/ui/feedback/notification-provider';
import { InlineAlert } from '../../components/ui/feedback/states';
import { Modal } from '../../components/ui/overlay/dialog';
import { toApiError } from '../../lib/api-error';
import { cn } from '../../lib/cn';
import { queryKeys } from '../../lib/query-keys';
import { updateAvatar } from '../auth/api';

/** 12 opsi: grid 4 kolom × 3 baris. */
const OPTION_COUNT = 12;

/** Opsi dialog: avatar saat ini, avatar bawaan (bila sudah diganti), lalu seed acak baru. */
function freshOptions(user: AuthUser): string[] {
  const fixed = [...new Set([avatarSeedOf(user), user.id])];
  return [...fixed, ...Array.from({ length: OPTION_COUNT - fixed.length }, randomAvatarSeed)];
}

/**
 * Avatar profil yang bisa diklik (lencana pensil) + dialog pilihan (tab Profil Tutor/Orang Tua). Pilihan disimpan di server
 * (`PATCH /auth/me/avatar`) agar sama di semua perangkat dan terlihat Admin di halaman gaji.
 */
export function AvatarPicker({ user, className }: { user: AuthUser; className?: string | undefined }) {
  const [open, setOpen] = useState(false);
  const current = avatarSeedOf(user);
  const [options, setOptions] = useState<string[]>(() => freshOptions(user));
  const [selected, setSelected] = useState(current);
  const queryClient = useQueryClient();
  const notify = useNotification();

  const mutation = useMutation({
    mutationFn: updateAvatar,
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.me, updated);
      setOpen(false);
      notify({ status: 'success', title: 'Avatar berhasil diganti' });
    },
  });

  const openDialog = () => {
    mutation.reset();
    setOptions(freshOptions(user));
    setSelected(current);
    setOpen(true);
  };

  const close = () => {
    if (!mutation.isPending) setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        aria-label="Ganti avatar"
        title="Ganti avatar"
        className="group relative shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <Avatar seed={current} name={user.full_name} size={72} decorative className={className} />
        <span
          aria-hidden
          className="absolute -end-0.5 -bottom-0.5 grid size-6 place-items-center rounded-full border-2 border-surface bg-primary text-primary-foreground shadow-sm transition-transform duration-150 group-hover:scale-110 motion-reduce:transition-none"
        >
          <Pencil className="size-3" strokeWidth={2.5} />
        </span>
      </button>
      <Modal
        open={open}
        onClose={close}
        title="Ganti avatar"
        description="Pilih avatar yang Anda suka. Avatar ini tampil di akun Anda pada semua perangkat."
        footer={
          <>
            <Button variant="secondary" onClick={close} disabled={mutation.isPending}>
              Batal
            </Button>
            <Button
              onClick={() => mutation.mutate({ avatar_seed: selected === user.id ? null : selected })}
              loading={mutation.isPending}
              disabled={selected === current}
            >
              Simpan avatar
            </Button>
          </>
        }
      >
        <div role="radiogroup" aria-label="Pilihan avatar" className="grid grid-cols-4 gap-3 py-1">
          {options.map((seed, index) => {
            const checked = seed === selected;
            return (
              <button
                key={seed}
                type="button"
                role="radio"
                aria-checked={checked}
                aria-label={seed === current ? 'Avatar saat ini' : seed === user.id ? 'Avatar bawaan' : `Avatar pilihan ${index + 1}`}
                onClick={() => setSelected(seed)}
                className={cn(
                  // Lebar mengikuti avatar (bukan sel grid) agar cincin pilihan tetap bulat.
                  'relative grid size-fit place-items-center justify-self-center rounded-full p-1 transition-shadow duration-150 motion-reduce:transition-none',
                  checked ? 'ring-2 ring-primary' : 'ring-1 ring-transparent hover:ring-border',
                )}
              >
                <Avatar seed={seed} name="" size={72} decorative className="size-14 sm:size-16" />
                {checked && (
                  <span className="absolute -end-0.5 -bottom-0.5 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground">
                    <Check aria-hidden className="size-3" strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex">
          <Button
            variant="ghost"
            size="sm"
            icon={<RefreshCw aria-hidden className="size-4" />}
            onClick={() => setOptions(freshOptions(user))}
            disabled={mutation.isPending}
          >
            Acak pilihan lain
          </Button>
        </div>
        {mutation.isError && (
          <div className="mt-3">
            <InlineAlert tone="danger">{toApiError(mutation.error).message}</InlineAlert>
          </div>
        )}
      </Modal>
    </>
  );
}
