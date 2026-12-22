import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { Compass, Flame, HelpCircle, Lightbulb, Play, RotateCcw, SkipForward, Target, Trophy } from 'lucide-react';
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

type PuzzleMode = 'rated' | 'themes' | 'rush3' | 'survival' | 'mistakes';
type SolveState = 'loading' | 'playing' | 'wrong' | 'solved' | 'revealed';

interface PuzzlesViewProps {
  settings: AppSettings;
  assets: PieceAssetMap;
  mistakePuzzles: Puzzle[];
  onAnalyzeFen: (fen: string) => void;
}

export function PuzzlesView({ settings, assets, mistakePuzzles, onAnalyzeFen }: PuzzlesViewProps) {
  const [mode, setMode] = useState<PuzzleMode>('rated');
  const [selectedTheme, setSelectedTheme] = useState<PuzzleTheme | 'all'>('all');
  const [stats, setStats] = useState<PuzzleStats>(() => loadPuzzleStats());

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
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  };

  useEffect(() => () => clearTimers(), []);

  const pool = useMemo(() => {
    if (mode === 'mistakes') return mistakePuzzles;
    if (mode === 'themes' && selectedTheme !== 'all') {
      return BUILTIN_PUZZLES.filter((p) => p.themes.includes(selectedTheme));
    }
    if (mode === 'rush3' || mode === 'survival') {
      return [...BUILTIN_PUZZLES].sort((a, b) => a.rating - b.rating);
    }
    return BUILTIN_PUZZLES;
  }, [mode, selectedTheme, mistakePuzzles]);

  const loadPuzzle = useCallback((puzzle: Puzzle) => {
    clearTimers();
    setActivePuzzle(puzzle);
    setStepIdx(0);
    setBadge(null);
    setHintLevel(0);
    setFailedThisPuzzle(false);
    setLastDelta(null);

    const chess = new Chess(puzzle.fen);
    if (puzzle.setupMove) {
      setFen(chess.fen());
      setLastMove(null);
      setSolveState('loading');
      const oppColor = chess.turn();
      setPlayerColor(oppColor === 'w' ? 'b' : 'w');

      const t = window.setTimeout(() => {
        try {
          const mv = chess.move({
            from: puzzle.setupMove!.slice(0, 2),
            to: puzzle.setupMove!.slice(2, 4),
            promotion: puzzle.setupMove!.slice(4) || undefined,
          });
          if (mv) {
            setFen(chess.fen());
            setLastMove({ from: mv.from, to: mv.to });
            chessAudio.play(mv.captured ? 'capture' : 'move');
          }
        } catch {
          // ignore bad setup move
        }
        setSolveState('playing');
      }, 320);
      timersRef.current.push(t);
    } else {
      setFen(chess.fen());
      setLastMove(null);
      setPlayerColor(chess.turn());
      setSolveState('playing');
    }
  }, []);

  const pickNextPuzzle = useCallback(
    (explicitMode?: PuzzleMode) => {
      const m = explicitMode || mode;
      const sourcePool =
        m === 'mistakes'
          ? mistakePuzzles
          : m === 'themes' && selectedTheme !== 'all'
          ? BUILTIN_PUZZLES.filter((p) => p.themes.includes(selectedTheme))
          : BUILTIN_PUZZLES;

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
      if (m === 'rush3' || m === 'survival') {
        const sorted = [...candidates].sort((a, b) => a.rating - b.rating);
        chosen = sorted[0];
      } else {
        // Pick closest rating within pool with slight randomness
        const sorted = [...candidates].sort(
          (a, b) => Math.abs(a.rating - stats.rating) - Math.abs(b.rating - stats.rating),
        );
        const topSlice = sorted.slice(0, Math.min(5, sorted.length));
        chosen = topSlice[Math.floor(Math.random() * topSlice.length)];
      }
      usedIdsRef.current.add(chosen.id);
      loadPuzzle(chosen);
    },
    [mode, mistakePuzzles, selectedTheme, stats.rating, loadPuzzle],
  );

  // Initial puzzle load
  useEffect(() => {
    if (mode === 'rush3' || mode === 'survival') {
      setRushActive(false);
      setRushOver(false);
      setRushScore(0);
      setRushStrikes(0);
      setRushHistory([]);
      setRushTimeLeft(180);
      return;
    }
    setRushActive(false);
    setRushOver(false);
    usedIdsRef.current.clear();
    pickNextPuzzle(mode);
  }, [mode, selectedTheme]);

  // Rush countdown timer
  useEffect(() => {
    if (!rushActive || mode !== 'rush3' || rushOver) return;
    const id = window.setInterval(() => {
      setRushTimeLeft((prev) => {
        if (prev <= 1) {
          setRushActive(false);
          setRushOver(true);
          chessAudio.play('gameEnd');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [rushActive, mode, rushOver]);

  const persistStats = (next: PuzzleStats) => {
    setStats(next);
    savePuzzleStats(next);
  };

  const startRushRun = () => {
    usedIdsRef.current.clear();
    setRushScore(0);
    setRushStrikes(0);
    setRushHistory([]);
    setRushTimeLeft(180);
    setRushOver(false);
    setRushActive(true);
    pickNextPuzzle(mode);
  };

  const finishRushAttempt = (ok: boolean) => {
    const nextHist = [...rushHistory, ok];
    const nextScore = ok ? rushScore + 1 : rushScore;
    const nextStrikes = ok ? rushStrikes : rushStrikes + 1;
    setRushHistory(nextHist);
    setRushScore(nextScore);
    setRushStrikes(nextStrikes);

    const updatedBest: PuzzleStats = {
      ...stats,
      rushBest3: mode === 'rush3' ? Math.max(stats.rushBest3, nextScore) : stats.rushBest3,
      survivalBest: mode === 'survival' ? Math.max(stats.survivalBest, nextScore) : stats.survivalBest,
    };
    persistStats(updatedBest);

    if (nextStrikes >= 3) {
      setRushActive(false);
      setRushOver(true);
      chessAudio.play('gameEnd');
    } else {
      const t = window.setTimeout(() => pickNextPuzzle(mode), 520);
      timersRef.current.push(t);
    }
  };

  const handleMove = (move: { from: string; to: string; promotion?: string }): boolean => {
    if (!activePuzzle || solveState !== 'playing') return false;
    if ((mode === 'rush3' || mode === 'survival') && !rushActive) return false;

    const expectedUci = activePuzzle.moves[stepIdx];
    const playedUci = `${move.from}${move.to}${move.promotion ?? ''}`;
    const chess = new Chess(fen);

    let moved;
    try {
      moved = chess.move(move);
    } catch {
      return false;
    }
    if (!moved) return false;

    // Allow any checkmate in 1 if the puzzle expects mate
    const isCorrect = playedUci === expectedUci || chess.isCheckmate();

    if (!isCorrect) {
      setSolveState('wrong');
      setBadge({ square: move.to, classification: 'wrong' });
      setShakeKey((k) => k + 1);
      chessAudio.play('puzzleWrong');

      if (!failedThisPuzzle && (mode === 'rated' || mode === 'themes' || mode === 'mistakes')) {
        setFailedThisPuzzle(true);
        if (mode === 'rated') {
          const res = updatePuzzleRating(stats.rating, activePuzzle.rating, false);
          setLastDelta(res.delta);
          persistStats({
            ...stats,
            rating: res.next,
            streak: 0,
            attemptedCount: stats.attemptedCount + 1,
          });
        }
      }

      if (mode === 'rush3' || mode === 'survival') {
        finishRushAttempt(false);
      } else {
        const t = window.setTimeout(() => {
          setBadge(null);
          setSolveState('playing');
        }, 700);
        timersRef.current.push(t);
      }
      return false;
    }

    // Correct move!
    setFen(chess.fen());
    setLastMove({ from: moved.from, to: moved.to });
    setHintLevel(0);
    setBadge({ square: moved.to, classification: 'correct' });

    const nextIdx = stepIdx + 1;
    if (nextIdx >= activePuzzle.moves.length || chess.isCheckmate()) {
      setSolveState('solved');
      chessAudio.play('puzzleCorrect');

      if (mode === 'rush3' || mode === 'survival') {
        finishRushAttempt(true);
      } else {
        if (!failedThisPuzzle && mode === 'rated') {
          const res = updatePuzzleRating(stats.rating, activePuzzle.rating, true);
          const nextStreak = stats.streak + 1;
          setLastDelta(res.delta);
          persistStats({
            ...stats,
            rating: res.next,
            streak: nextStreak,
            bestStreak: Math.max(stats.bestStreak, nextStreak),
            solvedCount: stats.solvedCount + 1,
            attemptedCount: stats.attemptedCount + 1,
          });
        } else if (!failedThisPuzzle) {
          const nextStreak = stats.streak + 1;
          persistStats({
            ...stats,
            streak: nextStreak,
            bestStreak: Math.max(stats.bestStreak, nextStreak),
            solvedCount: stats.solvedCount + 1,
            attemptedCount: stats.attemptedCount + 1,
          });
        }
      }
      return true;
    }

    // Play opponent reply automatically after crisp delay
    chessAudio.play(moved.captured ? 'capture' : 'move');
    setStepIdx(nextIdx);
    const oppReply = activePuzzle.moves[nextIdx];
    const t = window.setTimeout(() => {
      try {
        const replyMv = chess.move({
          from: oppReply.slice(0, 2),
          to: oppReply.slice(2, 4),
          promotion: oppReply.slice(4) || undefined,
        });
        if (replyMv) {
          setFen(chess.fen());
          setLastMove({ from: replyMv.from, to: replyMv.to });
          setBadge(null);
          setStepIdx(nextIdx + 1);
          chessAudio.play(replyMv.captured ? 'capture' : 'move');
        }
      } catch {
        setSolveState('solved');
      }
    }, 360);
    timersRef.current.push(t);
    return true;
  };

  const handleShowHint = () => {
    if (!activePuzzle || solveState !== 'playing') return;
    setHintLevel((lvl) => (lvl < 2 ? ((lvl + 1) as 0 | 1 | 2) : 2));
  };

  const handleRevealSolution = () => {
    if (!activePuzzle) return;
    const uci = activePuzzle.moves[stepIdx];
    if (!uci) return;
    const chess = new Chess(fen);
    try {
      const mv = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4) || undefined });
      if (mv) {
        setFen(chess.fen());
        setLastMove({ from: mv.from, to: mv.to });
        setBadge({ square: mv.to, classification: 'best' });
        chessAudio.play('move');
      }
    } catch {
      // ignore
    }
    setSolveState('revealed');
  };

  const expectedMove = activePuzzle?.moves[stepIdx];
  const hintSquare = hintLevel >= 1 && expectedMove ? expectedMove.slice(0, 2) : null;
  const hintArrows: BoardArrow[] =
    hintLevel === 2 && expectedMove
      ? [{ from: expectedMove.slice(0, 2), to: expectedMove.slice(2, 4), color: 'orange', kind: 'hint' }]
      : [];

  const flipped = playerColor === 'b';
  const mat = useMemo(() => computeMaterialSummary(fen), [fen]);
  const topColor = flipped ? 'w' : 'b';
  const bottomColor = flipped ? 'b' : 'w';

  const formatTimer = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  return (
    <>
      <main className="board-stage">
        <div className="board-column no-eval">
          <div className="player-row-wrap">
            <PlayerBar
              name={topColor === 'w' ? 'White' : 'Black'}
              rating={activePuzzle ? String(activePuzzle.rating) : undefined}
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
            interactive={solveState === 'playing' && (!(mode === 'rush3' || mode === 'survival') || rushActive)}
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
              ['rush3', 'Rush'],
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

        {(mode === 'rush3' || mode === 'survival') && rushActive && (
          <div className="puzzle-rush-bar">
            {mode === 'rush3' ? (
              <span className={`rush-timer ${rushTimeLeft <= 20 ? 'is-low' : ''}`}>
                {formatTimer(rushTimeLeft)}
              </span>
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

        {activePuzzle && !(mode === 'rush3' && !rushActive) && (
          <div
            className={`puzzle-turn-banner ${
              solveState === 'solved'
                ? 'state-solved'
                : solveState === 'wrong'
                ? 'state-wrong'
                : `turn-${playerColor}`
            }`}
          >
            {solveState === 'solved' ? (
              <>
                <Trophy size={18} /> Solved!
                {lastDelta !== null && (
                  <span style={{ fontSize: 13, opacity: 0.92 }}>
                    ({lastDelta >= 0 ? '+' : ''}{lastDelta})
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
                      {lastDelta >= 0 ? '+' : ''}{lastDelta}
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
                <div className="puzzle-stat-val">{mode === 'rush3' ? stats.rushBest3 : stats.solvedCount}</div>
                <div className="puzzle-stat-lbl">{mode === 'rush3' ? '3m Best' : 'Solved'}</div>
              </div>
            </div>

            {mode === 'themes' && (
              <div className="puzzle-theme-chips">
                <button
                  type="button"
                  className={`theme-chip ${selectedTheme === 'all' ? 'is-active' : ''}`}
                  onClick={() => setSelectedTheme('all')}
                >
                  All Themes
                </button>
                {(Object.keys(PUZZLE_THEME_LABELS) as PuzzleTheme[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`theme-chip ${selectedTheme === t ? 'is-active' : ''}`}
                    onClick={() => setSelectedTheme(t)}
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
                  Review a game from Chess.com, Lichess, or a PGN — every tactical mistake and blunder automatically becomes a personal training puzzle here.
                </span>
              </div>
            )}

            {mode === 'rush3' && !rushActive && (
              <div className="puzzle-info-card" style={{ textAlign: 'center', padding: 18, gap: 12 }}>
                <Target size={32} style={{ margin: '0 auto', color: 'var(--green-hover)' }} />
                <div style={{ fontSize: 18, fontWeight: 800 }}>
                  {rushOver ? `Final Score: ${rushScore}` : '3-Minute Puzzle Rush'}
                </div>
                <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
                  Solve as many escalating tactics as you can in 3 minutes. Three strikes ends the run.
                </p>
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
                  <Play size={16} /> {rushOver ? 'Play Again' : 'Start Rush'}
                </button>
              </div>
            )}

            {mode === 'rush3' && rushActive && rushHistory.length > 0 && (
              <div className="rush-history-strip">
                {rushHistory.map((ok, i) => (
                  <span key={i} className={`rush-mark ${ok ? 'ok' : 'bad'}`}>
                    {ok ? '✓' : '×'}
                  </span>
                ))}
              </div>
            )}

            {activePuzzle && !(mode === 'rush3' && !rushActive) && (
              <div className="puzzle-info-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 700, fontSize: 12 }}>
                    {activePuzzle.source === 'mistake' ? 'FROM YOUR GAME' : 'PUZZLE RATING'}
                  </span>
                  <span style={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
                    {activePuzzle.rating}
                  </span>
                </div>
                {activePuzzle.gameRef && (
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{activePuzzle.gameRef}</div>
                )}
                {(solveState === 'solved' || solveState === 'revealed') && (
                  <div className="puzzle-theme-chips" style={{ marginTop: 4 }}>
                    {activePuzzle.themes.map((t) => (
                      <span key={t} className="theme-chip is-active">
                        {PUZZLE_THEME_LABELS[t]}
                      </span>
                    ))}
                  </div>
                )}
                {pool.length === 0 && (
                  <span style={{ color: 'var(--text-muted)' }}>No puzzles match this filter.</span>
                )}
              </div>
            )}
          </div>
        </div>

        {activePuzzle && !(mode === 'rush3' && !rushActive) && (
          <div className="side-panel-footer">
            <div className="puzzle-actions-grid">
              <button
                type="button"
                className="btn-secondary"
                disabled={solveState !== 'playing'}
                onClick={handleShowHint}
              >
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
            {(solveState === 'solved' || solveState === 'revealed') ? (
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ flex: 1 }}
                  onClick={() => onAnalyzeFen(fen)}
                >
                  <Compass size={15} /> Analyze
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ flex: 1.4 }}
                  onClick={() => pickNextPuzzle()}
                >
                  Next Puzzle <SkipForward size={15} />
                </button>
              </div>
            ) : (
              <button type="button" className="btn-secondary" onClick={() => loadPuzzle(activePuzzle)}>
                <RotateCcw size={14} /> Reset Puzzle
              </button>
            )}
          </div>
        )}
      </aside>
    </>
  );
}
