# Implementation Plan — ChessAna (Chess.com-Grade Game Analyzer & Puzzle Trainer)

> **Product goal:** A fast, zero-bloat, 100% client-side chess game analyzer and tactical puzzle trainer built with the exact visual clarity, tactile feel, and board/piece craft of Chess.com — **with zero AI-slop aesthetics** and no paywall.

---

## 1. Non-Negotiable Priorities & Design Charter

### #1 Priority: Exact Chess.com Board & Piece Fidelity
The board and pieces are the centerpiece of every screen. They must look indistinguishable from Chess.com at first glance on both standard and Retina displays:
- **Classic Green board geometry:** Square aspect ratio locked to `1:1`, crisp 0px inner square borders, subtle `4px` outer board radius, flush left-side vertical evaluation bar (`28px–32px` wide) separated by a clean `8px–12px` gap.
- **Exact square colors (Classic Green default):**
  - Light squares: `#EBECD0`
  - Dark squares: `#739552`
  - Last-move highlight (tinted overlay matching Chess.com's warm yellow-green): `rgba(255, 255, 51, 0.50)` (`#F5F682` on light, `#B9CA43` on dark)
  - Selected piece square: same warm highlight tint as last move
  - Legal move dot (empty square): centered circle `32%` of square width, `rgba(0, 0, 0, 0.14)`
  - Legal capture ring (occupied square): outer hollow ring `88%` diameter with `8%` stroke width, `rgba(0, 0, 0, 0.14)`
  - King in check: soft radial crimson glow `radial-gradient(ellipse at center, rgba(255,0,0,0.85) 0%, rgba(231,0,0,0.75) 25%, rgba(169,0,0,0) 89%)`
  - Right-click user square highlights:
    - Default (Right-click): translucent coral-red `rgba(235, 97, 80, 0.80)`
    - `Shift` + Right-click: green `rgba(172, 206, 89, 0.80)`
    - `Ctrl/Cmd` + Right-click: amber `rgba(255, 170, 0, 0.80)`
    - `Alt` + Right-click: blue `rgba(82, 176, 220, 0.80)`
  - Right-click arrows: flat tapered shaft (`22%` square width) + crisp triangular head at `80%` opacity, matching Chess.com's classic amber `#FFA400` default (with `Shift`/`Ctrl`/`Alt` color modifiers).
- **Inside-square coordinates:** Rendered *inside* the board edge — ranks `1–8` top-left of the leftmost file, files `a–h` bottom-right of the bottom rank, bold `11px–13px` at `clamp()` scaling, colored with the **opposite** square color (`#739552` on light squares, `#EBECD0` on dark squares), flipping accurately with board orientation.
- **Move classification corner badge:** Anchored cleanly to the top-right corner of the destination square (`28%` of square width, slightly overhanging by `~10%` with a subtle dark ring and spring pop-in animation), showing the exact move icon (`!!`, `!`, `★`, `✓`, `?!`, `?`, `×`, `??`, book, forced).
- **Promotion picker:** Vertical floating 4-piece card anchored directly inside the promotion file (`Q, R, B, N` top-down from the promoting rank, crisp `#FFFFFF` surface with subtle shadow and close `×` footer bar).

### Anti-AI-Slop Design Charter
Explicitly banned patterns so the UI feels like a serious, handcrafted chess product:
- **NO** purple/violet accents on dark backgrounds
- **NO** neon glows, glowing colored borders, or glassmorphism blur cards
- **NO** gradient text headlines or decorative pulsing "pill" badges above headings
- **NO** grid-line/particle/mesh background overlays
- **NO** icon-stuffed bento dashboards or SaaS marketing hero pages
- **NO** deeply nested rounded cards (max 1 surface layer inside a panel; prefer flat `1px` dividers over boxes-in-boxes)

Instead, every screen follows **Chess.com's proven dark-room utilitarian craft**:
- Warm charcoal-espresso neutral surfaces (`#302E2B` app canvas, `#262421` side rails/panels, `#21201D` inset wells) — easy on the eyes for hours of analysis while letting the green board pop.
- Tactile, signature 3D bottom-bevel primary green buttons (`#81B64C` face, `0 4px 0 #45753C` solid lip, `#A3D160` hover, press translates down `2px`).
- Secondary flat charcoal buttons (`#3C3A38` / `#45423E` hover) with crisp 1px contrast.
- Tabular numerals (`font-variant-numeric: tabular-nums`) on all clocks, evaluations, ratings, accuracy percentages, and move numbers so text never jitters during live engine calculation.
- Direct-to-app launch: opening the site immediately shows the full chessboard and workspace — zero splash page bloat.

---

## 2. Exact Design System Tokens (`src/styles/tokens.css`)

```css
:root {
  /* Core Warm Charcoal Surfaces (Chess.com Dark Shell) */
  --bg-canvas: #302e2b;          /* Main viewport backdrop */
  --bg-nav: #262421;             /* Left navigation rail */
  --bg-panel: #262421;           /* Right analysis / puzzle panel */
  --bg-panel-elevated: #2b2926;  /* Headers, report summary strips */
  --bg-well: #21201d;            /* Inset wells (engine lines, PGN box, move list alt) */
  --bg-row-alt: #2b2926;         /* Zebra-striped move rows */
  --bg-hover: rgba(255, 255, 255, 0.08);
  --bg-active: rgba(255, 255, 255, 0.14);

  /* Hairline Borders */
  --border-subtle: rgba(255, 255, 255, 0.08);
  --border-strong: rgba(255, 255, 255, 0.16);

  /* Typography */
  --font-sans: 'Figtree', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;
  --text-primary: #ffffff;
  --text-secondary: rgba(255, 255, 255, 0.72);
  --text-muted: rgba(255, 255, 255, 0.50);
  --text-on-light: #312e2b;

  /* Signature Tactile Brand Accents */
  --green-primary: #81b64c;
  --green-hover: #a3d160;
  --green-bevel: #45753c;
  --green-soft: rgba(129, 182, 76, 0.16);

  /* Classic Green Chessboard (Default) */
  --board-light: #ebecd0;
  --board-dark: #739552;
  --board-highlight: rgba(255, 255, 51, 0.50);
  --board-highlight-last: rgba(245, 246, 130, 0.55);
  --board-legal-dot: rgba(0, 0, 0, 0.14);
  --board-coord-light: var(--board-dark);
  --board-coord-dark: var(--board-light);
  --board-radius: 4px;

  /* Eval Bar */
  --eval-white: #ffffff;
  --eval-black: #403d39;
  --eval-text-on-white: #403d39;
  --eval-text-on-black: #ffffff;

  /* Move Classification Palette (Chess.com-matched) */
  --cls-brilliant: #26c2a3;      /* !! Teal */
  --cls-great: #5c8bb0;          /* !  Steel Blue */
  --cls-best: #81b64c;           /* ★  Green */
  --cls-excellent: #96bc4b;      /* ✓  Light Green */
  --cls-good: #96af8b;           /* •  Muted Sage */
  --cls-book: #d5a47d;           /* Book Tan */
  --cls-forced: #98a2b3;         /* →  Slate Gray */
  --cls-inaccuracy: #f7c631;     /* ?! Yellow */
  --cls-mistake: #ffa459;        /* ?  Orange */
  --cls-miss: #ff7769;           /* ×  Coral */
  --cls-blunder: #fa412d;        /* ?? Red */

  /* Radii & Motion */
  --radius-sm: 4px;
  --radius-md: 6px;
  --radius-lg: 10px;
  --ease-piece: cubic-bezier(0.22, 1, 0.36, 1);
  --dur-piece: 140ms;
  --dur-eval: 320ms;
}
```

### Typography Notes
- **`Figtree`** (Google Fonts, weights `400, 500, 600, 700, 800`) is the closest open-source geometric sans to Chess.com's proprietary `Chess Sans` — crisp, warm, legible at `12px–14px` in dense move lists and punchy at `22px–28px` for report card accuracy figures.
- **`JetBrains Mono`** is reserved strictly for raw FEN strings, PGN text areas, and engine depth/NPS readouts.

### Additional Board Themes (Optional Switcher in Settings)
| Theme | Light Square | Dark Square | Highlight |
| :--- | :---: | :---: | :---: |
| **Green** *(default — exact Chess.com)* | `#EBECD0` | `#739552` | `#F5F682` / `#B9CA43` |
| **Brown / Classic Wood** | `#F0D9B5` | `#B58863` | `#CDD16A` / `#AAA23B` |
| **Slate / Blue** | `#DEE3E6` | `#8CA2AD` | `#F7EC59` / `#6F9EB2` |
| **Icy Sea** | `#EAF0F5` | `#6992AE` | `#C8E0F4` / `#558CB8` |
| **Walnut** | `#E8D8BE` | `#966D4B` | `#E3D26F` / `#AA9544` |
| **Tournament** | `#EAEAE5` | `#3F6A4A` | `#F3F084` / `#6FA14F` |

---

## 3. Achieving Exact Chess.com Pieces & Board (3-Tier Asset Strategy)

Because Chess.com's proprietary `Neo` piece images are copyrighted assets owned by Chess.com, this repo should **not** scrape or commit copyrighted files into public git. Instead, we implement a clean **3-tier piece system** so the board looks exact from day one and supports 1:1 personal packs:

1. **Tier 1 (Default Built-In): Clean-Room "Neo-Exact" SVG Piece Set (`src/assets/pieces/neo-exact/`)**
   - 12 handcrafted vector SVGs (`wp, wn, wb, wr, wq, wk, bp, bn, bb, br, bq, bk`) with identical `viewBox="0 0 150 150"` and uniform bottom baseline padding so pieces sit firmly and consistently in squares.
   - Engineered around the exact visual qualities that make Chess.com Neo iconic:
     - **White pieces:** warm off-white body (`#F9F9F9`) with soft bottom-right cool-gray inner shading (`#D8D8D8`), crisp dark charcoal stroke (`#1F1E1C`, `4.2px` scaled uniformly). Never stark flat white.
     - **Black pieces:** rich dark graphite body (`#555350` highlight to `#34322F` shade) with crisp `#1A1917` outer contour and subtle light internal rim accents (`#7A7773`) so black pieces stay razor-sharp on dark green squares too.
     - **Silhouettes:** plump rounded Neo proportions (broad curved base, distinct rounded knight muzzle and thick mane, clean cross-crowned king, rounded droplet pawn head, balanced symmetric queen crown) — instantly recognizable at 36px thumbnails and 110px desktop squares.
     - **Subtle ground contact shadow:** light CSS `drop-shadow(0 2px 1.5px rgba(0,0,0,0.22))` (slightly elevated during drag: `drop-shadow(0 8px 12px rgba(0,0,0,0.35)) scale(1.06)`).
2. **Tier 2 (Built-In Open Alternatives):**
   - Clean, properly licensed open vector sets selectable in Settings: **Kaneo** *(community Neo-inspired vector set)*, **Staunty**, **CBurnett** (Lichess classic), and **Alpha/Merida**.
3. **Tier 3 (BYO Personal Asset Pack Loader):**
   - Pluggable `PieceTheme` registry supporting `/public/pieces/<theme>/{w,b}{P,N,B,R,Q,K}.{svg,png,webp}`.
   - Drag-and-drop **Custom Piece Pack Uploader** in Settings (accepts a folder or 12 PNG/SVG/WEBP files named `wp.png`..`bk.png`, stored locally in IndexedDB) so you can drop in any personal 300px/SVG piece set for 100% 1:1 fidelity locally without ever publishing copyrighted files to GitHub.

### Custom Board Component vs `chessground`
**Decision: Build a purpose-built lightweight React + PointerEvents board (`src/components/Board/`).**
- Why not `chessground` or `react-chessboard`?
  - Full control over Chess.com's exact layer stack, inside-square coordinate styling, legal dot/ring ratios, vertical promotion card, square-corner classification badge spring pop, tapered SVG arrows, and seamless piece drag physics without overriding hundreds of lines of library CSS.
  - Zero external DOM diff conflicts with React 19 state transitions or framer/CSS animations.
- **Exact 8-Layer Board Stack (`z-index` bottom to top):**
  1. Squares grid (64 CSS Grid cells + subtle texture option)
  2. Square overlays (last-move highlight, selected square, check radial glow, puzzle hint glow, right-click user highlights)
  3. Inside-square coordinates (`a–h`, `1–8` with `pointer-events: none`)
  4. Legal move hints (dots & capture rings)
  5. Static & animating pieces (`transform: translate3d(x, y, 0)` GPU-composited sliding; captured piece fades out briefly)
  6. Right-click & engine SVG arrows layer (`<svg viewBox="0 0 800 800">`)
  7. Move classification corner badge (`!!`, `!`, `??`, etc., anchored to destination square top-right)
  8. Active dragged piece (follows pointer centered, elevated shadow, `cursor: grabbing`) & Promotion picker overlay

### Authentic Sound Engine (`src/core/audio.ts`)
- Built with Web Audio API so zero external MP3 downloads are required to boot, generating crisp low-latency percussive wooden sounds tuned to Chess.com's distinct feedback cues:
  - `move` (clean soft wood click)
  - `capture` (deeper resonant wood knock)
  - `castle` (two staggered wood taps 75ms apart)
  - `check` (bright metallic-wood accent tick)
  - `promote` (upward dual chime)
  - `gameEnd` / `puzzleSolved` (warm ascending major triad ping)
  - `puzzleWrong` / `blunder` (short muted low buzz)
- Includes optional custom `.mp3`/`.wav` sound pack drop-in override + mute toggle persisted in `localStorage`.

---

## 4. Technology Stack

| Layer | Choice | Rationale |
| :--- | :--- | :--- |
| **Build & Runtime** | Vite + React 19 + TypeScript (strict) | Instant HMR, clean static build, zero server needed |
| **Styling** | **Vanilla CSS** (CSS Custom Properties + per-component `.css`) | Pixel-exact Chess.com styling, zero Tailwind bloat, crisp dark surface hierarchy |
| **Chess Logic** | `chess.js` | Bulletproof legality, SAN/UCI, FEN/PGN parsing, check/mate/draw detection |
| **Engine** | `stockfish@19.0.2` (`lite-single` WASM) | Same JS/WASM family authored for Chess.com's browser engine; works everywhere with **zero COOP/COEP headers** |
| **Charts** | Custom lightweight SVG Eval Graph | Exact Chess.com look (white/charcoal split fill, clickable scrub, classification markers), zero heavy charting deps |
| **Persistence** | IndexedDB (tiny typed wrapper) + `localStorage` | Cache analyzed games, save PGN library, track puzzle Elo/history/streaks, store custom piece packs |
| **Icons** | Custom crisp minimal SVG icon set + Lucide (sparingly for UI controls) | Custom vector badges for `!! / ! / ★ / ✓ / ?! / ? / × / ?? / Book / Forced` |
| **Testing** | Vitest + React Testing Library | Unit tests for accuracy math, move classifier, variation tree, PGN parser, puzzle evaluator |
| **Hosting** | 100% static (GitHub Pages / Cloudflare Pages / Netlify / Vercel) | Zero backend, zero secrets, instant offline-friendly analysis |

> **Stockfish Multi-Threaded Note:** Default uses `stockfish-19-lite-single.js` + `.wasm` copied into `public/engine/`. We abstract the worker behind `EngineClient` so enabling `stockfish-19-multi` later (on hosts sending `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`) is a one-line config switch.

---

## 5. Layout & Information Architecture

### Desktop Layout (`≥ 1100px`) — Zero Page Scroll Workspace
```
┌───────┬────────────────────────────────────────────┬──────────────────────────┐
│ Rail  │  [Opponent Avatar · Name · Rating · Caps]  │  Mode Tabs / Header      │
│ 64px  ├────┬───────────────────────────────────────┤  (Review | Engine | PGN) │
│       │ E  │                                       │                          │
│  [♟]  │ v  │                                       │  Scrollable Content:     │
│ Analyze│ a  │          8×8 Chessboard               │  - Report Card / Eval    │
│       │ l  │     min(100vh - 152px, 100%)          │  - Move List (2-col)     │
│  [★]  │    │                                       │  - Coach Explanation     │
│ Review │ B  │      (Neo-exact SVG pieces)           │  - Variation Branches    │
│       │ a  │                                       │  - Puzzle Card           │
│  [🧩] │ r  │                                       │                          │
│Puzzles│    │                                       ├──────────────────────────┤
│       │30px│                                       │  Transport Bar           │
│  [📚] │    │                                       │  |<<  <  ▶  >  >>|  ↻  ⚙ │
│Library├────┴───────────────────────────────────────┤  Primary Action CTA      │
│       │  [Player Avatar · Name · Rating · Caps]    │  (Retry / Next Puzzle)   │
│  [⚙]  │                                            │                          │
└───────┴────────────────────────────────────────────┴──────────────────────────┘
```

### Responsive Layout
- **Tablet (`768px–1099px`):** Slim top bar replaces vertical rail; board scales fluidly beside narrower `320px` right panel.
- **Mobile (`< 768px`):** Full-width edge-to-edge board (`100vw`) with horizontal mini eval bar directly underneath, compact player strips above/below, fixed bottom transport bar (`|< < > >|`), and tabbed sheet below for Moves / Review / Engine / Puzzles.

---

## 6. Feature Specifications

### Module A: Game Analyzer & Game Review

#### A1. Game Import Modal
- **Chess.com Username Lookup:** Uses public API `https://api.chess.com/pub/player/{user}/games/archives` → fetch latest archive(s), display clean game table (opponent, time class icon, W/L/D badge, date, accuracy if available, opening) with instant click-to-analyze.
- **Lichess Username Lookup:** Uses public API `https://lichess.org/api/games/user/{user}?max=30&pgnInJson=true&opening=true` (NDJSON streaming).
- **Paste PGN / Upload `.pgn` / Load FEN:** Multi-game PGN splitting + validation with helpful inline errors.
- **Built-in Showcase Games:** 3 famous classic games (e.g., Opera Game, Immortal Game, Kasparov vs Topalov 1999) so users can click once and experience full Game Review instantly with zero setup.

#### A2. Batch Analysis Engine (`src/engine/gameReviewer.ts`)
- Dedicated Web Worker running `stockfish-19-lite-single` with UCI command queue, request cancellation, and position cache.
- **Two-pass or configurable depth:**
  - *Quick Review* (default, depth 12 — completes a 40-move game in ~6–12 seconds locally)
  - *Deep Review* (depth 16) / *Maximum* (depth 20)
- Uses `MultiPV 2` (or `3` on critical swings) during review so the classifier accurately distinguishes **Great (`!`)** (only move) and **Brilliant (`!!`)** (sound sacrifice where alternatives fail).
- Shows crisp progress bar inside the right panel (`Analyzing move 18 / 42…`) with real-time eval graph drawing as plies complete!
- Caches completed reviews in IndexedDB keyed by `hash(pgn + depth)` so reopening a game is instant.

#### A3. Expected Points, Accuracy & Classification Math (`src/core/accuracy.ts`, `src/core/classifier.ts`)
Pure, deterministic, unit-tested TypeScript functions:

1. **Evaluation Normalization:**
   - Forced mates map smoothly to capped effective centipawns (`M1 = +10000`, decaying with distance `M_k = sign * (10000 - k * 100)` for ordering, and Win% `≈ 100%` / `0%`).
2. **Expected Points (`Win%`, open Lichess curve):**
   $$\text{Win\%}(cp) = 50 + 50 \cdot \left(\frac{2}{1 + e^{-0.00368208 \cdot cp}} - 1\right)$$
3. **Per-Move Accuracy:**
   $$\text{Acc}_{\text{move}} = \text{clamp}_{0}^{100}\!\left(103.1668 \cdot e^{-0.04354 \cdot \max(0, \text{Win\%}_{\text{before}} - \text{Win\%}_{\text{after}})} - 3.1669\right)$$
   - `Book` and `Forced` moves score `100%`.
4. **Game Accuracy (Phase & Overall):**
   - Blend of **sliding-window volatility-weighted mean** and **harmonic mean** of move accuracies (matches human intuition better than a raw mean where one blunder gets hidden).
   - Separate phase breakdown: Opening, Middlegame, Endgame.
   - Heuristic **Performance Rating** estimate derived from both players' baseline ratings (when present in PGN headers) and accuracy differential.
5. **10-Tier Classification Rules (evaluated in priority order):**

| # | Classification | Symbol | Color | Rule Summary |
| :-: | :--- | :---: | :---: | :--- |
| 1 | **Forced** | `→` | `#98A2B3` | Only 1 legal move in position |
| 2 | **Book** | 📖 | `#D5A47D` | Position matches bundled ECO opening database (up to move 12) |
| 3 | **Brilliant** | `!!` | `#26C2A3` | Leaves/offers material sacrifice (≥ minor piece or net exchange loss unrecaptured next ply), engine confirms best/near-best (`ΔWin% ≤ 2`), position wasn't already completely winning (`Win%before < 92`), and results in playable/winning game (`Win%after ≥ 45`) |
| 4 | **Great** | `!` | `#5C8BB0` | Best move AND uniquely good — gap between PV1 and PV2 `ΔWin% ≥ 10` (or finds the only move that flips/saves the evaluation) |
| 5 | **Best** | `★` | `#81B64C` | Matches engine's top move (`ΔWin% = 0` or `≤ 0.5`) |
| 6 | **Excellent** | `✓` | `#96BC4B` | `0.5 < ΔWin% ≤ 2.0` |
| 7 | **Good** | `•` | `#96AF8B` | `2.0 < ΔWin% ≤ 5.0` |
| 8 | **Inaccuracy** | `?!` | `#F7C631` | `5.0 < ΔWin% ≤ 10.0` |
| 9 | **Mistake** | `?` | `#FFA459` | `10.0 < ΔWin% ≤ 20.0` |
| 10 | **Miss** | `×` | `#FF7769` | Opponent just blundered / a winning tactic or forced mate existed (`Win%before ≥ 75` or mate), player dropped ≥ 15% Win% without turning clearly lost (`Win%after ≥ 40`) |
| 11 | **Blunder** | `??` | `#FA412D` | `ΔWin% > 20.0` (or allows forced mate when none existed) |

#### A4. Game Review Report Card & Interactive Review Mode
- **Players Accuracy Header:** Clean side-by-side accuracy pills (`88.4` white pill vs `72.1` charcoal pill).
- **Interactive Eval Advantage Graph:** Click or drag horizontally across the graph to scrub the board live; colored dots mark `!!`, `!`, `?`, `×`, `??`.
- **Classification Breakdown Table:** Rows for each classification showing White count | Badge + Label | Black count. Clicking any row jumps to the first move of that type (clicking again cycles through all occurrences).
- **Deterministic Coach Commentary (`src/core/coach.ts`):**
  - Clean 1–2 sentence tactical explanations generated from board state diff + Stockfish PV (zero LLM dependency):
    - Detects hung pieces, forks, pins, skewers, back-rank mates, discovered attacks, missed mate-in-N, lost castling rights, passed pawns, material trades, and opening deviations.
- **Step-by-Step Coach Mode & "Retry Mistakes":**
  - Steps through critical moments automatically, lets the player play the better move right on the board before revealing the engine answer.
  - One-click **"Show Best Move"** arrow + **"Show Follow-Up"** plays out the Stockfish refutation/best line visually on the board.
- **Free Analysis Mode:**
  - Live continuous Stockfish MultiPV (`1–5` lines toggled cleanly), clickable SAN lines, arrow preview on hover/top PV toggle.
  - **Full Variation Tree (`src/core/variationTree.ts`):** Playing any off-book move while reviewing creates an inline indented sub-variation without destroying the main line; supports promoting variations, deleting branches, and exporting full annotated PGN.

---

### Module B: Tactical Puzzle Practice

#### B1. Puzzle Data Strategy
- **Instant Offline Boot:** Bundle a curated, verified starter pack (`src/data/puzzles.json`, ~300–500 real Lichess CC0 puzzles evenly distributed across ratings `700–2400` and all core motifs so puzzles work instantaneously with zero latency).
- **Scalable Full Corpus Importer (`scripts/buildPuzzlePack.mjs`):** Optional CLI script that downloads and filters the open CC0 Lichess puzzle CSV (`database.lichess.org/lichess_db_puzzle.csv.zst`) into compact sharded JSON packs by rating bracket / theme (e.g. `10,000+` puzzles).
- **Personal Blunder Puzzles (Killer Integration):** Every `Mistake`, `Miss`, and `Blunder` discovered during Game Review with a clear winning best move (`ΔWin% ≥ 15%`) is saved to the user's local **My Mistakes** puzzle deck so users train directly on their *own* real blind spots.

#### B2. Puzzle Modes
1. **Rated Puzzles:** Adaptive matchmaking around user puzzle rating (`target ± 150`), Elo rating update after each puzzle (gain/loss badge animated cleanly), streak counter, no theme spoilers until solved.
2. **Theme Trainer:** Pick one or more motifs (`Fork`, `Pin`, `Skewer`, `Discovered Attack`, `Deflection`, `Back Rank Mate`, `Mate in 1/2/3+`, `Sacrifice`, `Promotion`, `Endgame`, `Quiet Move`, `Defensive`).
3. **Puzzle Rush / Survival:**
   - *3-Min / 5-Min Blitz* or *3-Strike Survival* (escalating ratings from 600 → 2600+).
   - Compact bottom score strip of green `✓` and red `×` tiles, crisp timer, zero distractions, personal bests persisted locally.
4. **My Mistakes Deck:** Replay tactical misses extracted from analyzed Chess.com/Lichess games.

#### B3. Puzzle Interaction Flow
1. Board opens on the position *just before* the opponent's blunder, pauses `300ms`, then animates the blunder move onto the board with sound and highlight (identical to Chess.com!).
2. Right panel displays crisp turn banner (`White to Move` / `Black to Move` with solid white/black square swatch), session stats, and controls.
3. User moves:
   - **Correct move:** Instant green `✓` badge on destination square + chime → opponent reply auto-animates after `320ms` until final move solved → celebratory chime, rating diff (`+12`), themes revealed, **"Analyze Position"** and **"Next Puzzle"** buttons.
   - **Wrong move:** Instant red `×` badge + low sound + snap-back after `450ms` (Retry allowed in standard/theme modes; strike recorded in Rush/Survival).
   - **Hint (2-stage):** Stage 1 softly highlights the piece square to move; Stage 2 draws the amber solution arrow.
   - **Show Solution:** Plays remaining PV moves automatically.

---

## 7. Directory Structure

```text
chessAna/
├── IMPLEMENTATION_PLAN.md
├── index.html
├── package.json
├── vite.config.ts
├── tsconfig.json
├── public/
│   ├── engine/                     # stockfish-19-lite-single.{js,wasm} (copied by postinstall script)
│   └── pieces/                     # Optional user drop-in asset packs (README explains naming)
├── scripts/
│   ├── copyStockfish.mjs           # Copies lite-single wasm+js from node_modules/stockfish
│   └── buildPuzzlePack.mjs         # Optional Lichess CC0 CSV -> sharded JSON pack builder
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── styles/
    │   ├── tokens.css              # Exact Chess.com surface, board, classification & typography tokens
    │   ├── reset.css
    │   ├── layout.css              # Zero-scroll desktop shell + mobile drawer layout
    │   └── controls.css            # Tactile 3D bevel green button, flat charcoal buttons, tabs
    ├── assets/
    │   ├── pieces/
    │   │   ├── neo-exact/          # 12 clean-room Neo-matched SVG pieces (default)
    │   │   └── index.ts            # PieceTheme registry + IndexedDB custom pack resolver
    │   └── badges/                 # Crisp vector move classification icons (!!, !, ★, ✓, ?!, ?, ×, ??)
    ├── core/
    │   ├── chessTypes.ts           # Shared domain types
    │   ├── variationTree.ts        # Branching move tree (mainline + sub-variations, PGN export)
    │   ├── pgn.ts                  # Multi-game PGN parser/serializer + ECO lookup wrapper
    │   ├── accuracy.ts             # Win%, per-move accuracy, volatility-weighted harmonic aggregation
    │   ├── classifier.ts           # 10-tier Chess.com move classification rules + sacrifice detector
    │   ├── coach.ts                # Deterministic tactical/positional move commentary generator
    │   ├── rating.ts               # Puzzle Elo update calculator
    │   ├── audio.ts                # Web Audio API wood-piece sound synthesizer + custom pack hook
    │   └── storage.ts              # IndexedDB (games, reviews, blunder puzzles, custom pieces) + localStorage
    ├── engine/
    │   ├── uciParser.ts            # Typed parser for UCI `info depth ... multipv ... score ... pv`
    │   ├── stockfishWorker.ts      # Web Worker bridge with command queue & instant abort
    │   └── gameReviewer.ts         # Orchestrates batch game analysis & progress events
    ├── services/
    │   ├── chessComApi.ts          # Public Chess.com archives & monthly games fetch
    │   └── lichessApi.ts           # Public Lichess NDJSON game fetch
    ├── data/
    │   ├── eco.json                # Compact ECO opening book (~3,000 lines)
    │   ├── sampleGames.ts          # Famous classic games for instant 1-click demo
    │   └── puzzles.json            # Curated 300–500 offline starter puzzles (CC0 derived)
    ├── components/
    │   ├── Board/
    │   │   ├── Chessboard.tsx      # 8-layer board, pointer drag/drop, click-to-move, keyboard nav
    │   │   ├── Board.css
    │   │   ├── PieceLayer.tsx      # GPU transform piece sprites + animated capture fade
    │   │   ├── ArrowOverlay.tsx    # Tapered Chess.com-style SVG arrows (user + engine)
    │   │   ├── SquareBadge.tsx     # Classification corner badge with spring pop
    │   │   └── PromotionPicker.tsx # Anchored vertical 4-piece promotion card
    │   ├── EvalBar/
    │   │   ├── EvalBar.tsx         # Smooth vertical/horizontal eval bar with mate/cp readout
    │   │   └── EvalBar.css
    │   ├── EvalGraph/
    │   │   └── EvalGraph.tsx       # Clickable SVG evaluation chart + classification dots
    │   ├── MoveList/
    │   │   ├── MoveList.tsx        # 2-column zebra move list + inline badges + sub-variations
    │   │   └── MoveList.css
    │   ├── PlayerBar/
    │   │   └── PlayerBar.tsx       # Player name, rating, captured pieces icons & +material diff
    │   ├── NavRail/
    │   │   └── NavRail.tsx         # Slim warm-charcoal left icon rail
    │   └── TransportBar/
    │       └── TransportBar.tsx    # |<<  <  ▶  >  >>|  Flip  Share/Settings
    └── features/
        ├── analyzer/
        │   ├── AnalyzerView.tsx    # Combined Analyze + Game Review workspace
        │   ├── ReviewReportCard.tsx# Accuracy pills, classification tally, key moments, Retry CTA
        │   ├── EngineLines.tsx     # Live MultiPV lines + depth/NPS + threat toggle
        │   └── ImportModal.tsx     # Chess.com / Lichess / PGN / FEN / Samples modal
        ├── puzzles/
        │   ├── PuzzlesView.tsx     # Rated / Theme / Rush / Survival / My Mistakes modes
        │   ├── PuzzlePanel.tsx     # Turn banner, streak, rating diff, hint/solution/next controls
        │   └── PuzzleRushBar.tsx   # Timer & green/red run history strip
        ├── library/
        │   └── LibraryView.tsx     # Cached analyzed games, saved PGNs, search & delete
        └── settings/
            └── SettingsView.tsx    # Board theme, piece set, custom pack uploader, sound, depth
```

---

## 8. Phased Implementation Roadmap

### Phase 0 — Foundation & Tooling
- Scaffold Vite + React 19 + TypeScript (strict) in repository root.
- Install minimal dependencies: `chess.js`, `stockfish@19.0.2`, `lucide-react`, `vitest`, `@testing-library/react`.
- Add `scripts/copyStockfish.mjs` to place `stockfish-19-lite-single.{js,wasm}` in `public/engine/`.
- Implement `src/styles/tokens.css`, `reset.css`, `controls.css`, `layout.css`, and load `Figtree` + `JetBrains Mono` in `index.html`.
- **Exit Criteria:** Clean `npm run dev` renders warm-charcoal shell with slim rail and zero console errors.

### Phase 1 — Exact Chess.com Board, Pieces & Feel *(Visual Milestone)*
- Craft all 12 clean-room **Neo-Exact SVG pieces** (`src/assets/pieces/neo-exact/`) with balanced proportions, dual-tone fills, crisp strokes, and uniform baseline framing.
- Build 8-layer `Chessboard.tsx` with:
  - Classic Green colors, inside-square opposite-color coordinates, last-move highlight, check radial glow
  - Butter-smooth pointer drag-and-drop + click-to-move + 140ms slide animations
  - Legal dots & capture rings, vertical anchored `PromotionPicker`
  - Right-click square highlights & tapered multi-color SVG arrows (`Shift`/`Ctrl`/`Alt`)
  - `SquareBadge` corner icons (all 11 types)
- Build `PlayerBar` (with miniature monochrome captured pieces + `+material` diff), `TransportBar`, and Web Audio `audio.ts`.
- **Exit Criteria:** Visually inspect board side-by-side in browser at `1440×900` and `390×844` — pieces, square contrast, dots, rings, arrows, promotion popup, highlights, and sounds feel authentically like Chess.com.

### Phase 2 — Stockfish 19 WASM Worker, Move Tree & Live Analysis
- Implement `uciParser.ts`, `stockfishWorker.ts` (queue + instant abort on rapid scrubbing), and `variationTree.ts`.
- Build `EvalBar.tsx` (smooth transition, flipped-aware orientation, mate display like `M3`, crisp hover tooltip).
- Build `EngineLines.tsx` (MultiPV 1–5 toggle, clickable SAN lines, best-move green arrow, threat red arrow).
- Build `MoveList.tsx` (2-column zebra rows, active ply highlight, auto-scroll, inline variation nesting, keyboard shortcuts `← → ↑ ↓ Home End Space F`).
- **Exit Criteria:** Play arbitrary moves/branches, verify instant cancellation when holding `→`, confirm accurate MultiPV lines and eval bar updates.

### Phase 3 — Game Import & Batch Analysis Pipeline
- Implement `pgn.ts`, `eco.json` lookup, `chessComApi.ts`, `lichessApi.ts`, and `ImportModal.tsx` (plus 3 showcase games).
- Implement `accuracy.ts`, `classifier.ts` (with unit tests!), `coach.ts`, and `gameReviewer.ts`.
- Build IndexedDB storage layer (`storage.ts`) to cache analyzed games & reviews.
- **Exit Criteria:** Fetch a real Chess.com or Lichess username game (or click Opera Game), run depth-12 review with live progress bar, verify accuracy scores and classifications pass edge-case unit tests.

### Phase 4 — Game Review Report Card, Eval Graph & Retry Mistakes
- Build `EvalGraph.tsx` (smooth SVG white/charcoal split fill, clickable scrub, pinned classification markers).
- Build `ReviewReportCard.tsx` (accuracy summary, clickable classification counts table, phase accuracy bars, performance estimate, opening label).
- Wire deterministic coach explanations + **"Show Best"** arrow + **"Show Refutation"** animated line preview.
- Implement interactive **"Retry Mistakes"** drill mode and auto-extract blunder tactics into **My Mistakes**.
- **Exit Criteria:** Complete full Chess.com-style review workflow end-to-end without leaving the board.

### Phase 5 — Tactical Puzzle Practice
- Curate starter `src/data/puzzles.json` (300–500 CC0 puzzles) + `scripts/buildPuzzlePack.mjs` for optional expansion to 10k+ puzzles.
- Implement `rating.ts`, `PuzzlesView.tsx`, `PuzzlePanel.tsx`, and `PuzzleRushBar.tsx`.
- Ship all 4 modes: **Rated**, **Theme Trainer**, **Puzzle Rush / Survival**, and **My Mistakes**.
- Wire blunder auto-animation, turn banner, 2-stage hint, solution playback, post-solve theme reveal, and one-click **"Analyze Position"**.
- **Exit Criteria:** Solve multi-move puzzles smoothly with ratings/streaks persisting across page reloads.

### Phase 6 — Asset Uploader, Library, Mobile Polish & Verification
- Build `LibraryView.tsx` (saved PGNs + cached reviews with search/filter/export/delete).
- Build `SettingsView.tsx` (6 board themes, built-in piece sets, **drag-and-drop Custom Piece Pack Uploader**, sound pack/mute, engine depth & lines defaults).
- Finalize responsive mobile bottom-sheet layout, keyboard accessibility, focus states, and ARIA labels.
- Run full Vitest suite, `npm run build` check, Lighthouse performance/accessibility check, and side-by-side visual screenshot audit.
- **Exit Criteria:** Zero TypeScript errors, all unit tests passing, clean production bundle, fast cold boot, zero visual AI-slop defects.

---

## 9. Verification & Edge-Case Checklist

### Automated Unit Tests (Vitest)
- `accuracy.test.ts`: monotonic `Win%` curve, `cp = 0 → 50%`, mate conversion ordering, `ΔWin% = 0 → 100%`, harmonic/volatility blend sanity checks.
- `classifier.test.ts`: forced single-move, book detection, `Brilliant` sacrifice guardrails (soundness + not already +10), `Great` unique move gap, `Miss` vs `Blunder` distinction, checkmate final move never flagged as blunder.
- `variationTree.test.ts`: branching from middle ply, nested variations, promoting/deleting branches, exact PGN round-trip export.
- `pgn.test.ts`: multi-game PGN parsing, comments/NAG stripping, malformed input errors.
- `rating.test.ts`: Elo gain/loss bounds and clamping.

### Critical Chess & UI Edge Cases
- En passant captures, kingside/queenside castling (including king-passing-through-check rejection), all 4 promotions including underpromotion to knight.
- Stalemate, threefold repetition, 50-move rule, insufficient material.
- Rapid keyboard scrubbing (`→` held down) must cleanly abort stale Stockfish evaluations so the eval bar never shows an evaluation from a previous ply.
- Chess.com / Lichess API rate limits or offline mode fail gracefully with clear inline messages and PGN fallback.
- Mobile touch dragging prevents page pull-to-refresh/scroll (`touch-action: none` on the board).
- Every interactive square & control uses proper contrast (`≥ 4.5:1` for UI text) and crisp visual states.

---

## 10. Open Decisions Before Starting Code
1. **Default piece assets:** Proceed with custom-crafted clean-room **Neo-Exact SVGs** + built-in **Custom Piece Pack Uploader** (recommended — looks like Chess.com immediately with zero copyright issues, and lets you drop in personal 1:1 assets anytime)?
2. **Default board theme:** Classic Green (`#EBECD0` / `#739552`) as default with the 5 extra themes in Settings?
3. **Puzzle database scope:** Start with the bundled offline **300–500 puzzle starter pack** + optional CLI builder script for the full Lichess CC0 CSV?
4. **Styling stack:** Confirm **Vanilla CSS** with design tokens (recommended for exact Chess.com fidelity and zero framework clutter)?
