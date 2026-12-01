import type { CSSProperties } from 'react';

const INK = 'stroke-illustration-ink';
const FLOAT = 'animate-float motion-reduce:animate-none';
const delay = (seconds: number): CSSProperties => ({ animationDelay: `${seconds}s` });

/** Bintang empat sudut kecil (aksen). */
function Sparkle({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${scale})`}
      d="M0 -10C1 -3 3 -1 10 0C3 1 1 3 0 10C-1 3 -3 1 -10 0C-3 -1 -1 -3 0 -10Z"
      className={`fill-illustration-paper ${INK}`}
      strokeWidth={2}
      strokeLinejoin="round"
    />
  );
}

function Cloud({ x, y }: { x: number; y: number }) {
  return (
    <path
      transform={`translate(${x} ${y})`}
      d="M12 32C2 32 2 18 14 18C14 6 32 2 40 12C46 4 62 6 62 18C74 18 76 32 66 32Z"
      className={`fill-illustration-paper ${INK}`}
      strokeWidth={2.5}
      strokeLinejoin="round"
    />
  );
}

/** Buku tertutup dilihat dari samping: sampul berwarna + tepi halaman putih bergaris. */
function Book({ x, y, width, height, cover }: { x: number; y: number; width: number; height: number; cover: string }) {
  const pageY = y + 10;
  const pageHeight = height - 20;
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} rx={10} className={`${cover} ${INK}`} strokeWidth={3} />
      <rect x={x + 16} y={pageY} width={width - 30} height={pageHeight} rx={4} className={`fill-illustration-paper ${INK}`} strokeWidth={2} />
      <path
        d={`M${x + 28} ${pageY + pageHeight / 3}H${x + width - 26}M${x + 28} ${pageY + (pageHeight * 2) / 3}H${x + width - 26}`}
        className="stroke-illustration-ice"
        strokeWidth={2.5}
        strokeLinecap="round"
      />
    </g>
  );
}

/**
 * Ilustrasi edukatif halaman login (dekoratif, `aria-hidden`): tumpukan buku, buku terbuka, toga,
 * bola lampu ide, globe, pensil, dan lencana nilai. Palet mengikuti landing page Mumtaz.
 */
export function AuthIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 480 440" fill="none" aria-hidden focusable="false" className={className}>
      {/* Latar */}
      <circle cx={240} cy={226} r={172} className="fill-illustration-ice" />
      <path d="M58 404H96M110 404H360M374 404H394M408 404H424" className={INK} strokeWidth={2} strokeLinecap="round" />

      {/* Awan & aksen */}
      <Cloud x={384} y={30} />
      <Cloud x={26} y={236} />
      <Sparkle x={110} y={52} />
      <Sparkle x={448} y={262} scale={0.9} />
      <Sparkle x={214} y={30} scale={0.75} />
      <circle cx={36} cy={130} r={4} className={INK} strokeWidth={2} />
      <circle cx={452} cy={348} r={4} className={INK} strokeWidth={2} />
      <path d="M354 22l10 10M364 22l-10 10M24 300l9 9M33 300l-9 9" className={INK} strokeWidth={2} strokeLinecap="round" />

      {/* Globe */}
      <g>
        <path d="M44 330A38 38 0 0 0 120 330" className={INK} strokeWidth={3} strokeLinecap="round" />
        <circle cx={82} cy={330} r={32} className={`fill-illustration-sky ${INK}`} strokeWidth={3} />
        <path
          d="M64 312C72 306 82 310 84 318C86 326 76 328 74 336C72 342 62 342 58 336C54 328 56 318 64 312Z M92 338C98 334 106 336 106 344C104 350 96 352 92 348C90 344 90 340 92 338Z"
          className="fill-illustration-mint"
        />
        <ellipse cx={82} cy={330} rx={14} ry={32} className={INK} strokeWidth={2} />
        <path d="M82 368V384" className={INK} strokeWidth={3} strokeLinecap="round" />
        <rect x={60} y={384} width={44} height={12} rx={6} className={`fill-illustration-blue ${INK}`} strokeWidth={3} />
      </g>

      {/* Tumpukan buku */}
      <Book x={130} y={350} width={220} height={54} cover="fill-illustration-blue" />
      <Book x={150} y={300} width={190} height={50} cover="fill-illustration-yellow" />
      <Book x={140} y={256} width={206} height={44} cover="fill-illustration-sky" />

      {/* Buku terbuka */}
      <path
        d="M134 186V250C176 242 214 246 240 258C266 246 304 242 346 250V186"
        className={`fill-illustration-blue ${INK}`}
        strokeWidth={3}
        strokeLinejoin="round"
      />
      <path d="M240 250C214 236 176 234 146 242V180C176 172 214 174 240 188Z" className={`fill-illustration-paper ${INK}`} strokeWidth={3} strokeLinejoin="round" />
      <path d="M240 250C266 236 304 234 334 242V180C304 172 266 174 240 188Z" className={`fill-illustration-paper ${INK}`} strokeWidth={3} strokeLinejoin="round" />
      <path
        d="M160 198C184 192 208 194 226 202M160 212C184 206 208 208 226 216M160 226C178 221 196 222 210 228M254 202C272 194 296 192 320 198M254 216C272 208 296 206 320 212M270 228C284 222 302 221 320 226"
        className="stroke-illustration-sky"
        strokeWidth={3}
        strokeLinecap="round"
      />

      {/* Pensil */}
      <g transform="translate(410 318) rotate(18)">
        <rect x={-11} y={-80} width={22} height={120} className={`fill-illustration-yellow ${INK}`} strokeWidth={3} />
        <path d="M0 -80V40" className="stroke-illustration-paper" strokeWidth={2} strokeOpacity={0.6} />
        <rect x={-11} y={40} width={22} height={12} className={`fill-illustration-sky ${INK}`} strokeWidth={3} />
        <path d="M-11 52H11V60A8 8 0 0 1 3 68H-3A8 8 0 0 1 -11 60Z" className={`fill-illustration-coral ${INK}`} strokeWidth={3} />
        <path d="M-11 -80L0 -106L11 -80Z" className={`fill-illustration-paper ${INK}`} strokeWidth={3} strokeLinejoin="round" />
        <path d="M-4 -96L0 -106L4 -96Z" className="fill-illustration-ink" />
      </g>

      {/* Bola lampu ide */}
      <g className={FLOAT} style={delay(0)}>
        <path d="M150 54V44M118 68L110 62M182 68L190 62M108 98H98M192 98H202" className={INK} strokeWidth={2.5} strokeLinecap="round" />
        <circle cx={150} cy={98} r={30} className={`fill-illustration-yellow ${INK}`} strokeWidth={3} />
        <path d="M138 104L144 94L150 104L156 94L162 104" className={INK} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
        <rect x={138} y={126} width={24} height={14} rx={4} className={`fill-illustration-sky ${INK}`} strokeWidth={3} />
      </g>

      {/* Toga */}
      <g className={FLOAT} style={delay(1.2)}>
        <path d="M292 96V118C305 130 335 130 348 118V96" className={`fill-illustration-blue ${INK}`} strokeWidth={3} strokeLinejoin="round" />
        <path d="M320 64L374 86L320 108L266 86Z" className={`fill-illustration-ink ${INK}`} strokeWidth={3} strokeLinejoin="round" />
        <path d="M320 86L362 96V122" className="stroke-illustration-yellow" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={362} cy={126} r={6} className={`fill-illustration-yellow ${INK}`} strokeWidth={2.5} />
      </g>

      {/* Lencana nilai & centang */}
      <g className={FLOAT} style={delay(0.6)}>
        <circle cx={440} cy={150} r={26} className={`fill-illustration-coral ${INK}`} strokeWidth={3} />
        <text x={440} y={158} textAnchor="middle" className="fill-illustration-paper font-display text-[22px] font-extrabold">
          A+
        </text>
      </g>
      <g className={FLOAT} style={delay(2)}>
        <circle cx={70} cy={176} r={22} className={`fill-illustration-mint ${INK}`} strokeWidth={3} />
        <path d="M60 176L67 183L81 169" className="stroke-illustration-paper" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}
