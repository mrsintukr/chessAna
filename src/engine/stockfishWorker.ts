import type { Color, EngineLine } from '../core/chessTypes';
import { parseBestMove, parseUciInfoLine } from './uciParser';

export interface AnalyzeOptions {
  fen: string;
  depth?: number;
  movetimeMs?: number;
  multipv?: number;
  onUpdate?: (lines: EngineLine[]) => void;
}

export interface AnalyzeResult {
  bestMove: string | null;
  lines: EngineLine[];
}

function turnFromFen(fen: string): Color {
  const parts = fen.split(' ');
  return parts[1] === 'b' ? 'b' : 'w';
}

export class StockfishClient {
  private worker: Worker | null = null;
  private readyPromise: Promise<void> | null = null;
  private activeRequestId = 0;
  private currentLines = new Map<number, EngineLine>();
  private currentSide: Color = 'w';
  private onInfo: ((lines: EngineLine[]) => void) | null = null;
  private onBestMove: ((best: string | null) => void) | null = null;
  private disposed = false;

  async init(): Promise<void> {
    if (this.readyPromise) return this.readyPromise;
    this.readyPromise = new Promise<void>((resolve, reject) => {
      try {
        const worker = new Worker('/engine/stockfish.js');
        this.worker = worker;

        let uciOk = false;
        const onMsg = (e: MessageEvent) => {
          const text = typeof e.data === 'string' ? e.data : '';
          for (const rawLine of text.split(/\r?\n/)) {
            const line = rawLine.trim();
            if (!line) continue;

            if (!uciOk && line === 'uciok') {
              uciOk = true;
              worker.postMessage('isready');
              continue;
            }
            if (line === 'readyok') {
              resolve();
              continue;
            }

            const info = parseUciInfoLine(line, this.currentSide);
            if (info) {
              this.currentLines.set(info.multipv, info);
              if (this.onInfo) {
                const sorted = Array.from(this.currentLines.values()).sort((a, b) => a.multipv - b.multipv);
                this.onInfo(sorted);
              }
              continue;
            }

            const bm = parseBestMove(line);
            if (line.startsWith('bestmove ')) {
              const cb = this.onBestMove;
              this.onBestMove = null;
              this.onInfo = null;
              cb?.(bm);
            }
          }
        };

        worker.addEventListener('message', onMsg);
        worker.addEventListener('error', (err) => {
          reject(
            new Error(
              err.message
                ? `Stockfish worker error: ${err.message}`
                : 'Stockfish engine could not start (blocked or missing /engine/stockfish.js).',
            ),
          );
        });
        worker.postMessage('uci');
      } catch (err) {
        reject(err);
      }
    });
    return this.readyPromise;
  }

  stop() {
    this.activeRequestId += 1;
    this.onInfo = null;
    if (this.onBestMove) {
      const cb = this.onBestMove;
      this.onBestMove = null;
      cb(null);
    }
    this.worker?.postMessage('stop');
  }

  async analyze(opts: AnalyzeOptions): Promise<AnalyzeResult> {
    await this.init();
    if (this.disposed || !this.worker) {
      return { bestMove: null, lines: [] };
    }

    this.stop();
    const myId = this.activeRequestId;
    const multipv = Math.max(1, Math.min(5, opts.multipv ?? 1));
    this.currentLines = new Map();
    this.currentSide = turnFromFen(opts.fen);
    this.onInfo = opts.onUpdate ?? null;

    this.worker.postMessage(`setoption name MultiPV value ${multipv}`);
    this.worker.postMessage(`position fen ${opts.fen}`);

    const goCmd = opts.movetimeMs
      ? `go movetime ${Math.round(opts.movetimeMs)}`
      : `go depth ${Math.round(opts.depth ?? 14)}`;

    return new Promise<AnalyzeResult>((resolve) => {
      this.onBestMove = (bestMove) => {
        if (myId !== this.activeRequestId) {
          resolve({ bestMove: null, lines: [] });
          return;
        }
        const sorted = Array.from(this.currentLines.values()).sort((a, b) => a.multipv - b.multipv);
        resolve({ bestMove, lines: sorted });
      };
      this.worker!.postMessage(goCmd);
    });
  }

  dispose() {
    this.disposed = true;
    this.stop();
    this.worker?.terminate();
    this.worker = null;
    this.readyPromise = null;
  }
}
