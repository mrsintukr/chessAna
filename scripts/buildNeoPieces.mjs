// Generates the original "Neo-style" piece set (src/assets/pieces/neo/*.svg).
// Clean-room drawings: chunky rounded silhouettes, thick dark outline and soft
// directional shading. No third-party artwork is used.
//
// Usage: node scripts/buildNeoPieces.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets', 'pieces', 'neo');

const PALETTES = {
  w: {
    light: '#ffffff',
    mid: '#f1eee8',
    dark: '#c9c3b8',
    stroke: '#262421',
    detail: '#262421',
    accent: '#262421',
  },
  b: {
    light: '#6e6a66',
    mid: '#565350',
    dark: '#2f2d2a',
    stroke: '#1a1816',
    detail: '#8c8782',
    accent: '#1a1816',
  },
};

const SW = 3.4; // outline width in a 100x100 viewBox

// Shared pedestal used by every piece
const base = (y = 77, w = 58) =>
  `<rect x="${50 - w / 2}" y="${y}" width="${w}" height="13" rx="5.5" class="f"/>`;

const PIECES = {
  P: () => `
    <path class="f" d="M37 45 C37 58 26 64 24 78 H76 C74 64 63 58 63 45 Z"/>
    <rect class="f" x="31" y="38" width="38" height="10" rx="5"/>
    <circle class="f" cx="50" cy="25" r="15"/>
    ${base(77, 62)}`,

  R: () => `
    <path class="f" d="M30 44 H70 L73 76 H27 Z"/>
    <rect class="f" x="25" y="38" width="50" height="9" rx="3.5"/>
    <path class="f" d="M21 12 H34 V20 H43 V12 H57 V20 H66 V12 H79 V33 Q79 39 73 39 H27 Q21 39 21 33 Z"/>
    ${base(76, 66)}`,

  B: () => `
    <path class="f" d="M37 60 C37 68 29 72 26 78 H74 C71 72 63 68 63 60 Z"/>
    <rect class="f" x="31" y="52" width="38" height="10" rx="5"/>
    <path class="f" d="M50 16 C68 27 73 42 65 53 H35 C27 42 32 27 50 16 Z"/>
    <circle class="f" cx="50" cy="13" r="5.5"/>
    <path class="a" d="M56 27 L46 39"/>
    ${base(77, 62)}`,

  N: () => `
    <path class="f" d="M72 78
      C77 62 78 46 72 33
      C67 22 58 15 47 14
      L45 6 L37 14
      C28 18 21 27 17 37
      C15 43 16 48 21 50
      C25 52 31 51 35 49
      C39 48 42 48 45 49
      C39 57 30 64 28 78 Z"/>
    <path class="d" d="M62 23 C70 33 72 48 68 66"/>
    <circle class="a fill" cx="37" cy="29" r="2.8"/>
    <circle class="a fill" cx="24.5" cy="43" r="1.6"/>
    ${base(77, 64)}`,

  Q: () => `
    <path class="f" d="M32 70 C32 74 28 76 26 79 H74 C72 76 68 74 68 70 Z"/>
    <rect class="f" x="29" y="62" width="42" height="9" rx="3"/>
    <path class="f" d="M20 31 L31 63 H69 L80 31 L64 47 L63 23 L55 45 L50 19 L45 45 L37 23 L36 47 Z"/>
    <circle class="f" cx="20" cy="29" r="5"/>
    <circle class="f" cx="37" cy="21" r="5"/>
    <circle class="f" cx="50" cy="16" r="5.5"/>
    <circle class="f" cx="63" cy="21" r="5"/>
    <circle class="f" cx="80" cy="29" r="5"/>
    ${base(78, 64)}`,

  K: () => `
    <path class="f" d="M32 70 C32 74 28 76 26 79 H74 C72 76 68 74 68 70 Z"/>
    <rect class="f" x="30" y="62" width="40" height="9" rx="3"/>
    <path class="f" d="M50 36 C42 26 22 26 22 42 C22 51 29 56 33 63 H67 C71 56 78 51 78 42 C78 26 58 26 50 36 Z"/>
    <path class="f" d="M50 36 C46 32 45 28 50 24 C55 28 54 32 50 36 Z"/>
    <path class="f" d="M46.5 6 H53.5 V12 H59 V19 H53.5 V25 H46.5 V19 H41 V12 H46.5 Z"/>
    <path class="d" d="M50 38 V61"/>
    ${base(78, 64)}`,
};

function svg(color, type) {
  const p = PALETTES[color];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <defs>
    <linearGradient id="g" gradientUnits="userSpaceOnUse" x1="22" y1="12" x2="80" y2="88">
      <stop offset="0" stop-color="${p.light}"/>
      <stop offset="0.45" stop-color="${p.mid}"/>
      <stop offset="1" stop-color="${p.dark}"/>
    </linearGradient>
  </defs>
  <style>
    .f{fill:url(#g);stroke:${p.stroke};stroke-width:${SW};stroke-linejoin:round;stroke-linecap:round}
    .d{fill:none;stroke:${p.detail};stroke-width:2.6;stroke-linecap:round;opacity:.9}
    .a{fill:none;stroke:${p.accent};stroke-width:3;stroke-linecap:round}
    .a.fill{fill:${p.accent};stroke:none}
  </style>
  <g>${PIECES[type]()}</g>
</svg>
`;
}

mkdirSync(outDir, { recursive: true });
for (const color of ['w', 'b']) {
  for (const type of Object.keys(PIECES)) {
    writeFileSync(join(outDir, `${color}${type}.svg`), svg(color, type).replace(/\n\s*\n/g, '\n'));
  }
}
console.log(`[buildNeoPieces] wrote 12 SVGs to ${outDir}`);
