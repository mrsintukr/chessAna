import type { RemoteGameItem } from './chessComApi';
import { hashString } from '../core/pgn';

interface LichessGameJson {
  id: string;
  speed?: string;
  createdAt?: number;
  pgn?: string;
  winner?: 'white' | 'black';
  status?: string;
  variant?: string;
  opening?: { name?: string };
  players?: {
    white?: { user?: { name?: string }; rating?: number };
    black?: { user?: { name?: string }; rating?: number };
  };
}

export async function fetchLichessRecentGames(username: string, max = 25): Promise<RemoteGameItem[]> {
  const user = username.trim();
  if (!user) throw new Error('Enter a Lichess username.');

  const url = `https://lichess.org/api/games/user/${encodeURIComponent(user)}?max=${max}&pgnInJson=true&opening=true`;
  const res = await fetch(url, {
    headers: { Accept: 'application/x-ndjson' },
  });
  if (res.status === 404) throw new Error(`Lichess user "${username}" not found.`);
  if (!res.ok) throw new Error(`Lichess API error (${res.status}).`);

  const text = await res.text();
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const out: RemoteGameItem[] = [];

  for (const line of lines) {
    try {
      const g = JSON.parse(line) as LichessGameJson;
      if (!g.pgn) continue;
      // chess.js only supports standard chess; skip variants and games that never started
      if (g.variant && g.variant !== 'standard' && g.variant !== 'fromPosition') continue;
      if (g.status === 'aborted' || g.status === 'noStart' || g.status === 'created' || g.status === 'started') continue;
      const result = g.winner === 'white' ? '1-0' : g.winner === 'black' ? '0-1' : '1/2-1/2';
      out.push({
        id: `li_${hashString(g.id)}`,
        white: g.players?.white?.user?.name || 'Anonymous',
        whiteRating: g.players?.white?.rating ? String(g.players.white.rating) : '?',
        black: g.players?.black?.user?.name || 'Anonymous',
        blackRating: g.players?.black?.rating ? String(g.players.black.rating) : '?',
        result,
        date: g.createdAt ? new Date(g.createdAt).toISOString().slice(0, 10) : '',
        timeClass: g.speed || 'game',
        pgn: g.pgn,
        source: 'lichess',
        openingName: g.opening?.name,
      });
    } catch {
      // skip malformed NDJSON line
    }
  }
  return out;
}
