import { z } from 'zod';
import { DURATION_MINUTES_TECHNICAL_MAX, lessonTimeSchema } from '@mumtaz/contracts';

// Nilai kosong di .env ("KEY=") diperlakukan sebagai tidak diset (undefined).
const optionalString = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.string().optional(),
);

// URL opsional di .env: string kosong ("ANOMALY_SERVICE_URL=") diperlakukan sebagai tidak diset.
const optionalUrl = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.url().optional(),
);

const positiveInt = (fallback: number) =>
  z.coerce.number().int().positive().default(fallback);

const booleanFlag = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

const postgresUrl = z
  .url()
  .refine((value) => /^postgres(ql)?:\/\//.test(value), {
    message: 'Harus berupa connection string PostgreSQL',
  });

const PLACEHOLDER_PREFIX = 'replace';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
export const isHttpsOrigin = (origin: string) => new URL(origin).protocol === 'https:';
export const isLoopbackOrigin = (origin: string) => LOOPBACK_HOSTS.has(new URL(origin).hostname);

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: positiveInt(3001),
    API_PREFIX: z.string().startsWith('/').default('/api/v1'),
    FRONTEND_ORIGIN: z.url().transform((value) => new URL(value).origin),
    /**
     * Jumlah reverse proxy tepercaya di depan API (Express `trust proxy`).
     * Default `0`: X-Forwarded-For diabaikan agar IP untuk rate limit tidak bisa dipalsukan.
     */
    TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
    /**
     * Folder hasil `vite build` frontend. Bila diisi, API ikut menyajikan SPA dari origin yang
     * sama (satu service; cookie SameSite tetap first-party). Kosong = frontend di-host terpisah.
     */
    FRONTEND_DIST_DIR: optionalString,

    DATABASE_URL: postgresUrl,
    DATABASE_MIGRATION_URL: z.preprocess(
      (value) => (value === '' ? undefined : value),
      postgresUrl.optional(),
    ),

    DB_POOL_MAX: positiveInt(15),
    SESSION_SECRET: z.string().min(1),
    PARENT_ACCESS_CODE_PEPPER: z.string().min(1),
    BOOTSTRAP_ADMIN_USERNAME: optionalString,
    BOOTSTRAP_ADMIN_PASSWORD: optionalString,
    // Default teknis development, bukan kebijakan bisnis final (docs/04 §1).
    SESSION_IDLE_TIMEOUT_MINUTES: positiveInt(10080),
    AUTH_RATE_LIMIT_MAX: positiveInt(5),
    AUTH_RATE_LIMIT_WINDOW_MINUTES: positiveInt(15),
    SEED_TUTOR_PASSWORD: optionalString,

    /**
     * Batas atas durasi sesi (menit) yang diterima saat submit/revisi. Default = batas teknis
     * kontrak (24 jam); batas bisnis UMKM belum ditetapkan (O-12). Durasi di atas ambang
     * validitas tetap diterima dan dilabeli Perlu revisi (lihat ANOMALY_DURATION_OUTLIER_MINUTES).
     * Tarif les & potongan Admin ada di `services/billing/tariff.ts` (revisi PM), bukan env.
     */
    ATTENDANCE_MAX_DURATION_MINUTES: z.coerce.number().int().min(1).max(DURATION_MINUTES_TECHNICAL_MAX).default(DURATION_MINUTES_TECHNICAL_MAX),

    GOOGLE_SHEETS_EXPORT_ENABLED: booleanFlag,
    GOOGLE_SHEETS_SPREADSHEET_ID: optionalString,
    GOOGLE_SERVICE_ACCOUNT_KEY_FILE: optionalString,
    /** Isi JSON key service account langsung dari env (mis. secret Azure Container Apps); diutamakan atas KEY_FILE. */
    GOOGLE_SERVICE_ACCOUNT_KEY_JSON: optionalString,
    /** Batas waktu satu panggilan Google Sheets API (ms). */
    GOOGLE_SHEETS_TIMEOUT_MS: positiveInt(20_000),

    // =========================================================================
    // Integrasi AI Anomaly Detection (Model ML FastAPI)
    // =========================================================================

    /**
     * URL dasar layanan FastAPI model ML milik kita (contoh: http://localhost:8000).
     * Jika diisi, backend memakai `HttpAnomalyDetector` (`ml_fastapi`); jika kosong,
     * sesi ditandai `not_evaluated` dan divalidasi manual oleh Admin.
     */
    ANOMALY_SERVICE_URL: optionalUrl,
    /**
     * Nama/versi model ML yang dicatat ke kolom `anomaly_flags.model` untuk audit
     * (contoh: `anomaly-lgbm-v1`).
     */
    ANOMALY_MODEL_NAME: optionalString,

    /**
     * Batas atas durasi normal (menit). Durasi di atas nilai ini (> 180 menit)
     * dilabeli `needs_revision`. Nilai tepat 180 menit masih dianggap `valid`.
     */
    ANOMALY_DURATION_OUTLIER_MINUTES: positiveInt(180),
    /**
     * Batas bawah durasi normal (menit). Durasi di bawah nilai ini (< 30 menit)
     * dilabeli `needs_revision`. Nilai tepat 30 menit masih dianggap `valid`.
     */
    ANOMALY_DURATION_MIN_MINUTES: positiveInt(30),
    /**
     * Batas jam mulai paling malam (WIB, format "HH:MM"). Sesi yang dimulai
     * setelah jam ini (> 21:00) dilabeli `needs_revision`; tepat 21:00 masih `valid`.
     */
    ANOMALY_LATE_START_AFTER: lessonTimeSchema.default('21:00'),
    /**
     * Batas jam mulai paling pagi (WIB, format "HH:MM"). Sesi yang dimulai
     * sebelum jam ini (< 07:00) dilabeli `needs_revision`; tepat 07:00 masih `valid`.
     */
    ANOMALY_EARLY_START_BEFORE: lessonTimeSchema.default('07:00'),
    /** Batas waktu satu panggilan provider anomali (ms); lewat batas → status `failed`. */
    ANOMALY_PROVIDER_TIMEOUT_MS: positiveInt(20_000),

    // =========================================================================
    // Integrasi Generative AI Learning Summary (FastAPI)
    // =========================================================================

    /**
     * URL dasar layanan FastAPI untuk ringkasan belajar orang tua (`POST /v1/learning-summary/summarize`).
     * Boleh sama dengan `ANOMALY_SERVICE_URL` bila berada di satu service FastAPI.
     * Jika kosong, endpoint generate mengembalikan 503 sementara `GET /summaries` tetap 200.
     */
    LEARNING_SUMMARY_SERVICE_URL: optionalUrl,
    /** Nama model fallback untuk kolom audit `learning_summaries.model` bila AI service tidak mengirim `model`. */
    LEARNING_SUMMARY_MODEL_NAME: optionalString,
    /** Batas waktu satu panggilan provider ringkasan belajar (ms); default 30 detik. */
    LEARNING_SUMMARY_TIMEOUT_MS: positiveInt(30_000),
  })
  .superRefine((env, ctx) => {
    if (env.SESSION_SECRET === env.PARENT_ACCESS_CODE_PEPPER) {
      ctx.addIssue({
        code: 'custom',
        path: ['PARENT_ACCESS_CODE_PEPPER'],
        message: 'Harus berbeda dari SESSION_SECRET',
      });
    }

    if (env.GOOGLE_SHEETS_EXPORT_ENABLED) {
      if (!env.GOOGLE_SHEETS_SPREADSHEET_ID) {
        ctx.addIssue({
          code: 'custom',
          path: ['GOOGLE_SHEETS_SPREADSHEET_ID'],
          message: 'Wajib diisi bila GOOGLE_SHEETS_EXPORT_ENABLED=true',
        });
      }
      if (!env.GOOGLE_SERVICE_ACCOUNT_KEY_FILE && !env.GOOGLE_SERVICE_ACCOUNT_KEY_JSON) {
        ctx.addIssue({
          code: 'custom',
          path: ['GOOGLE_SERVICE_ACCOUNT_KEY_FILE'],
          message: 'Isi GOOGLE_SERVICE_ACCOUNT_KEY_FILE atau GOOGLE_SERVICE_ACCOUNT_KEY_JSON bila GOOGLE_SHEETS_EXPORT_ENABLED=true',
        });
      }
    }

    if (env.NODE_ENV === 'production') {
      for (const key of ['SESSION_SECRET', 'PARENT_ACCESS_CODE_PEPPER'] as const) {
        const value = env[key];
        if (value.length < 32 || value.startsWith(PLACEHOLDER_PREFIX)) {
          ctx.addIssue({
            code: 'custom',
            path: [key],
            message: 'Production membutuhkan secret acak minimal 32 karakter',
          });
        }
      }
      // Loopback (laptop owner) boleh HTTP; domain publik wajib HTTPS.
      if (!isHttpsOrigin(env.FRONTEND_ORIGIN) && !isLoopbackOrigin(env.FRONTEND_ORIGIN)) {
        ctx.addIssue({ code: 'custom', path: ['FRONTEND_ORIGIN'], message: 'Production wajib memakai origin HTTPS (kecuali localhost)' });
      }
      for (const key of ['DATABASE_URL', 'DATABASE_MIGRATION_URL'] as const) {
        const value = env[key];
        if (value && !/[?&]sslmode=(require|verify-ca|verify-full)\b/.test(value)) {
          ctx.addIssue({ code: 'custom', path: [key], message: 'Production wajib memakai koneksi TLS (sslmode=require/verify-full)' });
        }
      }
      const adminPassword = env.BOOTSTRAP_ADMIN_PASSWORD;
      if (adminPassword && (adminPassword.length < 12 || adminPassword.startsWith(PLACEHOLDER_PREFIX))) {
        ctx.addIssue({
          code: 'custom',
          path: ['BOOTSTRAP_ADMIN_PASSWORD'],
          message: 'Production membutuhkan password Admin minimal 12 karakter (bukan placeholder)',
        });
      }
      if (env.SEED_TUTOR_PASSWORD) {
        ctx.addIssue({
          code: 'custom',
          path: ['SEED_TUTOR_PASSWORD'],
          message: 'Hanya untuk development; jangan diset di production',
        });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

export class EnvValidationError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(`Konfigurasi environment tidak valid:\n${issues.map((i) => `  - ${i}`).join('\n')}`);
    this.name = 'EnvValidationError';
    this.issues = issues;
  }
}

/**
 * Validasi environment. Pesan error hanya memuat nama variabel dan alasan,
 * tidak pernah nilai, agar secret tidak bocor ke log.
 */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new EnvValidationError(
      result.error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`),
    );
  }
  return result.data;
}

/**
 * Status integrasi eksternal yang dicatat saat server startup (`GET /health`).
 * Provider anomali: `ml_fastapi` bila `ANOMALY_SERVICE_URL` diset (model ML FastAPI),
 * `not_configured` bila kosong (tidak ada fake success).
 */
export function integrationStatus(env: Env) {
  return {
    googleSheetsExport: env.GOOGLE_SHEETS_EXPORT_ENABLED ? 'configured' : 'disabled',
    anomalyProvider: env.ANOMALY_SERVICE_URL ? 'ml_fastapi' : 'not_configured',
    learningSummaryProvider: env.LEARNING_SUMMARY_SERVICE_URL ? 'genai_fastapi' : 'not_configured',
  } as const;
}
