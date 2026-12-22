import type { MoveClassification } from '../../core/chessTypes';

export interface ClassificationMeta {
  label: string;
  symbol: string;
  color: string;
  textColor: string;
  description: string;
}

export const CLASSIFICATION_META: Record<MoveClassification, ClassificationMeta> = {
  brilliant: {
    label: 'Brilliant',
    symbol: '!!',
    color: '#26c2a3',
    textColor: '#ffffff',
    description: 'A sound piece sacrifice that maintains or gains the advantage',
  },
  great: {
    label: 'Great',
    symbol: '!',
    color: '#5c8bb0',
    textColor: '#ffffff',
    description: 'The only winning or saving move in a critical position',
  },
  best: {
    label: 'Best',
    symbol: '★',
    color: '#81b64c',
    textColor: '#ffffff',
    description: 'The engine’s top recommended move',
  },
  excellent: {
    label: 'Excellent',
    symbol: '✓',
    color: '#96bc4b',
    textColor: '#ffffff',
    description: 'Almost as strong as the very best move',
  },
  good: {
    label: 'Good',
    symbol: '•',
    color: '#96af8b',
    textColor: '#1f1e1b',
    description: 'A solid move with minor evaluation loss',
  },
  book: {
    label: 'Book',
    symbol: 'B',
    color: '#d5a47d',
    textColor: '#3b2412',
    description: 'A known opening theory move',
  },
  forced: {
    label: 'Forced',
    symbol: '→',
    color: '#98a2b3',
    textColor: '#1f1e1b',
    description: 'The only legal move in the position',
  },
  inaccuracy: {
    label: 'Inaccuracy',
    symbol: '?!',
    color: '#f7c631',
    textColor: '#262421',
    description: 'A slightly imprecise move that gives up some advantage',
  },
  mistake: {
    label: 'Mistake',
    symbol: '?',
    color: '#ffa459',
    textColor: '#262421',
    description: 'A clear error that noticeably worsens your position',
  },
  miss: {
    label: 'Miss',
    symbol: '×',
    color: '#ff7769',
    textColor: '#ffffff',
    description: 'Missed a winning tactic or chance to punish an opponent error',
  },
  blunder: {
    label: 'Blunder',
    symbol: '??',
    color: '#fa412d',
    textColor: '#ffffff',
    description: 'A severe mistake that loses material or the game',
  },
};

export const CLASSIFICATION_ORDER: MoveClassification[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];

interface BadgeProps {
  classification: MoveClassification | 'correct' | 'wrong';
  size?: number;
  className?: string;
}

export function ClassificationBadge({ classification, size = 22, className = '' }: BadgeProps) {
  if (classification === 'correct') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        className={className}
        aria-label="Correct move"
      >
        <circle cx="14" cy="14" r="13" fill="#81b64c" stroke="#1f1e1b" strokeWidth="1.5" />
        <path
          d="M8.5 14.5l3.7 3.7 7.5-8.2"
          fill="none"
          stroke="#ffffff"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (classification === 'wrong') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        className={className}
        aria-label="Wrong move"
      >
        <circle cx="14" cy="14" r="13" fill="#fa412d" stroke="#1f1e1b" strokeWidth="1.5" />
        <path
          d="M9.5 9.5l9 9M18.5 9.5l-9 9"
          fill="none"
          stroke="#ffffff"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  const meta = CLASSIFICATION_META[classification];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      className={className}
      aria-label={meta.label}
      role="img"
    >
      <circle cx="14" cy="14" r="13" fill={meta.color} stroke="rgba(0,0,0,0.28)" strokeWidth="1.2" />
      {classification === 'book' ? (
        <path
          d="M8 9.2c2.2-.8 4.4-.5 6 .8 1.6-1.3 3.8-1.6 6-.8v9.8c-2.2-.8-4.4-.5-6 .8-1.6-1.3-3.8-1.6-6-.8V9.2zm6 .8v9.8"
          fill="none"
          stroke="#fff8ef"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ) : classification === 'best' ? (
        <path
          d="M14 6.8l2.15 4.45 4.85.68-3.52 3.42.84 4.85L14 17.88 9.68 20.2l.84-4.85L7 11.93l4.85-.68L14 6.8z"
          fill="#ffffff"
        />
      ) : classification === 'excellent' ? (
        <path
          d="M8.5 14.3l3.6 3.7 7.4-8.1"
          fill="none"
          stroke="#ffffff"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : classification === 'good' ? (
        <circle cx="14" cy="14" r="4.2" fill="#ffffff" />
      ) : classification === 'forced' ? (
        <path
          d="M8 14h11m-4-4.2L19.5 14 15 18.2"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : classification === 'miss' ? (
        <path
          d="M9.5 9.5l9 9M18.5 9.5l-9 9"
          fill="none"
          stroke="#ffffff"
          strokeWidth="3"
          strokeLinecap="round"
        />
      ) : (
        <text
          x="14"
          y="19"
          textAnchor="middle"
          fill={meta.textColor}
          fontSize={meta.symbol.length > 1 ? '13.5' : '16.5'}
          fontWeight="900"
          fontFamily="Figtree, -apple-system, sans-serif"
          letterSpacing="-0.04em"
        >
          {meta.symbol}
        </text>
      )}
    </svg>
  );
}
