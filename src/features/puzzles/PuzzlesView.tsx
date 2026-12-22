import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { Compass, Flame, HelpCircle, Lightbulb, Play, RotateCcw, Shield, SkipForward, Target, Trophy } from 'lucide-react';
import type { AppSettings, BoardArrow, Color, Puzzle, PuzzleTheme } from '../../core/chessTypes';
import type { PieceAssetMap } from '../../assets/pieces';
import { chessAudio } from '../../core/audio';
import { computeMaterialSummary } from '../../core/pgn';
import { updatePuzzleRating } from '../../core/rating';
import { loadPuzzleStats, savePuzzleStats, type PuzzleStats } from '../../core/storage';
import { BUILTIN_PUZZLES, PUZZLE_THEME_LABELS } from '../../data/puzzles';
import { Chessboard, type BoardBadge } from '../../components/Board/Chessboard';
import { PlayerBar } from '../../components/PlayerBar/PlayerBar';
import './Puzzles.css';

type PuzzleMode = 'rated' | 'themes' | 'rush3' | 'rush5' | 'survival' | 'mistakes';
type SolveState = 'loading' | 'playing' | 'wrong' | 'solved' | 'revealed';

const RUSH_SECONDS: Partial<Record<PuzzleMode, number>> = { rush3: 180, rush5: 300 };
const RATED_WINDOW = 150;
const RUSH_START_RATING = 600;
const RUSH_STEP = 60;

function isRushMode(m: PuzzleMode) {
  return m === 'rush3' || m === 'rush5' || m === 'survival';
}

function uciToMove(uci: string) {
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4) || undefined };
}

interface PuzzlesViewProps {
  settings: AppSettings;
  assets: PieceAssetMap;
  mistakePuzzles: Puzzle[];
  onAnalyzeFen: (fen: string) => void;
}

export function PuzzlesView({ settings, assets, mistakePuzzles, onAnalyzeFen }: PuzzlesViewProps) {
  const [mode, setMode] = useState<PuzzleMode>('rated');
  const [selectedThemes, setSelectedThemes] = useState<PuzzleTheme[]>([]);
  const [stats, setStats] = useState<PuzzleStats>(() => loadPuzzleStats());
  const statsRef = useRef(stats);
  statsRef.current = stats;

  const [activePuzzle, setActivePuzzle] = useState<Puzzle | null>(null);
  const [fen, setFen] = useState<string>(() => new Chess().fen());
  const [stepIdx, setStepIdx] = useState(0); // index into puzzle.moves
  const [solveState, setSolveState] = useState<SolveState>('playing');
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [badge, setBadge] = useState<BoardBadge | null>(null);
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [failedThisPuzzle, setFailedThisPuzzle] = useState(false);
  const [lastDelta, setLastDelta] = useState<number | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [playerColor, setPlayerColor] = useState<Color>('w');

  // Rush / Survival state
  const [rushActive, setRushActive] = useState(false);
  const [rushTimeLeft, setRushTimeLeft] = useState(180);
  const [rushStrikes, setRushStrikes] = useState(0);
  const [rushScore, setRushScore] = useState(0);
  const [rushHistory, setRushHistory] = useState<boolean[]>([]);
  const [rushOver, setRushOver] = useState(false);

  const usedIdsRef = useRef<Set<string>>(new Set());
  // Puzzles failed or revealed this session stay failed after Reset (no rating farming)
  const failedIdsRef = useRef<Set<string>>(new Set());
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  };
  const later = (fn: () => void, ms: number) => {
    timersRef.current.push(window.setTimeout(fn, ms));
  };

  useEffect(() => () => clearTimers(), []);

  const themePool = useMemo(
    () =>
      selectedThemes.length === 0
        ? BUILTIN_PUZZLES
        : BUILTIN_PUZZLES.filter((p) => p.themes.some((t) => selectedThemes.includes(t))),
    [selectedThemes],
  );

  const poolFor = useCallback(
    (m: PuzzleMode) => (m === 'mistakes' ? mistakePuzzles : m === 'themes' ? themePool : BUILTIN_PUZZLES),
    [mistakePuzzles, themePool],
  );

  const pool = poolFor(mode);

  const loadPuzzle = useCallback((puzzle: Puzzle) => {
    clearTimers();
    setActivePuzzle(puzzle);
    setStepIdx(0);
    setBadge(null);
    setHintLevel(0);
    setFailedThisPuzzle(failedIdsRef.current.has(puzzle.id));
    setLastDelta(null);

    const chess = new Chess(puzzle.fen);
    if (puzzle.setupMove) {
      setFen(chess.fen());
      setLastMove(null);
      setSolveState('loading');
      setPlayerColor(chess.turn() === 'w' ? 'b' : 'w');
      const setup = puzzle.setupMove;
      later(() => {
        try {
          const mv = chess.move(uciToMove(setup));
          setFen(chess.fen());
          setLastMove({ from: mv.from, to: mv.to });
          chessAudio.play(mv.captured ? 'capture' : 'move');
        } catch {
          // ignore bad setup move
        }
        setSolveState('playing');
      }, 450);
    } else {
      setFen(chess.fen());
      setLastMove(null);
      setPlayerColor(chess.turn());
      setSolveState('playing');
    }
  }, []);

  const pickNextPuzzle = useCallback(
    (m: PuzzleMode, rushSolved = 0) => {
      const sourcePool = poolFor(m);
      if (sourcePool.length === 0) {
        setActivePuzzle(null);
        return;
      }

      let candidates = sourcePool.filter((p) => !usedIdsRef.current.has(p.id));
      if (candidates.length === 0) {
        usedIdsRef.current.clear();
        candidates = sourcePool;
      }

      let chosen: Puzzle;
      if (isRushMode(m)) {
        // Escalating difficulty: each solved puzzle raises the target rating
        const target = RUSH_START_RATING + rushSolved * RUSH_STEP;
        const sorted = [...candidates].sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target));
        chosen = sorted[Math.floor(Math.random() * Math.min(3, sorted.length))];
      } else if (m === 'mistakes') {
        chosen = candidates[Math.floor(Math.random() * candidates.length)];
      } else {
        // Rated matchmaking: random puzzle within ±150 of the player's rating, else the closest ones
        const rating = statsRef.current.rating;
        const inWindow = candidates.filter((p) => Math.abs(p.rating - rating) <= RATED_WINDOW);
        const choices =
          inWindow.length > 0
            ? inWindow
            : [...candidates].sort((a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating)).slice(0, 5);
        chosen = choices[Math.floor(Math.random() * choices.length)];
      }
      usedIdsRef.current.add(chosen.id);
      loadPuzzle(chosen);
    },
    [poolFor, loadPuzzle],
  );

  const resetRush = (m: PuzzleMode) => {
    setRushActive(false);
    setRushOver(false);
    setRushScore(0);
    setRushStrikes(0);
    setRushHistory([]);
    setRushTimeLeft(RUSH_SECONDS[m] ?? 0);
  };

  // Load a puzzle when the mode or theme filter changes
  useEffect(() => {
    clearTimers();
    resetRush(mode);
    usedIdsRef.current.clear();
    if (isRushMode(mode)) {
      setActivePuzzle(null);
      return;
    }
    pickNextPuzzle(mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, selectedThemes]);

  const endRush = useCallback(() => {
    clearTimers();
    setRushActive(false);
    setRushOver(true);
    chessAudio.play('gameEnd');
  }, []);

  // Rush countdown timer
  useEffect(() => {
    if (!rushActive || rushOver || !RUSH_SECONDS[mode]) return;
    const id = window.setInterval(() => {
      setRushTimeLeft((prev) => {
        if (prev <= 1) {
          endRush();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [rushActive, mode, rushOver, endRush]);

  const persistStats = (next: PuzzleStats) => {
    statsRef.current = next;
    setStats(next);
    savePuzzleStats(next);
  };

  const startRushRun = () => {
    usedIdsRef.current.clear();
    resetRush(mode);
    setRushActive(true);
    pickNextPuzzle(mode, 0);
  };

  const finishRushAttempt = (ok: boolean) => {
    const nextHist = [...rushHistory, ok];
    const nextScore = ok ? rushScore + 1 : rushScore;
    const nextStrikes = ok ? rushStrikes : rushStrikes + 1;
    setRushHistory(nextHist);
    setRushScore(nextScore);
    setRushStrikes(nextStrikes);

    const s = statsRef.current;
    persistStats({
      ...s,
      rushBest3: mode === 'rush3' ? Math.max(s.rushBest3, nextScore) : s.rushBest3,
      rushBest5: mode === 'rush5' ? Math.max(s.rushBest5, nextScore) : s.rushBest5,
      survivalBest: mode === 'survival' ? Math.max(s.survivalBest, nextScore) : s.survivalBest,
    });

    if (nextStrikes >= 3) endRush();
    else later(() => pickNextPuzzle(mode, nextScore), 520);
  };

  /** Record a failed attempt once per puzzle (rating loss in Rated mode, streak reset elsewhere). */
  const recordFailure = () => {
    if (failedThisPuzzle || !activePuzzle) return;
    setFailedThisPuzzle(true);
    failedIdsRef.current.add(activePuzzle.id);
    const s = statsRef.current;
    if (mode === 'rated') {
      const res = updatePuzzleRating(s.rating, activePuzzle.rating, false);
      setLastDelta(res.delta);
      persistStats({ ...s, rating: res.next, streak: 0, attemptedCount: s.attemptedCount + 1 });
    } else if (mode === 'themes' || mode === 'mistakes') {
      persistStats({ ...s, streak: 0, attemptedCount: s.attemptedCount + 1 });
    }
  };

  const recordSolved = () => {
    if (!activePuzzle || failedThisPuzzle) return;
    const s = statsRef.current;
    const nextStreak = s.streak + 1;
    const base = {
      ...s,
      streak: nextStreak,
      bestStreak: Math.max(s.bestStreak, nextStreak),
      solvedCount: s.solvedCount + 1,
      attemptedCount: s.attemptedCount + 1,
    };
    if (mode === 'rated') {
      const res = updatePuzzleRating(s.rating, activePuzzle.rating, true);
      setLastDelta(res.delta);
      persistStats({ ...base, rating: res.next });
    } else {
      persistStats(base);
    }
  };

  const handleMove = (move: { from: string; to: string; promotion?: string }): boolean => {
    if (!activePuzzle || solveState !== 'playing') return false;
    if (isRushMode(mode) && !rushActive) return false;

    const expectedUci = activePuzzle.moves[stepIdx];
    const playedUci = `${move.from}${move.to}${move.promotion ?? ''}`;
    const fenBefore = fen;
    const chess = new Chess(fen);

    let moved;
    try {
      moved = chess.move(move);
    } catch {
      return false;
    }

    // Any checkmate is accepted even if it differs from the stored solution
    const isCorrect = playedUci === expectedUci || chess.isCheckmate();

    if (!isCorrect) {
      // Show the wrong move briefly, then snap back
      setFen(chess.fen());
      setLastMove({ from: moved.from, to: moved.to });
      setSolveState('wrong');
      setBadge({ square: moved.to, classification: 'wrong' });
      chessAudio.play('puzzleWrong');

      if (isRushMode(mode)) {
        finishRushAttempt(false);
      } else {
        recordFailure();
        later(() => {
          setFen(fenBefore);
          setLastMove(null);
          setBadge(null);
          setShakeKey((k) => k + 1);
          setSolveState('playing');
        }, 450);
      }
      return true;
    }

    setFen(chess.fen());
    setLastMove({ from: moved.from, to: moved.to });
    setHintLevel(0);
    setBadge({ square: moved.to, classification: 'correct' });

    const nextIdx = stepIdx + 1;
    if (nextIdx >= activePuzzle.moves.length || chess.isCheckmate()) {
      setSolveState('solved');
      chessAudio.play('puzzleCorrect');
      if (isRushMode(mode)) finishRushAttempt(true);
      else recordSolved();
      return true;
    }

    // Opponent reply plays automatically
    chessAudio.play(moved.captured ? 'capture' : 'move');
    setStepIdx(nextIdx);
    setSolveState('loading');
    const oppReply = activePuzzle.moves[nextIdx];
    later(() => {
      try {
        const replyMv = chess.move(uciToMove(oppReply));
        setFen(chess.fen());
        setLastMove({ from: replyMv.from, to: replyMv.to });
        setBadge(null);
        setStepIdx(nextIdx + 1);
        chessAudio.play(replyMv.captured ? 'capture' : 'move');
        setSolveState(nextIdx + 1 >= activePuzzle.moves.length ? 'solved' : 'playing');
      } catch {
        setSolveState('solved');
      }
    }, 320);
    return true;
  };

  const handleShowHint = () => {
    if (!activePuzzle || solveState !== 'playing') return;
    setHintLevel((lvl) => (lvl < 2 ? ((lvl + 1) as 0 | 1 | 2) : 2));
  };

  /** Reveal: counts as a failed attempt, then plays the remaining solution move by move. */
  const handleRevealSolution = () => {
    if (!activePuzzle || solveState !== 'playing') return;
    if (isRushMode(mode)) {
      finishRushAttempt(false);
      return;
    }
    recordFailure();
    setSolveState('revealed');
    setHintLevel(0);
    const chess = new Chess(fen);
    const remaining = activePuzzle.moves.slice(stepIdx);
    remaining.forEach((uci, i) => {
      later(() => {
        try {
          const mv = chess.move(uciToMove(uci));
          setFen(chess.fen());
          setLastMove({ from: mv.from, to: mv.to });
          setBadge(i % 2 === 0 ? { square: mv.to, classification: 'best' } : null);
          chessAudio.play(mv.captured ? 'capture' : 'move');
        } catch {
          // ignore
        }
      }, 120 + i * 600);
    });
  };

  const toggleTheme = (t: PuzzleTheme) => {
    setSelectedThemes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const expectedMove = solveState === 'playing' ? activePuzzle?.moves[stepIdx] : undefined;
  const hintSquare = hintLevel >= 1 && expectedMove ? expectedMove.slice(0, 2) : null;
  const hintArrows: BoardArrow[] =
    hintLevel === 2 && expectedMove
      ? [{ from: expectedMove.slice(0, 2), to: expectedMove.slice(2, 4), color: 'orange', kind: 'hint' }]
      : [];

  const flipped = playerColor === 'b';
  const mat = useMemo(() => computeMaterialSummary(fen), [fen]);
  const topColor = flipped ? 'w' : 'b';
  const bottomColor = flipped ? 'b' : 'w';
  const rushMode = isRushMode(mode);
  const rushIdle = rushMode && !rushActive;
  const timed = Boolean(RUSH_SECONDS[mode]);

  const formatTimer = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const bestForMode = mode === 'rush3' ? stats.rushBest3 : mode === 'rush5' ? stats.rushBest5 : stats.survivalBest;

  const rushTitle =
    mode === 'survival' ? 'Puzzle Survival' : mode === 'rush5' ? '5-Minute Puzzle Rush' : '3-Minute Puzzle Rush';
  const rushBlurb =
    mode === 'survival'
      ? 'No clock. Puzzles get harder after every solve. Three strikes ends the run.'
      : `Solve as many escalating tactics as you can in ${mode === 'rush5' ? 5 : 3} minutes. Three strikes ends the run.`;

  return (
    <>
      <main className="board-stage">
        <div className="board-column no-eval">
          <div className="player-row-wrap">
            <PlayerBar
              name={topColor === 'w' ? 'White' : 'Black'}
              rating={activePuzzle && !rushMode ? String(activePuzzle.rating) : undefined}
              color={topColor}
              capturedPieces={topColor === 'w' ? mat.whiteCaptured : mat.blackCaptured}
              materialAdvantage={topColor === 'w' ? mat.whiteAdvantage : -mat.whiteAdvantage}
              assets={assets}
            />
          </div>

          <Chessboard
            fen={fen}
            flipped={flipped}
            assets={assets}
            interactive={solveState === 'playing' && (!rushMode || rushActive)}
            allowedColor={playerColor}
            showCoordinates={settings.showCoordinates}
            showLegalMoves={settings.showLegalMoves}
            animationSpeed={settings.animationSpeed}
            lastMove={lastMove}
            hintSquare={hintSquare}
            engineArrows={hintArrows}
            badge={badge}
            shakeKey={shakeKey}
            onMove={handleMove}
          />

          <div className="player-row-wrap">
            <PlayerBar
              name={bottomColor === 'w' ? 'You (White)' : 'You (Black)'}
              rating={String(stats.rating)}
              color={bottomColor}
              capturedPieces={bottomColor === 'w' ? mat.whiteCaptured : mat.blackCaptured}
              materialAdvantage={bottomColor === 'w' ? mat.whiteAdvantage : -mat.whiteAdvantage}
              assets={assets}
            />
          </div>
        </div>
      </main>

      <aside className="side-panel">
        <div className="panel-tabs">
          {(
            [
              ['rated', 'Rated'],
              ['themes', 'Themes'],
              ['rush3', 'Rush 3'],
              ['rush5', 'Rush 5'],
              ['survival', 'Survival'],
              ['mistakes', `Mistakes${mistakePuzzles.length ? ` (${mistakePuzzles.length})` : ''}`],
            ] as Array<[PuzzleMode, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`panel-tab ${mode === id ? 'is-active' : ''}`}
              style={{ fontSize: 12 }}
              onClick={() => setMode(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {rushMode && rushActive && (
          <div className="puzzle-rush-bar">
            {timed ? (
              <span className={`rush-timer ${rushTimeLeft <= 20 ? 'is-low' : ''}`}>{formatTimer(rushTimeLeft)}</span>
            ) : (
              <span className="rush-timer">Survival</span>
            )}
            <div style={{ fontWeight: 800, fontSize: 18 }} className="tabular">
              {rushScore}
            </div>
            <div className="rush-strikes">
              {[0, 1, 2].map((i) => (
                <span key={i} className={`strike-dot ${i < rushStrikes ? 'is-lost' : ''}`}>
                  ×
                </span>
              ))}
            </div>
          </div>
        )}

        {activePuzzle && !rushIdle && (
          <div
            className={`puzzle-turn-banner ${
              solveState === 'solved' ? 'state-solved' : solveState === 'wrong' ? 'state-wrong' : `turn-${playerColor}`
            }`}
          >
            {solveState === 'solved' ? (
              <>
                <Trophy size={18} /> Solved!
                {lastDelta !== null && (
                  <span style={{ fontSize: 13, opacity: 0.92 }}>
                    ({lastDelta >= 0 ? '+' : ''}
                    {lastDelta})
                  </span>
                )}
              </>
            ) : solveState === 'wrong' ? (
              <>Incorrect — try again!</>
            ) : solveState === 'revealed' ? (
              <>Solution shown</>
            ) : (
              <>
                <span className={`turn-swatch is-${playerColor}`} />
                {playerColor === 'w' ? 'White to Move' : 'Black to Move'}
              </>
            )}
          </div>
        )}

        <div className="side-panel-scroll">
          <div className="puzzle-body">
            <div className="puzzle-stats-strip">
              <div className="puzzle-stat-box">
                <div className="puzzle-stat-val">
                  {stats.rating}
                  {lastDelta !== null && mode === 'rated' && (
                    <span className={`rating-delta ${lastDelta >= 0 ? 'pos' : 'neg'}`}>
                      {lastDelta >= 0 ? '+' : ''}
                      {lastDelta}
                    </span>
                  )}
                </div>
                <div className="puzzle-stat-lbl">Rating</div>
              </div>
              <div className="puzzle-stat-box">
                <div className="puzzle-stat-val">
                  <Flame size={16} style={{ verticalAlign: -2, color: '#ffa459', marginRight: 2 }} />
                  {stats.streak}
                </div>
                <div className="puzzle-stat-lbl">Streak</div>
              </div>
              <div className="puzzle-stat-box">
                <div className="puzzle-stat-val">{rushMode ? bestForMode : stats.solvedCount}</div>
                <div className="puzzle-stat-lbl">{rushMode ? 'Best' : 'Solved'}</div>
              </div>
            </div>

            {mode === 'themes' && (
              <div className="puzzle-theme-chips">
                <button
                  type="button"
                  className={`theme-chip ${selectedThemes.length === 0 ? 'is-active' : ''}`}
                  onClick={() => setSelectedThemes([])}
                >
                  All Themes
                </button>
                {(Object.keys(PUZZLE_THEME_LABELS) as PuzzleTheme[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`theme-chip ${selectedThemes.includes(t) ? 'is-active' : ''}`}
                    aria-pressed={selectedThemes.includes(t)}
                    onClick={() => toggleTheme(t)}
                  >
                    {PUZZLE_THEME_LABELS[t]}
                  </button>
                ))}
              </div>
            )}

            {mode === 'mistakes' && mistakePuzzles.length === 0 && (
              <div className="puzzle-info-card">
                <strong style={{ color: '#fff' }}>No mistake puzzles yet</strong>
                <span style={{ color: 'var(--text-secondary)' }}>
                  Review a game from Chess.com, Lichess, or a PGN — every tactical mistake and blunder automatically becomes a
                  personal training puzzle here.
                </span>
              </div>
            )}

            {rushIdle && (
              <div className="puzzle-info-card" style={{ textAlign: 'center', padding: 18, gap: 12 }}>
                {mode === 'survival' ? (
                  <Shield size={32} style={{ margin: '0 auto', color: 'var(--green-hover)' }} />
                ) : (
                  <Target size={32} style={{ margin: '0 auto', color: 'var(--green-hover)' }} />
                )}
                <div style={{ fontSize: 18, fontWeight: 800 }}>{rushOver ? `Final Score: ${rushScore}` : rushTitle}</div>
                <p style={{ margin: 0, color: 'var(--text-secondary)' }}>{rushBlurb}</p>
                {rushHistory.length > 0 && (
                  <div className="rush-history-strip" style={{ justifyContent: 'center' }}>
                    {rushHistory.map((ok, i) => (
                      <span key={i} className={`rush-mark ${ok ? 'ok' : 'bad'}`}>
                        {ok ? '✓' : '×'}
                      </span>
                    ))}
                  </div>
                )}
                <button type="button" className="btn-primary btn-lg" onClick={startRushRun}>
                  <Play size={16} /> {rushOver ? 'Play Again' : 'Start'}
                </button>
              </div>
            )}

            {rushMode && rushActive && rushHistory.length > 0 && (
              <div className="rush-history-strip">
                {rushHistory.map((ok, i) => (
                  <span key={i} className={`rush-mark ${ok ? 'ok' : 'bad'}`}>
                    {ok ? '✓' : '×'}
                  </span>
                ))}
              </div>
            )}

            {activePuzzle && !rushIdle && (
              <div className="puzzle-info-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 700, fontSize: 12 }}>
                    {activePuzzle.source === 'mistake' ? 'FROM YOUR GAME' : 'PUZZLE RATING'}
                  </span>
                  <span style={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{activePuzzle.rating}</span>
                </div>
                {activePuzzle.title && (solveState === 'solved' || solveState === 'revealed') && (
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{activePuzzle.title}</div>
                )}
                {activePuzzle.gameRef && (
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{activePuzzle.gameRef}</div>
                )}
                {(solveState === 'solved' || solveState === 'revealed') && activePuzzle.themes.length > 0 && (
                  <div className="puzzle-theme-chips" style={{ marginTop: 4 }}>
                    {activePuzzle.themes.map((t) => (
                      <span key={t} className="theme-chip is-active">
                        {PUZZLE_THEME_LABELS[t] ?? t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {!rushMode && pool.length === 0 && mode !== 'mistakes' && (
              <div className="puzzle-info-card">
                <span style={{ color: 'var(--text-muted)' }}>No puzzles match this filter.</span>
              </div>
            )}
          </div>
        </div>

        {activePuzzle && !rushIdle && (
          <div className="side-panel-footer">
            <div className="puzzle-actions-grid">
              <button type="button" className="btn-secondary" disabled={solveState !== 'playing'} onClick={handleShowHint}>
                <Lightbulb size={15} /> {hintLevel === 0 ? 'Hint' : 'Show Move'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={solveState !== 'playing'}
                onClick={handleRevealSolution}
              >
                <HelpCircle size={15} /> Solution
              </button>
            </div>
            {!rushMode && (solveState === 'solved' || solveState === 'revealed') ? (
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn-secondary" style={{ flex: 1 }} onClick={() => onAnalyzeFen(fen)}>
                  <Compass size={15} /> Analyze
                </button>
                <button type="button" className="btn-primary" style={{ flex: 1.4 }} onClick={() => pickNextPuzzle(mode)}>
                  Next Puzzle <SkipForward size={15} />
                </button>
              </div>
            ) : !rushMode ? (
              <button type="button" className="btn-secondary" onClick={() => loadPuzzle(activePuzzle)}>
                <RotateCcw size={14} /> Reset Puzzle
              </button>
            ) : null}
          </div>
        )}
      </aside>
    </>
  );
}
