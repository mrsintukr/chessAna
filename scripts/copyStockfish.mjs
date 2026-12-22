import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(root, 'node_modules', 'stockfish', 'bin');
const outDir = join(root, 'public', 'engine');

if (!existsSync(srcDir)) {
  console.warn('[copyStockfish] node_modules/stockfish/bin not found; skipping.');
  process.exit(0);
}

mkdirSync(outDir, { recursive: true });

const files = readdirSync(srcDir);
const liteJs = files.find((f) => /lite-single\.js$/.test(f)) || files.find((f) => /single\.js$/.test(f));
const liteWasm = liteJs ? liteJs.replace(/\.js$/, '.wasm') : undefined;

if (!liteJs || !liteWasm || !files.includes(liteWasm)) {
  console.warn('[copyStockfish] Could not locate lite-single js/wasm in:', files);
  process.exit(0);
}

copyFileSync(join(srcDir, liteJs), join(outDir, 'stockfish.js'));
copyFileSync(join(srcDir, liteWasm), join(outDir, 'stockfish.wasm'));
console.log(`[copyStockfish] Copied ${liteJs} and ${liteWasm} -> public/engine/`);

// Stockfish is GPLv3: ship its license next to the engine files we redistribute
const license = join(root, 'node_modules', 'stockfish', 'Copying.txt');
if (existsSync(license)) {
  copyFileSync(license, join(outDir, 'COPYING.txt'));
  console.log('[copyStockfish] Copied Stockfish license -> public/engine/COPYING.txt');
}
