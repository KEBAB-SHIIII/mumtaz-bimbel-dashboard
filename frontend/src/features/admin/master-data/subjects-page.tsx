import { useNotification } from '../../../components/ui/feedback/notification-provider';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  SUBJECT_CATEGORY_LABELS,
  SUBJECT_CATEGORY_OPTIONS,
  createSubjectRequestSchema,
  updateSubjectRequestSchema,
  type Subject,
} from '@mumtaz/contracts';
import { Button } from '../../../components/ui/actions/button';
import { DataTable } from '../../../components/ui/data-display/data-table';
import { Modal } from '../../../components/ui/overlay/dialog';
import { EmptyState, ErrorState, InlineAlert, NoResultsState } from '../../../components/ui/feedback/states';
import { Dropdown, FormField, Input, describedBy } from '../../../components/ui/forms/field';
import { LoadingSwitch, SkeletonDataTable } from '../../../components/ui/feedback/skeleton';
import { Card } from '../../../components/ui/surfaces/layout-primitives';
import { toApiError } from '../../../lib/api-error';
import { queryKeys } from '../../../lib/query-keys';
import { createMasterData, updateMasterData } from '../api';
import { applyServerErrors, hasFieldErrors, validateWith } from '../../../lib/form';
import { ActiveBadge, CheckboxField, MASTER_PAGE_SIZE, MasterToolbar, useMasterList } from './master-data-shared';

const SERVER_FIELDS = ['name', 'category'] as const;
const CATEGORY_HINT = 'Menentukan pengelompokan mapel di Form Absensi.';
const CATEGORY_ITEMS = SUBJECT_CATEGORY_OPTIONS.map((value) => ({
  value,
  label: SUBJECT_CATEGORY_LABELS[value],
}));

interface SubjectFormValues {
  name: string;
  category: string;
  is_active: boolean;
}

/**
 * Dialog tambah dan ubah mata pelajaran di Master Data Admin.
 * Mewajibkan pemilihan kategori/section serta menginvalidasi opsi Form Absensi saat tersimpan.
 */
function SubjectFormDialog({ subject, open, onClose }: { subject: Subject | null; open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const notify = useNotification();
  const isEdit = subject !== null;
  const form = useForm<SubjectFormValues>({
    values: {
      name: subject?.name ?? '',
      category: subject?.category ?? '',
      is_active: subject?.is_active ?? true,
    },
  });
  const { errors } = form.formState;

  const mutation = useMutation({
    mutationFn: (body: object) => (isEdit ? updateMasterData('subjects', subject.id, body) : createMasterData('subjects', body)),
    onSuccess: () => {
      notify({ status: 'success', title: isEdit ? 'Mata pelajaran berhasil diperbarui' : 'Mata pelajaran berhasil ditambahkan' });
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.masterDataAll('subjects') });
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.attendanceOptions });
      onClose();
    },
    onError: (err) => applyServerErrors(form, err, SERVER_FIELDS),
  });

  const onSubmit = form.handleSubmit((values) => {
    const payload = isEdit
      ? validateWith(form, updateSubjectRequestSchema, values)
      : validateWith(form, createSubjectRequestSchema, { name: values.name, category: values.category });
    if (payload) mutation.mutate(payload);
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Ubah mata pelajaran' : 'Tambah mata pelajaran'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>Batal</Button>
          <Button type="submit" form="subject-form" loading={mutation.isPending}>Simpan</Button>
        </>
      }
    >
      <form id="subject-form" noValidate className="flex flex-col gap-4" onSubmit={(event) => void onSubmit(event)}>
        {mutation.isError && !hasFieldErrors(mutation.error, SERVER_FIELDS) && <InlineAlert tone="danger" title={toApiError(mutation.error).message} />}
        <FormField id="subject-name" label="Nama mata pelajaran" required error={errors.name?.message}>
          <Input
            id="subject-name"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={describedBy('subject-name', errors.name?.message)}
            {...form.register('name')}
          />
        </FormField>
        <FormField id="subject-category" label="Kategori / Section" required hint={CATEGORY_HINT} error={errors.category?.message}>
          <Controller
            control={form.control}
            name="category"
            render={({ field: categoryField }) => (
              <Dropdown
                id="subject-category"
                items={CATEGORY_ITEMS}
                value={categoryField.value}
                onChange={categoryField.onChange}
                placeholder="Pilih kategori"
                invalid={Boolean(errors.category)}
                describedBy={describedBy('subject-category', errors.category?.message, CATEGORY_HINT)}
              />
            )}
          />
        </FormField>
        {isEdit && (
          <CheckboxField
            id="subject-is_active"
            label="Aktif"
            description="Jika nonaktif, mapel tidak bisa dipilih pada sesi absensi baru."
            {...form.register('is_active')}
          />
        )}
      </form>
    </Modal>
  );
}

/** Halaman Master Data Mata Pelajaran Admin: daftar mapel, kategori section, status aktif, dan dialog CRUD. */
export function SubjectsPage() {
  const { query, page, search, update } = useMasterList('subjects');
  const [editing, setEditing] = useState<Subject | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const columns: ColumnDef<Subject, unknown>[] = [
    { accessorKey: 'name', header: 'Mata pelajaran' },
    { id: 'category', header: 'Kategori', cell: ({ row }) => SUBJECT_CATEGORY_LABELS[row.original.category] },
    { id: 'is_active', header: 'Status', meta: { cardBadge: true }, cell: ({ row }) => <ActiveBadge active={row.original.is_active} /> },
    {
      id: 'actions',
      meta: { stickyRight: true },
      header: () => <span className="sr-only">Aksi</span>,
      cell: ({ row }) => (
        <Button
          variant="secondary"
          size="sm"
          icon={<Pencil aria-hidden className="size-4" />}
          aria-label={`Ubah ${row.original.name}`}
          onClick={() => { setEditing(row.original); setFormOpen(true); }}
        >
          Ubah
        </Button>
      ),
    },
  ];

  return (
    <>
      <MasterToolbar
        search={search}
        onSearch={(value) => update({ search: value })}
        placeholder="Nama mapel"
        createLabel="Tambah mapel"
        onCreate={() => { setEditing(null); setFormOpen(true); }}
      />
      <Card className="rounded-xl shadow-xs">
        {query.isError && !query.data ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <LoadingSwitch loading={!query.data} skeleton={<SkeletonDataTable headers={['Mata pelajaran', 'Kategori', 'Status', '']} />}>
            {() =>
              query.data && (
                <DataTable
                  caption="Daftar mata pelajaran"
                  columns={columns}
                  data={query.data.items}
                  getRowId={(row) => row.id}
                  isFetching={query.isFetching}
                  pagination={{ page, pageSize: MASTER_PAGE_SIZE, total: query.data.total, onPageChange: (next) => update({ page: String(next) }, { resetPage: false }) }}
                  empty={search ? <NoResultsState query={search} onReset={() => update({ search: '' })} /> : <EmptyState title="Belum ada mata pelajaran" description="Tambahkan mata pelajaran yang diajarkan; tutor memilihnya saat mengisi absensi." />}
                />
              )
            }
          </LoadingSwitch>
        )}
      </Card>
      <SubjectFormDialog key={editing?.id ?? 'new'} subject={editing} open={formOpen} onClose={() => setFormOpen(false)} />
    </>
  );
}
