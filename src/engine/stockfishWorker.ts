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
  /** True when the search was stopped or superseded before it finished on its own */
  aborted: boolean;
}

interface Job {
  opts: AnalyzeOptions;
  side: Color;
  lines: Map<number, EngineLine>;
  aborted: boolean;
  resolve: (res: AnalyzeResult) => void;
}

const INIT_TIMEOUT_MS = 20000;


function turnFromFen(fen: string): Color {
  return fen.split(' ')[1] === 'b' ? 'b' : 'w';
}

function sortedLines(job: Job): EngineLine[] {
  return Array.from(job.lines.values()).sort((a, b) => a.multipv - b.multipv);
}

export function engineScriptUrl(): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${base.endsWith('/') ? base : `${base}/`}engine/stockfish.js`;
}

/**
 * Serialized UCI client. Only one search runs at a time: a new request stops the
 * running search and waits for its `bestmove` before sending the next `position`,
 * so `info` output from an old search can never be attributed to a new position.
 */
export class StockfishClient {
  private worker: Worker | null = null;
  private readyPromise: Promise<void> | null = null;
  private current: Job | null = null;
  private pending: Job | null = null;
  private stopSent = false;
  private disposed = false;

  init(): Promise<void> {
    if (this.readyPromise) return this.readyPromise;
    const promise = new Promise<void>((resolve, reject) => {
      let settled = false;
      const fail = (err: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        this.worker?.terminate();
        this.worker = null;
        this.readyPromise = null; // allow a later retry
        reject(err);
      };
      const timeout = setTimeout(
        () => fail(new Error('Stockfish engine did not respond in time.')),
        INIT_TIMEOUT_MS,
      );

      let worker: Worker;
      try {
        worker = new Worker(engineScriptUrl());
      } catch (err) {
        fail(err instanceof Error ? err : new Error(String(err)));
        return;
      }
      this.worker = worker;

      worker.addEventListener('message', (e: MessageEvent) => {
        const text = typeof e.data === 'string' ? e.data : '';
        for (const rawLine of text.split(/\r?\n/)) {
          const line = rawLine.trim();
          if (!line) continue;
          if (!settled) {
            if (line === 'uciok') worker.postMessage('isready');
            else if (line === 'readyok') {
              settled = true;
              clearTimeout(timeout);
              resolve();
            }
            continue;
          }
          this.handleLine(line);
        }
      });
      worker.addEventListener('error', (err) => {
        const error = new Error(
          err.message
            ? `Stockfish worker error: ${err.message}`
            : 'Stockfish engine could not start (blocked or missing engine/stockfish.js).',
        );
        if (!settled) fail(error);
        else this.failAll();
      });
      worker.postMessage('uci');
    });
    this.readyPromise = promise;
    return promise;
  }

  private handleLine(line: string) {
    const job = this.current;
    if (line.startsWith('info ')) {
      if (!job) return;
      const info = parseUciInfoLine(line, job.side);
      if (!info) return;
      job.lines.set(info.multipv, info);
      if (!job.aborted) job.opts.onUpdate?.(sortedLines(job));
      return;
    }
    if (line.startsWith('bestmove ')) {
      this.current = null;
      this.stopSent = false;
      if (job) job.resolve({ bestMove: parseBestMove(line), lines: sortedLines(job), aborted: job.aborted });
      this.startNext();
    }
  }

  private failAll() {
    const jobs = [this.current, this.pending].filter(Boolean) as Job[];
    this.current = null;
    this.pending = null;
    for (const j of jobs) j.resolve({ bestMove: null, lines: sortedLines(j), aborted: true });
  }

  private startNext() {
    const job = this.pending;
    this.pending = null;
    if (!job || !this.worker || this.disposed) return;
    this.current = job;
    const multipv = Math.max(1, Math.min(5, job.opts.multipv ?? 1));
    this.worker.postMessage(`setoption name MultiPV value ${multipv}`);
    this.worker.postMessage(`position fen ${job.opts.fen}`);
    this.worker.postMessage(
      job.opts.movetimeMs
        ? `go movetime ${Math.round(job.opts.movetimeMs)}`
        : `go depth ${Math.round(job.opts.depth ?? 14)}`,
    );
  }

  /** Stop the running search and drop any queued one. Their promises resolve with `aborted: true`. */
  stop() {
    if (this.pending) {
      const p = this.pending;
      this.pending = null;
      p.resolve({ bestMove: null, lines: [], aborted: true });
    }
    if (this.current) {
      this.current.aborted = true;
      if (!this.stopSent) {
        this.stopSent = true;
        this.worker?.postMessage('stop');
      }
    }
  }

  /** Clear engine hash between unrelated games. */
  async newGame(): Promise<void> {
    await this.init();
    if (this.current || this.pending) return;
    this.worker?.postMessage('ucinewgame');
  }

  async analyze(opts: AnalyzeOptions): Promise<AnalyzeResult> {
    await this.init();
    if (this.disposed || !this.worker) return { bestMove: null, lines: [], aborted: true };

    return new Promise<AnalyzeResult>((resolve) => {
      const job: Job = { opts, side: turnFromFen(opts.fen), lines: new Map(), aborted: false, resolve };
      this.stop();
      this.pending = job;
      if (!this.current) this.startNext();
    });
  }

  dispose() {
    this.disposed = true;
    this.stop();
    this.failAll();
    this.worker?.terminate();
    this.worker = null;
    this.readyPromise = null;
  }
}
