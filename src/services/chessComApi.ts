import type { SavedGame } from '../core/chessTypes';
import { hashString, parsePgnHeaders } from '../core/pgn';

interface ChessComGame {
  url: string;
  pgn?: string;
  end_time: number;
  time_class?: string;
  rules?: string;
  white: { username: string; rating: number; result: string };
  black: { username: string; rating: number; result: string };
  accuracies?: { white?: number; black?: number };
}

export interface RemoteGameItem {
  id: string;
  white: string;
  whiteRating: string;
  black: string;
  blackRating: string;
  result: string;
  date: string;
  timeClass: string;
  pgn: string;
  source: 'chesscom' | 'lichess';
  openingName?: string;
  whiteAccuracy?: number;
  blackAccuracy?: number;
}

export async function fetchChessComRecentGames(username: string, limit = 25): Promise<RemoteGameItem[]> {
  const user = username.trim().toLowerCase();
  if (!user) throw new Error('Enter a Chess.com username.');

  const archRes = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(user)}/games/archives`);
  if (archRes.status === 404) throw new Error(`Chess.com user "${username}" not found.`);
  if (!archRes.ok) throw new Error(`Chess.com API error (${archRes.status}).`);

  const archData = (await archRes.json()) as { archives?: string[] };
  const archives = archData.archives || [];
  if (archives.length === 0) throw new Error('No public games found for this user.');

  const out: RemoteGameItem[] = [];
  for (let i = archives.length - 1; i >= 0 && out.length < limit; i--) {
    const gRes = await fetch(archives[i]);
    if (!gRes.ok) continue;
    const gData = (await gRes.json()) as { games?: ChessComGame[] };
    const games = (gData.games || []).slice().reverse();
    for (const g of games) {
      // chess.js only supports standard chess (no Chess960, Crazyhouse, etc.)
      if (!g.pgn || (g.rules && g.rules !== 'chess')) continue;
      const headers = parsePgnHeaders(g.pgn);
      out.push({
        id: `cc_${hashString(g.url)}`,
        white: g.white.username,
        whiteRating: String(g.white.rating),
        black: g.black.username,
        blackRating: String(g.black.rating),
        result: headers.Result || '*',
        date: new Date(g.end_time * 1000).toISOString().slice(0, 10),
        timeClass: g.time_class || 'game',
        pgn: g.pgn,
        source: 'chesscom',
        openingName: headers.ECOUrl ? headers.ECOUrl.split('/').pop()?.replace(/-/g, ' ') : undefined,
        whiteAccuracy: g.accuracies?.white,
        blackAccuracy: g.accuracies?.black,
      });
      if (out.length >= limit) break;
    }
  }
  return out;
}

export function remoteToSavedGame(g: RemoteGameItem): SavedGame {
  return {
    id: g.id,
    pgn: g.pgn,
    headers: {
      White: g.white,
      WhiteElo: g.whiteRating,
      Black: g.black,
      BlackElo: g.blackRating,
      Result: g.result,
      Date: g.date,
      TimeControl: g.timeClass,
      Opening: g.openingName,
    },
    openingName: g.openingName,
    source: g.source,
    savedAt: Date.now(),
    whiteAccuracy: g.whiteAccuracy,
    blackAccuracy: g.blackAccuracy,
  };
}
