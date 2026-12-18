# Mumtaz Intelligent Academic & Operations Management System

Aplikasi web untuk Bimbel Mumtaz Sampit yang menyatukan absensi tutor, validasi sesi berbasis AI, perhitungan honor, penagihan orang tua, dan pemantauan belajar anak.

- **Aplikasi:** https://app.mumtazbimbel.web.id
- **Landing page:** https://www.mumtazbimbel.web.id

| Peran | Halaman login |
|---|---|
| Admin | https://app.mumtazbimbel.web.id/login/admin |
| Tutor | https://app.mumtazbimbel.web.id/login/tutor |
| Orang Tua | https://app.mumtazbimbel.web.id/login/orang-tua |

## Tampilan Aplikasi

Nama pada screenshot disamarkan atau berasal dari akun uji coba tim.

**Admin: data absensi dan label AI**

![Halaman Data Absensi Admin dengan label Valid dan Ditolak](.github/screenshots/admin-data-absensi.png)

**Tutor: dashboard honor dan sesi mengajar**

![Dashboard Tutor berisi pendapatan bersih, status sesi, dan sesi terbaru](.github/screenshots/tutor-dashboard.png)

**Orang Tua: perkembangan belajar dan ringkasan AI**

![Beranda Orang Tua berisi ringkasan bulanan, sesi terakhir, dan mata pelajaran](.github/screenshots/orang-tua-beranda.png)

## Masalah dan Solusi

Bimbel Mumtaz Sampit adalah bimbel privat yang tutornya datang ke rumah murid. Sebelumnya, absensi tutor dari Google Form masuk ke satu Google Sheets yang tercampur. Admin menyortirnya per murid, menghitung pertemuan dan tarif, lalu mengekspornya satu per satu ke PDF.

Proses ini memakan waktu 2–3 hari. Salah ketik dan data ganda sering memperlambat rekap, sehingga gaji tutor bisa terlambat.

Aplikasi ini menggantikan proses tersebut:

| Masalah | Solusi |
|---|---|
| Absensi tercampur dan rawan salah ketik | Form absensi dengan pilihan murid dan mata pelajaran, serta validasi setiap kolom |
| Data ganda atau janggal sulit ditemukan | AI memberi label pada setiap sesi beserta alasannya |
| Honor dan tagihan dihitung manual | Honor dan tagihan dihitung otomatis dari sesi yang valid |
| Orang tua sulit memantau belajar anak | Portal orang tua berisi catatan, ringkasan AI, dan tagihan |

## Fitur per Peran

### Admin
- Melihat dashboard pendapatan, pertumbuhan siswa, komposisi jenjang, dan sumber pendaftaran.
- Mengelola data absensi: menambah, mengubah, menghapus, dan mengoreksi label AI.
- Mengelola penagihan per keluarga, mencatat pelunasan per sesi, dan mengunduh invoice PDF.
- Melihat honor setiap tutor dan mencatat honor bulanan yang sudah dibayar.
- Mengelola master data tutor, siswa, orang tua, dan mata pelajaran, termasuk kenaikan kelas.
- Mengekspor absensi bulanan ke Google Sheets.

### Tutor
- Mengisi form absensi. Durasi dihitung otomatis dari jam mulai dan jam selesai.
- Merevisi sesi yang berlabel Perlu revisi.
- Melihat riwayat mengajar dan rincian honor.
- Mengunduh slip honor PDF setelah Admin mencatat pembayaran.
- Mengganti password.

### Orang Tua
- Melihat riwayat dan catatan belajar anak yang terhubung ke akunnya.
- Membaca ringkasan belajar dari AI, per sesi dan per bulan.
- Melihat tagihan bulanan dan status pelunasan setiap sesi.
- Mengganti ID Akses.

## Alur Kerja

```mermaid
flowchart TD
    A[Tutor mengisi absensi] --> B[Backend memvalidasi dan menyimpan sesi]
    B --> C{AI memeriksa sesi}
    C -->|Valid| D[Masuk honor tutor dan tagihan]
    C -->|Perlu revisi| E[Ditahan: tutor merevisi atau Admin memutuskan]
    C -->|Ditolak| F[Tidak dihitung]
    E -->|Direvisi tutor| C
    E -->|Disetujui Admin| D
    E -->|Ditolak Admin| F
```

## Kriteria Label AI

Setiap sesi diperiksa oleh layanan AI (model LightGBM dan aturan batas yang pasti), lalu mendapat satu dari tiga label:

| Label | Kriteria | Dampak |
|---|---|---|
| **Valid** | Durasi 30–180 menit, mulai pukul 07.00–21.00, bukan duplikat, dan jadwal tidak bentrok | Langsung masuk honor dan tagihan |
| **Perlu revisi** | Salah satu kondisi pada tabel di bawah terpenuhi | Ditahan sampai direvisi tutor atau diputuskan Admin |
| **Ditolak** | Sama persis dengan sesi lain: tutor, murid, mata pelajaran, tanggal, jam mulai, dan durasi | Tidak dihitung dan tidak dapat diedit tutor |

Kondisi yang membuat sesi berlabel **Perlu revisi**:

| Kondisi | Batas |
|---|---|
| Durasi terlalu singkat | Kurang dari 30 menit |
| Durasi terlalu lama | Lebih dari 180 menit |
| Mulai terlalu pagi | Sebelum pukul 07.00 |
| Mulai terlalu malam | Setelah pukul 21.00 |
| Mirip dengan sesi lain | Datanya serupa, tetapi jamnya berbeda |
| Jadwal bentrok | Waktunya bertabrakan dengan sesi lain milik tutor atau murid yang sama |

Admin tetap dapat mengoreksi label AI. Jika layanan AI gagal, sesi tetap tersimpan dan menunggu pemeriksaan Admin.

## Tarif dan Perhitungan Honor

### 1. Tarif per jenjang

| Jenjang | Tarif per jam |
|---|---:|
| PAUD–TK | Rp40.000 |
| SD kelas 1–3 | Rp60.000 |
| SD kelas 4–6 | Rp80.000 |
| SMP | Rp100.000 |
| SMA | Rp120.000 |

### 2. Pembulatan jam tertagih

Durasi dibulatkan berdasarkan sisa menit setelah jam penuh. Minimal 1 jam tertagih.

| Sisa menit | Pembulatan |
|---|---|
| Kurang dari 20 menit | Dibulatkan ke bawah |
| 20–49 menit | Ditambah 0,5 jam |
| 50 menit atau lebih | Ditambah 1 jam |

### 3. Potongan admin

Potongan admin sebesar **Rp10.000 untuk setiap jam tertagih**. Setiap tambahan 30 menit (0,5 jam) menambah potongan Rp5.000. Besarnya sama untuk semua jenjang.

| Durasi les | Jam tertagih | Potongan admin |
|---|---:|---:|
| 1 jam | 1 | Rp10.000 |
| 1 jam 30 menit | 1,5 | Rp15.000 |
| 2 jam | 2 | Rp20.000 |
| 2 jam 30 menit | 2,5 | Rp25.000 |
| 3 jam | 3 | Rp30.000 |

### 4. Rumus

```text
Tarif kotor   = tarif per jam × jam tertagih   → ditagihkan ke orang tua
Potongan      = Rp10.000 × jam tertagih
Honor bersih  = tarif kotor − potongan         → diterima tutor
```

### 5. Contoh

| Jenjang | Durasi | Jam tertagih | Tarif kotor | Potongan | Honor bersih |
|---|---:|---:|---:|---:|---:|
| PAUD–TK | 45 menit | 1 | Rp40.000 | Rp10.000 | Rp30.000 |
| SD kelas 4–6 | 90 menit | 1,5 | Rp120.000 | Rp15.000 | Rp105.000 |
| SMP | 110 menit | 2 | Rp200.000 | Rp20.000 | Rp180.000 |
| SMA | 120 menit | 2 | Rp240.000 | Rp20.000 | Rp220.000 |

Tarif dan potongan dikunci pada setiap sesi, sehingga perhitungan bulan lalu tidak berubah jika aturan tarif diperbarui.

## Stack

| Kebutuhan | Teknologi |
|---|---|
| Bahasa | TypeScript |
| Frontend dan module bundler | React 19, Vite |
| CSS framework dan komponen UI | Tailwind CSS v4, Headless UI, Lucide React |
| Networking | Axios melalui satu client terpusat |
| Data, form, dan grafik | TanStack Query, TanStack Table, React Hook Form, Recharts |
| Backend | Node.js 22+, Express 5, REST API `/api/v1` |
| Validasi skema | Zod, dipakai bersama melalui `@mumtaz/contracts` |
| Database | Neon PostgreSQL, Drizzle ORM |
| Layanan AI | FastAPI, diakses melalui backend |
| Dokumen dan ekspor | PDFKit, Google Sheets API |
| Testing | Vitest, Supertest, React Testing Library |
| Deployment | Docker, GitHub Actions, GHCR, Azure Container Apps |

Frontend tidak pernah memanggil layanan AI secara langsung. Hasil ringkasan belajar dan temuan anomali disimpan di database.

## Struktur Workspace

```text
mumtaz-bimbel-dashboard/
├── frontend/              # React SPA
│   └── src/
│       ├── app/           # Routing dan provider
│       ├── features/      # Halaman per peran: admin, tutor, parent, auth
│       ├── components/    # Komponen UI bersama
│       ├── lib/           # Axios client dan fungsi bantu
│       └── test/          # Tes frontend
├── backend/               # Express REST API
│   ├── src/
│   │   ├── routes/        # Endpoint per peran
│   │   ├── services/      # Logika bisnis
│   │   ├── integrations/  # Layanan AI dan Google Sheets
│   │   ├── middleware/    # Middleware Express, termasuk error handler
│   │   └── db/            # Skema database
│   ├── drizzle/           # Migrasi database
│   └── tests/             # Tes backend
├── packages/contracts/    # Skema Zod dan tipe bersama
└── .github/workflows/     # CI/CD
```

## Endpoint

Semua endpoint diawali `/api/v1`.

| Kelompok | Contoh |
|---|---|
| Auth | `GET /auth/me`, `POST /auth/parent-access`, `POST /auth/logout` |
| Admin | `GET /admin/attendance`, `GET /admin/billing`, `GET /admin/payroll/preview` |
| Tutor | `POST /tutor/attendance`, `GET /tutor/me/attendance`, `GET /tutor/me/payroll` |
| Orang Tua | `GET /parent/me/students`, `GET /parent/students/:student_id/billing` |
| Health | `GET /health`, `GET /health/ready` |

## Menjalankan Secara Lokal

Prasyarat: Node.js 22+ dan npm.

```bash
npm install
cp backend/.env.example backend/.env   # isi nilainya, jangan di-commit
npm run dev                            # http://localhost:5173
```

Pemeriksaan kode:

```bash
npm run typecheck
npm run lint
npm test
```
