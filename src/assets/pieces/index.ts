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

// Apache-2.0 Chessnut set by Alexis Luengas (see LICENSE_CHESSNUT.txt)
import chessnutWP from './chessnut/wP.svg?inline';
import chessnutWN from './chessnut/wN.svg?inline';
import chessnutWB from './chessnut/wB.svg?inline';
import chessnutWR from './chessnut/wR.svg?inline';
import chessnutWQ from './chessnut/wQ.svg?inline';
import chessnutWK from './chessnut/wK.svg?inline';
import chessnutBP from './chessnut/bP.svg?inline';
import chessnutBN from './chessnut/bN.svg?inline';
import chessnutBB from './chessnut/bB.svg?inline';
import chessnutBR from './chessnut/bR.svg?inline';
import chessnutBQ from './chessnut/bQ.svg?inline';
import chessnutBK from './chessnut/bK.svg?inline';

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
  chessnut: {
    name: 'Modern Flat (Chessnut)',
    subtitle: 'Clean, friendly flat design · Apache-2.0',
    assets: {
      wP: chessnutWP,
      wN: chessnutWN,
      wB: chessnutWB,
      wR: chessnutWR,
      wQ: chessnutWQ,
      wK: chessnutWK,
      bP: chessnutBP,
      bN: chessnutBN,
      bB: chessnutBB,
      bR: chessnutBR,
      bQ: chessnutBQ,
      bK: chessnutBK,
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
  if (pieceSet === 'custom') return fallback;
  return (BUILTIN_PIECE_SETS[pieceSet] ?? BUILTIN_PIECE_SETS.kaneo).assets;
}
