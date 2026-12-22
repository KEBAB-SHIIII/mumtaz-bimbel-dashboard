import { useNotification } from '../../../components/ui/feedback/notification-provider';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Check, Copy, KeyRound, Pencil, X } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { createParentRequestSchema, updateParentRequestSchema, type Parent, type ParentAccessCodeIssued } from '@mumtaz/contracts';
import { Button } from '../../../components/ui/actions/button';
import { DataTable } from '../../../components/ui/data-display/data-table';
import { ConfirmDialog, Modal } from '../../../components/ui/overlay/dialog';
import { EmptyState, ErrorState, InlineAlert, LoadingState, NoResultsState } from '../../../components/ui/feedback/states';
import { FormField, Input, SearchSelect, describedBy } from '../../../components/ui/forms/field';
import { LoadingSwitch, SkeletonDataTable } from '../../../components/ui/feedback/skeleton';
import { Card } from '../../../components/ui/surfaces/layout-primitives';
import { toApiError } from '../../../lib/api-error';
import { queryKeys } from '../../../lib/query-keys';
import { createParent, fetchMasterData, rotateParentAccessCode, updateMasterData } from '../api';
import { applyServerErrors, hasFieldErrors, stripEmpty, validateWith } from '../../../lib/form';
import { ActiveBadge, CheckboxField, MASTER_PAGE_SIZE, MasterToolbar, useMasterList } from './master-data-shared';

const SERVER_FIELDS = ['full_name', 'email', 'student_links'] as const;
const EMAIL_HINT = 'Kontak saja, bukan metode login.';

/** Kode mentah hanya ada di state komponen ini, tidak di cache/URL/storage. */
function AccessCodeDialog({ issued, onClose }: { issued: ParentAccessCodeIssued | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  if (!issued) return null;
  return (
    <Modal
      open
      onClose={onClose}
      title="ID Akses Orang Tua"
      description={`Untuk ${issued.parent.full_name}. Kode ini hanya ditampilkan sekali.`}
      footer={<Button onClick={onClose}>Saya sudah menyimpan kode</Button>}
    >
      <div className="flex flex-col gap-4">
        <InlineAlert tone="warning" title="Salin dan simpan sekarang">
          Setelah dialog ditutup kode tidak dapat dilihat lagi. Sampaikan ke wali secara pribadi; orang tua/wali wajib membuat ID Akses pribadi di menu Profil setelah login sebelum menggunakan menu lainnya. Jika lupa, gunakan Rotasi kode.
        </InlineAlert>
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <code className="flex-1 rounded-xl border border-border/80 bg-surface-muted/60 px-3.5 py-2.5 font-mono text-sm tracking-wider text-text break-all">{issued.access_code}</code>
          <Button
            variant="secondary"
            aria-label="Salin kode"
            className="shrink-0 max-sm:w-full"
            icon={copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
            onClick={() => {
              void navigator.clipboard?.writeText(issued.access_code).then(() => setCopied(true));
            }}
          >
            {copied ? 'Tersalin' : 'Salin'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

interface ParentFormValues {
  full_name: string;
  email: string;
  is_active: boolean;
  student_ids: string[];
}

function ParentFormDialog({
  parent,
  open,
  onClose,
  onIssued,
}: {
  parent: Parent | null;
  open: boolean;
  onClose: () => void;
  onIssued: (issued: ParentAccessCodeIssued) => void;
}) {
  const queryClient = useQueryClient();
  const notify = useNotification();
  const students = useQuery({
    queryKey: [...queryKeys.admin.masterDataAll('students'), 'parent-link-options'],
    enabled: open,
    queryFn: async () => {
      const first = await fetchMasterData('students', { page: 1, page_size: 100 });
      const items = [...first.items];
      for (let page = 2; page <= Math.ceil(first.total / first.page_size); page++) {
        const next = await fetchMasterData('students', { page, page_size: first.page_size });
        items.push(...next.items);
      }
      return items;
    },
  });
  const isEdit = parent !== null;
  const [pendingPayload, setPendingPayload] = useState<object | null>(null);
  const form = useForm<ParentFormValues>({
    values: {
      full_name: parent?.full_name ?? '',
      email: parent?.email ?? '',
      is_active: parent?.is_active ?? true,
      student_ids: parent?.students.map((s) => s.student_id) ?? [],
    },
  });
  const { errors } = form.formState;

  const selectedIds = useWatch({ control: form.control, name: 'student_ids' }) ?? [];
  const options = (students.data ?? []).map((student) => ({
    value: student.id,
    label: student.full_name,
    hint: `${student.grade} · ${student.school_name}${student.is_active ? '' : ' · nonaktif'}`,
  }));
  const updateChildren = (ids: string[]) => {
    form.setValue('student_ids', ids, { shouldDirty: true });
    if (ids.length) form.clearErrors('student_ids');
  };

  const relationshipOf = (studentId: string) => parent?.students.find((s) => s.student_id === studentId)?.relationship ?? null;

  const mutation = useMutation({
    mutationFn: async (body: object) => {
      if (isEdit) {
        await updateMasterData('parents', parent.id, body);
        return null;
      }
      return createParent(body);
    },
    onSuccess: (issued) => {
      notify({ status: 'success', title: isEdit ? 'Orang tua/wali berhasil diperbarui' : 'Orang tua/wali berhasil ditambahkan' });
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.masterDataAll('parents') });
      setPendingPayload(null);
      onClose();
      if (issued) onIssued(issued);
    },
    onError: (error) => {
      setPendingPayload(null);
      applyServerErrors(form, error, ['full_name', 'email']);
      if (hasFieldErrors(error, ['student_links'])) form.setError('student_ids', { message: 'Siswa tidak valid' });
    },
  });

  const onSubmit = form.handleSubmit((values) => {
    if (values.student_ids.length === 0) {
      form.setError('student_ids', { message: 'Pilih minimal satu siswa' });
      return;
    }
    const student_links = values.student_ids.map((student_id) => ({ student_id, relationship: relationshipOf(student_id) }));
    const payload = isEdit
      ? validateWith(form, updateParentRequestSchema, {
          full_name: values.full_name,
          email: values.email || null,
          is_active: values.is_active,
          student_links,
        })
      : validateWith(form, createParentRequestSchema, { ...stripEmpty({ full_name: values.full_name, email: values.email }), student_links });
    if (!payload) return;

    // Melepas relasi anak langsung mencabut akses progres → konfirmasi dulu (docs/15 §2.5).
    const removed = parent?.students.filter((s) => !values.student_ids.includes(s.student_id)) ?? [];
    if (removed.length > 0) setPendingPayload(payload);
    else mutation.mutate(payload);
  });

  const removedNames = (parent?.students ?? [])
    .filter((s) => !selectedIds.includes(s.student_id))
    .map((s) => s.full_name)
    .join(', ');

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={isEdit ? 'Ubah orang tua/wali' : 'Tambah orang tua/wali'}
        description={isEdit ? undefined : 'ID Akses sementara akan dibuat otomatis dan ditampilkan sekali setelah disimpan.'}
        footer={
          <>
            <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>Batal</Button>
            <Button type="submit" form="parent-form" loading={mutation.isPending && pendingPayload === null}>Simpan</Button>
          </>
        }
      >
        <form id="parent-form" noValidate className="flex flex-col gap-4" onSubmit={(event) => void onSubmit(event)}>
          {mutation.isError && !hasFieldErrors(mutation.error, SERVER_FIELDS) && <InlineAlert tone="danger" title={toApiError(mutation.error).message} />}
          <FormField id="parent-full_name" label="Nama lengkap" required error={errors.full_name?.message}>
            <Input id="parent-full_name" aria-invalid={Boolean(errors.full_name)} aria-describedby={describedBy('parent-full_name', errors.full_name?.message)} {...form.register('full_name')} />
          </FormField>
          <FormField id="parent-email" label="Email" hint={EMAIL_HINT} error={errors.email?.message}>
            <Input id="parent-email" type="email" aria-invalid={Boolean(errors.email)} aria-describedby={describedBy('parent-email', errors.email?.message, EMAIL_HINT)} {...form.register('email')} />
          </FormField>
          <FormField id="parent-links" label="Anak yang terhubung" required error={errors.student_ids?.message}>
            {students.isPending ? (
              <LoadingState label="Memuat siswa…" className="py-4" />
            ) : students.isError ? (
              <ErrorState error={students.error} onRetry={() => void students.refetch()} />
            ) : (
              <SearchSelect
                id="parent-links"
                items={options.filter((option) => !selectedIds.includes(option.value))}
                value=""
                placeholder={selectedIds.length ? 'Cari anak lain' : 'Cari nama anak'}
                onChange={(id) => {
                  if (id && !selectedIds.includes(id)) updateChildren([...selectedIds, id]);
                }}
                invalid={Boolean(errors.student_ids)}
                describedBy={describedBy('parent-links', errors.student_ids?.message)}
              />
            )}
            {selectedIds.length > 0 && (
              <ul className="flex flex-col gap-1.5">
                {selectedIds.map((id) => {
                  const option = options.find((item) => item.value === id);
                  const name = option?.label ?? parent?.students.find((student) => student.student_id === id)?.full_name;
                  return (
                    <li key={id} className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-surface-muted/55 px-3 py-1.5">
                      <span className="min-w-0 break-words text-sm">
                        {name}
                        {option && <span className="block text-meta text-muted">{option.hint}</span>}
                      </span>
                      <button type="button" aria-label={`Lepas ${name}`} className="grid size-8 shrink-0 place-items-center rounded-md text-muted hover:text-text pointer-coarse:size-11" onClick={() => updateChildren(selectedIds.filter((selected) => selected !== id))}>
                        <X aria-hidden className="size-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </FormField>
          {isEdit && (
            <CheckboxField id="parent-is_active" label="Akses login aktif" description="Jika nonaktif, wali langsung keluar dan tidak bisa masuk." {...form.register('is_active')} />
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={pendingPayload !== null}
        onClose={() => setPendingPayload(null)}
        onConfirm={() => pendingPayload && mutation.mutate(pendingPayload)}
        title="Lepas relasi anak?"
        description={`Akses wali ke progres ${removedNames || 'anak yang dilepas'} akan langsung dicabut.`}
        confirmLabel="Ya, simpan perubahan"
        tone="danger"
        loading={mutation.isPending}
      />
    </>
  );
}

export function ParentsPage() {
  const queryClient = useQueryClient();
  const notify = useNotification();
  const { query, page, search, update } = useMasterList('parents');
  const [editing, setEditing] = useState<Parent | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [rotating, setRotating] = useState<Parent | null>(null);
  const [issued, setIssued] = useState<ParentAccessCodeIssued | null>(null);

  const rotate = useMutation({
    mutationFn: (id: string) => rotateParentAccessCode(id),
    onSuccess: (result) => {
      notify({ status: 'success', title: 'ID akses berhasil diperbarui', description: 'Sampaikan ID akses baru kepada orang tua/wali secara pribadi.' });
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.masterDataAll('parents') });
      setRotating(null);
      setIssued(result);
    },
  });

  const columns: ColumnDef<Parent, unknown>[] = [
    { accessorKey: 'full_name', header: 'Nama' },
    { id: 'email', header: 'Email', cell: ({ row }) => row.original.email ?? '—' },
    {
      id: 'students',
      header: 'Anak terhubung',
      cell: ({ row }) => row.original.students.map((s) => `${s.full_name}${s.relationship ? ` (${s.relationship})` : ''}`).join(', ') || '—',
    },
    { id: 'is_active', header: 'Akses login', meta: { cardBadge: true }, cell: ({ row }) => <ActiveBadge active={row.original.is_active} /> },
    {
      id: 'actions',
      meta: { stickyRight: true },
      header: () => <span className="sr-only">Aksi</span>,
      cell: ({ row }) => (
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" icon={<Pencil aria-hidden className="size-4" />} aria-label={`Ubah ${row.original.full_name}`} onClick={() => { setEditing(row.original); setFormOpen(true); }}>
            Ubah
          </Button>
          <Button variant="secondary" size="sm" icon={<KeyRound aria-hidden className="size-4" />} aria-label={`Rotasi ID akses ${row.original.full_name}`} onClick={() => setRotating(row.original)}>
            Rotasi kode
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <MasterToolbar search={search} onSearch={(value) => update({ search: value })} placeholder="Nama wali" createLabel="Tambah wali" onCreate={() => { setEditing(null); setFormOpen(true); }} />
      <Card className="rounded-xl shadow-xs">
        {query.isError && !query.data ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <LoadingSwitch loading={!query.data} skeleton={<SkeletonDataTable headers={['Nama', 'Email', 'Anak terhubung', 'Akses login', '']} />}>
            {() =>
              query.data && (
                <DataTable
                  caption="Daftar orang tua/wali"
                  columns={columns}
                  data={query.data.items}
                  getRowId={(row) => row.id}
                  isFetching={query.isFetching}
                  pagination={{ page, pageSize: MASTER_PAGE_SIZE, total: query.data.total, onPageChange: (next) => update({ page: String(next) }, { resetPage: false }) }}
                  empty={search ? <NoResultsState query={search} onReset={() => update({ search: '' })} /> : <EmptyState title="Belum ada orang tua/wali" description="Tambahkan wali lalu hubungkan dengan anaknya untuk membuat ID Akses Orang Tua." />}
                />
              )
            }
          </LoadingSwitch>
        )}
      </Card>

      <ParentFormDialog key={editing?.id ?? 'new'} parent={editing} open={formOpen} onClose={() => setFormOpen(false)} onIssued={setIssued} />

      <ConfirmDialog
        open={rotating !== null}
        onClose={() => { setRotating(null); rotate.reset(); }}
        onConfirm={() => rotating && rotate.mutate(rotating.id)}
        title="Rotasi ID Akses?"
        description={`Kode lama milik ${rotating?.full_name ?? ''} langsung tidak berlaku, sesi login wali dicabut, dan wali wajib membuat ID Akses pribadi baru saat login kembali.`}
        confirmLabel="Rotasi kode"
        tone="danger"
        loading={rotate.isPending}
      >
        {rotate.isError ? <InlineAlert tone="danger" title={toApiError(rotate.error).message} /> : null}
      </ConfirmDialog>

      <AccessCodeDialog issued={issued} onClose={() => setIssued(null)} />
    </>
  );
}
