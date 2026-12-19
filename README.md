# Mumtaz Intelligent Academic & Operations Management System

Aplikasi web untuk Bimbel Mumtaz Sampit yang menyatukan absensi tutor, validasi sesi berbasis AI, perhitungan honor, penagihan orang tua, dan pemantauan belajar anak.

- **Aplikasi:** https://app.mumtazbimbel.web.id
- **Landing page:** https://www.mumtazbimbel.web.id
- **AI Service:** [AI-MODEL-MUMTAZ](https://github.com/KEBAB-SHIIII/AI-MODEL-MUMTAZ)
- **Drive Unduh Model AI:** https://drive.google.com/drive/folders/1E7Ibr56X2LjQ84mVbZhEjShevd8qrEgE?usp=sharing
- **[Setup Environment dan Cara Menjalankan Aplikasi](#setup-environment-dan-cara-menjalankan-aplikasi)**

## Setup Environment dan Cara Menjalankan Aplikasi

Proyek ini menggunakan npm workspaces yang terdiri dari frontend React, backend Express, dan paket kontrak bersama. Backend menyajikan frontend hasil build dan REST API dari satu origin. Data aplikasi disimpan di PostgreSQL, sedangkan deteksi anomali dan ringkasan belajar menggunakan layanan FastAPI yang berjalan terpisah.

### Prasyarat

- Node.js **22** dan npm, sesuai [.nvmrc](.nvmrc) dan [package.json](package.json).
- Git jika mengunduh source code melalui GitHub. Jika menggunakan ZIP, ekstrak terlebih dahulu.
- Database PostgreSQL yang mendukung koneksi TLS. Proyek menggunakan Neon dengan URL pooled untuk aplikasi dan URL direct untuk migrasi.
- Koneksi internet untuk instalasi dependensi dan akses database. Layanan AI dan Google Sheets memerlukan konfigurasi tambahan sesuai fitur yang ingin digunakan.
- Docker jika memilih menjalankan aplikasi dalam container.

### 1. Siapkan source code dan dependensi

```bash
git clone https://github.com/KEBAB-SHIIII/mumtaz-bimbel-dashboard.git
cd mumtaz-bimbel-dashboard
node --version
npm --version
npm ci
```

Jika menggunakan ZIP, buka terminal pada folder hasil ekstraksi yang berisi `package.json`, `package-lock.json`, `frontend/`, `backend/`, dan `packages/`. Jalankan semua perintah berikut dari root proyek, kecuali jika disebutkan lain.

`npm ci` memasang dependensi ketiga workspace sesuai versi pada [package-lock.json](package-lock.json). Tidak diperlukan instalasi npm terpisah di masing-masing folder.

### 2. Siapkan database dan environment

Buat database atau branch PostgreSQL kosong khusus pengujian, misalnya melalui Neon. Salin dua connection string dari database yang sama, yaitu URL pooled untuk koneksi aplikasi dan URL direct untuk migrasi. Gunakan koneksi TLS (`sslmode=verify-full` atau `sslmode=require`) sesuai konfigurasi server database.

Salin [`backend/.env.example`](backend/.env.example) menjadi `backend/.env` apabila file tersebut belum tersedia.

**Windows (PowerShell)**

```powershell
Copy-Item backend/.env.example backend/.env
```

**Linux/macOS**

```bash
cp backend/.env.example backend/.env
```

Buat dua secret acak yang berbeda dengan menjalankan perintah berikut dua kali. Gunakan hasil pertama untuk `SESSION_SECRET` dan hasil kedua untuk `PARENT_ACCESS_CODE_PEPPER`.

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64'))"
```

Buka `backend/.env` dan sesuaikan variabel berikut. Pertahankan nilai default lainnya dari template.

| Environment variable | Konfigurasi lokal |
| --- | --- |
| `NODE_ENV` | `production`, sesuai template. Mode ini juga mendukung akses melalui localhost. |
| `PORT` | `3001`. |
| `API_PREFIX` | `/api/v1`. |
| `FRONTEND_ORIGIN` | `http://localhost:3001`. |
| `FRONTEND_DIST_DIR` | `../frontend/dist`. |
| `TRUST_PROXY` | `0` untuk menjalankan di komputer lokal. |
| `DATABASE_URL` | Connection string pooled PostgreSQL milik pengguna. |
| `DATABASE_MIGRATION_URL` | Connection string direct dari database yang sama. |
| `SESSION_SECRET` | Secret acak minimal 32 karakter. |
| `PARENT_ACCESS_CODE_PEPPER` | Secret acak minimal 32 karakter yang berbeda dari `SESSION_SECRET`. Simpan nilai ini secara tetap setelah ID akses orang tua mulai digunakan. |
| `BOOTSTRAP_ADMIN_USERNAME` | Username admin awal, misalnya `admin`. |
| `BOOTSTRAP_ADMIN_PASSWORD` | Password admin yang dibuat sendiri, minimum 12 karakter dan bukan nilai placeholder. |
| `GOOGLE_SHEETS_EXPORT_ENABLED` | `false` jika belum memiliki kredensial Google Sheets. |
| `ANOMALY_SERVICE_URL` | `http://localhost:8000` jika menjalankan AI Service lokal. Kosongkan jika layanan belum tersedia. |
| `LEARNING_SUMMARY_SERVICE_URL` | `http://localhost:8000` jika menjalankan AI Service lokal. Kosongkan jika layanan belum tersedia. |

Frontend menggunakan REST API dari origin yang sama sehingga tidak memerlukan file `.env` tambahan. Backend membaca `backend/.env` secara otomatis. Semua kredensial pribadi disimpan pada file lokal tersebut. File `.env` dan `backend/secrets/` dikecualikan melalui [`.gitignore`](.gitignore), sedangkan template `.env.example` disertakan dalam proyek.

#### Opsional: konfigurasi Google Sheets

Jika ingin menggunakan fitur ekspor absensi, siapkan spreadsheet dan service account Google yang memiliki izin Editor pada spreadsheet tersebut. Konfigurasikan service account pada `backend/secrets/google-service-account.json`, lalu atur variabel berikut di `backend/.env`.

```dotenv
GOOGLE_SHEETS_EXPORT_ENABLED=true
GOOGLE_SHEETS_SPREADSHEET_ID=isi_id_spreadsheet_milik_anda
GOOGLE_SERVICE_ACCOUNT_KEY_FILE=./secrets/google-service-account.json
```

Sebagai alternatif file JSON, isi `GOOGLE_SERVICE_ACCOUNT_KEY_JSON` dengan kredensial service account. Nilai JSON dari environment diprioritaskan oleh backend. Jika ekspor tidak diperlukan, biarkan `GOOGLE_SHEETS_EXPORT_ENABLED=false`.

### 3. Build, migrasi database, dan buat admin awal

Setelah `backend/.env` terisi, jalankan perintah berikut untuk membangun seluruh workspace, membuat skema database, lalu membuat akun admin awal.

```bash
npm run build
npm run start:migrate -w backend
npm run start:bootstrap-admin -w backend
```

`npm run build` membangun shared contracts, backend (`backend/dist/`), dan frontend (`frontend/dist/`). Migrasi menggunakan berkas SQL yang disertakan di [`backend/drizzle/`](backend/drizzle/) untuk membuat tabel aplikasi dan session PostgreSQL. Gunakan database pengujian yang sudah disiapkan pada langkah sebelumnya.

Proses bootstrap admin bersifat idempoten. Jika akun sudah ada, password yang tersimpan tidak diubah. Untuk database kosong, setelah login sebagai admin, pengguna dapat menambahkan master data tutor, orang tua, siswa, dan mata pelajaran melalui aplikasi.

### 4. Jalankan aplikasi secara lokal

Jalankan aplikasi yang telah dibangun dari root proyek.

```bash
npm start
```

Setelah backend menampilkan log `api_listening`, buka [http://localhost:3001](http://localhost:3001) melalui browser. Frontend dan API berjalan dalam satu layanan. Gunakan username dan password admin yang telah dikonfigurasi pada `backend/.env` untuk login awal. Hentikan aplikasi menggunakan `Ctrl+C`.

#### Mode pengembangan dengan Vite

Untuk hot reload saat mengembangkan frontend dan backend, jalankan perintah berikut pada dua terminal terpisah dari root proyek. Database tetap harus sudah dimigrasikan.

**Terminal 1 (backend)**

```bash
npm run dev -w backend
```

**Terminal 2 (frontend)**

```bash
npm run dev -w frontend
```

Buka [http://localhost:5173](http://localhost:5173). Konfigurasi Vite meneruskan request `/api` ke backend `http://localhost:3001`, sehingga `FRONTEND_ORIGIN` di `backend/.env` tetap menggunakan `http://localhost:3001`. Hentikan server dari masing-masing terminal setelah selesai.

### 5. Alternatif menjalankan aplikasi dengan Docker

[`Dockerfile`](Dockerfile) membangun Express REST API dan frontend React ke dalam satu image. Docker membaca environment dari `backend/.env` melalui opsi `--env-file`, sehingga konfigurasi database dan admin tetap diperlukan. Jalankan perintah berikut dari root proyek.

```bash
docker build -t mumtaz-bimbel .
docker run --rm --env-file backend/.env mumtaz-bimbel node dist/scripts/migrate.js
docker run --rm --env-file backend/.env mumtaz-bimbel node dist/scripts/bootstrap-admin.js
docker run --rm --name mumtaz-dashboard --env-file backend/.env -p 3001:3001 mumtaz-bimbel
```

Buka [http://localhost:3001](http://localhost:3001). Jalankan salah satu metode pada port `3001` dalam satu waktu agar tidak terjadi konflik port.

Jika menggunakan ekspor Google Sheets dengan file kredensial, tambahkan opsi `-v "${PWD}/backend/secrets:/app/backend/secrets:ro"` sebelum nama image pada perintah startup Docker. Kredensial JSON dari environment juga dapat digunakan.

Jika AI Service berjalan di host komputer, atur `ANOMALY_SERVICE_URL` dan `LEARNING_SUMMARY_SERVICE_URL` ke `http://host.docker.internal:8000` saat menjalankan dashboard dalam Docker Desktop. Pada Docker Engine Linux, tambahkan opsi `--add-host=host.docker.internal:host-gateway` pada perintah startup container. FastAPI harus mendengarkan alamat jaringan host yang dapat diakses oleh container. Jika kedua layanan berada dalam jaringan Docker yang sama, gunakan nama host service AI pada jaringan tersebut.

### 6. Verifikasi aplikasi dan pengujian

Setelah aplikasi aktif, endpoint dan halaman berikut dapat diakses:

| Alamat lokal | Kegunaan |
| --- | --- |
| [http://localhost:3001/login/admin](http://localhost:3001/login/admin) | Login admin dengan akun hasil bootstrap. |
| [http://localhost:3001/login/tutor](http://localhost:3001/login/tutor) | Login tutor menggunakan akun yang dibuat oleh admin. |
| [http://localhost:3001/login/orang-tua](http://localhost:3001/login/orang-tua) | Akses portal orang tua. |
| [http://localhost:3001/api/v1/health](http://localhost:3001/api/v1/health) | Liveness API, respons `{"status":"ok"}` saat server aktif. |
| [http://localhost:3001/api/v1/health/ready](http://localhost:3001/api/v1/health/ready) | Readiness API dan koneksi database. HTTP `200` ketika siap atau `503` apabila database belum siap. |

Pengujian otomatis seluruh workspace dapat dijalankan tanpa menggunakan data UMKM atau API eksternal. Pengujian backend menggunakan PostgreSQL sementara berbasis PGlite.

```bash
npm run build -w @mumtaz/contracts
npm run typecheck
npm run lint
npm test
```

## Integrasi AI Service dan Unduh Model ML

Dashboard menggunakan REST API dari [repository AI-MODEL-MUMTAZ](https://github.com/KEBAB-SHIIII/AI-MODEL-MUMTAZ), yang menyediakan kode pelatihan ML, model terlatih, dan aplikasi FastAPI. Model deteksi anomali LightGBM menggunakan file `anomaly_model.pkl`. Layanan AI juga menggunakan Gemini untuk menghasilkan ringkasan perkembangan belajar.

- [Drive Unduh Model AI](https://drive.google.com/drive/folders/1E7Ibr56X2LjQ84mVbZhEjShevd8qrEgE?usp=sharing)
- [Petunjuk unduh dan muat model ML](https://github.com/KEBAB-SHIIII/AI-MODEL-MUMTAZ#unduh-dan-muat-model-ml)
- [Petunjuk setup environment dan menjalankan AI Service](https://github.com/KEBAB-SHIIII/AI-MODEL-MUMTAZ#setup-environment-dan-cara-menjalankan-aplikasi)

Untuk menjalankan seluruh fitur AI secara lokal, clone atau ekstrak proyek `AI-MODEL-MUMTAZ` ke folder terpisah. Pastikan model terlatih dan metadata berada di folder `artifacts/` pada proyek AI. Ikuti petunjuk setup AI Service, isi `GEMINI_API_KEY` pada `.env` milik AI Service untuk mengaktifkan ringkasan belajar, lalu jalankan FastAPI pada port `8000`.

Model ML dimuat ke memori oleh FastAPI pada saat startup. Periksa kesiapan service melalui [http://127.0.0.1:8000/health](http://127.0.0.1:8000/health) dan skema API melalui [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs).

Setelah AI Service aktif, pastikan env dashboard (`backend/.env`) menunjuk ke alamat layanan tersebut.

```dotenv
ANOMALY_SERVICE_URL=http://localhost:8000
ANOMALY_MODEL_NAME=anomaly-lgbm-v1
LEARNING_SUMMARY_SERVICE_URL=http://localhost:8000
```

Backend akan mengirim request deteksi anomali ke `POST /v1/anomaly/analyze` dan ringkasan belajar ke `POST /v1/learning-summary/summarize`. Kedua variabel URL tersebut berisi base URL tanpa path endpoint. Restart dashboard setelah perubahan environment.

Jika layanan AI belum tersedia, kosongkan kedua URL. Absensi tetap tersimpan dengan status `not_evaluated` untuk diperiksa oleh admin, sedangkan pembangkitan ringkasan belajar belum dapat digunakan. API key Gemini disimpan pada environment AI Service.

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

## Pengujian dan CI/CD

| Jenis | Cakupan | Hasil |
|---|---|---|
| Tes otomatis | Contracts: aturan format data | 104/104 lulus |
| Tes otomatis | Backend: API, database, dan logika bisnis | 389/389 lulus |
| Tes otomatis | Frontend: tampilan dan interaksi halaman | 205/205 lulus |
| Uji manual | Alur utama, validasi input, deteksi anomali, perhitungan honor, dan tampilan di HP | 11/11 skenario lulus |

Hasil tes otomatis per 17 Desember 2026, dengan total 698 tes. Tes backend memakai database sementara, sehingga data asli tidak tersentuh.

GitHub Actions memeriksa tipe, lint, tes, dan build pada setiap pull request ke `main`. Saat perubahan masuk ke `main`, pemeriksaan yang sama dijalankan lagi, lalu dilanjutkan dengan migrasi database dan deploy ke Azure Container Apps. Deploy dibatalkan jika ada pemeriksaan yang gagal.

## Tautan Terkait

| Tautan | Isi |
|---|---|
| [AI-MODEL-MUMTAZ](https://github.com/KEBAB-SHIIII/AI-MODEL-MUMTAZ) | Layanan AI untuk deteksi anomali absensi dan ringkasan belajar |
| [data-science](https://github.com/KEBAB-SHIIII/data-science) | Pembersihan data, analisis, dan dashboard data |
| [mumtaz-bimbel-landing-page](https://github.com/KEBAB-SHIIII/mumtaz-bimbel-landing-page) | Kode landing page |
| [Dashboard Streamlit](https://mumtazbimbel.streamlit.app/) | Visualisasi data operasional bimbel |
| [Panduan penggunaan](https://drive.google.com/drive/folders/1bW8VGFAEtY9-UxpFZPwyPr7dZivQObwq) | Panduan untuk Admin, Tutor, dan Orang Tua |
