export type Color = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PieceCode = `${Color}${'P' | 'N' | 'B' | 'R' | 'Q' | 'K'}`;

export type BoardThemeId = 'green' | 'brown' | 'blue' | 'icy' | 'walnut' | 'tournament';
export type BuiltinPieceSetId = 'neo' | 'kaneo' | 'maestro' | 'chessnut';
export type PieceSetId = BuiltinPieceSetId | 'custom';

export type MoveClassification =
  | 'forced'
  | 'book'
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

export interface EngineScore {
  /** Score in centipawns from White's perspective */
  cp?: number;
  /** Mate in N moves from White's perspective (positive = White mates) */
  mate?: number;
  /** Position is already checkmate (mate sign tells who won); displayed as a result, not "M1" */
  terminal?: boolean;
}

export interface EngineLine {
  multipv: number;
  depth: number;
  nps?: number;
  nodes?: number;
  score: EngineScore;
  pv: string[]; // UCI moves
}

export interface AnalyzedMove {
  ply: number; // 1-indexed half-move
  moveNumber: number;
  color: Color;
  san: string;
  uci: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  evalBefore: EngineScore; // White POV
  evalAfter: EngineScore;  // White POV
  bestMoveUci: string;
  bestMoveSan: string;
  bestLineUci: string[];
  /** Engine's best line for the opponent after the played move */
  refutationUci?: string[];
  secondBestEval?: EngineScore; // White POV
  winPctBefore: number; // Mover POV (0..100)
  winPctAfter: number;  // Mover POV (0..100)
  winPctLoss: number;   // Mover POV (>= 0)
  accuracy: number;     // 0..100
  classification: MoveClassification;
  comment: string;
  openingName?: string;
}

export interface PhaseAccuracy {
  opening: number | null;
  middlegame: number | null;
  endgame: number | null;
}

export interface ClassificationCounts {
  brilliant: number;
  great: number;
  best: number;
  excellent: number;
  good: number;
  book: number;
  forced: number;
  inaccuracy: number;
  mistake: number;
  miss: number;
  blunder: number;
}

export interface GameReview {
  id: string;
  pgnHash: string;
  depth: number;
  createdAt: number;
  headers: GameHeaders;
  openingName: string;
  whiteAccuracy: number;
  blackAccuracy: number;
  whitePhase: PhaseAccuracy;
  blackPhase: PhaseAccuracy;
  whiteEstRating?: number;
  blackEstRating?: number;
  whiteCounts: ClassificationCounts;
  blackCounts: ClassificationCounts;
  moves: AnalyzedMove[];
}

export interface GameHeaders {
  Event?: string;
  Site?: string;
  Date?: string;
  White?: string;
  Black?: string;
  WhiteElo?: string;
  BlackElo?: string;
  Result?: string;
  TimeControl?: string;
  ECO?: string;
  Opening?: string;
  [key: string]: string | undefined;
}

export interface SavedGame {
  id: string;
  pgn: string;
  headers: GameHeaders;
  openingName?: string;
  source: 'chesscom' | 'lichess' | 'pgn' | 'sample' | 'custom';
  savedAt: number;
  reviewId?: string;
  whiteAccuracy?: number;
  blackAccuracy?: number;
}

export type ArrowColor = 'orange' | 'green' | 'red' | 'blue' | 'teal';

export interface BoardArrow {
  from: string;
  to: string;
  color: ArrowColor;
  /** Distinguish persistent engine/hint arrows from user right-click arrows */
  kind?: 'user' | 'engine' | 'hint' | 'threat';
}

export interface SquareHighlight {
  square: string;
  color: ArrowColor;
}

export type PuzzleTheme =
  | 'fork'
  | 'pin'
  | 'skewer'
  | 'mateIn1'
  | 'mateIn2'
  | 'mateIn3'
  | 'backRankMate'
  | 'sacrifice'
  | 'discoveredAttack'
  | 'deflection'
  | 'endgame'
  | 'promotion'
  | 'smotheredMate'
  | 'hangingPiece'
  | 'quietMove'
  | 'defensiveMove'
  | 'attraction'
  | 'trappedPiece';

export interface Puzzle {
  id: string;
  /** FEN BEFORE the opponent's blunder move (or starting position if blunderMove is absent) */
  fen: string;
  /** Opponent blunder move in UCI played automatically at puzzle start */
  setupMove?: string;
  /** Solution sequence in UCI: [user1, opp1, user2, opp2, ...] */
  moves: string[];
  rating: number;
  themes: PuzzleTheme[];
  source: 'builtin' | 'mistake';
  title?: string;
  gameRef?: string;
}

export type AppRoute = 'analyze' | 'review' | 'puzzles' | 'library' | 'settings';

export interface AppSettings {
  boardTheme: BoardThemeId;
  pieceSet: PieceSetId;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  soundEnabled: boolean;
  soundVolume: number; // 0..1
  animationSpeed: 'fast' | 'normal' | 'off';
  reviewDepth: number; // 10, 12, 16
  engineLines: number; // 1..4
  showEngineArrows: boolean;
  showThreatArrow: boolean;
  autoScrollMoveList: boolean;
}
