# Mumtaz Intelligent Academic & Operations Management System

Aplikasi web untuk Bimbel Mumtaz Sampit yang menyatukan absensi tutor, validasi sesi berbasis AI, perhitungan honor, penagihan orang tua, dan pemantauan belajar anak.

- **Aplikasi:** https://app.mumtazbimbel.web.id
- **Landing page:** https://www.mumtazbimbel.web.id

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

### Admin ([app.mumtazbimbel.web.id/login/admin](https://app.mumtazbimbel.web.id/login/admin))
- Melihat dashboard pendapatan, pertumbuhan siswa, komposisi jenjang, dan sumber pendaftaran.
- Mengelola data absensi: menambah, mengubah, menghapus, dan mengoreksi label AI.
- Mengelola penagihan per keluarga, mencatat pelunasan per sesi, dan mengunduh invoice PDF.
- Melihat honor setiap tutor dan mencatat honor bulanan yang sudah dibayar.
- Mengelola master data tutor, siswa, orang tua, dan mata pelajaran, termasuk kenaikan kelas.
- Mengekspor absensi bulanan ke Google Sheets.

### Tutor ([app.mumtazbimbel.web.id/login/tutor](https://app.mumtazbimbel.web.id/login/tutor))
- Mengisi form absensi. Durasi dihitung otomatis dari jam mulai dan jam selesai.
- Merevisi sesi yang berlabel Perlu revisi.
- Melihat riwayat mengajar dan rincian honor.
- Mengunduh slip honor PDF setelah Admin mencatat pembayaran.
- Mengganti password.

### Orang Tua ([app.mumtazbimbel.web.id/login/orang-tua](https://app.mumtazbimbel.web.id/login/orang-tua))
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

Setiap sesi diperiksa oleh layanan AI (model LightGBM dan aturan batas yang pasti), lalu mendapat label Valid, Perlu revisi, atau Ditolak.

| No | Aturan & contoh | Status sesi |
|:---:|---|---|
| 01 | **Sesi normal**<br>Kirim satu sesi 10.00–11.00 (60 menit) pada jadwal yang kosong. | **Valid** |
| 02 | **Durasi terlalu pendek (&lt; 30 menit)**<br>Kirim sesi 10.00–10.29 (29 menit). | **Perlu revisi** |
| 03 | **Durasi terlalu panjang (&gt; 180 menit)**<br>Kirim sesi 10.00–13.01 (181 menit). | **Perlu revisi** |
| 04 | **Mulai terlalu pagi (&lt; 07.00)**<br>Kirim sesi 06.59–07.59. | **Perlu revisi** |
| 05 | **Mulai terlalu malam (&gt; 21.00)**<br>Kirim sesi 21.01–22.01. | **Perlu revisi** |
| 06 | **Duplikat samar**<br>Sesi awal 10.00–11.00. Kirim lagi dengan jam 12.00–13.00. | **Perlu revisi** |
| 07 | **Jadwal tutor bentrok**<br>Sesi awal 10.00–11.00. Kirim sesi 10.30–11.30 untuk siswa lain. | **Perlu revisi** |
| 08 | **Jadwal siswa bentrok**<br>Tutor lain kirim 10.00–11.00. Anda kirim 10.30–11.30 untuk siswa yang sama. | **Perlu revisi** |
| 09 | **Jadwal tutor dan siswa yang sama bentrok**<br>Sesi awal 10.00–11.00. Kirim lagi dengan jam 10.30–11.15. | **Perlu revisi** |
| 10 | **Duplikat persis**<br>Sesi awal 10.00–11.00. Isi form baru dengan seluruh data yang sama. | **Ditolak** |

- **Valid:** langsung masuk honor dan tagihan.
- **Perlu revisi:** ditahan sampai direvisi tutor atau diputuskan Admin.
- **Ditolak:** tidak dihitung dan tidak dapat diedit tutor.

Admin tetap dapat mengoreksi label AI. Jika layanan AI gagal, sesi tetap tersimpan dan menunggu pemeriksaan Admin.

## Tarif dan Perhitungan Honor

Honor bersih tutor = tarif les − potongan admin. Orang tua membayar sebesar tarif les.

### Tarif per jenjang

| No | Jenjang & contoh | Tarif les per jam | Potongan admin per jam | Honor bersih per jam |
|:---:|---|---:|---:|---:|
| 01 | **PAUD–TK**<br>Les 90 menit: Rp60.000 − Rp15.000 = Rp45.000 | Rp40.000 | Rp10.000 | **Rp30.000** |
| 02 | **SD kelas 1–3**<br>Les 90 menit: Rp90.000 − Rp15.000 = Rp75.000 | Rp60.000 | Rp10.000 | **Rp50.000** |
| 03 | **SD kelas 4–6**<br>Les 90 menit: Rp120.000 − Rp15.000 = Rp105.000 | Rp80.000 | Rp10.000 | **Rp70.000** |
| 04 | **SMP**<br>Les 90 menit: Rp150.000 − Rp15.000 = Rp135.000 | Rp100.000 | Rp10.000 | **Rp90.000** |
| 05 | **SMA**<br>Les 90 menit: Rp180.000 − Rp15.000 = Rp165.000 | Rp120.000 | Rp10.000 | **Rp110.000** |

### Pembulatan durasi dan potongan admin

| No | Durasi les & contoh | Jam tertagih | Potongan admin |
|:---:|---|:---:|---:|
| 01 | **Sampai 79 menit**<br>Contoh: les 60 menit | 1 jam | **Rp10.000** |
| 02 | **80–109 menit**<br>Contoh: les 90 menit | 1,5 jam | **Rp15.000** |
| 03 | **110–139 menit**<br>Contoh: les 120 menit | 2 jam | **Rp20.000** |
| 04 | **140–169 menit**<br>Contoh: les 150 menit | 2,5 jam | **Rp25.000** |
| 05 | **170–199 menit**<br>Contoh: les 180 menit | 3 jam | **Rp30.000** |

- Minimal 1 jam tertagih.
- Potongan admin sama untuk semua jenjang: Rp10.000 per jam, ditambah Rp5.000 untuk setiap 0,5 jam.
- Tarif dan potongan dikunci pada setiap sesi, sehingga perhitungan bulan lalu tidak berubah jika aturan tarif diperbarui.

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
