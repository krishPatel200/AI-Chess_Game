/**
 * chess.js — Core Chess Engine
 * Implements full chess rules: legal move generation, check/checkmate/stalemate,
 * castling, en passant, pawn promotion, and board state management.
 */

'use strict';

// ─── Constants ───────────────────────────────────────────────────────────────

const PIECES = {
  wP: 'wP', wN: 'wN', wB: 'wB', wR: 'wR', wQ: 'wQ', wK: 'wK',
  bP: 'bP', bN: 'bN', bB: 'bB', bR: 'bR', bQ: 'bQ', bK: 'bK',
};

const UNICODE_PIECES = {
  wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
  bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟',
};

const INITIAL_BOARD = [
  ['bR','bN','bB','bQ','bK','bB','bN','bR'],
  ['bP','bP','bP','bP','bP','bP','bP','bP'],
  [null,null,null,null,null,null,null,null],
  [null,null,null,null,null,null,null,null],
  [null,null,null,null,null,null,null,null],
  [null,null,null,null,null,null,null,null],
  ['wP','wP','wP','wP','wP','wP','wP','wP'],
  ['wR','wN','wB','wQ','wK','wB','wN','wR'],
];

const FILES = ['a','b','c','d','e','f','g','h'];
const RANKS = ['8','7','6','5','4','3','2','1'];

// ─── GameState ────────────────────────────────────────────────────────────────

class GameState {
  constructor() {
    this.reset();
  }

  reset() {
    this.board         = INITIAL_BOARD.map(r => [...r]);
    this.turn          = 'w';
    this.castling      = { wK: true, wQ: true, bK: true, bQ: true };
    this.enPassant     = null;   // target square {r, c} for en passant capture
    this.halfMoveClock = 0;
    this.fullMove      = 1;
    this.history       = [];     // list of move objects for undo
    this.moveLog       = [];     // SAN-style strings for display
    this.captured      = { w: [], b: [] };
    this.gameOver      = false;
    this.result        = null;
  }

  /** Deep clone the game state (for AI tree search). */
  clone() {
    const gs = new GameState();
    gs.board         = this.board.map(r => [...r]);
    gs.turn          = this.turn;
    gs.castling      = { ...this.castling };
    gs.enPassant     = this.enPassant ? { ...this.enPassant } : null;
    gs.halfMoveClock = this.halfMoveClock;
    gs.fullMove      = this.fullMove;
    gs.history       = [];   // not needed in AI branch
    gs.moveLog       = [];
    gs.captured      = { w: [...this.captured.w], b: [...this.captured.b] };
    gs.gameOver      = this.gameOver;
    gs.result        = this.result;
    return gs;
  }

  get(r, c) { return this.board[r]?.[c] ?? null; }
  set(r, c, p) { this.board[r][c] = p; }

  color(p) { return p ? p[0] : null; }
  type(p)  { return p ? p[1] : null; }
  enemy(p) { return p ? (p[0] === 'w' ? 'b' : 'w') : null; }

  /** Apply a move object and return it (for history). */
  applyMove(move, recordHistory = true) {
    const { from, to, promo, castleSide, enPassantCapture } = move;
    const piece = this.get(from.r, from.c);
    const captured = this.get(to.r, to.c);

    const snapshot = recordHistory ? {
      board:    this.board.map(r => [...r]),
      castling: { ...this.castling },
      enPassant:this.enPassant ? { ...this.enPassant } : null,
      halfMoveClock: this.halfMoveClock,
      fullMove: this.fullMove,
      captured: { w: [...this.captured.w], b: [...this.captured.b] },
      turn:     this.turn,
      move,
    } : null;

    // Handle en passant capture
    if (enPassantCapture) {
      const dir = this.turn === 'w' ? 1 : -1;
      this.set(to.r + dir, to.c, null);
      this.captured[this.turn].push(this.turn === 'w' ? 'bP' : 'wP');
    }

    // Handle castling rook move
    if (castleSide) {
      if (castleSide === 'K') {
        this.set(to.r, 7, null);
        this.set(to.r, 5, this.turn + 'R');
      } else {
        this.set(to.r, 0, null);
        this.set(to.r, 3, this.turn + 'R');
      }
    }

    // Move piece
    this.set(to.r, to.c, promo ? this.turn + promo : piece);
    this.set(from.r, from.c, null);

    // Track captures
    if (captured && !enPassantCapture) {
      this.captured[this.turn].push(captured);
    }

    // Update castling rights
    if (piece === 'wK') { this.castling.wK = false; this.castling.wQ = false; }
    if (piece === 'bK') { this.castling.bK = false; this.castling.bQ = false; }
    if (piece === 'wR') {
      if (from.r === 7 && from.c === 7) this.castling.wK = false;
      if (from.r === 7 && from.c === 0) this.castling.wQ = false;
    }
    if (piece === 'bR') {
      if (from.r === 0 && from.c === 7) this.castling.bK = false;
      if (from.r === 0 && from.c === 0) this.castling.bQ = false;
    }
    // If rook captured
    if (to.r === 7 && to.c === 7) this.castling.wK = false;
    if (to.r === 7 && to.c === 0) this.castling.wQ = false;
    if (to.r === 0 && to.c === 7) this.castling.bK = false;
    if (to.r === 0 && to.c === 0) this.castling.bQ = false;

    // En passant target
    const pType = this.type(piece);
    if (pType === 'P' && Math.abs(to.r - from.r) === 2) {
      this.enPassant = { r: (from.r + to.r) / 2, c: from.c };
    } else {
      this.enPassant = null;
    }

    // Half-move clock
    if (captured || pType === 'P') this.halfMoveClock = 0;
    else this.halfMoveClock++;

    if (this.turn === 'b') this.fullMove++;
    this.turn = this.turn === 'w' ? 'b' : 'w';

    if (recordHistory) this.history.push(snapshot);

    return move;
  }

  /** Undo the last move. */
  undoMove() {
    if (this.history.length === 0) return false;
    const snapshot = this.history.pop();
    this.board         = snapshot.board;
    this.castling      = snapshot.castling;
    this.enPassant     = snapshot.enPassant;
    this.halfMoveClock = snapshot.halfMoveClock;
    this.fullMove      = snapshot.fullMove;
    this.captured      = snapshot.captured;
    this.turn          = snapshot.turn;
    this.gameOver      = false;
    this.result        = null;
    return snapshot.move;
  }

  // ─── Move Generation ───────────────────────────────────────────────────────

  /** Generate all pseudo-legal moves for `color` (may leave own king in check). */
  pseudoLegalMoves(color) {
    const moves = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = this.get(r, c);
        if (!p || this.color(p) !== color) continue;
        const type = this.type(p);
        if (type === 'P') this._pawnMoves(r, c, color, moves);
        else if (type === 'N') this._knightMoves(r, c, color, moves);
        else if (type === 'B') this._slidingMoves(r, c, color, [[-1,-1],[-1,1],[1,-1],[1,1]], moves);
        else if (type === 'R') this._slidingMoves(r, c, color, [[-1,0],[1,0],[0,-1],[0,1]], moves);
        else if (type === 'Q') this._slidingMoves(r, c, color, [[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]], moves);
        else if (type === 'K') this._kingMoves(r, c, color, moves);
      }
    }
    return moves;
  }

  /** Return only legal moves (removes those leaving own king in check). */
  legalMoves(color) {
    return this.pseudoLegalMoves(color).filter(m => {
      const clone = this.clone();
      clone.applyMove(m, false);
      return !clone.isInCheck(color);
    });
  }

  /** Legal moves from a specific square. */
  legalMovesFrom(r, c) {
    const p = this.get(r, c);
    if (!p || this.color(p) !== this.turn) return [];
    return this.legalMoves(this.turn).filter(m => m.from.r === r && m.from.c === c);
  }

  isInCheck(color) {
    const enemy = color === 'w' ? 'b' : 'w';
    const kPos  = this._findKing(color);
    if (!kPos) return false;
    return this.pseudoLegalMoves(enemy).some(m => m.to.r === kPos.r && m.to.c === kPos.c);
  }

  isCheckmate(color) {
    return this.isInCheck(color) && this.legalMoves(color).length === 0;
  }

  isStalemate(color) {
    return !this.isInCheck(color) && this.legalMoves(color).length === 0;
  }

  isInsufficientMaterial() {
    const pieces = [];
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++)
        if (this.get(r,c)) pieces.push(this.get(r,c));
    if (pieces.length === 2) return true;  // K vs K
    if (pieces.length === 3) {
      const minor = pieces.find(p => p[1] === 'N' || p[1] === 'B');
      if (minor) return true;  // K+N vs K or K+B vs K
    }
    return false;
  }

  is50MoveRule() { return this.halfMoveClock >= 100; }

  checkGameOver() {
    const c = this.turn;
    if (this.isCheckmate(c)) {
      this.gameOver = true;
      this.result   = { winner: c === 'w' ? 'b' : 'w', reason: 'checkmate' };
      return true;
    }
    if (this.isStalemate(c)) {
      this.gameOver = true;
      this.result   = { winner: null, reason: 'stalemate' };
      return true;
    }
    if (this.isInsufficientMaterial()) {
      this.gameOver = true;
      this.result   = { winner: null, reason: 'insufficient material' };
      return true;
    }
    if (this.is50MoveRule()) {
      this.gameOver = true;
      this.result   = { winner: null, reason: '50-move rule' };
      return true;
    }
    return false;
  }

  // ─── Piece Move Generators ──────────────────────────────────────────────────

  _pawnMoves(r, c, color, moves) {
    const dir     = color === 'w' ? -1 : 1;
    const startR  = color === 'w' ? 6 : 1;
    const promoR  = color === 'w' ? 0 : 7;
    const promos  = ['Q','R','B','N'];

    const addMove = (tr, tc, flags = {}) => {
      if (tr === promoR) {
        promos.forEach(p => moves.push({ from:{r,c}, to:{r:tr,c:tc}, promo:p, ...flags }));
      } else {
        moves.push({ from:{r,c}, to:{r:tr,c:tc}, ...flags });
      }
    };

    // Single push
    if (!this.get(r + dir, c)) {
      addMove(r + dir, c);
      // Double push
      if (r === startR && !this.get(r + 2*dir, c)) {
        addMove(r + 2*dir, c);
      }
    }

    // Captures
    for (const dc of [-1, 1]) {
      const tc = c + dc;
      const tr = r + dir;
      if (tc < 0 || tc > 7) continue;
      const target = this.get(tr, tc);
      if (target && this.color(target) !== color) {
        addMove(tr, tc);
      }
      // En passant
      if (this.enPassant && this.enPassant.r === tr && this.enPassant.c === tc) {
        moves.push({ from:{r,c}, to:{r:tr,c:tc}, enPassantCapture: true });
      }
    }
  }

  _knightMoves(r, c, color, moves) {
    const deltas = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
    for (const [dr, dc] of deltas) {
      const nr = r+dr, nc = c+dc;
      if (nr<0||nr>7||nc<0||nc>7) continue;
      const t = this.get(nr,nc);
      if (!t || this.color(t) !== color) {
        moves.push({ from:{r,c}, to:{r:nr,c:nc} });
      }
    }
  }

  _slidingMoves(r, c, color, dirs, moves) {
    for (const [dr,dc] of dirs) {
      let nr = r+dr, nc = c+dc;
      while (nr>=0&&nr<8&&nc>=0&&nc<8) {
        const t = this.get(nr,nc);
        if (!t) { moves.push({ from:{r,c}, to:{r:nr,c:nc} }); }
        else {
          if (this.color(t) !== color) moves.push({ from:{r,c}, to:{r:nr,c:nc} });
          break;
        }
        nr+=dr; nc+=dc;
      }
    }
  }

  /**
   * Generate attack squares for a color WITHOUT castling (used to avoid
   * infinite recursion: castling check → pseudoLegalMoves → _kingMoves → castling check …)
   */
  _attackMoves(color) {
    const moves = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = this.get(r, c);
        if (!p || this.color(p) !== color) continue;
        const type = this.type(p);
        if (type === 'P') this._pawnMoves(r, c, color, moves);
        else if (type === 'N') this._knightMoves(r, c, color, moves);
        else if (type === 'B') this._slidingMoves(r, c, color, [[-1,-1],[-1,1],[1,-1],[1,1]], moves);
        else if (type === 'R') this._slidingMoves(r, c, color, [[-1,0],[1,0],[0,-1],[0,1]], moves);
        else if (type === 'Q') this._slidingMoves(r, c, color, [[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]], moves);
        else if (type === 'K') this._kingMovesNoCastle(r, c, color, moves);
      }
    }
    return moves;
  }

  /** King moves without castling (used by _attackMoves to prevent recursion). */
  _kingMovesNoCastle(r, c, color, moves) {
    const dirs = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
    for (const [dr,dc] of dirs) {
      const nr=r+dr, nc=c+dc;
      if (nr<0||nr>7||nc<0||nc>7) continue;
      const t = this.get(nr,nc);
      if (!t || this.color(t) !== color) moves.push({ from:{r,c}, to:{r:nr,c:nc} });
    }
  }

  _kingMoves(r, c, color, moves) {
    const dirs = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
    for (const [dr,dc] of dirs) {
      const nr=r+dr, nc=c+dc;
      if (nr<0||nr>7||nc<0||nc>7) continue;
      const t = this.get(nr,nc);
      if (!t || this.color(t) !== color) moves.push({ from:{r,c}, to:{r:nr,c:nc} });
    }
    // Castling — use _attackMoves (no castle) to avoid infinite recursion
    const enemy = color === 'w' ? 'b' : 'w';
    const baseR = color === 'w' ? 7 : 0;
    // Cannot castle in check
    if (r !== baseR || c !== 4) return;
    const enemyMoves = this._attackMoves(enemy);
    const attacked = new Set(enemyMoves.map(m => m.to.r*8+m.to.c));
    if (attacked.has(r*8+c)) return;

    // Kingside
    if (this.castling[color+'K'] &&
        !this.get(baseR,5) && !this.get(baseR,6) &&
        this.get(baseR,7) === color+'R' &&
        !attacked.has(baseR*8+5) && !attacked.has(baseR*8+6)) {
      moves.push({ from:{r,c}, to:{r:baseR,c:6}, castleSide:'K' });
    }
    // Queenside
    if (this.castling[color+'Q'] &&
        !this.get(baseR,3) && !this.get(baseR,2) && !this.get(baseR,1) &&
        this.get(baseR,0) === color+'R' &&
        !attacked.has(baseR*8+3) && !attacked.has(baseR*8+2)) {
      moves.push({ from:{r,c}, to:{r:baseR,c:2}, castleSide:'Q' });
    }
  }

  _findKing(color) {
    for (let r=0;r<8;r++)
      for (let c=0;c<8;c++)
        if (this.get(r,c) === color+'K') return {r,c};
    return null;
  }

  // ─── Algebraic Notation ─────────────────────────────────────────────────────

  moveToSAN(move, beforeState) {
    const { from, to, promo, castleSide } = move;
    if (castleSide === 'K') return 'O-O';
    if (castleSide === 'Q') return 'O-O-O';
    const p    = beforeState.get(from.r, from.c);
    const type = beforeState.type(p);
    const cap  = (beforeState.get(to.r,to.c) || move.enPassantCapture) ? 'x' : '';
    let san = '';
    if (type === 'P') {
      san = cap ? FILES[from.c] + cap : '';
    } else {
      san = type + cap;
    }
    san += FILES[to.c] + RANKS[to.r];
    if (promo) san += '=' + promo;
    // Check/mate suffix handled after move applied
    return san;
  }

  squareToCoord(r, c) { return FILES[c] + RANKS[r]; }
}

// ─── Export ───────────────────────────────────────────────────────────────────

window.ChessEngine = {
  GameState,
  UNICODE_PIECES,
  FILES,
  RANKS,
};
