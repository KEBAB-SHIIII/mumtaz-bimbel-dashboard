import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, KeyRound, LifeBuoy, LogIn } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation, useNavigate } from 'react-router';
import {
  loginRequestSchema,
  parentAccessRequestSchema,
  type LoginRequest,
  type ParentAccessRequest,
  type Role,
  type StaffPortal,
} from '@mumtaz/contracts';
import { Button } from '../../components/ui/actions/button';
import { InlineAlert } from '../../components/ui/feedback/states';
import { Skeleton, SkeletonRegion } from '../../components/ui/feedback/skeleton';
import { FormField, Input, describedBy } from '../../components/ui/forms/field';
import { PasswordInput } from '../../components/ui/forms/password-input';
import { toApiError } from '../../lib/api-error';
import { LANDING_URL } from '../../lib/links';
import { AuthIllustration } from './auth-illustration';
import { themeOf } from './auth-theme';
import { ROLE_HOME, useLoginMutation, useParentAccessMutation, useSession } from './session';


interface PortalCopy {
  /** Nama portal pada judul tab. */
  name: string;
  title: string;
  description: string;
  /** Teks panel ilustrasi (desktop). */
  panelTitle: string;
  panelText: string;
  /** Kartu bantuan di bawah form: pengganti "lupa password", karena akun dikelola Admin. */
  help: ReactNode;
}

const PORTALS: Record<Role, PortalCopy> = {
  admin: {
    name: 'Portal Admin',
    title: 'Selamat Datang, Admin!',
    description: 'Masuk dengan username dan password akun Admin Anda.',
    panelTitle: 'Kelola bimbel dalam satu dasbor',
    panelText: 'Validasi absensi, tagihan orang tua, dan honor tutor tercatat rapi di satu tempat.',
    help: 'Akun Admin hanya untuk pengelola Bimbel Mumtaz. Jaga username dan password Anda tetap rahasia.',
  },
  tutor: {
    name: 'Portal Tutor',
    title: 'Selamat Datang, Tutor!',
    description: 'Masuk dengan username dan password yang diberikan Admin.',
    panelTitle: 'Catat setiap sesi les dengan mudah',
    panelText: 'Isi absensi, pantau riwayat mengajar, dan cek honor bulanan Anda kapan saja.',
    help: 'Akun tutor dibuat dan dikelola Admin. Lupa password? Hubungi Admin untuk mengatur ulang.',
  },
  parent: {
    name: 'Portal Orang Tua',
    title: 'Selamat Datang, Ayah & Bunda!',
    description: 'Masukkan ID Akses Orang Tua untuk melihat progres belajar anak.',
    panelTitle: 'Pantau perkembangan belajar anak',
    panelText: 'Lihat riwayat les, mata pelajaran, dan ringkasan progres belajar anak Anda.',
    help: 'Belum punya atau lupa ID Akses? Hubungi Admin Bimbel Mumtaz untuk mendapatkannya.',
  },
};

/** Logo + nama. Hanya portal Orang Tua yang menautkan landing page (pintu masuk publiknya). */
function BrandMark({ linkToLanding, className }: { linkToLanding: boolean; className?: string }) {
  const content = (
    <>
      <img src="/logo-mumtaz.png" alt="" width={40} height={40} className="size-10 rounded-full bg-surface outline outline-1 -outline-offset-1 outline-image-outline" />
      <span className="font-display text-lg font-extrabold tracking-tight text-text">Bimbel Mumtaz</span>
    </>
  );
  const classes = `inline-flex items-center gap-2.5 rounded-md ${className ?? ''}`;
  return linkToLanding ? <a href={LANDING_URL} className={classes}>{content}</a> : <div className={classes}>{content}</div>;
}


/** Panel ilustrasi Admin: gradien sage→lime seperti item nav aktif & kartu akun dashboard Admin. */
const ADMIN_PANEL = 'bg-linear-to-br from-brand-gradient-from/55 via-brand-gradient-via/40 to-brand-gradient-to/45';

/** Panel kiri desktop: ilustrasi edukatif + ringkasan manfaat portal. */
function IllustrationPanel({ copy, role }: { copy: PortalCopy; role: Role }) {
  return (
    <aside className="hidden p-4 lg:flex">
      <div className={`relative flex flex-1 flex-col overflow-hidden rounded-3xl px-10 py-9 ${role === 'admin' ? ADMIN_PANEL : 'bg-background'}`}>
        <BrandMark linkToLanding={role === 'parent'} className="self-start" />
        <div className="flex flex-1 items-center justify-center py-8">
          <AuthIllustration className="w-full max-w-[30rem]" />
        </div>
        <div className="max-w-md">
          <p className="font-display text-2xl font-extrabold tracking-tight text-balance text-text">{copy.panelTitle}</p>
          <p className="mt-2 text-base text-pretty text-muted">{copy.panelText}</p>
        </div>
      </div>
    </aside>
  );
}

function AuthLayout({ role, children }: { role: Role; children: ReactNode }) {
  const copy = PORTALS[role];
  const isParent = role === 'parent';
  useEffect(() => {
    document.title = `Masuk ${copy.name} · Mumtaz Bimbel`;
  }, [copy.name]);

  return (
    <main className={`${themeOf(role)} min-h-dvh bg-background lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:bg-surface`}>
      <IllustrationPanel copy={copy} role={role} />
      <div className="flex min-h-dvh flex-col px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-6 sm:px-8 lg:px-12">
        <BrandMark linkToLanding={isParent} className="self-center lg:hidden" />
        <div className="flex flex-1 items-center justify-center py-8">
          <div className="w-full max-w-[26rem] animate-fade-up rounded-2xl border border-border bg-surface p-6 shadow-sm motion-reduce:animate-none sm:p-8 lg:rounded-none lg:border-0 lg:p-0 lg:shadow-none">
            <h1 className="font-display text-[1.75rem]/tight font-extrabold tracking-tight text-balance text-text sm:text-[2rem]/tight">{copy.title}</h1>
            <p className="mt-2 text-base text-pretty text-muted">{copy.description}</p>
            <div className="mt-7">{children}</div>
            <div className="mt-6 flex gap-3 rounded-lg border border-border bg-background p-4 text-sm text-pretty text-muted">
              <LifeBuoy aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
              <p>{copy.help}</p>
            </div>
          </div>
        </div>
        <footer className={`flex flex-col items-center gap-1 text-sm text-muted sm:flex-row ${isParent ? 'justify-between' : 'justify-center'}`}>
          {isParent && (
            <a href={LANDING_URL} className="inline-flex min-h-11 items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline sm:min-h-0">
              <ArrowLeft aria-hidden className="size-4" />
              Kembali ke beranda
            </a>
          )}
          <p>© {new Date().getFullYear()} Bimbel Mumtaz Sampit</p>
        </footer>
      </div>
    </main>
  );
}

/** Halaman asal (`state.from`, diisi RequireRole) bila milik role yang sama, selain itu dashboard role. */
function useDestination() {
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  return (role: Role) => {
    const home = ROLE_HOME[role];
    return from?.startsWith(home) ? from : home;
  };
}

/** Setelah login: kembali ke halaman asal (lihat `useDestination`). */
function useAfterLogin() {
  const navigate = useNavigate();
  const destination = useDestination();
  return (role: Role) => navigate(destination(role), { replace: true });
}

/** Kerangka halaman login (refresh): geometri sama dengan `AuthLayout`, jadi form muncul tanpa lompatan. */
function AuthSkeleton({ role, fields }: { role: Role; fields: number }) {
  return (
    <SkeletonRegion label="Memuat…" className={`${themeOf(role)} min-h-dvh bg-background lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:bg-surface`}>
      <div aria-hidden className="hidden p-4 lg:flex">
        <div className={`flex-1 rounded-3xl ${role === 'admin' ? ADMIN_PANEL : 'bg-background'}`} />
      </div>
      <div aria-hidden className="flex min-h-dvh flex-col px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-6 sm:px-8 lg:px-12">
        <div className="flex items-center justify-center gap-2.5 lg:hidden">
          <Skeleton className="size-10 rounded-full" />
          <Skeleton className="h-4 w-32" />
        </div>
        <div className="flex flex-1 items-center justify-center py-8">
          <div className="w-full max-w-[26rem] rounded-2xl border border-border bg-surface p-6 sm:p-8 lg:rounded-none lg:border-0 lg:p-0">
            <Skeleton className="h-8 w-64" />
            <Skeleton className="mt-3 h-4 w-full" />
            <div className="mt-7 flex flex-col gap-5">
              {Array.from({ length: fields }, (_, index) => (
                <div key={index} className="flex flex-col gap-1.5">
                  <Skeleton className="h-3.5 w-24" />
                  <Skeleton className="h-12 w-full rounded-lg" />
                </div>
              ))}
              <Skeleton className="mt-1 h-12 w-full rounded-lg" />
            </div>
            <Skeleton className="mt-6 h-16 w-full rounded-lg" />
          </div>
        </div>
      </div>
    </SkeletonRegion>
  );
}

function AlreadySignedIn({ role, fields }: { role: Role; fields: number }) {
  const session = useSession();
  const destination = useDestination();
  if (session.isPending) return <AuthSkeleton role={role} fields={fields} />;
  // Sesi baru terisi tepat setelah login berhasil: ikuti halaman asal, bukan selalu dashboard.
  if (session.data) return <Navigate to={destination(session.data.role)} replace />;
  return null;
}

function StaffLoginPage({ portal }: { portal: StaffPortal }) {
  const session = useSession();
  const mutation = useLoginMutation(portal);
  const afterLogin = useAfterLogin();
  const form = useForm<LoginRequest>({ resolver: zodResolver(loginRequestSchema), defaultValues: { username: '', password: '' } });
  const { errors } = form.formState;

  if (session.isPending || session.data) return <AlreadySignedIn role={portal} fields={2} />;

  const onSubmit = form.handleSubmit((values) =>
    mutation.mutate(values, { onSuccess: (user) => afterLogin(user.role) }),
  );

  return (
    <AuthLayout role={portal}>
      <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-5">
        {mutation.isError && <InlineAlert tone="danger" title={toApiError(mutation.error).message} />}
        <FormField id="username" label="Username" required error={errors.username?.message}>
          <Input
            id="username"
            inputSize="lg"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={Boolean(errors.username)}
            aria-describedby={describedBy('username', errors.username?.message)}
            {...form.register('username')}
          />
        </FormField>
        <FormField id="password" label="Password" required error={errors.password?.message}>
          <PasswordInput
            id="password"
            inputSize="lg"
            autoComplete="current-password"
            aria-invalid={Boolean(errors.password)}
            aria-describedby={describedBy('password', errors.password?.message)}
            {...form.register('password')}
          />
        </FormField>
        {/* Admin: tombol gradien seperti dashboard Admin; Tutor: biru solid landing page. */}
        <Button type="submit" variant={portal === 'admin' ? 'primary' : 'solid'} size="lg" loading={mutation.isPending} icon={<LogIn aria-hidden className="size-5" />} className="mt-1 w-full">
          Masuk
        </Button>
      </form>
    </AuthLayout>
  );
}

export function AdminLoginPage() {
  return <StaffLoginPage portal="admin" />;
}

export function TutorLoginPage() {
  return <StaffLoginPage portal="tutor" />;
}

export function ParentLoginPage() {
  const session = useSession();
  const mutation = useParentAccessMutation();
  const afterLogin = useAfterLogin();
  const form = useForm<ParentAccessRequest>({ resolver: zodResolver(parentAccessRequestSchema), defaultValues: { access_code: '' } });
  const error = form.formState.errors.access_code?.message;
  const hint = 'Masukkan ID Akses dari Admin atau ID Akses pribadi Anda. Jangan bagikan kepada orang lain.';

  if (session.isPending || session.data) return <AlreadySignedIn role="parent" fields={1} />;

  const onSubmit = form.handleSubmit((values) =>
    mutation.mutate(values, {
      onSuccess: (user) => {
        // Kode tidak disimpan di UI setelah login.
        form.reset({ access_code: '' });
        afterLogin(user.role);
      },
    }),
  );

  return (
    <AuthLayout role="parent">
      <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-5">
        {mutation.isError && <InlineAlert tone="danger" title={toApiError(mutation.error).message} />}
        <FormField id="access_code" label="ID Akses Orang Tua" required hint={hint} error={error}>
          <PasswordInput
            id="access_code"
            visibilityLabel="kode akses"
            inputSize="lg"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy('access_code', error, hint)}
            {...form.register('access_code')}
          />
        </FormField>
        <Button type="submit" variant="solid" size="lg" loading={mutation.isPending} icon={<KeyRound aria-hidden className="size-5" />} className="mt-1 w-full">
          Masuk
        </Button>
      </form>
    </AuthLayout>
  );
}
