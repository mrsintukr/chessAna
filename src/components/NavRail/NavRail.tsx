import { BarChart3, BookOpen, Coffee, Compass, Puzzle, Settings } from 'lucide-react';
import type { AppRoute } from '../../core/chessTypes';
import './NavRail.css';

interface NavRailProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  mistakeCount?: number;
}

const SUPPORT_URL = 'https://www.buymeacoffee.com/yourbroraj';

const ITEMS: Array<{ id: AppRoute; label: string; icon: typeof Compass }> = [
  { id: 'review', label: 'Review', icon: BarChart3 },
  { id: 'analyze', label: 'Analyze', icon: Compass },
  { id: 'puzzles', label: 'Puzzles', icon: Puzzle },
  { id: 'library', label: 'Library', icon: BookOpen },
];

export function NavRail({ route, onNavigate, mistakeCount = 0 }: NavRailProps) {
  return (
    <nav className="nav-rail" aria-label="Main navigation">
      <div className="nav-brand">
        <div className="nav-brand-mark" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="#ffffff">
            <path d="M12 2a2 2 0 0 1 2 2c0 .6-.27 1.13-.7 1.5l1.2 2.5h1.5a1 1 0 0 1 .7 1.71L15 11.4l1.5 6.6H18a1 1 0 0 1 0 2H6a1 1 0 0 1 0-2h1.5L9 11.4 7.3 9.71A1 1 0 0 1 8 8h1.5l1.2-2.5A2 2 0 0 1 12 2Z" />
          </svg>
        </div>
        <span className="nav-brand-text">ChessAna</span>
      </div>

      {ITEMS.map((item) => {
        const Icon = item.icon;
        const active = route === item.id;
        return (
          <button
            key={item.id}
            type="button"
            className={`nav-item ${active ? 'is-active' : ''}`}
            onClick={() => onNavigate(item.id)}
            aria-current={active ? 'page' : undefined}
          >
            <Icon size={20} strokeWidth={2.2} />
            <span className="nav-label">{item.label}</span>
            {item.id === 'puzzles' && mistakeCount > 0 && (
              <span className="nav-badge" title="Saved mistake puzzles">
                {mistakeCount}
              </span>
            )}
          </button>
        );
      })}

      <div className="nav-spacer" />

      <a
        className="nav-support"
        href={SUPPORT_URL}
        target="_blank"
        rel="noopener noreferrer"
        title="Support ChessAna on Buy Me a Coffee"
        aria-label="Support ChessAna on Buy Me a Coffee"
      >
        <img
          className="nav-support-button"
          src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png"
          alt="Buy Me a Coffee"
          width={217}
          height={60}
          loading="lazy"
        />
        <Coffee className="nav-support-icon" size={20} strokeWidth={2.2} />
      </a>

      <button
        type="button"
        className={`nav-item ${route === 'settings' ? 'is-active' : ''}`}
        onClick={() => onNavigate('settings')}
        aria-current={route === 'settings' ? 'page' : undefined}
      >
        <Settings size={20} strokeWidth={2.2} />
        <span className="nav-label">Settings</span>
      </button>
    </nav>
  );
}
