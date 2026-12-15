import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TEST_ONLY_CREDENTIALS } from '@mumtaz/contracts/fixtures';
import { choosePeriod, loginStaff, openAt, renderApp, useFakeBackend } from '../render';

const tutorPassword = TEST_ONLY_CREDENTIALS.tutorPassword;

function mockDesktopViewport(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query === '(min-width: 64rem)' ? matches : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

/** Memastikan setiap ikon dekoratif `<svg>` di dalam wadah memiliki `aria-hidden="true"`. */
function expectDecorativeIcons(container: Element) {
  const svgs = Array.from(container.querySelectorAll('svg'));
  expect(svgs.length).toBeGreaterThan(0);
  for (const svg of svgs) {
    expect(svg).toHaveAttribute('aria-hidden', 'true');
  }
}

async function openHistory(username: string, period: string) {
  renderApp('/login/tutor');
  const user = await loginStaff(username, tutorPassword);
  await user.click(await screen.findByRole('link', { name: 'Riwayat Mengajar' }));
  await screen.findByRole('heading', { name: 'Riwayat Mengajar', level: 1 });
  await choosePeriod(period);
  return user;
}

describe('Tutor: panel samping detail & revisi sesi di desktop', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('di desktop (≥ 1024px) menampilkan DockedSidePanel (<aside>) 4-section editorial di luar <main> dan memulihkan fokus saat ditutup', async () => {
    mockDesktopViewport(true);
    useFakeBackend();
    const user = await openHistory('farhan', '2026-10');

    const trigger = await screen.findByRole('button', { name: 'Detail sesi Aisyah 1 Oktober 2026' });
    await user.click(trigger);

    const panel = await screen.findByRole('complementary', { name: 'Detail sesi' });
    expect(screen.queryByRole('dialog', { name: 'Detail sesi' })).not.toBeInTheDocument();
    expect(within(panel).getByText('Aisyah')).toBeInTheDocument();
    expect(screen.getByRole('main').contains(panel)).toBe(false);
    expect(trigger).toHaveAttribute('aria-controls', panel.id);

    // 4 section editorial terpisah jelas; Materi & Catatan tampil full-width (tidak terjepit di <dl> 2-kolom).
    const summarySection = within(panel).getByRole('region', { name: 'Ringkasan sesi' });
    expect(summarySection).toBeInTheDocument();
    expectDecorativeIcons(summarySection);
    expect(within(panel).getByRole('region', { name: 'Jadwal sesi' })).toBeInTheDocument();
    const learningSection = within(panel).getByRole('region', { name: 'Isi pembelajaran' });
    expect(within(learningSection).getByText('Materi pembelajaran').closest('dl')).toBeNull();
    expect(within(learningSection).getByText('Catatan pembelajaran').closest('dl')).toBeNull();
    expectDecorativeIcons(learningSection);
    const auditSection = within(panel).getByRole('region', { name: 'Jejak validasi' });
    expect(within(auditSection).getByText('Disubmit')).toBeInTheDocument();
    expect(within(auditSection).getByText('Divalidasi')).toBeInTheDocument();

    await user.click(within(panel).getByRole('button', { name: 'Tutup' }));
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Detail sesi' })).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('di mobile/tablet (< 1024px) tidak memasang aria-controls menggantung saat membuka SideDrawer', async () => {
    mockDesktopViewport(false);
    useFakeBackend();
    const user = await openHistory('farhan', '2026-10');

    const trigger = await screen.findByRole('button', { name: 'Detail sesi Aisyah 1 Oktober 2026' });
    await user.click(trigger);

    await screen.findByRole('dialog', { name: 'Detail sesi' });
    expect(trigger).not.toHaveAttribute('aria-controls');
  });

  it('meminta konfirmasi saat menutup panel revisi yang sudah diubah (isDirty), menjaga input jika dilanjutkan, dan memulihkan fokus saat dibuang', async () => {
    mockDesktopViewport(true);
    useFakeBackend();
    const user = await openHistory('noreen', '2026-10');

    const trigger = await screen.findByRole('button', { name: 'Revisi sesi Citra 5 Oktober 2026' });
    await user.click(trigger);
    const panel = await screen.findByRole('complementary', { name: 'Detail sesi' });
    await user.click(within(panel).getByRole('button', { name: 'Revisi sesi' }));

    const editPanel = await screen.findByRole('complementary', { name: 'Revisi sesi' });
    const materialInput = within(editPanel).getByLabelText(/^Materi pembelajaran/);
    await user.type(materialInput, ' (revisi)');
    const expectedValue = (materialInput as HTMLInputElement).value;
    expect(expectedValue).toMatch(/ \(revisi\)$/);

    // Mencoba menutup lewat tombol Tutup harus memunculkan ConfirmDialog.
    await user.click(within(editPanel).getByRole('button', { name: 'Tutup' }));
    const confirm = await screen.findByRole('dialog', { name: 'Buang perubahan revisi?' });
    await user.click(within(confirm).getByRole('button', { name: 'Lanjutkan edit' }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Buang perubahan revisi?' })).not.toBeInTheDocument());
    expect(within(screen.getByRole('complementary', { name: 'Revisi sesi' })).getByLabelText(/^Materi pembelajaran/)).toHaveValue(expectedValue);

    // Menekan Escape saat dirty juga memunculkan konfirmasi; pilih Buang perubahan untuk menutup panel dan memulihkan fokus.
    await user.keyboard('{Escape}');
    const confirm2 = await screen.findByRole('dialog', { name: 'Buang perubahan revisi?' });
    await user.click(within(confirm2).getByRole('button', { name: 'Buang perubahan' }));
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Revisi sesi' })).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});

describe('Tutor: Dashboard (Calm Editorial Workspace)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('baris Sesi terbaru interaktif, CTA & metrik mobile-friendly, ikon dekoratif aria-hidden, dan markup tombol phrasing valid', async () => {
    mockDesktopViewport(true);
    useFakeBackend();
    renderApp('/login/tutor');
    const user = await loginStaff('farhan', tutorPassword);
    await screen.findByRole('heading', { name: 'Halo, Farhan!', level: 2 });
    await choosePeriod('2026-10');

    expect(screen.getByLabelText('Periode')).toBeInTheDocument();
    const cta = screen.getByRole('link', { name: 'Isi absensi' });
    expect(cta).toBeInTheDocument();
    expect(cta.className).toContain('text-primary-foreground');
    // Mobile: CTA sebaris dengan pemilih periode (tidak lagi penuh lebar di bawahnya).
    expect(cta.className).not.toContain('w-full');
    expect(cta.className).toContain('shrink-0');
    expect(cta.className).toContain('min-h-9');
    expect(cta.parentElement?.className ?? '').not.toContain('flex-col');
    expect(cta.className).not.toContain('text-primary-ink');
    expect(cta.className).not.toContain('bg-primary-hover');

    const metricLink = screen.getByRole('link', { name: 'Pendapatan bersih' });
    expect(metricLink.className).not.toContain('after:focus-visible:');
    expect(metricLink.closest('div')?.className ?? '').toContain('has-[:focus-visible]:outline-2');
    expectDecorativeIcons(metricLink.closest('dl') as HTMLElement);

    // Baris 4 status (2x2 mobile, 4 kolom @2xl) tanpa CSS order terbalik (source order DOM utuh).
    const approvedLink = screen.getByRole('link', { name: 'Disetujui' });
    const statusDl = approvedLink.closest('dl') as HTMLElement;
    expect(statusDl.className).toContain('grid-cols-2');
    expect(statusDl.className).toContain('@2xl:grid-cols-4');
    expect(approvedLink.closest('div')?.className ?? '').not.toContain('flex-col-reverse');
    expect(within(statusDl).getByRole('link', { name: 'Ditolak' })).toHaveAttribute(
      'href',
      '/tutor/riwayat?period=2026-10&status=rejected',
    );
    expectDecorativeIcons(statusDl);

    const recentSection = (await screen.findByRole('heading', { name: 'Sesi terbaru' })).closest('section') as HTMLElement;
    expectDecorativeIcons(recentSection);
    const rows = await within(recentSection).findAllByRole('listitem');
    expect(rows).toHaveLength(5);

    const firstRow = rows[0];
    if (!firstRow) throw new Error('Expected at least one recent session row');
    const firstButton = within(firstRow).getByRole('button');
    // HTML5 phrasing content: tidak ada <div> atau <p> di dalam <button>.
    expect(firstButton.querySelector('div, p')).toBeNull();
    expectDecorativeIcons(firstButton);
    // Di mobile, metadata Sesi terbaru memakai 2 baris konsisten (tanggal di atas, durasi di bawah tanpa titik menggantung).
    // Gunakan col-end-* / row-end-* (bukan shorthand col-span-* / row-span-*) agar col-start-2 dan row-start-1 tidak tertimpa di sm:.
    const subjectBadge = firstButton.querySelector('.col-start-1');
    expect(subjectBadge?.className ?? '').toContain('row-start-1');
    expect(subjectBadge?.className ?? '').toContain('sm:row-end-4');
    expect(subjectBadge?.className ?? '').not.toContain('sm:row-span-3');
    const metaRow = firstButton.querySelector('time')?.closest('.row-start-3');
    expect(metaRow?.className ?? '').toContain('col-start-2');
    expect(metaRow?.className ?? '').toContain('col-end-4');
    expect(metaRow?.className ?? '').toContain('sm:col-end-3');
    expect(metaRow?.className ?? '').not.toContain('sm:col-span-1');
    expect(metaRow?.className ?? '').toContain('flex-col');
    expect(metaRow?.className ?? '').toContain('sm:flex-row');
    expect(metaRow?.className ?? '').toContain('pe-6');
    expect(metaRow?.className ?? '').toContain('sm:pe-0');
    const durationDot = metaRow?.querySelector('span[aria-hidden="true"].hidden.sm\\:inline');
    expect(durationDot).toBeInTheDocument();
    await user.click(firstButton);

    const panel = await screen.findByRole('complementary', { name: 'Detail sesi' });
    expect(within(panel).getByText('1 / 5')).toBeInTheDocument();

    await user.click(within(panel).getByRole('button', { name: /Berikutnya/ }));
    expect(await within(panel).findByText('2 / 5')).toBeInTheDocument();
  });

  it('memberi warna semantik design system pada 4 kartu status saat nilainya > 0 dan netral saat 0', async () => {
    useFakeBackend();
    await openAt('/tutor?period=2026-10', 'noreen', tutorPassword);
    await screen.findByRole('heading', { name: 'Halo, Noreen!', level: 2 });

    const approvedTile = (await screen.findByRole('link', { name: 'Disetujui' })).closest('div');
    const pendingTile = screen.getByRole('link', { name: 'Menunggu validasi' }).closest('div');
    const revisionTile = screen.getByRole('link', { name: 'Perlu revisi' }).closest('div');
    const rejectedTile = screen.getByRole('link', { name: 'Ditolak' }).closest('div');

    expect(approvedTile?.className ?? '').toContain('border-success');
    expect(approvedTile?.className ?? '').toContain('bg-success-subtle');
    expect(pendingTile?.className ?? '').toContain('border-info');
    expect(pendingTile?.className ?? '').toContain('bg-info-subtle');
    expect(revisionTile?.className ?? '').toContain('border-warning');
    expect(revisionTile?.className ?? '').toContain('bg-warning-subtle');
    expect(rejectedTile?.className ?? '').toContain('border-danger');
    expect(rejectedTile?.className ?? '').toContain('bg-danger-subtle');
    expect(rejectedTile).toHaveTextContent('1');
  });

  it('periode kosong (0 sesi): tidak merender NaN dan keempat kartu status tetap netral', async () => {
    useFakeBackend();
    await openAt('/tutor?period=2026-08', 'farhan', tutorPassword);
    await screen.findByRole('heading', { name: 'Halo, Farhan!', level: 2 });

    const totalLink = await screen.findByRole('link', { name: 'Total sesi' });
    expect(totalLink.closest('div')).toHaveTextContent('0');
    expect(document.body.innerHTML).not.toContain('NaN');

    expect(screen.getByRole('link', { name: 'Disetujui' }).closest('div')?.className ?? '').not.toContain('border-success');
    expect(screen.getByRole('link', { name: 'Menunggu validasi' }).closest('div')?.className ?? '').not.toContain('border-info');
    expect(screen.getByRole('link', { name: 'Perlu revisi' }).closest('div')?.className ?? '').not.toContain('border-warning');
    const rejectedTile = screen.getByRole('link', { name: 'Ditolak' }).closest('div');
    expect(rejectedTile).toHaveTextContent('0');
    expect(rejectedTile?.className ?? '').not.toContain('border-danger');
    expect(rejectedTile?.className ?? '').not.toContain('bg-danger-subtle');
  });
});

describe('Tutor: Riwayat Mengajar (toolbar <search> & auto-close panel)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('memakai landmark <search> terpadu dengan filter 2-kolom mobile, menutup panel saat periode berganti, dan tidak ghost-reopen saat kembali', async () => {
    mockDesktopViewport(true);
    useFakeBackend();
    const user = await openHistory('farhan', '2026-10');

    const searchBar = screen.getByRole('search', { name: 'Filter riwayat mengajar' });
    expect(within(searchBar).getByLabelText('Periode')).toBeInTheDocument();
    const filterGroup = within(searchBar).getByRole('group', { name: 'Filter sesi' });
    expect(filterGroup.className).toContain('grid-cols-2');
    expect(within(filterGroup).getByRole('button', { name: /^Status/ })).toBeInTheDocument();
    expect(within(filterGroup).getByRole('button', { name: /^Siswa/ })).toBeInTheDocument();
    // CTA "Isi absensi" tidak diulang di Riwayat; bantuan status sebaris dengan pemilih periode.
    expect(within(searchBar).queryByRole('link', { name: 'Isi absensi' })).not.toBeInTheDocument();
    const help = within(searchBar).getByRole('button', { name: /Status dan filter riwayat/ });
    expect(help.closest('div.flex.items-center')).toContainElement(within(searchBar).getByLabelText('Periode'));

    const trigger = await screen.findByRole('button', { name: 'Detail sesi Aisyah 1 Oktober 2026' });
    await user.click(trigger);

    const panel = await screen.findByRole('complementary', { name: 'Detail sesi' });
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(within(panel).getByText('Aisyah')).toBeInTheDocument();

    // Pindah periode ke November: sesi Oktober tidak ada lagi → panel tertutup otomatis.
    await choosePeriod('2026-11');
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Detail sesi' })).not.toBeInTheDocument());

    // Kembali ke Oktober: panel yang sudah tertutup TIDAK boleh terbuka kembali sendiri (no ghost-reopen).
    await choosePeriod('2026-10');
    await screen.findByRole('button', { name: 'Detail sesi Aisyah 1 Oktober 2026' });
    expect(screen.queryByRole('complementary', { name: 'Detail sesi' })).not.toBeInTheDocument();
  });

  it('mencegat perpindahan baris saat form revisi dirty, tetapi langsung pindah saat belum diubah (!isDirty)', async () => {
    mockDesktopViewport(true);
    useFakeBackend();
    const user = await openHistory('noreen', '2026-10');

    await user.click(await screen.findByRole('button', { name: 'Revisi sesi Citra 5 Oktober 2026' }));
    const panel = await screen.findByRole('complementary', { name: 'Detail sesi' });
    await user.click(within(panel).getByRole('button', { name: 'Revisi sesi' }));
    await screen.findByRole('complementary', { name: 'Revisi sesi' });

    // Belum mengetik (!isDirty) → klik baris lain langsung pindah ke mode baca tanpa konfirmasi.
    const otherButton = screen.getAllByRole('button', { name: /^Detail sesi / })[0];
    if (!otherButton) throw new Error('Expected another detail session button');
    await user.click(otherButton);
    expect(screen.queryByRole('dialog', { name: 'Buang perubahan revisi?' })).not.toBeInTheDocument();
    await screen.findByRole('complementary', { name: 'Detail sesi' });

    // Buka lagi mode revisi, ketik perubahan (isDirty) → klik baris lain harus memunculkan ConfirmDialog.
    await user.click(screen.getByRole('button', { name: 'Revisi sesi Citra 5 Oktober 2026' }));
    await user.click(within(await screen.findByRole('complementary', { name: 'Detail sesi' })).getByRole('button', { name: 'Revisi sesi' }));
    const editAgain = await screen.findByRole('complementary', { name: 'Revisi sesi' });
    await user.type(within(editAgain).getByLabelText(/^Materi pembelajaran/), ' tambahan');

    await user.click(otherButton);
    const confirm = await screen.findByRole('dialog', { name: 'Buang perubahan revisi?' });
    await user.click(within(confirm).getByRole('button', { name: 'Buang perubahan' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Buang perubahan revisi?' })).not.toBeInTheDocument());
    await screen.findByRole('complementary', { name: 'Detail sesi' });
  });

  it('menjaga proporsi lebar kolom tabel tetap konsisten antar bulan tanpa menumpuk ke kiri', async () => {
    mockDesktopViewport(true);
    useFakeBackend();
    await openHistory('farhan', '2026-10');

    const table = await screen.findByRole('table');
    expect(table.className).toContain('table-fixed');
    const octoberHeaderClasses = within(table).getAllByRole('columnheader').map((th) => th.className);
    for (const className of octoberHeaderClasses) {
      expect(className).not.toContain('w-px');
    }

    await choosePeriod('2026-11');
    const novemberTable = await screen.findByRole('table');
    const novemberHeaderClasses = within(novemberTable).getAllByRole('columnheader').map((th) => th.className);
    expect(novemberHeaderClasses).toEqual(octoberHeaderClasses);
  });
});

describe('Tutor: Form Absensi (sectioned form & panduan statis)', () => {
  it('menampilkan 2 grup fieldset berlabel, tombol submit mobile full-width tanpa sticky overlap, dan kartu Panduan singkat 3 poin', async () => {
    useFakeBackend();
    await openAt('/tutor/absensi', 'farhan', tutorPassword);

    await screen.findByRole('heading', { name: 'Form Absensi', level: 1 });
    expect(screen.getByText('Catat sesi les yang sudah berlangsung untuk validasi dan pencatatan honor.')).toBeInTheDocument();

    const firstGroup = await screen.findByRole('group', { name: '1. Siswa & jadwal' });
    const secondGroup = screen.getByRole('group', { name: '2. Materi & catatan belajar' });
    expect(firstGroup).toBeInTheDocument();
    expect(secondGroup).toBeInTheDocument();
    expectDecorativeIcons(firstGroup);
    expectDecorativeIcons(secondGroup);

    const submitButton = screen.getByRole('button', { name: 'Kirim absensi' });
    expect(submitButton.className).toContain('w-full');
    expect(submitButton.parentElement?.className ?? '').not.toContain('sticky');

    const guide = screen.getByRole('complementary', { name: 'Panduan singkat' });
    expect(within(guide).getAllByRole('listitem')).toHaveLength(3);
    expectDecorativeIcons(guide);
  });

  it('mengelompokkan pilihan mata pelajaran per section kategori, menyertakan ikon dinamis dekoratif tiap mapel & header kategori, dan menyembunyikan section kosong', async () => {
    useFakeBackend();
    await openAt('/tutor/absensi', 'farhan', tutorPassword);

    await screen.findByRole('heading', { name: 'Form Absensi', level: 1 });
    const generalSection = await screen.findByRole('group', { name: 'Mata Pelajaran Umum' });
    const languageSection = screen.getByRole('group', { name: 'Bahasa' });

    const ipa = within(generalSection).getByRole('checkbox', { name: 'IPA' });
    const math = within(generalSection).getByRole('checkbox', { name: 'Matematika' });
    const indo = within(languageSection).getByRole('checkbox', { name: 'Bahasa Indonesia' });
    const eng = within(languageSection).getByRole('checkbox', { name: 'Bahasa Inggris' });

    for (const checkbox of [ipa, math, indo, eng]) {
      const label = checkbox.closest('label');
      expect(label).toBeTruthy();
      expect(label?.querySelector('div')).toBeNull();
      expectDecorativeIcons(label as HTMLElement);
    }

    // Header section kategori juga memiliki ikon dekoratif tanpa merusak accessible group name.
    expectDecorativeIcons(generalSection);
    expectDecorativeIcons(languageSection);

    // Kategori tanpa mapel aktif pada fixture tidak boleh merender header section kosong.
    expect(screen.queryByRole('group', { name: 'Agama & Mengaji' })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Calistung & Pra-Sekolah' })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Seni, Olahraga & Teknologi' })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Lainnya' })).not.toBeInTheDocument();
  });
});

describe('Tutor: Honor Saya & Profil (Calm Editorial Workspace)', () => {
  it('Honor Saya menampilkan struktur <dl> valid tanpa truncate terpotong dan tanpa bocoran tarif kotor atau klaim pembayaran', async () => {
    useFakeBackend();
    await openAt('/tutor/honor?period=2026-10', 'noreen', tutorPassword);
    await screen.findByRole('heading', { name: 'Honor Saya', level: 1 });

    const netLabel = await screen.findByText('Pendapatan bersih bulan ini');
    expect(netLabel.closest('div')).toHaveTextContent(/Rp\s?70\.000/);
    expectDecorativeIcons(netLabel.closest('dl') as HTMLElement);

    // Setiap <dt> berada langsung di bawah <dl> atau <div> anak langsung <dl>, tidak terpotong truncate, dan teks rasio di luar <dl>.
    const validLabel = screen.getByText('Sesi valid (dihitung)');
    expect(validLabel.className).not.toContain('truncate');
    const validSessionsDt = validLabel.closest('dt');
    const rightDl = validSessionsDt?.closest('dl');
    expect(rightDl).toBeTruthy();
    expect(validSessionsDt?.parentElement?.parentElement).toBe(rightDl);
    expectDecorativeIcons(rightDl as HTMLElement);
    const ratioText = screen.getByText('1 dari 4 sesi dihitung');
    expect(ratioText.closest('dl')).toBeNull();

    const linesSection = (screen.getByRole('heading', { name: 'Rincian honor' })).closest('section') as HTMLElement;
    expectDecorativeIcons(linesSection);

    expect(screen.queryByText(/80\.000|kotor|Potongan/)).not.toBeInTheDocument();
    expect(screen.queryByText(/sudah dibayar|lunas/i)).not.toBeInTheDocument();
  });

  it('Honor Saya aman pada periode kosong (0 sesi, tanpa NaN atau bocoran tarif kotor)', async () => {
    useFakeBackend();
    await openAt('/tutor/honor?period=2026-08', 'farhan', tutorPassword);
    await screen.findByRole('heading', { name: 'Honor Saya', level: 1 });

    expect((await screen.findByText('Pendapatan bersih bulan ini')).closest('div')).toHaveTextContent(/Rp\s?0/);
    expect(screen.getByText('Belum ada sesi')).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain('NaN');
    expect(screen.queryByText(/kotor|Potongan/)).not.toBeInTheDocument();
    expect(screen.queryByText(/sudah dibayar|lunas/i)).not.toBeInTheDocument();
  });

  it('Profil Tutor menampilkan kartu identitas ringkas mobile + status password + checklist 5 syarat dan submit full-width di HP', async () => {
    useFakeBackend();
    await openAt('/tutor/profil', 'farhan', tutorPassword);
    await screen.findByRole('heading', { name: 'Profil', level: 1 });

    const accountCard = (await screen.findByRole('heading', { name: 'Data akun' })).closest('section') as HTMLElement;
    expect(within(accountCard).getByText('Farhan')).toBeInTheDocument();
    expect(within(accountCard).getByText('Tutor')).toBeInTheDocument();
    expect(within(accountCard).getByText('Username').closest('dl')?.className ?? '').toContain('grid-cols-2');
    expect(within(accountCard).getByText('Status password')).toBeInTheDocument();
    expect(within(accountCard).getByText('Password pribadi aktif')).toBeInTheDocument();
    expect(within(accountCard).getByText(/Perubahan data akun dilakukan oleh Admin/)).toBeInTheDocument();
    expect(within(accountCard).getByText(/hubungi Admin untuk reset password/i)).toBeInTheDocument();
    expectDecorativeIcons(accountCard);

    const passwordCard = screen.getByRole('heading', { name: 'Ganti password' }).closest('section') as HTMLElement;
    expect(within(passwordCard).getByText('Minimal 6 karakter (disarankan 6 sampai 8+ karakter)')).toBeInTheDocument();
    expect(within(passwordCard).getByText('Minimal 1 huruf besar (A-Z)')).toBeInTheDocument();
    expect(within(passwordCard).getByText('Minimal 1 angka (0-9)')).toBeInTheDocument();
    expect(within(passwordCard).getByText('Minimal 1 simbol (mis. @, #, !, $, _, .)')).toBeInTheDocument();
    expect(within(passwordCard).getByText('Tanpa spasi')).toBeInTheDocument();
    expectDecorativeIcons(passwordCard);
    expect(screen.getByRole('button', { name: 'Simpan password' }).className).toContain('w-full');
  });
});
