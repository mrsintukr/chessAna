import type { BuiltinPieceSetId, PieceCode, PieceSetId } from '../../core/chessTypes';

// Import CC-BY-4.0 Kaneo (Neo-inspired) & Maestro SVGs inline as data URLs (zero broken image risk)
import kaneoWP from './kaneo/wP.svg?inline';
import kaneoWN from './kaneo/wN.svg?inline';
import kaneoWB from './kaneo/wB.svg?inline';
import kaneoWR from './kaneo/wR.svg?inline';
import kaneoWQ from './kaneo/wQ.svg?inline';
import kaneoWK from './kaneo/wK.svg?inline';
import kaneoBP from './kaneo/bP.svg?inline';
import kaneoBN from './kaneo/bN.svg?inline';
import kaneoBB from './kaneo/bB.svg?inline';
import kaneoBR from './kaneo/bR.svg?inline';
import kaneoBQ from './kaneo/bQ.svg?inline';
import kaneoBK from './kaneo/bK.svg?inline';

import maestroWP from './maestro/wP.svg?inline';
import maestroWN from './maestro/wN.svg?inline';
import maestroWB from './maestro/wB.svg?inline';
import maestroWR from './maestro/wR.svg?inline';
import maestroWQ from './maestro/wQ.svg?inline';
import maestroWK from './maestro/wK.svg?inline';
import maestroBP from './maestro/bP.svg?inline';
import maestroBN from './maestro/bN.svg?inline';
import maestroBB from './maestro/bB.svg?inline';
import maestroBR from './maestro/bR.svg?inline';
import maestroBQ from './maestro/bQ.svg?inline';
import maestroBK from './maestro/bK.svg?inline';

export type PieceAssetMap = Record<PieceCode, string>;

export const BUILTIN_PIECE_SETS: Record<BuiltinPieceSetId, { name: string; subtitle: string; assets: PieceAssetMap }> = {
  kaneo: {
    name: 'Neo-Inspired (Kaneo)',
    subtitle: 'Rounded Chess.com Neo aesthetic · CC-BY-4.0',
    assets: {
      wP: kaneoWP,
      wN: kaneoWN,
      wB: kaneoWB,
      wR: kaneoWR,
      wQ: kaneoWQ,
      wK: kaneoWK,
      bP: kaneoBP,
      bN: kaneoBN,
      bB: kaneoBB,
      bR: kaneoBR,
      bQ: kaneoBQ,
      bK: kaneoBK,
    },
  },
  maestro: {
    name: 'Classic Staunton (Maestro)',
    subtitle: 'Crisp high-contrast tournament style · CC-BY-4.0',
    assets: {
      wP: maestroWP,
      wN: maestroWN,
      wB: maestroWB,
      wR: maestroWR,
      wQ: maestroWQ,
      wK: maestroWK,
      bP: maestroBP,
      bN: maestroBN,
      bB: maestroBB,
      bR: maestroBR,
      bQ: maestroBQ,
      bK: maestroBK,
    },
  },
};

export const PIECE_CODES: PieceCode[] = ['wP', 'wN', 'wB', 'wR', 'wQ', 'wK', 'bP', 'bN', 'bB', 'bR', 'bQ', 'bK'];

export function getPieceAssets(pieceSet: PieceSetId, customPack?: Partial<PieceAssetMap> | null): PieceAssetMap {
  const fallback = BUILTIN_PIECE_SETS.kaneo.assets;
  if (pieceSet === 'custom' && customPack) {
    return {
      wP: customPack.wP || fallback.wP,
      wN: customPack.wN || fallback.wN,
      wB: customPack.wB || fallback.wB,
      wR: customPack.wR || fallback.wR,
      wQ: customPack.wQ || fallback.wQ,
      wK: customPack.wK || fallback.wK,
      bP: customPack.bP || fallback.bP,
      bN: customPack.bN || fallback.bN,
      bB: customPack.bB || fallback.bB,
      bR: customPack.bR || fallback.bR,
      bQ: customPack.bQ || fallback.bQ,
      bK: customPack.bK || fallback.bK,
    };
  }
  return BUILTIN_PIECE_SETS[pieceSet === 'maestro' ? 'maestro' : 'kaneo'].assets;
}
