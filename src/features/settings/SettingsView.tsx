import { useState } from 'react';
import { Upload, Trash2 } from 'lucide-react';
import type { AppSettings, BoardThemeId, PieceCode, PieceSetId } from '../../core/chessTypes';
import { BUILTIN_PIECE_SETS, PIECE_CODES, type PieceAssetMap } from '../../assets/pieces';

const BOARD_THEMES: Array<{ id: BoardThemeId; name: string; light: string; dark: string }> = [
  { id: 'green', name: 'Classic Green (Chess.com)', light: '#ebecd0', dark: '#739552' },
  { id: 'brown', name: 'Wood / Brown', light: '#f0d9b5', dark: '#b58863' },
  { id: 'blue', name: 'Slate Blue', light: '#dee3e6', dark: '#8ca2ad' },
  { id: 'icy', name: 'Icy Sea', light: '#eaf0f5', dark: '#6992ae' },
  { id: 'walnut', name: 'Walnut', light: '#e8d8be', dark: '#966d4b' },
  { id: 'tournament', name: 'Tournament', light: '#eaeae5', dark: '#3f6a4a' },
];

interface SettingsViewProps {
  settings: AppSettings;
  customPack: Partial<PieceAssetMap> | null;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUploadCustomPack: (files: FileList | File[]) => Promise<{ loaded: number; skipped: string[] }>;
  onClearCustomPack: () => void;
  customSoundNames: string[];
  onUploadSounds: (files: FileList | File[]) => Promise<{ loaded: number; skipped: string[] }>;
  onClearSounds: () => void;
}

export function SettingsView({
  settings,
  customPack,
  onUpdateSettings,
  onUploadCustomPack,
  onClearCustomPack,
  customSoundNames,
  onUploadSounds,
  onClearSounds,
}: SettingsViewProps) {
  const customCount = customPack ? PIECE_CODES.filter((c: PieceCode) => Boolean(customPack[c])).length : 0;
  const [uploadMsg, setUploadMsg] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [soundMsg, setSoundMsg] = useState('');

  const handleSoundUpload = async (files: FileList | File[]) => {
    const { loaded, skipped } = await onUploadSounds(files);
    setSoundMsg(`Loaded ${loaded} sound${loaded === 1 ? '' : 's'}.` + (skipped.length ? ` Skipped: ${skipped.join(', ')}.` : ''));
  };

  const handleUpload = async (files: FileList | File[]) => {
    const { loaded, skipped } = await onUploadCustomPack(files);
    setUploadMsg(
      `Loaded ${loaded} piece${loaded === 1 ? '' : 's'}.`
        + (skipped.length ? ` Skipped: ${skipped.join(', ')}.` : ''),
    );
  };

  return (
    <main className="page-view">
      <div className="page-view-inner" style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
        <div className="page-header" style={{ marginBottom: 0 }}>
          <div>
            <h1>Settings & Board Appearance</h1>
            <p>Customize board theme, piece sets, Stockfish depth, sounds, or import your own piece pack.</p>
          </div>
        </div>

        {/* Board Themes */}
        <section>
          <h2 style={{ fontSize: 16, fontWeight: 800, margin: '0 0 12px' }}>Board Theme</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
            {BOARD_THEMES.map((t) => {
              const active = settings.boardTheme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onUpdateSettings({ boardTheme: t.id })}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: 10,
                    background: 'var(--bg-panel)',
                    borderRadius: 'var(--radius-md)',
                    border: active ? '2px solid var(--green-primary)' : '1px solid var(--border-subtle)',
                    textAlign: 'left',
                  }}
                >
                  <div
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 4,
                      overflow: 'hidden',
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gridTemplateRows: '1fr 1fr',
                      flexShrink: 0,
                    }}
                  >
                    <div style={{ background: t.light }} />
                    <div style={{ background: t.dark }} />
                    <div style={{ background: t.dark }} />
                    <div style={{ background: t.light }} />
                  </div>
                  <span style={{ fontWeight: 700, fontSize: 13 }}>{t.name}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Piece Sets */}
        <section>
          <h2 style={{ fontSize: 16, fontWeight: 800, margin: '0 0 12px' }}>Piece Set</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
            {(['neo', 'kaneo', 'maestro', 'chessnut'] as const).map((id) => {
              const info = BUILTIN_PIECE_SETS[id];
              const active = settings.pieceSet === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onUpdateSettings({ pieceSet: id as PieceSetId })}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    padding: 14,
                    background: 'var(--bg-panel)',
                    borderRadius: 'var(--radius-md)',
                    border: active ? '2px solid var(--green-primary)' : '1px solid var(--border-subtle)',
                    textAlign: 'left',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, background: '#739552', padding: '6px 10px', borderRadius: 4 }}>
                    <img src={info.assets.wK} alt="" style={{ width: 34, height: 34 }} />
                    <img src={info.assets.wQ} alt="" style={{ width: 34, height: 34 }} />
                    <img src={info.assets.wN} alt="" style={{ width: 34, height: 34 }} />
                    <img src={info.assets.bK} alt="" style={{ width: 34, height: 34 }} />
                    <img src={info.assets.bQ} alt="" style={{ width: 34, height: 34 }} />
                    <img src={info.assets.bN} alt="" style={{ width: 34, height: 34 }} />
                  </div>
                  <div style={{ fontWeight: 800, fontSize: 14 }}>{info.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{info.subtitle}</div>
                </button>
              );
            })}

            {/* Custom Uploader Card (click or drag-and-drop files) */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                void handleUpload(Array.from(e.dataTransfer.files));
              }}
              style={{
                outline: dragOver ? '2px dashed var(--green-hover)' : undefined,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                padding: 14,
                background: 'var(--bg-panel)',
                borderRadius: 'var(--radius-md)',
                border:
                  settings.pieceSet === 'custom'
                    ? '2px solid var(--green-primary)'
                    : '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ fontWeight: 800, fontSize: 14 }}>Custom Piece Pack (Local)</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Select 12 PNG/SVG/WEBP files named <code>wp, wn, wb, wr, wq, wk, bp, bn, bb, br, bq, bk</code>. Stored locally in your browser.
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                <label className="btn-secondary" style={{ cursor: 'pointer' }}>
                  <Upload size={14} /> Upload Pieces ({customCount}/12)
                  <input
                    type="file"
                    accept=".svg,.png,.webp"
                    multiple
                    className="sr-only"
                    onChange={(e) => {
                      if (e.target.files) void handleUpload(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </label>
                {customCount > 0 && (
                  <>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => onUpdateSettings({ pieceSet: 'custom' })}
                    >
                      Use Custom
                    </button>
                    <button type="button" className="btn-icon" onClick={onClearCustomPack} title="Remove custom pack">
                      <Trash2 size={15} />
                    </button>
                  </>
                )}
              </div>
              {uploadMsg && <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{uploadMsg}</div>}
            </div>
          </div>
          <p style={{ margin: '10px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
            Neo Style is original ChessAna artwork. Kaneo & Maestro by Kadagaden (CC-BY-4.0); Chessnut by Alexis Luengas (Apache-2.0).
          </p>
        </section>

        {/* Gameplay & Engine Toggles */}
        <section style={{ maxWidth: 560 }}>
          <h2 style={{ fontSize: 16, fontWeight: 800, margin: '0 0 8px' }}>Board, Sound & Engine</h2>

          <div className="toggle-row">
            <span>Show inside-square coordinates</span>
            <button
              type="button"
              role="switch"
              aria-checked={settings.showCoordinates}
              className="toggle-switch"
              onClick={() => onUpdateSettings({ showCoordinates: !settings.showCoordinates })}
            />
          </div>
          <div className="toggle-row">
            <span>Show legal move dots & capture rings</span>
            <button
              type="button"
              role="switch"
              aria-checked={settings.showLegalMoves}
              className="toggle-switch"
              onClick={() => onUpdateSettings({ showLegalMoves: !settings.showLegalMoves })}
            />
          </div>
          <div className="toggle-row">
            <span>Sound effects</span>
            <button
              type="button"
              role="switch"
              aria-checked={settings.soundEnabled}
              className="toggle-switch"
              onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
            />
          </div>
          <div className="toggle-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span>
                Custom sound pack
                <span style={{ display: 'block', fontSize: 12, color: 'var(--text-muted)' }}>
                  Audio files named <code>move, capture, castle, check, promote, gameEnd, puzzleCorrect, puzzleWrong</code>{' '}
                  (.mp3/.wav/.ogg). {customSoundNames.length > 0 ? `${customSoundNames.length} loaded.` : ''}
                </span>
              </span>
              <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                <label className="btn-secondary" style={{ cursor: 'pointer' }}>
                  <Upload size={14} /> Upload
                  <input
                    type="file"
                    accept="audio/*"
                    multiple
                    className="sr-only"
                    onChange={(e) => {
                      if (e.target.files) void handleSoundUpload(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </label>
                {customSoundNames.length > 0 && (
                  <button type="button" className="btn-icon" onClick={onClearSounds} title="Remove custom sounds">
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            </div>
            {soundMsg && <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{soundMsg}</span>}
          </div>
          <div className="toggle-row">
            <span>Show top engine arrow in Analysis</span>
            <button
              type="button"
              role="switch"
              aria-checked={settings.showEngineArrows}
              className="toggle-switch"
              onClick={() => onUpdateSettings({ showEngineArrows: !settings.showEngineArrows })}
            />
          </div>
          <div className="toggle-row">
            <span>Show second-best candidate arrow</span>
            <button
              type="button"
              role="switch"
              aria-checked={settings.showThreatArrow}
              className="toggle-switch"
              onClick={() => onUpdateSettings({ showThreatArrow: !settings.showThreatArrow })}
            />
          </div>

          <div className="toggle-row">
            <span>Game Review Stockfish depth</span>
            <select
              className="field-select"
              style={{ width: 195 }}
              value={settings.reviewDepth}
              onChange={(e) => onUpdateSettings({ reviewDepth: Number(e.target.value) })}
            >
              <option value={10}>Fast (depth 10)</option>
              <option value={12}>Standard (depth 12)</option>
              <option value={16}>Deep (depth 16)</option>
              <option value={20}>Maximum (depth 20)</option>
            </select>
          </div>

          <div className="toggle-row">
            <span>Analysis MultiPV lines</span>
            <select
              className="field-select"
              style={{ width: 195 }}
              value={settings.engineLines}
              onChange={(e) => onUpdateSettings({ engineLines: Number(e.target.value) })}
            >
              <option value={1}>1 line</option>
              <option value={2}>2 lines</option>
              <option value={3}>3 lines</option>
              <option value={4}>4 lines</option>
            </select>
          </div>

          <div className="toggle-row">
            <span>Piece animation speed</span>
            <select
              className="field-select"
              style={{ width: 195 }}
              value={settings.animationSpeed}
              onChange={(e) =>
                onUpdateSettings({ animationSpeed: e.target.value as AppSettings['animationSpeed'] })
              }
            >
              <option value="normal">Normal (140ms)</option>
              <option value={ 'fast' }>Fast (85ms)</option>
              <option value="off">Instant</option>
            </select>
          </div>
        </section>
      </div>
    </main>
  );
}
