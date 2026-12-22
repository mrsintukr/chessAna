import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Compass, FolderOpen, PlayCircle, RotateCcw, Sparkles, Square } from 'lucide-react';
import { Chess } from 'chess.js';
import type {
  AnalyzedMove,
  AppSettings,
  BoardArrow,
  EngineLine,
  EngineScore,
  GameHeaders,
  GameReview,
  MoveClassification,
  Puzzle,
  SavedGame,
} from '../../core/chessTypes';
import type { PieceAssetMap } from '../../assets/pieces';
import { checkmatedScore, formatScore, scoreToWinPct } from '../../core/accuracy';
import { chessAudio } from '../../core/audio';
import { detectOpening, isEcoLoaded, loadEco } from '../../core/eco';
import { computeMaterialSummary, hashString, parseGamePgn } from '../../core/pgn';
import { dbStorage } from '../../core/storage';
import {
  addMoveToTree,
  buildTreeFromPgn,
  buildTreeFromSans,
  createMoveTree,
  deleteBranch,
  exportTreeToPgn,
  getMainLine,
  getPathToNode,
  promoteVariation,
  type MoveTree,
} from '../../core/variationTree';
import { runGameReview } from '../../engine/gameReviewer';
import { StockfishClient } from '../../engine/stockfishWorker';
import { ClassificationBadge, CLASSIFICATION_META } from '../../assets/badges/ClassificationBadge';
import { Chessboard, type BoardBadge } from '../../components/Board/Chessboard';
import { EvalBar } from '../../components/EvalBar/EvalBar';
import { EvalGraph } from '../../components/EvalGraph/EvalGraph';
import { MoveList } from '../../components/MoveList/MoveList';
import { PlayerBar } from '../../components/PlayerBar/PlayerBar';
import { TransportBar } from '../../components/TransportBar/TransportBar';
import { EngineLines } from './EngineLines';
import { ReviewReportCard } from './ReviewReportCard';
import './Analyzer.css';

type PanelTab = 'report' | 'review' | 'analysis';

const STANDARD_START_FEN = new Chess().fen();

interface AnalyzerViewProps {
  mode: 'review' | 'analyze';
  isVisible: boolean;
  settings: AppSettings;
  assets: PieceAssetMap;
  activeGame: SavedGame | null;
  customFen: string | null;
  autoStartReviewNonce: number;
  onOpenImport: () => void;
  onMistakesSaved: (newPuzzles: Puzzle[]) => void;
  onGameSaved: (game: SavedGame) => void;
}

export function AnalyzerView({
  mode,
  isVisible,
  settings,
  assets,
  activeGame,
  customFen,
  autoStartReviewNonce,
  onOpenImport,
  onMistakesSaved,
  onGameSaved,
}: AnalyzerViewProps) {
  const [tree, setTree] = useState<MoveTree>(() => createMoveTree());
  const [headers, setHeaders] = useState<GameHeaders>({ White: 'White', Black: 'Black' });
  const [currentNodeId, setCurrentNodeId] = useState<string>(() => tree.rootId);
  const [flipped, setFlipped] = useState(false);
  const [tab, setTab] = useState<PanelTab>(mode === 'review' ? 'report' : 'analysis');
  const [isPlaying, setIsPlaying] = useState(false);
  const [linePlayback, setLinePlayback] = useState<string[] | null>(null);

  // Batch review state
  const [review, setReview] = useState<GameReview | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [reviewProgress, setReviewProgress] = useState<{ cur: number; total: number; partial: AnalyzedMove[] }>({
    cur: 0,
    total: 0,
    partial: [],
  });
  const [reviewError, setReviewError] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  // Retry Mistakes state
  const [retryQueue, setRetryQueue] = useState<number[]>([]);
  const [retryIdx, setRetryIdx] = useState(0);
  const [retryFeedback, setRetryFeedback] = useState<'none' | 'checking' | 'correct' | 'wrong'>('none');
  const [retryFen, setRetryFen] = useState<string | null>(null);
  const [retryMove, setRetryMove] = useState<{ from: string; to: string } | null>(null);
  const [retryNote, setRetryNote] = useState('');
  const retryTimerRef = useRef<number | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  // Live Stockfish Analysis state
  const [liveLines, setLiveLines] = useState<EngineLine[]>([]);
  const [liveEngineEnabled, setLiveEngineEnabled] = useState(true);
  const [engineRunning, setEngineRunning] = useState(false);
  const [engineError, setEngineError] = useState('');
  const [showBestArrow, setShowBestArrow] = useState(false);
  const engineRef = useRef<StockfishClient | null>(null);
  const lastHandledNonce = useRef<number>(0);
  const reviewDepthRef = useRef(settings.reviewDepth);
  reviewDepthRef.current = settings.reviewDepth;

  // Switch tabs only when the route changes, not when a review arrives
  useEffect(() => {
    setTab(mode === 'review' ? (review ? 'report' : 'review') : 'analysis');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Load incoming game
  useEffect(() => {
    if (!activeGame) return;
    abortRef.current?.abort();
    setReviewing(false);
    setReviewError('');
    setRetryQueue([]);
    setRetryFeedback('none');
    setShowBestArrow(false);
      setLinePlayback(null);

    try {
      const parsed = parseGamePgn(activeGame.pgn);
      const nextTree = buildTreeFromPgn(activeGame.pgn) ?? buildTreeFromSans(parsed.sans, parsed.startFen).tree;
      setTree(nextTree);
      setHeaders(parsed.headers);
      setCurrentNodeId(nextTree.rootId);
      setReview(null);

      // Check IndexedDB cache for completed review
      const pgnHash = hashString(activeGame.pgn.trim());
      void dbStorage.getReviewByHash(pgnHash, reviewDepthRef.current).then((cached) => {
        if (cached) {
          setReview(cached);
          setTab('report');
        }
      });
    } catch {
      setReviewError('Could not load this PGN.');
    }
  }, [activeGame]);

  // Load incoming custom FEN
  useEffect(() => {
    if (!customFen) return;
    abortRef.current?.abort();
    setReview(null);
    setReviewing(false);
    const nextTree = createMoveTree(customFen);
    setTree(nextTree);
    setHeaders({ White: 'White', Black: 'Black' });
    setCurrentNodeId(nextTree.rootId);
    setTab('analysis');
  }, [customFen]);

  const currentNode = tree.nodes[currentNodeId] ?? tree.nodes[tree.rootId];
  const currentFen = currentNode.fen;
  const mainLine = useMemo(() => getMainLine(tree), [tree]);
  const mainLineByPly = useMemo(() => {
    const map = new Map<number, string>();
    for (const n of mainLine) map.set(n.ply, n.id);
    return map;
  }, [mainLine]);

  const pathSans = useMemo(() => getPathToNode(tree, currentNodeId).map((n) => n.san), [tree, currentNodeId]);
  const [ecoLoaded, setEcoLoaded] = useState(isEcoLoaded);
  useEffect(() => {
    void loadEco().then(() => setEcoLoaded(true));
  }, []);
  // ECO lines start from the standard position; skip lookups for custom FEN starts
  const isStandardStart = tree.startFen === STANDARD_START_FEN;
  const currentOpening = useMemo(
    () => (ecoLoaded && isStandardStart ? detectOpening(pathSans) : null),
    [pathSans, ecoLoaded, isStandardStart],
  );

  const analyzedMoveByPly = useMemo(() => {
    const map = new Map<number, AnalyzedMove>();
    const list = review ? review.moves : reviewProgress.partial;
    for (const m of list) {
      // Ignore stale entries if the mainline was changed (e.g. a variation was promoted)
      const nodeId = mainLineByPly.get(m.ply);
      if (nodeId && tree.nodes[nodeId]?.uci === m.uci) map.set(m.ply, m);
    }
    return map;
  }, [review, reviewProgress.partial, mainLineByPly, tree.nodes]);

  const classificationsByPly = useMemo(() => {
    const map = new Map<number, MoveClassification>();
    for (const [ply, m] of analyzedMoveByPly.entries()) {
      map.set(ply, m.classification);
    }
    return map;
  }, [analyzedMoveByPly]);

  const isOnMainline = useMemo(() => {
    if (currentNodeId === tree.rootId) return true;
    return mainLineByPly.get(currentNode.ply) === currentNodeId;
  }, [currentNodeId, tree.rootId, mainLineByPly, currentNode.ply]);

  const currentAnalyzed = isOnMainline ? analyzedMoveByPly.get(currentNode.ply) : undefined;

  // Start batch Game Review
  const startGameReview = useCallback(async () => {
    const pgnToAnalyze = activeGame?.pgn || exportTreeToPgn(tree, headers);
    const parsed = parseGamePgn(pgnToAnalyze);
    if (parsed.sans.length === 0) {
      setReviewError('Make or import some moves before starting Game Review.');
      return;
    }

    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;

    setReviewError('');
    setReviewing(true);
    setReview(null);
    setReviewProgress({ cur: 0, total: parsed.sans.length, partial: [] });
    setTab('review');

    try {
      const { review: completed, mistakePuzzles } = await runGameReview({
        pgn: pgnToAnalyze,
        depth: settings.reviewDepth,
        signal: ac.signal,
        onProgress: (p) => {
          setReviewProgress({ cur: p.currentPly, total: p.totalPlies, partial: p.partialMoves });
        },
      });
      if (ac.signal.aborted) return;
      setReview(completed);
      setReviewing(false);
      setTab('report');
      await dbStorage.saveReview(completed);
      if (mistakePuzzles.length > 0) {
        await dbStorage.saveMistakePuzzles(mistakePuzzles);
        onMistakesSaved(mistakePuzzles);
      }
      if (activeGame) {
        const updated: SavedGame = {
          ...activeGame,
          reviewId: completed.id,
          whiteAccuracy: completed.whiteAccuracy,
          blackAccuracy: completed.blackAccuracy,
          openingName: completed.openingName,
        };
        await dbStorage.saveGame(updated);
        onGameSaved(updated);
      }
      // Jump to first move or start of game
      if (mainLine[0]) setCurrentNodeId(mainLine[0].id);
    } catch (err) {
      if (!ac.signal.aborted) {
        setReviewError(err instanceof Error ? err.message : 'Game review failed.');
        setReviewing(false);
      }
    }
  }, [activeGame, tree, headers, settings.reviewDepth, mainLine, onMistakesSaved, onGameSaved]);

  // Trigger review automatically when user picks a game from Import modal
  useEffect(() => {
    if (autoStartReviewNonce > 0 && autoStartReviewNonce !== lastHandledNonce.current && activeGame) {
      lastHandledNonce.current = autoStartReviewNonce;
      void startGameReview();
    }
  }, [autoStartReviewNonce, activeGame, startGameReview]);

  // Live Stockfish engine on Analysis tab (and optional when reviewing off mainline)
  useEffect(() => {
    const shouldRun = isVisible && liveEngineEnabled && (tab === 'analysis' || !isOnMainline) && !reviewing && retryQueue.length === 0;
    if (!shouldRun) {
      engineRef.current?.stop();
      setEngineRunning(false);
      return;
    }

    let cancelled = false;
    const client = engineRef.current || new StockfishClient();
    engineRef.current = client;

    setEngineRunning(true);
    setEngineError('');
    setLiveLines([]);

    const timer = window.setTimeout(() => {
      void client
        .analyze({
          fen: currentFen,
          depth: Math.max(18, settings.reviewDepth + 4),
          multipv: settings.engineLines,
          onUpdate: (lines) => {
            if (!cancelled) setLiveLines(lines);
          },
        })
        .then(() => {
          if (!cancelled) setEngineRunning(false);
        })
        .catch((err) => {
          if (!cancelled) {
            setEngineRunning(false);
            setEngineError(err instanceof Error ? err.message : 'Stockfish worker could not load.');
          }
        });
    }, 90);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      client.stop();
    };
  }, [currentFen, isVisible, liveEngineEnabled, tab, isOnMainline, reviewing, retryQueue.length, settings.reviewDepth, settings.engineLines]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      engineRef.current?.dispose();
    };
  }, []);

  // Autoplay interval
  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      setCurrentNodeId((prev) => {
        const node = tree.nodes[prev];
        if (!node || node.children.length === 0) {
          setIsPlaying(false);
          return prev;
        }
        return node.children[0];
      });
    }, 700);
    return () => window.clearInterval(id);
  }, [isPlaying, tree.nodes]);

  const playSoundForMove = (opts: { isCapture: boolean; isCastle: boolean; isCheck: boolean; isCheckmate: boolean; isPromo: boolean }) => {
    if (opts.isCheckmate) chessAudio.play('gameEnd');
    else if (opts.isCheck) chessAudio.play('check');
    else if (opts.isPromo) chessAudio.play('promote');
    else if (opts.isCastle) chessAudio.play('castle');
    else if (opts.isCapture) chessAudio.play('capture');
    else chessAudio.play('move');
  };

  // Board Move Handler (handles Retry Mistakes mode OR free analysis variation creation)
  const handleBoardMove = useCallback(
    (move: { from: string; to: string; promotion?: string }): boolean => {
      const moveUci = `${move.from}${move.to}${move.promotion ?? ''}`;

      if (retryQueue.length > 0) {
        const targetPly = retryQueue[retryIdx];
        const target = review?.moves.find((m) => m.ply === targetPly);
        if (!target || retryFeedback === 'checking' || retryFeedback === 'correct') return false;
        const probe = new Chess(target.fenBefore);
        let played;
        try {
          played = probe.move(move);
        } catch {
          return false;
        }
        if (!played) return false;

        if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current);
        setRetryFen(probe.fen());
        setRetryMove({ from: played.from, to: played.to });

        const accept = (note: string) => {
          setRetryFeedback('correct');
          setRetryNote(note);
          chessAudio.play('puzzleCorrect');
        };
        const reject = (note: string) => {
          setRetryFeedback('wrong');
          setRetryNote(note);
          setShakeKey((k) => k + 1);
          chessAudio.play('puzzleWrong');
          retryTimerRef.current = window.setTimeout(() => {
            setRetryFen(null);
            setRetryMove(null);
            setRetryFeedback('none');
          }, 650);
        };

        if (moveUci === target.bestMoveUci || probe.isCheckmate()) {
          accept(`${played.san} is the best move.`);
          return true;
        }
        if (moveUci === target.uci) {
          reject(`${played.san} is the move played in the game. Try something else.`);
          return true;
        }

        // Any move that keeps (almost) the engine's evaluation is accepted
        setRetryFeedback('checking');
        setRetryNote('Checking your move…');
        const client = engineRef.current || new StockfishClient();
        engineRef.current = client;
        const fenAfter = probe.fen();
        void client
          .analyze({ fen: fenAfter, depth: Math.max(12, settings.reviewDepth), multipv: 1 })
          .then((res) => {
            if (res.aborted) {
              setRetryFeedback('none');
              setRetryFen(null);
              setRetryMove(null);
              return;
            }
            const after = res.lines[0]?.score ?? (probe.isDraw() ? { cp: 0 } : undefined);
            if (!after) {
              reject('Could not evaluate that move.');
              return;
            }
            const loss = scoreToWinPct(target.evalBefore, target.color) - scoreToWinPct(after, target.color);
            if (loss <= 4) accept(`${played.san} works too — almost as good as ${target.bestMoveSan}.`);
            else reject(`${played.san} is not good enough (${formatScore(after)}). Try again.`);
          })
          .catch(() => reject('Engine unavailable.'));
        return true;
      }

      const added = addMoveToTree(tree, currentNodeId, move);
      if (!added) return false;
      setTree(added.tree);
      setCurrentNodeId(added.nodeId);
      setShowBestArrow(false);
      setLinePlayback(null);
      playSoundForMove(added);
      return true;
    },
    [retryQueue, retryIdx, retryFeedback, review, tree, currentNodeId, settings.reviewDepth],
  );

  // Navigation helpers
  const goToPly = useCallback(
    (ply: number) => {
      if (ply <= 0) setCurrentNodeId(tree.rootId);
      else {
        const targetId = mainLineByPly.get(ply);
        if (targetId) setCurrentNodeId(targetId);
      }
      setShowBestArrow(false);
      setLinePlayback(null);
    },
    [tree.rootId, mainLineByPly],
  );

  const goPrev = useCallback(() => {
    if (currentNode.parentId) {
      setCurrentNodeId(currentNode.parentId);
      setShowBestArrow(false);
      setLinePlayback(null);
    }
  }, [currentNode.parentId]);

  const goNext = useCallback(() => {
    if (currentNode.children.length > 0) {
      setCurrentNodeId(currentNode.children[0]);
      setShowBestArrow(false);
      setLinePlayback(null);
    }
  }, [currentNode.children]);

  const goFirst = useCallback(() => {
    setCurrentNodeId(tree.rootId);
    setShowBestArrow(false);
      setLinePlayback(null);
  }, [tree.rootId]);

  const goLast = useCallback(() => {
    const last = mainLine[mainLine.length - 1];
    if (last) setCurrentNodeId(last.id);
    setShowBestArrow(false);
      setLinePlayback(null);
  }, [mainLine]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!isVisible) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); goPrev(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); goNext(); }
      else if (e.key === 'Home' || e.key === 'ArrowUp') { e.preventDefault(); goFirst(); }
      else if (e.key === 'End' || e.key === 'ArrowDown') { e.preventDefault(); goLast(); }
      else if (e.key === 'f' || e.key === 'F') setFlipped((v) => !v);
      else if (e.key === ' ') { e.preventDefault(); setIsPlaying((p) => !p); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isVisible, goPrev, goNext, goFirst, goLast]);

  // Jump to next occurrence of a classification
  const handleJumpClassification = (cls: MoveClassification) => {
    if (!review) return;
    const matching = review.moves.filter((m) => m.classification === cls);
    if (matching.length === 0) return;
    const next = matching.find((m) => m.ply > currentNode.ply) || matching[0];
    goToPly(next.ply);
    setTab('review');
  };

  // Retry Mistakes workflow
  const resetRetryAttempt = () => {
    if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current);
    setRetryFeedback('none');
    setRetryFen(null);
    setRetryMove(null);
    setRetryNote('');
  };

  const startRetryMistakes = () => {
    if (!review) return;
    const queue = review.moves
      .filter((m) => m.classification === 'blunder' || m.classification === 'miss' || m.classification === 'mistake')
      .map((m) => m.ply);
    if (queue.length === 0) return;
    setRetryQueue(queue);
    setRetryIdx(0);
    resetRetryAttempt();
    goToPly(queue[0] - 1);
    setTab('review');
  };

  const advanceRetry = () => {
    const nextIdx = retryIdx + 1;
    resetRetryAttempt();
    if (nextIdx >= retryQueue.length) {
      setRetryQueue([]);
      setTab('report');
    } else {
      setRetryIdx(nextIdx);
      goToPly(retryQueue[nextIdx] - 1);
    }
  };

  const exitRetry = () => {
    resetRetryAttempt();
    setRetryQueue([]);
  };

  /** Add an engine line as a variation from `fromNodeId` and animate through it. */
  const playEngineLine = (fromNodeId: string, line: string[], maxPlies = 8) => {
    let nextTree = tree;
    let parentId = fromNodeId;
    const ids: string[] = [];
    for (const uci of line.slice(0, maxPlies)) {
      const added = addMoveToTree(nextTree, parentId, {
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.slice(4) || undefined,
      });
      if (!added) break;
      nextTree = added.tree;
      parentId = added.nodeId;
      ids.push(added.nodeId);
    }
    if (ids.length === 0) return;
    setTree(nextTree);
    setIsPlaying(false);
    setCurrentNodeId(ids[0]);
    setShowBestArrow(false);
      setLinePlayback(null);
    setLinePlayback(ids.slice(1));
  };

  // Step through an engine line shown with "Show Follow-Up" / "Show Refutation"
  useEffect(() => {
    if (!linePlayback || linePlayback.length === 0) return;
    const id = window.setTimeout(() => {
      setCurrentNodeId(linePlayback[0]);
      setLinePlayback(linePlayback.slice(1));
    }, 650);
    return () => window.clearTimeout(id);
  }, [linePlayback]);

  const handleCopyPgn = () => {
    const pgn = exportTreeToPgn(tree, headers);
    void navigator.clipboard?.writeText(pgn).catch(() => {});
    chessAudio.play('notify');
  };

  const handleDeleteVariation = (nodeId: string) => {
    const res = deleteBranch(tree, nodeId);
    setTree(res.tree);
    if (!res.tree.nodes[currentNodeId]) {
      setCurrentNodeId(res.fallbackId);
    }
  };

  const handlePromoteVariation = (nodeId: string) => {
    setTree(promoteVariation(tree, nodeId));
  };

  // Determine eval bar score
  const currentIsCheckmate = useMemo(() => {
    try {
      return new Chess(currentFen).isCheckmate();
    } catch {
      return false;
    }
  }, [currentFen]);

  const displayEval: EngineScore = useMemo(() => {
    if (currentIsCheckmate) return checkmatedScore(currentFen.split(' ')[1] === 'b' ? 'b' : 'w');
    if (tab === 'analysis' && liveLines[0]) return liveLines[0].score;
    if (currentAnalyzed) return currentAnalyzed.evalAfter;
    if (liveLines[0]) return liveLines[0].score;
    return { cp: 0 };
  }, [currentIsCheckmate, currentFen, tab, liveLines, currentAnalyzed]);

  // Compute arrows (top engine move or best move overlay)
  const engineArrows: BoardArrow[] = useMemo(() => {
    const arrows: BoardArrow[] = [];
    if (retryQueue.length > 0 && showBestArrow) {
      const target = review?.moves.find((m) => m.ply === retryQueue[retryIdx]);
      if (target?.bestMoveUci) {
        arrows.push({
          from: target.bestMoveUci.slice(0, 2),
          to: target.bestMoveUci.slice(2, 4),
          color: 'green',
          kind: 'hint',
        });
      }
      return arrows;
    }

    if (showBestArrow && currentAnalyzed?.bestMoveUci) {
      arrows.push({
        from: currentAnalyzed.bestMoveUci.slice(0, 2),
        to: currentAnalyzed.bestMoveUci.slice(2, 4),
        color: 'green',
        kind: 'engine',
      });
    } else if (settings.showEngineArrows && tab === 'analysis' && liveLines[0]?.pv[0]) {
      const uci = liveLines[0].pv[0];
      arrows.push({ from: uci.slice(0, 2), to: uci.slice(2, 4), color: 'green', kind: 'engine' });
    }

    if (settings.showThreatArrow && tab === 'analysis' && liveLines[1]?.pv[0]) {
      const uci = liveLines[1].pv[0];
      arrows.push({ from: uci.slice(0, 2), to: uci.slice(2, 4), color: 'orange', kind: 'engine' });
    }
    return arrows;
  }, [retryQueue, retryIdx, review, showBestArrow, currentAnalyzed, settings.showEngineArrows, settings.showThreatArrow, tab, liveLines]);

  // Corner badge on board
  const boardBadge: BoardBadge | null = useMemo(() => {
    if (retryQueue.length > 0) {
      if (retryMove && (retryFeedback === 'correct' || retryFeedback === 'wrong')) {
        return { square: retryMove.to, classification: retryFeedback };
      }
      return null;
    }
    if (currentAnalyzed && currentNode.to) {
      return { square: currentNode.to, classification: currentAnalyzed.classification };
    }
    return null;
  }, [retryQueue.length, retryMove, retryFeedback, currentAnalyzed, currentNode.to]);

  // Captured material bars
  const currentRetryTarget = retryQueue.length > 0 ? review?.moves.find((m) => m.ply === retryQueue[retryIdx]) : undefined;
  const displayFen = currentRetryTarget && retryFen ? retryFen : currentFen;
  const mat = useMemo(() => computeMaterialSummary(displayFen), [displayFen]);
  const topColor = flipped ? 'w' : 'b';
  const bottomColor = flipped ? 'b' : 'w';

  const lastMoveHighlight = retryMove
    ? retryMove
    : currentNode.id !== tree.rootId && currentNode.from && currentNode.to
      ? { from: currentNode.from, to: currentNode.to }
      : null;

  return (
    <>
      {/* Center Chessboard Stage */}
      <main className="board-stage" style={isVisible ? undefined : { display: 'none' }}>
        <div className="board-column">
          <div className="player-row-wrap">
            <PlayerBar
              name={(topColor === 'w' ? headers.White : headers.Black) || (topColor === 'w' ? 'White' : 'Black')}
              rating={topColor === 'w' ? headers.WhiteElo : headers.BlackElo}
              color={topColor}
              capturedPieces={topColor === 'w' ? mat.whiteCaptured : mat.blackCaptured}
              materialAdvantage={topColor === 'w' ? mat.whiteAdvantage : -mat.whiteAdvantage}
              accuracy={review ? (topColor === 'w' ? review.whiteAccuracy : review.blackAccuracy) : undefined}
              assets={assets}
            />
          </div>

          <div className="board-row">
            <EvalBar score={displayEval} flipped={flipped} />
            <Chessboard
              fen={displayFen}
              flipped={flipped}
              assets={assets}
              interactive={!reviewing && !(retryQueue.length > 0 && (retryFeedback === 'checking' || retryFeedback === 'correct'))}
              allowedColor={currentRetryTarget ? currentRetryTarget.color : 'both'}
              showCoordinates={settings.showCoordinates}
              showLegalMoves={settings.showLegalMoves}
              animationSpeed={settings.animationSpeed}
              lastMove={lastMoveHighlight}
              engineArrows={engineArrows}
              badge={boardBadge}
              shakeKey={shakeKey}
              onMove={handleBoardMove}
            />
          </div>

          <div className="player-row-wrap">
            <PlayerBar
              name={(bottomColor === 'w' ? headers.White : headers.Black) || (bottomColor === 'w' ? 'White' : 'Black')}
              rating={bottomColor === 'w' ? headers.WhiteElo : headers.BlackElo}
              color={bottomColor}
              capturedPieces={bottomColor === 'w' ? mat.whiteCaptured : mat.blackCaptured}
              materialAdvantage={bottomColor === 'w' ? mat.whiteAdvantage : -mat.whiteAdvantage}
              accuracy={review ? (bottomColor === 'w' ? review.whiteAccuracy : review.blackAccuracy) : undefined}
              assets={assets}
            />
          </div>
        </div>
      </main>

      {/* Right Workspace Panel */}
      <aside className="side-panel" style={isVisible ? undefined : { display: 'none' }}>
        <div className="panel-tabs">
          <button
            type="button"
            className={`panel-tab ${tab === 'report' ? 'is-active' : ''}`}
            onClick={() => setTab('report')}
          >
            <Sparkles size={15} /> Report
          </button>
          <button
            type="button"
            className={`panel-tab ${tab === 'review' ? 'is-active' : ''}`}
            onClick={() => setTab('review')}
          >
            <Bot size={15} /> Review
          </button>
          <button
            type="button"
            className={`panel-tab ${tab === 'analysis' ? 'is-active' : ''}`}
            onClick={() => setTab('analysis')}
          >
            <Compass size={15} /> Analysis
          </button>
        </div>

        <div className="side-panel-scroll">
          {retryQueue.length > 0 && currentRetryTarget && (
            <div className="retry-banner">
              <span>
                Retry {retryIdx + 1}/{retryQueue.length}: Find a better move than{' '}
                <strong style={{ color: '#fff' }}>{currentRetryTarget.san}</strong>
                {retryNote && (
                  <span style={{ display: 'block', marginTop: 4, fontSize: 12, opacity: 0.9 }}>{retryNote}</span>
                )}
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                {retryFeedback !== 'correct' && (
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ color: '#fff', fontSize: 11, padding: '3px 7px' }}
                    onClick={() => setShowBestArrow(true)}
                  >
                    Hint
                  </button>
                )}
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ color: '#fff', fontSize: 11, padding: '3px 7px' }}
                  onClick={advanceRetry}
                >
                  {retryFeedback === 'correct' ? 'Next →' : 'Skip'}
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ color: '#fff', fontSize: 11, padding: '3px 7px' }}
                  onClick={exitRetry}
                >
                  Exit
                </button>
              </div>
            </div>
          )}

          {reviewError && <div className="error-banner" style={{ margin: 12 }}>{reviewError}</div>}

          {reviewing && (
            <div className="review-progress">
              <div className="review-progress-head">
                <span>
                  Reviewing move {reviewProgress.cur} / {reviewProgress.total}…
                </span>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    abortRef.current?.abort();
                    setReviewing(false);
                  }}
                >
                  <Square size={12} /> Cancel
                </button>
              </div>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{
                    width: `${reviewProgress.total > 0 ? Math.round((reviewProgress.cur / reviewProgress.total) * 100) : 0}%`,
                  }}
                />
              </div>
              <EvalGraph moves={reviewProgress.partial} currentPly={currentNode.ply} height={70} onSelectPly={goToPly} />
            </div>
          )}

          {tab === 'report' && !reviewing && (
            review ? (
              <ReviewReportCard
                review={review}
                currentPly={currentNode.ply}
                onSelectPly={goToPly}
                onJumpClassification={handleJumpClassification}
                onStartRetryMistakes={startRetryMistakes}
              />
            ) : (
              <div style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14, textAlign: 'center' }}>
                <div style={{ fontSize: 18, fontWeight: 800 }}>Game Review</div>
                <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
                  Import any Chess.com or Lichess game, paste a PGN, or try a classic game to get full accuracy scores, move classifications, and Stockfish 19 analysis — 100% locally.
                </p>
                <button type="button" className="btn-primary btn-lg" onClick={onOpenImport}>
                  <FolderOpen size={17} /> Load Game
                </button>
                {mainLine.length > 0 && (
                  <button type="button" className="btn-secondary" onClick={() => void startGameReview()}>
                    <PlayCircle size={16} /> Review Current Board
                  </button>
                )}
              </div>
            )
          )}

          {tab === 'review' && !reviewing && (
            <>
              {currentAnalyzed && (
                <div className="coach-card">
                  <div className="coach-avatar">
                    <ClassificationBadge classification={currentAnalyzed.classification} size={30} />
                  </div>
                  <div className="coach-bubble">
                    <div className="coach-title-row">
                      <span
                        className="coach-move-label"
                        style={{ color: CLASSIFICATION_META[currentAnalyzed.classification].color }}
                      >
                        {currentAnalyzed.san} is {CLASSIFICATION_META[currentAnalyzed.classification].label}
                      </span>
                      <span className="coach-eval-pill">{formatScore(currentAnalyzed.evalAfter)}</span>
                    </div>
                    <p className="coach-comment">{currentAnalyzed.comment}</p>
                    {retryQueue.length === 0 &&
                      ((currentAnalyzed.bestMoveUci && currentAnalyzed.bestMoveUci !== currentAnalyzed.uci) ||
                        (currentAnalyzed.refutationUci?.length ?? 0) > 0) && (
                      <div className="coach-actions">
                        {currentAnalyzed.bestMoveUci && currentAnalyzed.bestMoveUci !== currentAnalyzed.uci && (
                          <>
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ padding: '5px 10px', fontSize: 12 }}
                              onClick={() => setShowBestArrow((v) => !v)}
                            >
                              {showBestArrow ? 'Hide Best' : `Show Best (${currentAnalyzed.bestMoveSan})`}
                            </button>
                            {currentNode.parentId && currentAnalyzed.bestLineUci.length > 0 && (
                              <button
                                type="button"
                                className="btn-secondary"
                                style={{ padding: '5px 10px', fontSize: 12 }}
                                onClick={() => playEngineLine(currentNode.parentId!, currentAnalyzed.bestLineUci)}
                              >
                                Show Follow-Up
                              </button>
                            )}
                          </>
                        )}
                        {['inaccuracy', 'mistake', 'miss', 'blunder'].includes(currentAnalyzed.classification) &&
                          (currentAnalyzed.refutationUci?.length ?? 0) > 0 && (
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ padding: '5px 10px', fontSize: 12 }}
                              onClick={() => playEngineLine(currentNode.id, currentAnalyzed.refutationUci!)}
                            >
                              Show Refutation
                            </button>
                          )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {(currentOpening || review?.openingName) && (
                <div className="opening-strip">
                  <span>
                    <strong>{currentOpening?.name || review?.openingName}</strong>
                    {currentOpening?.eco ? ` · ${currentOpening.eco}` : ''}
                  </span>
                </div>
              )}

              <MoveList
                tree={tree}
                currentNodeId={currentNodeId}
                classificationsByPly={classificationsByPly}
                autoScroll={settings.autoScrollMoveList}
                onSelectNode={(id) => {
                  setCurrentNodeId(id);
                  setShowBestArrow(false);
      setLinePlayback(null);
                }}
                onDeleteVariation={handleDeleteVariation}
                onPromoteVariation={handlePromoteVariation}
              />
            </>
          )}

          {tab === 'analysis' && (
            <>
              <EngineLines
                fen={currentFen}
                lines={liveLines}
                running={engineRunning}
                enabled={liveEngineEnabled}
                error={engineError}
                onToggle={() => setLiveEngineEnabled((v) => !v)}
                onPlayUci={(uci) => {
                  handleBoardMove({
                    from: uci.slice(0, 2),
                    to: uci.slice(2, 4),
                    promotion: uci.slice(4) || undefined,
                  });
                }}
              />
              {currentOpening && (
                <div className="opening-strip">
                  <span>
                    <strong>{currentOpening.name}</strong> · {currentOpening.eco}
                  </span>
                </div>
              )}
              <MoveList
                tree={tree}
                currentNodeId={currentNodeId}
                classificationsByPly={classificationsByPly}
                autoScroll={settings.autoScrollMoveList}
                onSelectNode={(id) => {
                  setCurrentNodeId(id);
                  setShowBestArrow(false);
      setLinePlayback(null);
                }}
                onDeleteVariation={handleDeleteVariation}
                onPromoteVariation={handlePromoteVariation}
              />
            </>
          )}
        </div>

        <div className="side-panel-footer">
          <TransportBar
            canBack={Boolean(currentNode.parentId)}
            canForward={currentNode.children.length > 0}
            isPlaying={isPlaying}
            onFirst={goFirst}
            onPrev={goPrev}
            onNext={goNext}
            onLast={goLast}
            onFlip={() => setFlipped((f) => !f)}
            onTogglePlay={() => setIsPlaying((p) => !p)}
            onShare={handleCopyPgn}
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn-secondary" style={{ flex: 1 }} onClick={onOpenImport}>
              <FolderOpen size={15} /> Import
            </button>
            {mainLine.length > 0 && !review && !reviewing && (
              <button type="button" className="btn-primary" style={{ flex: 1 }} onClick={() => void startGameReview()}>
                <Sparkles size={15} /> Review Game
              </button>
            )}
            {mainLine.length > 0 && review && (
              <button
                type="button"
                className="btn-secondary"
                style={{ flex: 1 }}
                onClick={() => {
                  const fresh = createMoveTree();
                  setTree(fresh);
                  setCurrentNodeId(fresh.rootId);
                  setReview(null);
                  setHeaders({ White: 'White', Black: 'Black' });
                }}
                title="Reset board"
              >
                <RotateCcw size={15} /> New Board
              </button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
