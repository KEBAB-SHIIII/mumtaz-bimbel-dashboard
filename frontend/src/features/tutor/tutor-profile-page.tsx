import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AtSign, KeyRound, Phone, ShieldCheck, UserRound } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router';
import {
  PASSWORD_MIN_LENGTH,
  changePasswordRequestSchema,
  evaluatePasswordRules,
  type AuthUser,
} from '@mumtaz/contracts';
import { Button } from '../../components/ui/actions/button';
import { Avatar } from '../../components/ui/data-display/avatar';
import { useNotification } from '../../components/ui/feedback/notification-provider';
import { InlineAlert } from '../../components/ui/feedback/states';
import { FormField, describedBy } from '../../components/ui/forms/field';
import { PasswordInput } from '../../components/ui/forms/password-input';
import { HelpPopover } from '../../components/ui/overlay/help-popover';
import { Card, PageHeader } from '../../components/ui/surfaces/layout-primitives';
import { toApiError } from '../../lib/api-error';
import { applyServerErrors, validateWith } from '../../lib/form';
import { queryKeys } from '../../lib/query-keys';
import { changePassword } from '../auth/api';
import { useSession } from '../auth/session';
import { CredentialRulesList } from '../shared/credential-rules-list';
import { SectionIconBadge } from '../shared/subject-icon';

interface PasswordFormValues {
  current_password: string;
  new_password: string;
  confirm_password: string;
}

const RULES_ID = 'tutor-profile-new_password-rules';
const CURRENT_PASSWORD_HINT = 'Masukkan password yang Anda gunakan untuk login.';

/**
 * Profil Tutor: data akun read-only (perubahan lewat Admin) + ganti password pribadi
 * (`PATCH /tutor/me/password`). Setelah berhasil, sesi perangkat lain dicabut server.
 */
export function TutorProfilePage() {
  const user = useSession().data;
  return user ? <TutorProfileForm user={user} /> : null;
}

/** Kartu identitas tutor yang adaptif antara mobile/tablet dan kolom samping desktop. */
function TutorIdentityCard({ user, required }: { user: AuthUser; required: boolean }) {
  return (
    <Card
      leading={<SectionIconBadge icon={UserRound} tone="primary" />}
      title="Data akun"
      help={
        <HelpPopover label="Data akun">
          <p>
            Data identitas dan kontak tutor dikelola oleh Admin. Hubungi Admin jika perlu memperbarui profil akun Anda.
          </p>
          <p>Jika Anda lupa password pribadi, minta Admin untuk melakukan reset password.</p>
        </HelpPopover>
      }
      className="min-w-0"
    >
      <div className="flex flex-col gap-4 p-4 sm:p-5 lg:gap-5">
        <div className="flex items-center gap-3.5 text-start lg:flex-col lg:items-center lg:gap-0 lg:text-center">
          <Avatar seed={user.id} name={user.full_name} size={72} decorative className="size-14 lg:size-18" />
          <div className="min-w-0 lg:mt-3">
            <p className="text-base font-semibold break-words text-text">{user.full_name}</p>
            <span className="mt-1 inline-flex items-center rounded-full bg-primary-subtle px-2.5 py-0.5 text-meta font-medium text-primary">
              Tutor
            </span>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-border pt-3.5 lg:grid-cols-1 lg:gap-y-3 lg:pt-4">
          <div className="min-w-0">
            <dt className="flex items-center gap-1.5 text-meta font-medium text-muted">
              <AtSign aria-hidden="true" strokeWidth={1.85} className="size-3.5 shrink-0" />
              <span>Username</span>
            </dt>
            <dd className="mt-0.5 text-sm break-words text-text">{user.username ?? '—'}</dd>
          </div>
          <div className="min-w-0">
            <dt className="flex items-center gap-1.5 text-meta font-medium text-muted">
              <Phone aria-hidden="true" strokeWidth={1.85} className="size-3.5 shrink-0" />
              <span>Kontak</span>
            </dt>
            <dd className="mt-0.5 text-sm break-words text-text">{user.phone ?? '—'}</dd>
          </div>
          <div className="col-span-2 min-w-0 lg:col-span-1">
            <dt className="flex items-center gap-1.5 text-meta font-medium text-muted">
              <KeyRound aria-hidden="true" strokeWidth={1.85} className="size-3.5 shrink-0" />
              <span>Status password</span>
            </dt>
            <dd className="mt-0.5 text-sm font-medium text-text">
              {required ? 'Menunggu password pribadi' : 'Password pribadi aktif'}
            </dd>
          </div>
        </dl>

        <p className="border-t border-border pt-3 text-meta leading-relaxed text-pretty text-muted">
          Perubahan data akun dilakukan oleh Admin. Jika lupa password, hubungi Admin untuk reset password.
        </p>
      </div>
    </Card>
  );
}

/** Form ganti password tutor sekaligus tata letak adaptif saat ganti password wajib (login pertama / reset Admin). */
function TutorProfileForm({ user }: { user: AuthUser }) {
  const notify = useNotification();
  const required = Boolean(user.must_change_password);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const form = useForm<PasswordFormValues>({
    defaultValues: { current_password: '', new_password: '', confirm_password: '' },
  });
  const { errors } = form.formState;
  const newPasswordValue = useWatch({ control: form.control, name: 'new_password' }) ?? '';

  const mutation = useMutation({
    mutationFn: changePassword,
    onSuccess: () => {
      form.reset();
      queryClient.setQueryData(queryKeys.me, { ...user, must_change_password: false });
      notify({
        status: 'success',
        title: 'Password berhasil diganti',
        description: required ? 'Semua menu sekarang dapat digunakan.' : 'Sesi di perangkat lain telah dikeluarkan.',
      });
      if (required) navigate('/tutor', { replace: true });
    },
    onError: (error) => {
      applyServerErrors(form, error, ['current_password', 'new_password']);
    },
  });

  const onSubmit = form.handleSubmit(({ confirm_password, ...values }) => {
    mutation.reset();
    if (values.new_password !== confirm_password) {
      form.setError('confirm_password', { message: 'Konfirmasi password tidak sama' });
      return;
    }
    const payload = validateWith(form, changePasswordRequestSchema, values);
    if (payload) mutation.mutate(payload);
  });

  const passwordField = (
    name: keyof PasswordFormValues,
    autoComplete: string,
    extraDescribedBy?: string,
    hint?: string,
  ) => {
    const id = `profile-${name}`;
    const baseDescribedBy = describedBy(id, errors[name]?.message, hint);
    const described = [extraDescribedBy, baseDescribedBy].filter(Boolean).join(' ') || undefined;
    return (
      <PasswordInput
        id={id}
        visibilityLabel={
          name === 'current_password'
            ? required
              ? 'password saat ini'
              : 'password lama'
            : name === 'new_password'
              ? 'password baru'
              : 'konfirmasi password baru'
        }
        autoComplete={autoComplete}
        autoCapitalize="none"
        spellCheck={false}
        aria-invalid={Boolean(errors[name])}
        aria-describedby={described}
        {...form.register(name)}
      />
    );
  };

  const passwordCard = (
    <Card
      leading={<SectionIconBadge icon={ShieldCheck} tone="primary" />}
      title="Ganti password"
      help={
        <HelpPopover label="Ganti password">
          <p>
            Minimal {PASSWORD_MIN_LENGTH} karakter dengan gabungan huruf besar, angka, dan simbol serta tanpa spasi.
          </p>
          <p>Setelah disimpan, sesi di perangkat lain otomatis dikeluarkan demi keamanan akun.</p>
        </HelpPopover>
      }
      description="Sesi di perangkat lain akan dikeluarkan setelah password diganti."
      className="min-w-0"
    >
      <form noValidate className="flex max-w-lg flex-col gap-4 p-4 sm:gap-5 sm:p-5" onSubmit={(event) => void onSubmit(event)}>
        {mutation.isError && !toApiError(mutation.error).details.length && (
          <InlineAlert tone="danger" title={toApiError(mutation.error).message} />
        )}
        <FormField
          id="profile-current_password"
          label={required ? 'Password saat ini' : 'Password lama'}
          hint={required ? CURRENT_PASSWORD_HINT : undefined}
          required
          error={errors.current_password?.message}
        >
          {passwordField('current_password', 'current-password', undefined, required ? CURRENT_PASSWORD_HINT : undefined)}
        </FormField>
        <FormField
          id="profile-new_password"
          label="Password baru"
          required
          error={errors.new_password?.message}
        >
          <CredentialRulesList
            id={RULES_ID}
            rules={evaluatePasswordRules(newPasswordValue)}
            minLength={PASSWORD_MIN_LENGTH}
          />
          {passwordField('new_password', 'new-password', RULES_ID)}
        </FormField>
        <FormField
          id="profile-confirm_password"
          label="Konfirmasi password baru"
          required
          error={errors.confirm_password?.message}
        >
          {passwordField('confirm_password', 'new-password')}
        </FormField>
        <div className="pt-1">
          <Button
            type="submit"
            loading={mutation.isPending}
            icon={<KeyRound aria-hidden="true" strokeWidth={1.85} className="size-4" />}
            className="w-full sm:w-auto"
          >
            {required ? 'Simpan dan lanjutkan ke Dashboard' : 'Simpan password'}
          </Button>
        </div>
      </form>
    </Card>
  );

  return (
    <>
      <PageHeader title="Profil" description="Kelola password pribadi dan lihat ringkasan akun Anda." />

      {required ? (
        <div className="flex flex-col gap-4 sm:gap-5">
          <InlineAlert tone="warning" title="Ganti password untuk melanjutkan">
            Buat password pribadi terlebih dahulu agar lebih mudah diingat dan tetap aman. Setelah disimpan, Dashboard dan menu lainnya dapat digunakan.
          </InlineAlert>
          <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
            {passwordCard}
            <TutorIdentityCard user={user} required={required} />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 lg:grid-cols-[20rem_minmax(0,1fr)]">
          <TutorIdentityCard user={user} required={required} />
          {passwordCard}
        </div>
      )}
    </>
  );
}
