const LINE = 'stroke-primary';
const STROKE = { strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/**
 * Maskot 404 (dekoratif, `aria-hidden`): buku bertoga berwajah bingung di tengah alat tulis yang
 * berserakan — tanda tanya, pensil, kaca pembesar. Garis monokrom memakai token `primary`, jadi otomatis
 * biru (landing page) atau hijau (tema Admin).
 */
export function NotFoundIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 300 200" fill="none" aria-hidden focusable="false" className={className}>
      {/* Bayangan & lintasan */}
      <ellipse cx={158} cy={146} rx={48} ry={8} className="fill-primary/25" />
      <path d="M56 152C84 164 108 156 128 144" className={LINE} {...STROKE} />
      <path d="M190 124C208 118 224 120 236 124" className={LINE} {...STROKE} />
      <ellipse cx={246} cy={125} rx={8} ry={4.5} className={`fill-surface ${LINE}`} {...STROKE} />

      {/* Buku maskot: tebal halaman di belakang, sampul di depan */}
      <rect x={126} y={46} width={64} height={92} rx={8} className={`fill-primary ${LINE}`} {...STROKE} />
      <rect x={118} y={40} width={64} height={92} rx={8} className={`fill-primary-subtle ${LINE}`} {...STROKE} />
      <path d="M131 42V130" className={LINE} {...STROKE} />

      {/* Wajah bingung */}
      <path d="M140 72L149 67M163 67L172 72" className={LINE} {...STROKE} />
      <ellipse cx={146} cy={81} rx={3.5} ry={5} className="fill-primary" />
      <ellipse cx={166} cy={81} rx={3.5} ry={5} className="fill-primary" />
      <path d="M146 104Q156 95 166 104" className={LINE} {...STROKE} />
      <path d="M178 58C176 62 175 65 177 67C179 69 182 67 181 63C181 61 179 59 178 58Z" className={`fill-surface ${LINE}`} strokeWidth={2} strokeLinejoin="round" />

      {/* Toga kecil */}
      <g transform="rotate(-12 150 30)">
        <path d="M136 34V42C144 48 156 48 164 42V34" className={`fill-primary-subtle ${LINE}`} {...STROKE} />
        <path d="M150 20L178 31L150 42L122 31Z" className={`fill-primary-subtle ${LINE}`} {...STROKE} />
        <path d="M150 31L128 38V48" className={LINE} {...STROKE} />
        <circle cx={128} cy={51} r={3} className="fill-primary" />
      </g>

      {/* Tanda tanya */}
      <path d="M70 58A10 10 0 1 1 84 67C81 69 80 71 80 75" className={LINE} {...STROKE} />
      <circle cx={80} cy={84} r={2.5} className="fill-primary" />

      {/* Pensil */}
      <g transform="translate(92 118) rotate(-35)">
        <rect x={-6} y={-24} width={12} height={34} rx={2} className={`fill-primary-subtle ${LINE}`} {...STROKE} />
        <path d="M-6 10L0 22L6 10" className={`fill-surface ${LINE}`} {...STROKE} />
        <path d="M-6 -16H6" className={LINE} strokeWidth={2.5} />
      </g>

      {/* Kaca pembesar */}
      <circle cx={222} cy={60} r={12} className={`fill-surface ${LINE}`} {...STROKE} />
      <path d="M231 69L242 80" className={LINE} strokeWidth={4} strokeLinecap="round" />

      {/* Aksen kecil */}
      <path d="M44 108L52 116M52 108L44 116" className={LINE} strokeWidth={2.5} strokeLinecap="round" />
      <circle cx={204} cy={30} r={4} className={LINE} strokeWidth={2.5} />
      <circle cx={104} cy={30} r={3} className="fill-primary" />
    </svg>
  );
}
