import { Chess } from 'chess.js';
import type { Color, GameHeaders } from './chessTypes';

export interface MoveNode {
  id: string;
  parentId: string | null;
  children: string[]; // index 0 = main continuation, 1+ = sub-variations
  ply: number;
  moveNumber: number;
  color: Color;
  san: string;
  uci: string;
  from: string;
  to: string;
  fen: string;
  comment?: string;
}

export interface MoveTree {
  rootId: string;
  startFen: string;
  nodes: Record<string, MoveNode>;
}

let nodeSeq = 0;
const DEFAULT_START_FEN = new Chess().fen();
function nextNodeId(): string {
  nodeSeq += 1;
  return `n_${nodeSeq}`;
}

export function createMoveTree(startFen?: string): MoveTree {
  const fen = startFen || new Chess().fen();
  const rootId = nextNodeId();
  return {
    rootId,
    startFen: fen,
    nodes: {
      [rootId]: {
        id: rootId,
        parentId: null,
        children: [],
        ply: 0,
        moveNumber: 0,
        color: 'b',
        san: '',
        uci: '',
        from: '',
        to: '',
        fen,
      },
    },
  };
}

export function buildTreeFromSans(sans: string[], startFen?: string): { tree: MoveTree; mainLineIds: string[] } {
  const tree = createMoveTree(startFen);
  const chess = new Chess(tree.startFen);
  let parentId = tree.rootId;
  const mainLineIds: string[] = [];

  for (const san of sans) {
    const moved = chess.move(san);
    if (!moved) break;
    const parent = tree.nodes[parentId];
    const ply = parent.ply + 1;
    const id = nextNodeId();
    const node: MoveNode = {
      id,
      parentId,
      children: [],
      ply,
      moveNumber: Math.ceil(ply / 2),
      color: moved.color,
      san: moved.san,
      uci: `${moved.from}${moved.to}${moved.promotion ?? ''}`,
      from: moved.from,
      to: moved.to,
      fen: chess.fen(),
    };
    tree.nodes[id] = node;
    parent.children.push(id);
    parentId = id;
    mainLineIds.push(id);
  }

  return { tree, mainLineIds };
}

/**
 * Append a move under parentId; if the exact move already exists as a child, returns that child ID.
 * Returns a new shallow-cloned tree so React state updates cleanly.
 */
export function addMoveToTree(
  tree: MoveTree,
  parentId: string,
  move: { from: string; to: string; promotion?: string } | string,
): { tree: MoveTree; nodeId: string; movedSan: string; isCapture: boolean; isCastle: boolean; isCheck: boolean; isCheckmate: boolean; isPromo: boolean } | null {
  const parent = tree.nodes[parentId];
  if (!parent) return null;

  const chess = new Chess(parent.fen);
  let moved;
  try {
    moved = chess.move(move);
  } catch {
    return null;
  }
  if (!moved) return null;

  const uci = `${moved.from}${moved.to}${moved.promotion ?? ''}`;
  const existingId = parent.children.find((cid) => tree.nodes[cid]?.uci === uci);
  if (existingId) {
    return {
      tree,
      nodeId: existingId,
      movedSan: moved.san,
      isCapture: Boolean(moved.captured),
      isCastle: moved.flags.includes('k') || moved.flags.includes('q'),
      isCheck: chess.inCheck(),
      isCheckmate: chess.isCheckmate(),
      isPromo: Boolean(moved.promotion),
    };
  }

  const id = nextNodeId();
  const ply = parent.ply + 1;
  const newNode: MoveNode = {
    id,
    parentId,
    children: [],
    ply,
    moveNumber: Math.ceil(ply / 2),
    color: moved.color,
    san: moved.san,
    uci,
    from: moved.from,
    to: moved.to,
    fen: chess.fen(),
  };

  const nextNodes: Record<string, MoveNode> = {
    ...tree.nodes,
    [parentId]: {
      ...parent,
      children: [...parent.children, id],
    },
    [id]: newNode,
  };

  return {
    tree: { ...tree, nodes: nextNodes },
    nodeId: id,
    movedSan: moved.san,
    isCapture: Boolean(moved.captured),
    isCastle: moved.flags.includes('k') || moved.flags.includes('q'),
    isCheck: chess.inCheck(),
    isCheckmate: chess.isCheckmate(),
    isPromo: Boolean(moved.promotion),
  };
}

export function getMainLine(tree: MoveTree): MoveNode[] {
  const out: MoveNode[] = [];
  let cur = tree.nodes[tree.rootId];
  while (cur && cur.children.length > 0) {
    cur = tree.nodes[cur.children[0]];
    if (cur) out.push(cur);
  }
  return out;
}

export function getPathToNode(tree: MoveTree, nodeId: string): MoveNode[] {
  const path: MoveNode[] = [];
  let cur: MoveNode | undefined = tree.nodes[nodeId];
  while (cur && cur.id !== tree.rootId) {
    path.push(cur);
    cur = cur.parentId ? tree.nodes[cur.parentId] : undefined;
  }
  return path.reverse();
}

export function deleteBranch(tree: MoveTree, nodeId: string): { tree: MoveTree; fallbackId: string } {
  const target = tree.nodes[nodeId];
  if (!target || !target.parentId) return { tree, fallbackId: tree.rootId };
  const parent = tree.nodes[target.parentId];
  const nextNodes = { ...tree.nodes };
  const queue = [nodeId];
  while (queue.length > 0) {
    const id = queue.pop()!;
    const n = nextNodes[id];
    if (n) {
      queue.push(...n.children);
      delete nextNodes[id];
    }
  }
  nextNodes[parent.id] = {
    ...parent,
    children: parent.children.filter((cid) => cid !== nodeId),
  };
  return { tree: { ...tree, nodes: nextNodes }, fallbackId: parent.id };
}

export function promoteVariation(tree: MoveTree, nodeId: string): MoveTree {
  const target = tree.nodes[nodeId];
  if (!target || !target.parentId) return tree;
  const parent = tree.nodes[target.parentId];
  if (parent.children[0] === nodeId) return tree;
  const nextChildren = [nodeId, ...parent.children.filter((cid) => cid !== nodeId)];
  return {
    ...tree,
    nodes: {
      ...tree.nodes,
      [parent.id]: { ...parent, children: nextChildren },
    },
  };
}

function serializeBranch(tree: MoveTree, startId: string, forceMoveNum: boolean): string {
  const parts: string[] = [];
  let curId: string | undefined = startId;
  let needNum = forceMoveNum;

  while (curId) {
    const node: MoveNode | undefined = tree.nodes[curId];
    if (!node) break;
    if (node.color === 'w') {
      parts.push(`${node.moveNumber}. ${node.san}`);
    } else if (needNum) {
      parts.push(`${node.moveNumber}... ${node.san}`);
    } else {
      parts.push(node.san);
    }
    if (node.comment) {
      parts.push(`{${node.comment.replace(/[{}]/g, '')}}`);
    }
    needNum = false;

    // Emit alternative sibling variations after the mainline move they replace
    const parent = node.parentId ? tree.nodes[node.parentId] : undefined;
    if (parent && parent.children[0] === node.id && parent.children.length > 1) {
      for (let i = 1; i < parent.children.length; i++) {
        parts.push(`(${serializeBranch(tree, parent.children[i], true)})`);
      }
      needNum = true;
    }
    curId = node.children[0];
  }
  return parts.join(' ');
}

function escapeHeader(v: string): string {
  return v.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function exportTreeToPgn(tree: MoveTree, headers: GameHeaders = {}): string {
  const isStandardStart = tree.startFen === DEFAULT_START_FEN;
  const merged: GameHeaders = {
    Event: headers.Event || 'ChessAna Analysis',
    Site: headers.Site || 'ChessAna',
    Date: headers.Date || new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
    White: headers.White || 'White',
    Black: headers.Black || 'Black',
    Result: headers.Result || '*',
    ...headers,
  };
  if (isStandardStart) {
    delete merged.SetUp;
    delete merged.FEN;
  } else {
    merged.SetUp = '1';
    merged.FEN = tree.startFen;
  }
  const headerLines = Object.entries(merged)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `[${k} "${escapeHeader(String(v))}"]`);

  const root = tree.nodes[tree.rootId];
  const body = root.children[0] ? serializeBranch(tree, root.children[0], true) : '';
  const result = merged.Result || '*';
  return `${headerLines.join('\n')}\n\n${body}${body ? ' ' : ''}${result}`;
}

/**
 * Parse PGN movetext including comments and nested variations (RAV) into a MoveTree.
 * NAGs are ignored. Returns null if the mainline cannot be replayed.
 */
export function buildTreeFromPgn(pgn: string): MoveTree | null {
  const headerRe = /\[([A-Za-z0-9_]+)\s+"((?:[^"\\]|\\.)*)"\]/g;
  const headers: Record<string, string> = {};
  let m: RegExpExecArray | null;
  while ((m = headerRe.exec(pgn)) !== null) headers[m[1]] = m[2];
  const movetext = pgn.replace(headerRe, ' ');

  let tree: MoveTree;
  try {
    tree = createMoveTree(headers.FEN ? new Chess(headers.FEN).fen() : undefined);
  } catch {
    return null;
  }

  const tokenRe = /\{([^}]*)\}|;[^\n]*|\(|\)|\$\d+|\d+\.(?:\.\.)?|1-0|0-1|1\/2-1\/2|\*|[^\s(){};]+/g;
  // Stack entries: the node a variation branches from (parent of the move it replaces)
  const stack: Array<{ current: string; lastParent: string }> = [];
  let current = tree.rootId;
  let lastParent = tree.rootId;

  let t: RegExpExecArray | null;
  while ((t = tokenRe.exec(movetext)) !== null) {
    const tok = t[0];
    if (t[1] !== undefined) {
      const text = t[1].replace(/\[%[^\]]*\]/g, '').trim();
      if (text && current !== tree.rootId) {
        const node = tree.nodes[current];
        tree.nodes[current] = { ...node, comment: node.comment ? `${node.comment} ${text}` : text };
      }
      continue;
    }
    if (tok.startsWith(';') || tok.startsWith('$') || /^\d+\.(\.\.)?$/.test(tok)) continue;
    if (tok === '1-0' || tok === '0-1' || tok === '1/2-1/2' || tok === '*') continue;
    if (tok === '(') {
      stack.push({ current, lastParent });
      current = lastParent;
      continue;
    }
    if (tok === ')') {
      const top = stack.pop();
      if (top) {
        current = top.current;
        lastParent = top.lastParent;
      }
      continue;
    }
    const san = tok.replace(/[!?]+$/, '');
    const added = addMoveToTree(tree, current, san);
    if (!added) {
      if (stack.length === 0) return null; // broken mainline
      // Skip the rest of a broken variation
      let depth = 1;
      while (depth > 0 && (t = tokenRe.exec(movetext)) !== null) {
        if (t[0] === '(') depth++;
        else if (t[0] === ')') depth--;
      }
      const top = stack.pop()!;
      current = top.current;
      lastParent = top.lastParent;
      continue;
    }
    tree = added.tree;
    lastParent = current;
    current = added.nodeId;
  }
  return tree;
}
