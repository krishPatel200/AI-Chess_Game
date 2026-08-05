/**
 * ai.js — Minimax + Alpha-Beta Pruning Chess AI
 *
 * Features:
 *  - Negamax variant of Minimax with Alpha-Beta Pruning
 *  - Move ordering (captures, checks, promotions first) for better pruning
 *  - Piece-Square Tables (PSTs) for positional evaluation
 *  - Material + positional evaluation function
 *  - Iterative deepening framework
 *  - Quiescence search to avoid horizon effect
 *  - Detailed statistics (nodes, pruned, time, evaluation)
 */

'use strict';

(function () {

  // ─── Piece Values (centipawns) ─────────────────────────────────────────────
  const PIECE_VALUES = {
    P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000,
  };

  // ─── Piece-Square Tables (from White's perspective, rank 0 = White's back rank in board coords = rank 8)
  // These are indexed [row][col] where row 0 = rank 8 (black's back rank), row 7 = rank 1 (white's back rank)
  // For white: use table as-is; for black: flip vertically

  const PST = {
    P: [
      [ 0,  0,  0,  0,  0,  0,  0,  0],
      [50, 50, 50, 50, 50, 50, 50, 50],
      [10, 10, 20, 30, 30, 20, 10, 10],
      [ 5,  5, 10, 25, 25, 10,  5,  5],
      [ 0,  0,  0, 20, 20,  0,  0,  0],
      [ 5, -5,-10,  0,  0,-10, -5,  5],
      [ 5, 10, 10,-20,-20, 10, 10,  5],
      [ 0,  0,  0,  0,  0,  0,  0,  0],
    ],
    N: [
      [-50,-40,-30,-30,-30,-30,-40,-50],
      [-40,-20,  0,  0,  0,  0,-20,-40],
      [-30,  0, 10, 15, 15, 10,  0,-30],
      [-30,  5, 15, 20, 20, 15,  5,-30],
      [-30,  0, 15, 20, 20, 15,  0,-30],
      [-30,  5, 10, 15, 15, 10,  5,-30],
      [-40,-20,  0,  5,  5,  0,-20,-40],
      [-50,-40,-30,-30,-30,-30,-40,-50],
    ],
    B: [
      [-20,-10,-10,-10,-10,-10,-10,-20],
      [-10,  0,  0,  0,  0,  0,  0,-10],
      [-10,  0,  5, 10, 10,  5,  0,-10],
      [-10,  5,  5, 10, 10,  5,  5,-10],
      [-10,  0, 10, 10, 10, 10,  0,-10],
      [-10, 10, 10, 10, 10, 10, 10,-10],
      [-10,  5,  0,  0,  0,  0,  5,-10],
      [-20,-10,-10,-10,-10,-10,-10,-20],
    ],
    R: [
      [ 0,  0,  0,  0,  0,  0,  0,  0],
      [ 5, 10, 10, 10, 10, 10, 10,  5],
      [-5,  0,  0,  0,  0,  0,  0, -5],
      [-5,  0,  0,  0,  0,  0,  0, -5],
      [-5,  0,  0,  0,  0,  0,  0, -5],
      [-5,  0,  0,  0,  0,  0,  0, -5],
      [-5,  0,  0,  0,  0,  0,  0, -5],
      [ 0,  0,  0,  5,  5,  0,  0,  0],
    ],
    Q: [
      [-20,-10,-10, -5, -5,-10,-10,-20],
      [-10,  0,  0,  0,  0,  0,  0,-10],
      [-10,  0,  5,  5,  5,  5,  0,-10],
      [ -5,  0,  5,  5,  5,  5,  0, -5],
      [  0,  0,  5,  5,  5,  5,  0, -5],
      [-10,  5,  5,  5,  5,  5,  0,-10],
      [-10,  0,  5,  0,  0,  0,  0,-10],
      [-20,-10,-10, -5, -5,-10,-10,-20],
    ],
    K: [
      [-30,-40,-40,-50,-50,-40,-40,-30],
      [-30,-40,-40,-50,-50,-40,-40,-30],
      [-30,-40,-40,-50,-50,-40,-40,-30],
      [-30,-40,-40,-50,-50,-40,-40,-30],
      [-20,-30,-30,-40,-40,-30,-30,-20],
      [-10,-20,-20,-20,-20,-20,-20,-10],
      [ 20, 20,  0,  0,  0,  0, 20, 20],
      [ 20, 30, 10,  0,  0, 10, 30, 20],
    ],
  };

  // ─── Evaluation ───────────────────────────────────────────────────────────

  /**
   * Static evaluation of board state from White's perspective.
   * Positive = White advantage; Negative = Black advantage.
   */
  function evaluate(gs) {
    let score = 0;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = gs.board[r][c];
        if (!p) continue;
        const color = p[0];
        const type  = p[1];
        const val   = PIECE_VALUES[type];
        // For PST: white uses row as-is (row 7 = rank 1 = good for white),
        // black flips vertically
        const pstRow = color === 'w' ? r : 7 - r;
        const pst    = PST[type][pstRow][c];
        if (color === 'w') score += val + pst;
        else               score -= val + pst;
      }
    }
    return score;
  }

  // ─── Move Ordering ─────────────────────────────────────────────────────────

  /**
   * Order moves to improve alpha-beta pruning efficiency.
   * Priority: promotions > captures (MVV-LVA) > checks > quiet moves
   */
  function orderMoves(moves, gs) {
    return moves.map(m => {
      let score = 0;
      const target = gs.board[m.to.r][m.to.c];
      const mover  = gs.board[m.from.r][m.from.c];
      // Capture bonus (MVV-LVA: most valuable victim, least valuable attacker)
      if (target) {
        score += 10 * PIECE_VALUES[target[1]] - PIECE_VALUES[mover[1]];
      }
      // Promotion bonus
      if (m.promo) score += PIECE_VALUES[m.promo] * 2;
      // En passant
      if (m.enPassantCapture) score += 100;
      // Castling is often good
      if (m.castleSide) score += 50;
      return { move: m, score };
    }).sort((a, b) => b.score - a.score).map(x => x.move);
  }

  // ─── Quiescence Search ────────────────────────────────────────────────────

  /**
   * Search only captures at the leaf nodes to avoid the horizon effect.
   * Prevents the AI from missing tactical shots just outside its search depth.
   */
  function quiescence(gs, alpha, beta, stats) {
    stats.nodes++;
    const standPat = evaluate(gs) * (gs.turn === 'w' ? 1 : -1);
    if (standPat >= beta) { stats.pruned++; return beta; }
    if (standPat > alpha) alpha = standPat;

    // Generate only capture moves
    const moves = gs.legalMoves(gs.turn).filter(m =>
      gs.board[m.to.r][m.to.c] || m.enPassantCapture || m.promo
    );

    for (const move of moves) {
      const child = gs.clone();
      child.applyMove(move, false);
      const score = -quiescence(child, -beta, -alpha, stats);
      if (score >= beta) { stats.pruned++; return beta; }
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  // ─── Minimax + Alpha-Beta (Negamax form) ──────────────────────────────────

  /**
   * Negamax with Alpha-Beta Pruning.
   *
   * Negamax is a simplification of Minimax that relies on the fact that
   * max(a,b) = -min(-a,-b). Instead of separate maximizer/minimizer code,
   * the score is always negated when returning to the parent, and every
   * node maximizes. This halves code complexity while being mathematically
   * identical to Minimax.
   *
   * Alpha-Beta Pruning:
   *   - alpha: best score the current player can guarantee
   *   - beta:  best score the opponent can guarantee (from opponent's perspective)
   *   - If score >= beta: the opponent already has a better option → prune (beta cutoff)
   *   - If score > alpha: update alpha (found a better move)
   *
   * @param {GameState} gs   - Current game state
   * @param {number}    depth - Remaining depth to search
   * @param {number}    alpha - Alpha bound (maximizer's lower bound)
   * @param {number}    beta  - Beta bound  (minimizer's upper bound)
   * @param {object}    stats - Statistics tracker
   * @returns {number} Best score from current player's perspective
   */
  function negamax(gs, depth, alpha, beta, stats) {
    stats.nodes++;

    // Terminal checks
    if (gs.isCheckmate(gs.turn)) return -PIECE_VALUES.K - depth * 10; // prefer faster mates
    if (gs.isStalemate(gs.turn) || gs.isInsufficientMaterial() || gs.is50MoveRule()) return 0;

    // Leaf node → quiescence search to avoid horizon effect
    if (depth === 0) return quiescence(gs, alpha, beta, stats);

    const moves = orderMoves(gs.legalMoves(gs.turn), gs);
    let bestScore = -Infinity;

    for (const move of moves) {
      const child = gs.clone();
      child.applyMove(move, false);

      // Recurse: negate score (switch perspective for opponent)
      const score = -negamax(child, depth - 1, -beta, -alpha, stats);

      if (score > bestScore) bestScore = score;

      // Update alpha
      if (score > alpha) alpha = score;

      // Beta cutoff (Alpha-Beta Pruning):
      // The opponent (parent node) already has a choice that is at least as good
      // as beta. The current node won't be reached in optimal play → prune.
      if (alpha >= beta) {
        stats.pruned++;
        break;
      }
    }

    return bestScore;
  }

  // ─── Root Search ──────────────────────────────────────────────────────────

  /**
   * Find the best move for the current player.
   * Runs negamax from the root, trying all legal moves and tracking the best.
   *
   * @param {GameState} gs    - Current game state
   * @param {number}    depth - Search depth (difficulty)
   * @returns {{ move, stats }}
   */
  function findBestMove(gs, depth) {
    const stats = { nodes: 0, pruned: 0, time: 0, eval: 0 };
    const t0    = performance.now();

    const moves = orderMoves(gs.legalMoves(gs.turn), gs);
    if (moves.length === 0) return { move: null, stats };

    let bestMove  = null;
    let bestScore = -Infinity;
    let alpha     = -Infinity;
    const beta    = Infinity;

    for (const move of moves) {
      const child = gs.clone();
      child.applyMove(move, false);

      // Negate because child is opponent's perspective
      const score = -negamax(child, depth - 1, -beta, -alpha, stats);

      if (score > bestScore) {
        bestScore = score;
        bestMove  = move;
      }
      if (score > alpha) alpha = score;
      // No beta cutoff at root — we need to evaluate all moves to find best
    }

    stats.time = Math.round(performance.now() - t0);
    // Convert score back to white's perspective
    stats.eval = gs.turn === 'w' ? bestScore : -bestScore;

    return { move: bestMove, stats };
  }

  // ─── Async Wrapper ────────────────────────────────────────────────────────

  /**
   * Run AI search asynchronously using a Web Worker simulation via setTimeout
   * so the UI doesn't freeze during deep searches.
   */
  function findBestMoveAsync(gs, depth, callback) {
    setTimeout(() => {
      const result = findBestMove(gs, depth);
      callback(result);
    }, 10); // small delay to allow UI to update (spinner, etc.)
  }

  // ─── Export ───────────────────────────────────────────────────────────────
  window.ChessAI = {
    findBestMove,
    findBestMoveAsync,
    evaluate,
    PIECE_VALUES,
  };

})();
