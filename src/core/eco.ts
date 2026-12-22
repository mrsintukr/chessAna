// Compact curated ECO opening book matching common SAN move sequences
export interface EcoEntry {
  eco: string;
  name: string;
  moves: string;
}

const ECO_LINES: EcoEntry[] = [
  { eco: 'A00', name: "Polish (Sokolsky) Opening", moves: '1. b4' },
  { eco: 'A01', name: "Nimzo-Larsen Attack", moves: '1. b3' },
  { eco: 'A04', name: "Réti Opening", moves: '1. Nf3' },
  { eco: 'A05', name: "Réti Opening: King's Indian Attack", moves: '1. Nf3 Nf6' },
  { eco: 'A07', name: "King's Indian Attack", moves: '1. Nf3 d5 2. g3' },
  { eco: 'A10', name: "English Opening", moves: '1. c4' },
  { eco: 'A15', name: "English Opening: Anglo-Indian Defense", moves: '1. c4 Nf6' },
  { eco: 'A20', name: "English Opening: Reversed Sicilian", moves: '1. c4 e5' },
  { eco: 'A22', name: "English Opening: Two Knights", moves: '1. c4 e5 2. Nc3 Nf6' },
  { eco: 'A40', name: "Queen's Pawn Game", moves: '1. d4' },
  { eco: 'A45', name: "Indian Game", moves: '1. d4 Nf6' },
  { eco: 'A46', name: "London System", moves: '1. d4 Nf6 2. Nf3 e6 3. Bf4' },
  { eco: 'A48', name: "London System", moves: '1. d4 Nf6 2. Bf4' },
  { eco: 'A80', name: "Dutch Defense", moves: '1. d4 f5' },
  { eco: 'B00', name: "King's Pawn Game", moves: '1. e4' },
  { eco: 'B01', name: "Scandinavian Defense", moves: '1. e4 d5' },
  { eco: 'B01', name: "Scandinavian Defense: Main Line", moves: '1. e4 d5 2. exd5 Qxd5 3. Nc3 Qa5' },
  { eco: 'B02', name: "Alekhine's Defense", moves: '1. e4 Nf6' },
  { eco: 'B06', name: "Modern Defense", moves: '1. e4 g6' },
  { eco: 'B07', name: "Pirc Defense", moves: '1. e4 d6 2. d4 Nf6 3. Nc3' },
  { eco: 'B10', name: "Caro-Kann Defense", moves: '1. e4 c6' },
  { eco: 'B12', name: "Caro-Kann Defense: Advance", moves: '1. e4 c6 2. d4 d5 3. e5' },
  { eco: 'B13', name: "Caro-Kann Defense: Exchange", moves: '1. e4 c6 2. d4 d5 3. exd5 cxd5' },
  { eco: 'B15', name: "Caro-Kann Defense: Main Line", moves: '1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4' },
  { eco: 'B20', name: "Sicilian Defense", moves: '1. e4 c5' },
  { eco: 'B21', name: "Sicilian Defense: Smith-Morra Gambit", moves: '1. e4 c5 2. d4 cxd4 3. c3' },
  { eco: 'B22', name: "Sicilian Defense: Alapin Variation", moves: '1. e4 c5 2. c3' },
  { eco: 'B23', name: "Sicilian Defense: Closed", moves: '1. e4 c5 2. Nc3' },
  { eco: 'B27', name: "Sicilian Defense: Hyperaccelerated Dragon", moves: '1. e4 c5 2. Nf3 g6' },
  { eco: 'B30', name: "Sicilian Defense: Old Sicilian", moves: '1. e4 c5 2. Nf3 Nc6' },
  { eco: 'B32', name: "Sicilian Defense: Open", moves: '1. e4 c5 2. Nf3 Nc6 3. d4 cxd4 4. Nxd4' },
  { eco: 'B40', name: "Sicilian Defense: French Variation", moves: '1. e4 c5 2. Nf3 e6' },
  { eco: 'B50', name: "Sicilian Defense: Modern", moves: '1. e4 c5 2. Nf3 d6' },
  { eco: 'B54', name: "Sicilian Defense: Open", moves: '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3' },
  { eco: 'B70', name: "Sicilian Defense: Dragon Variation", moves: '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 g6' },
  { eco: 'B90', name: "Sicilian Defense: Najdorf Variation", moves: '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6' },
  { eco: 'C00', name: "French Defense", moves: '1. e4 e6' },
  { eco: 'C01', name: "French Defense: Exchange", moves: '1. e4 e6 2. d4 d5 3. exd5 exd5' },
  { eco: 'C02', name: "French Defense: Advance", moves: '1. e4 e6 2. d4 d5 3. e5' },
  { eco: 'C10', name: "French Defense: Classical/Rubinstein", moves: '1. e4 e6 2. d4 d5 3. Nc3' },
  { eco: 'C20', name: "Open Game", moves: '1. e4 e5' },
  { eco: 'C21', name: "Center Game", moves: '1. e4 e5 2. d4 exd4' },
  { eco: 'C23', name: "Bishop's Opening", moves: '1. e4 e5 2. Bc4' },
  { eco: 'C25', name: "Vienna Game", moves: '1. e4 e5 2. Nc3' },
  { eco: 'C30', name: "King's Gambit", moves: '1. e4 e5 2. f4' },
  { eco: 'C41', name: "Philidor Defense", moves: '1. e4 e5 2. Nf3 d6' },
  { eco: 'C41', name: "Philidor Defense: Hanham/Opera", moves: '1. e4 e5 2. Nf3 d6 3. d4 Bg4' },
  { eco: 'C42', name: "Petrov's Defense", moves: '1. e4 e5 2. Nf3 Nf6' },
  { eco: 'C44', name: "King's Knight Opening", moves: '1. e4 e5 2. Nf3 Nc6' },
  { eco: 'C45', name: "Scotch Game", moves: '1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Nxd4' },
  { eco: 'C46', name: "Three Knights Game", moves: '1. e4 e5 2. Nf3 Nc6 3. Nc3' },
  { eco: 'C47', name: "Four Knights Game", moves: '1. e4 e5 2. Nf3 Nc6 3. Nc3 Nf6' },
  { eco: 'C50', name: "Italian Game", moves: '1. e4 e5 2. Nf3 Nc6 3. Bc4' },
  { eco: 'C51', name: "Evans Gambit", moves: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4' },
  { eco: 'C53', name: "Italian Game: Giuoco Piano", moves: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5' },
  { eco: 'C54', name: "Italian Game: Giuoco Pianissimo", moves: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3' },
  { eco: 'C55', name: "Italian Game: Two Knights Defense", moves: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6' },
  { eco: 'C57', name: "Fried Liver / Two Knights", moves: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5' },
  { eco: 'C60', name: "Ruy Lopez", moves: '1. e4 e5 2. Nf3 Nc6 3. Bb5' },
  { eco: 'C65', name: "Ruy Lopez: Berlin Defense", moves: '1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6' },
  { eco: 'C70', name: "Ruy Lopez: Morphy Defense", moves: '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6' },
  { eco: 'C78', name: "Ruy Lopez: Morphy Defense, Main", moves: '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O' },
  { eco: 'C84', name: "Ruy Lopez: Closed", moves: '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7' },
  { eco: 'D00', name: "Queen's Pawn Game", moves: '1. d4 d5' },
  { eco: 'D02', name: "London System", moves: '1. d4 d5 2. Nf3 Nf6 3. Bf4' },
  { eco: 'D06', name: "Queen's Gambit", moves: '1. d4 d5 2. c4' },
  { eco: 'D10', name: "Slav Defense", moves: '1. d4 d5 2. c4 c6' },
  { eco: 'D20', name: "Queen's Gambit Accepted", moves: '1. d4 d5 2. c4 dxc4' },
  { eco: 'D30', name: "Queen's Gambit Declined", moves: '1. d4 d5 2. c4 e6' },
  { eco: 'D35', name: "Queen's Gambit Declined: Exchange", moves: '1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. cxd5 exd5' },
  { eco: 'D37', name: "Queen's Gambit Declined: Main Line", moves: '1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Nf3' },
  { eco: 'D70', name: "Grünfeld Defense", moves: '1. d4 Nf6 2. c4 g6 3. Nc3 d5' },
  { eco: 'E00', name: "Catalan Opening", moves: '1. d4 Nf6 2. c4 e6 3. g3' },
  { eco: 'E20', name: "Nimzo-Indian Defense", moves: '1. d4 Nf6 2. c4 e6 3. Nc3 Bb4' },
  { eco: 'E60', name: "King's Indian Defense", moves: '1. d4 Nf6 2. c4 g6' },
  { eco: 'E70', name: "King's Indian Defense: Classical", moves: '1. d4 Nf6 2. c4 g6 3. Nc3 Bg7 4. e4 d6' },
  { eco: 'C33', name: "King's Gambit Accepted", moves: '1. e4 e5 2. f4 exf4' },
  { eco: 'C33', name: "King's Gambit: Bishop's Gambit", moves: '1. e4 e5 2. f4 exf4 3. Bc4' },
  { eco: 'B07', name: "Pirc Defense: Main Line", moves: '1. e4 d6 2. d4 Nf6 3. Nc3 g6' },
  { eco: 'B07', name: "Pirc Defense: Kasparov vs Topalov", moves: '1. e4 d6 2. d4 Nf6 3. Nc3 g6 4. Be3 Bg7 5. Qd2 c6' },
  { eco: 'C41', name: "Philidor Defense: Morphy Opera Line", moves: '1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5' },
  { eco: 'D02', name: "London System", moves: '1. d4 d5 2. Bf4' },
  { eco: 'C20', name: "Scholar's Mate Setup", moves: '1. e4 e5 2. Qh5 Nc6 3. Bc4' },
  { eco: 'A40', name: "Englund Gambit", moves: '1. d4 e5' },
  { eco: 'B18', name: "Caro-Kann Defense: Classical", moves: '1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Bf5' },
  { eco: 'B12', name: "Caro-Kann Defense: Advance", moves: '1. e4 c6 2. d4 d5 3. e5 Bf5' },
];

function stripMoveNumbers(moves: string): string[] {
  return moves
    .replace(/\d+\.(\.\.)?/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

const BOOK_INDEX: Array<{ eco: string; name: string; sans: string[] }> = ECO_LINES.map((e) => ({
  eco: e.eco,
  name: e.name,
  sans: stripMoveNumbers(e.moves),
}));

const BOOK_SET = new Set<string>(BOOK_INDEX.map((b) => b.sans.join(' ')));

export function isKnownBookLine(sans: string[]): boolean {
  if (sans.length === 0 || sans.length > 16) return false;
  const key = sans.join(' ');
  if (BOOK_SET.has(key)) return true;
  // Also treat strict prefixes of known book lines as book
  return BOOK_INDEX.some((b) => b.sans.length >= sans.length && sans.every((s, i) => b.sans[i] === s));
}

export function detectOpening(sans: string[]): { eco: string; name: string } | null {
  let best: { eco: string; name: string; len: number } | null = null;
  for (const entry of BOOK_INDEX) {
    if (entry.sans.length <= sans.length && entry.sans.every((s, i) => sans[i] === s)) {
      if (!best || entry.sans.length > best.len) {
        best = { eco: entry.eco, name: entry.name, len: entry.sans.length };
      }
    }
  }
  return best ? { eco: best.eco, name: best.name } : null;
}
