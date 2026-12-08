import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Circle, KeyRound, ShieldCheck, UserRound } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router';
import {
  PARENT_ACCESS_CODE_MIN_LENGTH,
  changeParentAccessCodeRequestSchema,
  evaluateParentAccessCodeRules,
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
import { cn } from '../../lib/cn';
import { applyServerErrors, validateWith } from '../../lib/form';
import { queryKeys } from '../../lib/query-keys';
import { changeParentAccessCode } from '../auth/api';
import { useSession } from '../auth/session';
import { SectionIconBadge } from '../shared/subject-icon';

interface AccessCodeFormValues {
  current_access_code: string;
  new_access_code: string;
  confirm_access_code: string;
}

const RULES_ID = 'parent-profile-new_access_code-rules';
const CURRENT_CODE_HINT = 'Masukkan ID Akses yang Anda gunakan untuk masuk.';

/**
 * Profil Orang Tua: ringkasan akun read-only (perubahan data oleh Admin) + ganti ID Akses pribadi
 * (`PATCH /parent/me/access-code`). Setelah berhasil, sesi perangkat lain dicabut server.
 */
export function ParentProfilePage() {
  const user = useSession().data;
  return user ? <ParentProfileForm user={user} /> : null;
}

/** Kartu identitas orang tua yang adaptif antara mobile/tablet dan kolom samping desktop. */
function ParentIdentityCard({ user, required }: { user: AuthUser; required: boolean }) {
  return (
    <Card
      leading={<SectionIconBadge icon={UserRound} tone="primary" />}
      title="Data akun"
      help={
        <HelpPopover label="Data akun">
          <p>
            Identitas akun dan tautan anak dikelola oleh Admin bimbel. Hubungi Admin jika ada data yang perlu diperbarui.
          </p>
          <p>Jika Anda lupa ID Akses pribadi, minta Admin untuk melakukan rotasi ID Akses.</p>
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
              Orang Tua/Wali
            </span>
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-y-2.5 border-t border-border pt-3.5 lg:pt-4">
          <div className="min-w-0">
            <dt className="flex items-center gap-1.5 text-meta font-medium text-muted">
              <KeyRound aria-hidden="true" strokeWidth={1.85} className="size-3.5 shrink-0" />
              <span>Status ID Akses</span>
            </dt>
            <dd className="mt-0.5 text-sm font-medium text-text">
              {required ? 'Menunggu ID Akses pribadi' : 'ID Akses pribadi aktif'}
            </dd>
          </div>
        </dl>

        <p className="border-t border-border pt-3 text-meta leading-relaxed text-pretty text-muted">
          Perubahan data akun dan relasi anak dilakukan oleh Admin. Jika lupa ID Akses, hubungi Admin untuk rotasi kode.
        </p>
      </div>
    </Card>
  );
}

/**
 * Daftar syarat ID Akses baru yang diletakkan di atas input (agar tidak tertutup keyboard HP)
 * dan tetap menjaga tinggi stabil tanpa menyusut saat blur.
 */
function AccessCodeRulesList({ value }: { value: string }) {
  const rules = evaluateParentAccessCodeRules(value);
  const items = [
    { key: 'len', met: rules.minLength, label: `Minimal ${PARENT_ACCESS_CODE_MIN_LENGTH} karakter (disarankan 6 sampai 8+ karakter)` },
    { key: 'upper', met: rules.hasUppercase, label: 'Minimal 1 huruf besar (A-Z)' },
    { key: 'digit', met: rules.hasDigit, label: 'Minimal 1 angka (0-9)' },
    { key: 'symbol', met: rules.hasSymbol, label: 'Minimal 1 simbol (mis. @, #, !, $, _, .)' },
    { key: 'space', met: rules.noWhitespace, label: 'Tanpa spasi' },
  ];

  return (
    <ul id={RULES_ID} className="flex flex-col gap-1 rounded-lg border border-border/80 bg-surface-muted/50 px-3 py-2.5 text-meta">
      {items.map((item) => (
        <li
          key={item.key}
          className={cn(
            'flex items-center gap-2 transition-colors duration-150 motion-reduce:transition-none',
            item.met ? 'font-medium text-success-strong' : 'text-muted',
          )}
        >
          {item.met ? (
            <Check aria-hidden="true" strokeWidth={2.25} className="size-3.5 shrink-0" />
          ) : (
            <Circle aria-hidden="true" strokeWidth={1.85} className="size-3.5 shrink-0 opacity-70" />
          )}
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  );
}

/** Form ganti ID Akses Orang Tua sekaligus tata letak adaptif saat ganti wajib pada login pertama. */
function ParentProfileForm({ user }: { user: AuthUser }) {
  const notify = useNotification();
  const required = Boolean(user.must_change_password);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const form = useForm<AccessCodeFormValues>({
    defaultValues: { current_access_code: '', new_access_code: '', confirm_access_code: '' },
  });
  const { errors } = form.formState;
  const newCodeValue = useWatch({ control: form.control, name: 'new_access_code' }) ?? '';

  const mutation = useMutation({
    mutationFn: changeParentAccessCode,
    onSuccess: () => {
      form.reset();
      queryClient.setQueryData(queryKeys.me, { ...user, must_change_password: false });
      notify({
        status: 'success',
        title: 'ID Akses berhasil diganti',
        description: required ? 'Semua menu sekarang dapat digunakan.' : 'Sesi di perangkat lain telah dikeluarkan.',
      });
      if (required) navigate('/orang-tua-murid', { replace: true });
    },
    onError: (error) => {
      applyServerErrors(form, error, ['current_access_code', 'new_access_code']);
    },
  });

  const onSubmit = form.handleSubmit(({ confirm_access_code, ...values }) => {
    mutation.reset();
    if (values.new_access_code !== confirm_access_code) {
      form.setError('confirm_access_code', { message: 'Konfirmasi ID Akses tidak sama' });
      return;
    }
    const payload = validateWith(form, changeParentAccessCodeRequestSchema, values);
    if (payload) mutation.mutate(payload);
  });

  const codeField = (
    name: keyof AccessCodeFormValues,
    autoComplete: string,
    extraDescribedBy?: string,
    hint?: string,
  ) => {
    const id = `parent-profile-${name}`;
    const baseDescribedBy = describedBy(id, errors[name]?.message, hint);
    const described = [extraDescribedBy, baseDescribedBy].filter(Boolean).join(' ') || undefined;
    return (
      <PasswordInput
        id={id}
        visibilityLabel={
          name === 'current_access_code'
            ? required
              ? 'ID Akses saat ini'
              : 'ID Akses lama'
            : name === 'new_access_code'
              ? 'ID Akses baru'
              : 'konfirmasi ID Akses baru'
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

  const accessCodeCard = (
    <Card
      leading={<SectionIconBadge icon={ShieldCheck} tone="primary" />}
      title="Ganti ID Akses"
      help={
        <HelpPopover label="Ganti ID Akses">
          <p>
            Minimal {PARENT_ACCESS_CODE_MIN_LENGTH} karakter dengan gabungan huruf besar, angka, dan simbol selain tanda hubung serta tanpa spasi.
          </p>
          <p>Setelah disimpan, sesi di perangkat lain otomatis dikeluarkan demi keamanan akun.</p>
        </HelpPopover>
      }
      description="Sesi di perangkat lain akan dikeluarkan setelah ID Akses diganti."
      className="min-w-0"
    >
      <form noValidate className="flex max-w-lg flex-col gap-4 p-4 sm:gap-5 sm:p-5" onSubmit={(event) => void onSubmit(event)}>
        {mutation.isError && !toApiError(mutation.error).details.length && (
          <InlineAlert tone="danger" title={toApiError(mutation.error).message} />
        )}
        <FormField
          id="parent-profile-current_access_code"
          label={required ? 'ID Akses saat ini' : 'ID Akses lama'}
          hint={required ? CURRENT_CODE_HINT : undefined}
          required
          error={errors.current_access_code?.message}
        >
          {codeField('current_access_code', 'current-password', undefined, required ? CURRENT_CODE_HINT : undefined)}
        </FormField>
        <FormField
          id="parent-profile-new_access_code"
          label="ID Akses baru"
          required
          error={errors.new_access_code?.message}
        >
          <AccessCodeRulesList value={newCodeValue} />
          {codeField('new_access_code', 'new-password', RULES_ID)}
        </FormField>
        <FormField
          id="parent-profile-confirm_access_code"
          label="Konfirmasi ID Akses baru"
          required
          error={errors.confirm_access_code?.message}
        >
          {codeField('confirm_access_code', 'new-password')}
        </FormField>
        <div className="pt-1">
          <Button
            type="submit"
            loading={mutation.isPending}
            icon={<KeyRound aria-hidden="true" strokeWidth={1.85} className="size-4" />}
            className="w-full sm:w-auto"
          >
            {required ? 'Simpan dan lanjutkan ke Beranda' : 'Simpan ID Akses'}
          </Button>
        </div>
      </form>
    </Card>
  );

  return (
    <>
      <PageHeader title="Profil" description="Kelola ID Akses pribadi dan lihat ringkasan akun Anda." />

      {required ? (
        <div className="flex flex-col gap-4 sm:gap-5">
          <InlineAlert tone="warning" title="Ganti ID Akses untuk melanjutkan">
            Buat ID Akses pribadi terlebih dahulu agar lebih mudah diingat dan tetap aman. Setelah disimpan, Beranda dan menu lainnya dapat digunakan.
          </InlineAlert>
          <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
            {accessCodeCard}
            <ParentIdentityCard user={user} required={required} />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 lg:grid-cols-[20rem_minmax(0,1fr)]">
          <ParentIdentityCard user={user} required={required} />
          {accessCodeCard}
        </div>
      )}
    </>
  );
}
