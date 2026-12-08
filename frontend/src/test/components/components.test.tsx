import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ColumnDef } from '@tanstack/react-table';
import { LazyMotion, MotionConfig, domMax } from 'motion/react';
import { hasReducedMotionListener } from 'motion-dom';
import { useState, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Avatar, backgroundFor, loadAvatarRenderer } from '../../components/ui/data-display/avatar';
import { ValidityBadge } from '../../components/ui/data-display/status-badge';
import { Button } from '../../components/ui/actions/button';
import { CountUp } from '../../components/ui/motion/count-up';
import { DataTable } from '../../components/ui/data-display/data-table';
import { CheckboxGroupField, SearchSelect } from '../../components/ui/forms/field';
import { SearchInput } from '../../components/ui/forms/search-input';
import { SegmentedControl, SegmentedTabs } from '../../components/ui/navigation/segmented-tabs';
import { LoadingSwitch, SKELETON_DELAY_MS, SKELETON_MIN_VISIBLE_MS, setSkeletonBooting, useDelayedSkeleton } from '../../components/ui/feedback/skeleton';
import { StatCard } from '../../components/ui/data-display/stat-card';
import { groupSubjectsByCategory } from '../../features/shared/attendance-fields';

function Providers({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user">
        <MemoryRouter>{children}</MemoryRouter>
      </MotionConfig>
    </LazyMotion>
  );
}
const renderUi = (ui: ReactNode) => render(<Providers>{ui}</Providers>);

/** Pasang `matchMedia` palsu: query yang cocok dengan `matcher` bernilai true. */
function mockMatchMedia(matcher: (query: string) => boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: matcher(query),
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  // Motion membaca prefers-reduced-motion sekali lalu menyimpannya global; reset agar mock
  // `matchMedia` di satu test tidak bocor ke test berikutnya.
  hasReducedMotionListener.current = false;
});

describe('Avatar (DiceBear critters)', () => {
  const tutorId = '00000000-0000-4000-8000-000000000002';

  it('membuat SVG lokal (data URI) yang deterministik per seed ID internal', async () => {
    const render = await loadAvatarRenderer();
    const first = render(tutorId);
    expect(first.startsWith('data:image/svg+xml')).toBe(true);
    expect(render(tutorId)).toBe(first);
    expect(render('00000000-0000-4000-8000-000000000003')).not.toBe(first);
  });

  it('memakai nama sebagai alt, atau alt kosong bila dekoratif', async () => {
    renderUi(
      <>
        <Avatar seed={tutorId} name="Farhan" />
        <Avatar seed={tutorId} name="Farhan" decorative />
      </>,
    );
    // Sebelum SVG jadi, placeholder berlabel nama; setelahnya <img> dengan data URI lokal.
    await waitFor(() => expect(screen.getByRole('img', { name: 'Farhan' }).tagName).toBe('IMG'));
    expect(screen.getByRole('img', { name: 'Farhan' })).toHaveAttribute('src', expect.stringMatching(/^data:image\/svg\+xml/));
    expect(screen.getAllByRole('img')).toHaveLength(1);
  });

  it('latar pastel stabil untuk seed yang sama', () => {
    expect(backgroundFor(tutorId)).toBe(backgroundFor(tutorId));
    expect(backgroundFor(tutorId)).toMatch(/^bg-accent-.+-subtle$/);
  });
});

describe('Skeleton: delay 150ms & tampil minimal 300ms', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setSkeletonBooting(false);
  });

  it('buka-pertama (refresh): skeleton langsung tampil tanpa jeda', () => {
    setSkeletonBooting(true);
    const { result } = renderHook(() => useDelayedSkeleton(true));
    expect(result.current).toBe(true);
  });

  it('tidak muncul untuk loading singkat (< 150ms)', () => {
    const { result, rerender } = renderHook(({ loading }) => useDelayedSkeleton(loading), { initialProps: { loading: true } });
    act(() => vi.advanceTimersByTime(SKELETON_DELAY_MS - 1));
    expect(result.current).toBe(false);
    rerender({ loading: false });
    act(() => vi.advanceTimersByTime(1_000));
    expect(result.current).toBe(false);
  });

  it('muncul setelah 150ms dan bertahan minimal 300ms walau data sudah datang', () => {
    const { result, rerender } = renderHook(({ loading }) => useDelayedSkeleton(loading), { initialProps: { loading: true } });
    act(() => vi.advanceTimersByTime(SKELETON_DELAY_MS));
    expect(result.current).toBe(true);

    act(() => vi.advanceTimersByTime(50));
    rerender({ loading: false });
    act(() => vi.advanceTimersByTime(SKELETON_MIN_VISIBLE_MS - 50 - 1));
    expect(result.current).toBe(true);
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe(false);
  });

  it('LoadingSwitch mengumumkan status sibuk lalu menampilkan konten', () => {
    const { rerender } = renderUi(<LoadingSwitch loading skeleton={<p>skeleton</p>}>{() => <p>Konten</p>}</LoadingSwitch>);
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Memuat data…');
    rerender(
      <Providers>
        <LoadingSwitch loading={false} skeleton={<p>skeleton</p>}>
          {() => <p>Konten</p>}
        </LoadingSwitch>
      </Providers>,
    );
    expect(screen.getByText('Konten')).toBeInTheDocument();
  });
});

describe('CountUp', () => {
  it('reduced motion: langsung menampilkan nilai akhir', () => {
    mockMatchMedia((query) => query.includes('prefers-reduced-motion'));
    renderUi(<CountUp value={4250000} />);
    expect(screen.getByText('4.250.000')).toBeInTheDocument();
  });

  it('selama animasi pembaca layar menerima nilai akhir, angka bergerak disembunyikan', () => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    renderUi(<CountUp value={1250} format={(n) => `Rp${n}`} />);
    expect(screen.getByText('Rp1250', { selector: '.sr-only' })).toBeInTheDocument();
    expect(screen.getByText('Rp0', { selector: '[aria-hidden]' })).toBeInTheDocument();
  });

  it('tanpa animasi hanya ada satu node teks nilai', () => {
    renderUi(<CountUp value={1250} />);
    expect(screen.getAllByText('1.250')).toHaveLength(1);
  });

  it('StatCard dengan count tetap memberi nilai akhir di dalam dd', () => {
    renderUi(
      <dl>
        <StatCard label="Total sesi" count={{ value: 42 }} />
      </dl>,
    );
    expect(screen.getByRole('definition')).toHaveTextContent('42');
  });
});

describe('SearchInput', () => {
  it('menerapkan pencarian 250ms setelah berhenti mengetik', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onChange = vi.fn();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderUi(<SearchInput value="" onChange={onChange} aria-label="Cari murid" />);
    await user.type(screen.getByRole('searchbox', { name: 'Cari murid' }), 'citra');
    expect(onChange).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(250));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('citra');
  });

  it('tombol hapus mengosongkan dan mengembalikan fokus ke kolom', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderUi(<SearchInput value="budi" onChange={onChange} aria-label="Cari murid" />);
    await user.click(screen.getByRole('button', { name: 'Hapus pencarian' }));
    expect(onChange).toHaveBeenCalledWith('');
    const input = screen.getByRole('searchbox', { name: 'Cari murid' });
    expect(input).toHaveValue('');
    expect(input).toHaveFocus();
  });
});

describe('SegmentedControl & SegmentedTabs', () => {
  it('SegmentedControl: satu pilihan aktif, berpindah lewat klik', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderUi(
      <SegmentedControl
        label="Rentang"
        value="1m"
        onChange={onChange}
        options={[
          { value: '1m', label: 'Bulan ini' },
          { value: '3m', label: '3 bln' },
        ]}
      />,
    );
    const group = screen.getByRole('radiogroup', { name: 'Rentang' });
    expect(within(group).getByRole('radio', { name: 'Bulan ini' })).toBeChecked();
    await user.click(within(group).getByRole('radio', { name: '3 bln' }));
    expect(onChange).toHaveBeenCalledWith('3m');
  });

  it('SegmentedTabs: mengganti isi panel', async () => {
    const user = userEvent.setup();
    renderUi(
      <SegmentedTabs
        label="Tampilan"
        tabs={[
          { key: 'a', label: 'Bulanan', content: <p>Isi bulanan</p> },
          { key: 'b', label: 'Tahunan', content: <p>Isi tahunan</p> },
        ]}
      />,
    );
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Isi bulanan');
    await user.click(screen.getByRole('tab', { name: 'Tahunan' }));
    expect(screen.getByRole('tab', { name: 'Tahunan' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Isi tahunan');
  });
});

describe('DataTable < 640px: daftar kartu', () => {
  interface Row {
    id: string;
    name: string;
    grade: string;
  }
  const columns: ColumnDef<Row, unknown>[] = [
    { id: 'no', header: 'No', cell: ({ row }) => row.index + 1 },
    { accessorKey: 'name', header: 'Nama' },
    { accessorKey: 'grade', header: 'Kelas' },
    { id: 'actions', header: () => <span className="sr-only">Aksi</span>, cell: () => <button type="button">Ubah</button>, meta: { stickyRight: true } },
  ];
  const data: Row[] = [
    { id: '1', name: 'Citra', grade: 'SD 4' },
    { id: '2', name: 'Budi', grade: 'SD 2' },
  ];

  it('menampilkan kartu berjudul kolom utama dengan label–nilai, tanpa tabel', () => {
    mockMatchMedia((query) => query.includes('max-width'));
    renderUi(<DataTable caption="Daftar siswa" columns={columns} data={data} getRowId={(row) => row.id} />);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'Daftar siswa' });
    const [first] = within(list).getAllByRole('article');
    expect(first).toHaveTextContent('Citra');
    expect(within(first as HTMLElement).getByRole('term')).toHaveTextContent('Kelas');
    expect(within(first as HTMLElement).getByRole('definition')).toHaveTextContent('SD 4');
    expect(within(first as HTMLElement).getByRole('button', { name: 'Ubah' })).toBeInTheDocument();
  });

  it('sel tidak di-remount saat halaman render ulang (fokus tombol tetap & bisa dikembalikan dialog)', () => {
    mockMatchMedia(() => false);
    // Kolom dibuat ulang tiap render, seperti di halaman.
    const makeColumns = (): ColumnDef<Row, unknown>[] => [
      { accessorKey: 'name', header: 'Nama' },
      { id: 'actions', header: 'Aksi', cell: ({ row }) => <button type="button">Ubah {row.original.name}</button> },
    ];
    const table = (tick: number) => (
      <Providers>
        <span data-tick={tick} />
        <DataTable caption="Daftar siswa" columns={makeColumns()} data={data} getRowId={(row) => row.id} />
      </Providers>
    );
    const { rerender } = render(table(0));
    const before = screen.getByRole('button', { name: 'Ubah Citra' });
    before.focus();
    rerender(table(1));
    expect(screen.getByRole('button', { name: 'Ubah Citra' })).toBe(before);
    expect(before).toHaveFocus();
  });

  it('≥ 640px tetap tabel', () => {
    mockMatchMedia(() => false);
    renderUi(<DataTable caption="Daftar siswa" columns={columns} data={data} getRowId={(row) => row.id} />);
    expect(screen.getByRole('table', { name: 'Daftar siswa' })).toBeInTheDocument();
  });
});

describe('Badge & Button', () => {
  it('validitas belum ada → label "Menunggu validasi" (teks, bukan warna saja)', () => {
    renderUi(<ValidityBadge validity={null} />);
    expect(screen.getByText('Menunggu validasi')).toBeInTheDocument();
  });

  it('tombol loading tetap punya nama aksesibel dan nonaktif', async () => {
    renderUi(<Button loading>Simpan</Button>);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Simpan' })).toBeDisabled());
    expect(screen.getByRole('button', { name: 'Simpan' })).toHaveAttribute('aria-busy', 'true');
  });
});

describe('SearchSelect', () => {
  const items = [
    { value: '', label: 'Semua murid' },
    { value: 'a', label: 'Aisyah' },
    { value: 'b', label: 'Bima' },
  ];

  it('berisi pilihan terpilih → mengetik langsung mengganti isi, bukan menyambung', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderUi(<SearchSelect id="murid" items={items} value="" onChange={onChange} />);
    const input = screen.getByRole('combobox');
    expect(input).toHaveValue('Semua murid');

    await user.click(input);
    await user.keyboard('Bima');
    expect(input).toHaveValue('Bima');
    await user.click(await screen.findByRole('option', { name: 'Bima' }));
    expect(onChange).toHaveBeenCalledWith('b');
  });
});

describe('CheckboxGroupField (mode section / grouped grid) & groupSubjectsByCategory', () => {
  const sampleGroups = [
    {
      key: 'general',
      label: 'Mata Pelajaran Umum',
      options: [
        { value: 's1', label: 'IPA' },
        { value: 's2', label: 'Matematika' },
      ],
    },
    {
      key: 'religion',
      label: 'Agama & Mengaji',
      options: [
        { value: 's3', label: 'Mengaji, Tajwid, dan Hafalan' },
        { value: 's4', label: 'Sejarah Kebudayaan Islam' },
      ],
    },
    {
      key: 'other',
      label: 'Lainnya',
      options: [],
    },
  ];

  it('merender section non-kosong dalam grid seragam 1/2/3 kolom, menyembunyikan section kosong, dan mengizinkan toggle lintas section', async () => {
    const user = userEvent.setup();
    function Harness() {
      const [selected, setSelected] = useState<string[]>([]);
      return (
        <CheckboxGroupField
          id="mapel"
          legend="Mata pelajaran"
          required
          groups={sampleGroups}
          value={selected}
          onChange={setSelected}
          max={5}
        />
      );
    }

    renderUi(<Harness />);
    const generalSection = screen.getByRole('group', { name: 'Mata Pelajaran Umum' });
    const religionSection = screen.getByRole('group', { name: 'Agama & Mengaji' });
    expect(generalSection).toBeInTheDocument();
    expect(religionSection).toBeInTheDocument();
    expect(screen.queryByText('Lainnya')).not.toBeInTheDocument();

    expect(generalSection.className).toContain('@container');
    const ipaCheckbox = within(generalSection).getByRole('checkbox', { name: 'IPA' });
    expect(ipaCheckbox.className).toContain('focus-visible:outline-none');
    const grid = ipaCheckbox.closest('div');
    expect(grid?.className).toContain('grid-cols-1');
    expect(grid?.className).toContain('@[26rem]:grid-cols-2');
    expect(grid?.className).toContain('@[40rem]:grid-cols-3');

    await user.click(within(generalSection).getByRole('checkbox', { name: 'Matematika' }));
    await user.click(within(religionSection).getByRole('checkbox', { name: 'Mengaji, Tajwid, dan Hafalan' }));
    expect(within(generalSection).getByRole('checkbox', { name: 'Matematika' })).toBeChecked();
    expect(within(religionSection).getByRole('checkbox', { name: 'Mengaji, Tajwid, dan Hafalan' })).toBeChecked();
  });

  it('menegakkan batas max lintas semua section dan tetap membolehkan uncheck pilihan terpilih', async () => {
    const user = userEvent.setup();
    function Harness() {
      const [selected, setSelected] = useState<string[]>([]);
      return (
        <CheckboxGroupField
          id="mapel-max"
          legend="Mata pelajaran"
          groups={sampleGroups}
          value={selected}
          onChange={setSelected}
          max={2}
        />
      );
    }

    renderUi(<Harness />);
    const ipa = screen.getByRole('checkbox', { name: 'IPA' });
    const math = screen.getByRole('checkbox', { name: 'Matematika' });
    const mengaji = screen.getByRole('checkbox', { name: 'Mengaji, Tajwid, dan Hafalan' });
    const ski = screen.getByRole('checkbox', { name: 'Sejarah Kebudayaan Islam' });

    await user.click(ipa);
    await user.click(mengaji);

    expect(ipa).toBeChecked();
    expect(ipa).not.toBeDisabled();
    expect(mengaji).toBeChecked();
    expect(mengaji).not.toBeDisabled();
    expect(math).toBeDisabled();
    expect(ski).toBeDisabled();

    // Uncheck salah satu pilihan membuka kembali pilihan lain di semua section.
    await user.click(ipa);
    expect(math).not.toBeDisabled();
    expect(ski).not.toBeDisabled();
  });

  it('mode compact memakai grid 1/2 kolom tanpa lg:grid-cols-3 dan label panjang tetap wrap rapi', () => {
    renderUi(
      <CheckboxGroupField
        id="mapel-compact"
        legend="Mata pelajaran"
        groups={sampleGroups}
        columns="compact"
        value={[]}
        onChange={() => undefined}
      />,
    );

    const religionSection = screen.getByRole('group', { name: 'Agama & Mengaji' });
    const longCheckbox = within(religionSection).getByRole('checkbox', { name: 'Mengaji, Tajwid, dan Hafalan' });
    expect(religionSection.className).toContain('@container');
    const grid = longCheckbox.closest('div');
    expect(grid?.className).toContain('grid-cols-1');
    expect(grid?.className).toContain('@[26rem]:grid-cols-2');
    expect(grid?.className).not.toContain('@[40rem]:grid-cols-3');

    const label = longCheckbox.closest('label');
    expect(label?.className).toContain('w-full');
    expect(label?.className).not.toContain('whitespace-nowrap');
  });

  it('groupSubjectsByCategory mengelompokkan mapel sesuai urutan kategori tetap, urut abjad, menyembunyikan kategori kosong, dan menyertakan ikon dinamis dekoratif', () => {
    const groups = groupSubjectsByCategory([
      { id: '1', name: 'Matematika', category: 'general' },
      { id: '2', name: 'TIKOM', category: 'arts_skills' },
      { id: '3', name: 'IPA', category: 'general' },
      { id: '4', name: 'Mengaji, Tajwid, dan Hafalan', category: 'religion' },
    ]);

    expect(groups.map((g) => ({ key: g.key, label: g.label, names: g.options.map((o) => o.label) }))).toEqual([
      { key: 'general', label: 'Mata Pelajaran Umum', names: ['IPA', 'Matematika'] },
      { key: 'religion', label: 'Agama & Mengaji', names: ['Mengaji, Tajwid, dan Hafalan'] },
      { key: 'arts_skills', label: 'Seni, Olahraga & Teknologi', names: ['TIKOM'] },
    ]);

    renderUi(
      <CheckboxGroupField
        id="mapel-icons"
        legend="Mata pelajaran"
        groups={groups}
        value={[]}
        onChange={() => undefined}
      />,
    );

    const generalSection = screen.getByRole('group', { name: 'Mata Pelajaran Umum' });
    const sectionHeading = within(generalSection).getByText('Mata Pelajaran Umum');
    const sectionHeaderIcon = sectionHeading.parentElement?.querySelector('svg');
    expect(sectionHeaderIcon).toBeInTheDocument();
    expect(sectionHeaderIcon).toHaveAttribute('aria-hidden', 'true');

    const mathCheckbox = within(generalSection).getByRole('checkbox', { name: 'Matematika' });
    const mathLabel = mathCheckbox.closest('label');
    expect(mathLabel?.querySelector('div')).toBeNull();
    const mathBadgeIcon = mathLabel?.querySelector('svg');
    expect(mathBadgeIcon).toBeInTheDocument();
    expect(mathBadgeIcon).toHaveAttribute('aria-hidden', 'true');
  });
});
