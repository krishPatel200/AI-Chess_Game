/**
 * ui.js — User Interface Controller
 * Connects the Chess Engine + AI to the DOM.
 * Handles: board rendering, piece selection, drag & drop, move animations,
 * promotion modal, game-over modal, move history, eval bar, AI turns, settings.
 */

'use strict';

(function () {
  const { GameState, UNICODE_PIECES, FILES, RANKS } = window.ChessEngine;
  const { findBestMoveAsync, evaluate } = window.ChessAI;

  // ─── State ──────────────────────────────────────────────────────────────────
  let gs           = new GameState();
  let selected     = null;   // { r, c }
  let legalCache   = [];     // legal moves from selected square
  let boardFlipped = false;
  let aiDepth      = 3;
  let humanColor   = 'w';    // which color human controls ('w', 'b', or null for AI vs AI)
  let gameMode     = 'hva';  // 'hva' = Human vs AI, 'ava' = AI vs AI
  let lastMove     = null;   // { from, to } for highlighting
  let aiPlaying    = false;  // prevents double AI triggers
  let pendingPromo = null;   // pending promo move waiting for user choice
  let avaTimeoutId = null;   // timeout handle for AI vs AI loop

  // ─── DOM References ─────────────────────────────────────────────────────────
  const boardEl           = document.getElementById('chessBoard');
  const statusTurn        = document.getElementById('statusTurn');
  const turnText          = document.getElementById('turnText');
  const turnDot           = statusTurn.querySelector('.turn-dot');
  const statusMsg         = document.getElementById('statusMsg');
  const moveListEl        = document.getElementById('moveList');
  const thinkingOverlay   = document.getElementById('thinkingOverlay');
  const evalBarFill       = document.getElementById('evalBarFill');
  const evalNumber        = document.getElementById('evalNumber');
  const capturedByBlackEl = document.getElementById('capturedByBlack');
  const capturedByWhiteEl = document.getElementById('capturedByWhite');
  const promotionModal    = document.getElementById('promotionModal');
  const promoChoices      = document.getElementById('promoChoices');
  const gameOverModal     = document.getElementById('gameOverModal');
  const gameOverTitle     = document.getElementById('gameOverTitle');
  const gameOverMsg       = document.getElementById('gameOverMsg');
  const gameOverIcon      = document.getElementById('gameOverIcon');
  const statNodes         = document.getElementById('statNodes');
  const statPruned        = document.getElementById('statPruned');
  const statTime          = document.getElementById('statTime');
  const statEval          = document.getElementById('statEval');
  const statDepth         = document.getElementById('statDepth');
  const fileLabelsTop     = document.getElementById('fileLabelsTop');
  const fileLabelsBottom  = document.getElementById('fileLabelsBottom');
  const rankLabelsLeft    = document.getElementById('rankLabelsLeft');
  const rankLabelsRight   = document.getElementById('rankLabelsRight');

  // ─── Particles ──────────────────────────────────────────────────────────────
  function initParticles() {
    const container = document.getElementById('bgParticles');
    const colors    = ['#4f8ef7','#7c5cbf','#f5c542','#3ecf8e','#e05252'];
    for (let i = 0; i < 20; i++) {
      const p = document.createElement('div');
      p.className = 'particle';
      const size = Math.random() * 6 + 2;
      p.style.cssText = `
        width:${size}px; height:${size}px;
        left:${Math.random()*100}%;
        background:${colors[Math.floor(Math.random()*colors.length)]};
        animation-duration:${Math.random()*12+8}s;
        animation-delay:${Math.random()*10}s;
      `;
      container.appendChild(p);
    }
  }

  // ─── Board Labels ───────────────────────────────────────────────────────────
  function renderLabels() {
    const files = boardFlipped ? [...FILES].reverse() : FILES;
    const ranks = boardFlipped ? [...RANKS].reverse() : RANKS;

    [fileLabelsTop, fileLabelsBottom].forEach(el => {
      el.innerHTML = '';
      files.forEach(f => {
        const span = document.createElement('span');
        span.className = 'board-label';
        span.textContent = f;
        el.appendChild(span);
      });
    });

    [rankLabelsLeft, rankLabelsRight].forEach(el => {
      el.innerHTML = '';
      ranks.forEach(r => {
        const span = document.createElement('span');
        span.className = 'board-label';
        span.textContent = r;
        el.appendChild(span);
      });
    });
  }

  // ─── Board Rendering ────────────────────────────────────────────────────────
  function renderBoard() {
    boardEl.innerHTML = '';
    renderLabels();

    const legalDests = new Set(legalCache.map(m => m.to.r * 8 + m.to.c));
    const legalCaptures = new Set(
      legalCache.filter(m => gs.board[m.to.r][m.to.c] || m.enPassantCapture)
                .map(m => m.to.r * 8 + m.to.c)
    );

    const checkKingPos = gs.isInCheck(gs.turn) ? gs._findKing(gs.turn) : null;

    for (let visualRow = 0; visualRow < 8; visualRow++) {
      for (let visualCol = 0; visualCol < 8; visualCol++) {
        const r = boardFlipped ? 7 - visualRow : visualRow;
        const c = boardFlipped ? 7 - visualCol : visualCol;

        const sq = document.createElement('div');
        sq.className = 'sq ' + ((r + c) % 2 === 0 ? 'light' : 'dark');
        sq.dataset.r = r;
        sq.dataset.c = c;

        // Highlighting
        if (selected && selected.r === r && selected.c === c) {
          sq.classList.add('selected');
        } else if (lastMove) {
          if (lastMove.from.r === r && lastMove.from.c === c) sq.classList.add('last-from');
          if (lastMove.to.r   === r && lastMove.to.c   === c) sq.classList.add('last-to');
        }

        if (checkKingPos && checkKingPos.r === r && checkKingPos.c === c) {
          sq.classList.add('in-check');
        }

        const key = r * 8 + c;
        if (selected && legalDests.has(key)) {
          sq.classList.add(legalCaptures.has(key) ? 'legal-capture' : 'legal-move');
        }

        // Piece
        const piece = gs.board[r][c];
        if (piece) {
          const pieceEl = document.createElement('span');
          pieceEl.className = 'piece';
          pieceEl.textContent = UNICODE_PIECES[piece];
          pieceEl.dataset.piece = piece;
          sq.appendChild(pieceEl);
        }

        sq.addEventListener('click', onSquareClick);
        boardEl.appendChild(sq);
      }
    }
  }

  // ─── Square Click ───────────────────────────────────────────────────────────
  function onSquareClick(e) {
    // Block clicks during AI turns, game over, promo choice, or AI vs AI
    if (gs.gameOver || aiPlaying || pendingPromo) return;
    if (gameMode === 'ava') return;
    if (gs.turn !== humanColor) return;

    const sq = e.currentTarget;
    const r  = parseInt(sq.dataset.r);
    const c  = parseInt(sq.dataset.c);
    const p  = gs.board[r][c];

    // If a piece is already selected
    if (selected) {
      // Try to make a move to (r,c)
      const targetMove = legalCache.find(m => m.to.r === r && m.to.c === c);
      if (targetMove) {
        executeMove(targetMove, r, c);
        return;
      }
      // Clicked own piece: re-select
      if (p && gs.color(p) === gs.turn) {
        selectSquare(r, c);
        return;
      }
      // Clicked empty non-move: deselect
      deselectSquare();
      return;
    }

    // No selection: select own piece
    if (p && gs.color(p) === gs.turn) {
      selectSquare(r, c);
    }
  }

  function selectSquare(r, c) {
    selected   = { r, c };
    legalCache = gs.legalMovesFrom(r, c);
    renderBoard();
  }

  function deselectSquare() {
    selected   = null;
    legalCache = [];
    renderBoard();
  }

  // ─── Execute Move ───────────────────────────────────────────────────────────
  function executeMove(move, toR, toC) {
    // Check if pawn promotion needed and promo not set
    const piece = gs.board[move.from.r][move.from.c];
    const isPromo = piece[1] === 'P' &&
      ((piece[0] === 'w' && toR === 0) || (piece[0] === 'b' && toR === 7));

    if (isPromo && !move.promo) {
      // AI vs AI: auto-promote to queen; Human: show modal
      if (gameMode === 'ava' || gs.turn !== humanColor) {
        executeMove({ ...move, promo: 'Q' }, toR, toC);
        return;
      }
      pendingPromo = move;
      showPromoModal(piece[0]);
      selected   = null;
      legalCache = [];
      return;
    }

    // Build SAN before applying
    const stateBefore = gs.clone();
    const san = gs.moveToSAN(move, stateBefore);

    deselectSquare();
    lastMove = { from: move.from, to: move.to };
    gs.applyMove(move);

    // Check suffix
    let suffix = '';
    if (gs.isCheckmate(gs.turn))     suffix = '#';
    else if (gs.isInCheck(gs.turn))  suffix = '+';

    // Log move
    logMove(san + suffix, move, stateBefore.turn);

    // Animate last piece
    renderBoard();
    animateLastPiece(toR, toC);

    // Update UI
    updateStatus();
    updateEval();
    updateCaptured();

    // Check game over
    if (gs.checkGameOver()) {
      renderBoard();
      setTimeout(() => showGameOver(), 600);
      return;
    }

    // Trigger AI
    if (gameMode === 'ava' || gs.turn !== humanColor) {
      triggerAI();
    }
  }

  function animateLastPiece(r, c) {
    const vr = boardFlipped ? 7 - r : r;
    const vc = boardFlipped ? 7 - c : c;
    const idx = vr * 8 + vc;
    const sqEl = boardEl.children[idx];
    if (sqEl) {
      const pieceEl = sqEl.querySelector('.piece');
      if (pieceEl) {
        pieceEl.classList.add('just-moved');
        pieceEl.addEventListener('animationend', () => pieceEl.classList.remove('just-moved'), { once: true });
      }
    }
  }

  // ─── AI Turn ─────────────────────────────────────────────────────────────────
  function triggerAI() {
    if (aiPlaying || gs.gameOver) return;
    aiPlaying = true;
    thinkingOverlay.classList.add('active');

    findBestMoveAsync(gs, aiDepth, ({ move, stats }) => {
      aiPlaying = false;
      thinkingOverlay.classList.remove('active');

      if (!move) return;

      // Update stats panel
      statNodes.textContent  = stats.nodes.toLocaleString();
      statPruned.textContent = stats.pruned.toLocaleString();
      statTime.textContent   = stats.time;
      statEval.textContent   = (stats.eval / 100).toFixed(2);
      statDepth.textContent  = aiDepth;

      // Check if pawn needs promotion (AI always picks queen)
      const moveCopy = { ...move };
      const p = gs.board[move.from.r][move.from.c];
      if (p[1] === 'P' && !moveCopy.promo) {
        const promoR = p[0] === 'w' ? 0 : 7;
        if (move.to.r === promoR) moveCopy.promo = 'Q';
      }

      executeMove(moveCopy, moveCopy.to.r, moveCopy.to.c);
    });
  }


  // ─── Promotion Modal ────────────────────────────────────────────────────────
  function showPromoModal(color) {
    promoChoices.innerHTML = '';
    const pieces = ['Q','R','B','N'];
    pieces.forEach(type => {
      const btn = document.createElement('button');
      btn.className  = 'promo-piece-btn';
      btn.textContent = UNICODE_PIECES[color + type];
      btn.title = type;
      btn.addEventListener('click', () => {
        const move = { ...pendingPromo, promo: type };
        pendingPromo = null;
        promotionModal.classList.remove('active');
        executeMove(move, move.to.r, move.to.c);
      });
      promoChoices.appendChild(btn);
    });
    promotionModal.classList.add('active');
  }

  // ─── Game Over Modal ─────────────────────────────────────────────────────────
  function showGameOver() {
    const result = gs.result;
    if (!result) return;

    if (result.winner) {
      const w = result.winner;
      gameOverTitle.textContent = (w === 'w' ? 'White' : 'Black') + ' Wins!';
      gameOverIcon.textContent  = w === 'w' ? '♔' : '♚';
      gameOverMsg.textContent   = 'by ' + result.reason;
    } else {
      gameOverTitle.textContent = 'Draw!';
      gameOverIcon.textContent  = '🤝';
      gameOverMsg.textContent   = 'by ' + result.reason;
    }
    gameOverModal.classList.add('active');
  }

  // ─── Status & UI Updates ────────────────────────────────────────────────────
  function updateStatus() {
    const color = gs.turn;
    turnDot.className = 'turn-dot ' + (color === 'w' ? 'white-dot' : 'black-dot');
    turnText.textContent = (color === 'w' ? 'White' : 'Black') + ' to move';

    if (gs.isCheckmate(color)) {
      statusMsg.textContent = '♟ Checkmate!';
    } else if (gs.isInCheck(color)) {
      statusMsg.textContent = '⚠ Check!';
    } else if (gs.isStalemate(color)) {
      statusMsg.textContent = '⚖ Stalemate';
    } else {
      statusMsg.textContent = '';
    }
  }

  function updateEval() {
    const score = evaluate(gs); // positive = white advantage
    const clamp = Math.max(-1500, Math.min(1500, score));
    // Convert to 0-100 percentage; 50 = equal
    const pct = 50 + (clamp / 1500) * 50;
    evalBarFill.style.width = pct + '%';
    const disp = (score / 100).toFixed(2);
    evalNumber.textContent = score > 0 ? '+' + disp : disp;
    evalNumber.style.color = score > 0 ? '#f0d9b5' : score < 0 ? '#b58863' : '#3ecf8e';
  }

  function updateCaptured() {
    capturedByBlackEl.innerHTML = '';  // pieces Black captured from White
    capturedByWhiteEl.innerHTML = '';  // pieces White captured from Black

    const sortOrder = { K:6, Q:5, R:4, B:3, N:2, P:1 };

    // Black captured white pieces → show above board
    const bCap = [...gs.captured.b].sort((a,b) => sortOrder[b[1]]-sortOrder[a[1]]);
    bCap.forEach(p => {
      const span = document.createElement('span');
      span.textContent = UNICODE_PIECES[p];
      capturedByBlackEl.appendChild(span);
    });

    // White captured black pieces → show below board
    const wCap = [...gs.captured.w].sort((a,b) => sortOrder[b[1]]-sortOrder[a[1]]);
    wCap.forEach(p => {
      const span = document.createElement('span');
      span.textContent = UNICODE_PIECES[p];
      capturedByWhiteEl.appendChild(span);
    });
  }

  // ─── Move Log ────────────────────────────────────────────────────────────────
  function logMove(san, move, color) {
    const list = gs.moveLog;
    list.push({ san, color });

    // Rebuild full list
    moveListEl.innerHTML = '';
    let html = '';
    for (let i = 0; i < list.length; i += 2) {
      const wMove = list[i];
      const bMove = list[i+1];
      html += `<div class="move-pair">
        <span class="move-num">${Math.floor(i/2)+1}.</span>
        <span class="move-cell">${wMove ? wMove.san : ''}</span>
        <span class="move-cell">${bMove ? bMove.san : ''}</span>
      </div>`;
    }
    if (html === '') {
      moveListEl.innerHTML = '<div class="move-empty">No moves yet</div>';
    } else {
      moveListEl.innerHTML = html;
      // Scroll to bottom
      moveListEl.scrollTop = moveListEl.scrollHeight;
    }
  }

  // ─── Rebuild Move List from gs.moveLog ───────────────────────────────────────
  function rebuildMoveList() {
    moveListEl.innerHTML = '';
    let html = '';
    for (let i = 0; i < gs.moveLog.length; i += 2) {
      const wMove = gs.moveLog[i];
      const bMove = gs.moveLog[i+1];
      html += `<div class="move-pair">
        <span class="move-num">${Math.floor(i/2)+1}.</span>
        <span class="move-cell">${wMove ? wMove.san : ''}</span>
        <span class="move-cell">${bMove ? bMove.san : ''}</span>
      </div>`;
    }
    moveListEl.innerHTML = html || '<div class="move-empty">No moves yet</div>';
  }

  // ─── New Game ────────────────────────────────────────────────────────────────
  function newGame() {
    // Cancel any pending AI vs AI loop
    if (avaTimeoutId !== null) {
      clearTimeout(avaTimeoutId);
      avaTimeoutId = null;
    }
    aiPlaying    = false;
    pendingPromo = null;
    selected     = null;
    legalCache   = [];
    lastMove     = null;
    gs           = new GameState();
    promotionModal.classList.remove('active');
    gameOverModal.classList.remove('active');
    thinkingOverlay.classList.remove('active');
    moveListEl.innerHTML = '<div class="move-empty">No moves yet</div>';
    statNodes.textContent  = '—';
    statPruned.textContent = '—';
    statTime.textContent   = '—';
    statEval.textContent   = '—';
    renderBoard();
    updateStatus();
    updateEval();
    updateCaptured();

    // Trigger AI if needed
    if (gameMode === 'ava' || gs.turn !== humanColor) {
      setTimeout(triggerAI, 600);
    }
  }

  // ─── Controls ────────────────────────────────────────────────────────────────
  document.getElementById('btnNewGame').addEventListener('click', newGame);
  document.getElementById('btnPlayAgain').addEventListener('click', () => {
    gameOverModal.classList.remove('active');
    newGame();
  });

  document.getElementById('btnFlipBoard').addEventListener('click', () => {
    boardFlipped = !boardFlipped;
    renderBoard();
  });

  document.getElementById('btnUndo').addEventListener('click', () => {
    if (gs.gameOver) {
      gs.gameOver = false;
      gs.result   = null;
      gameOverModal.classList.remove('active');
    }
    if (aiPlaying) return;
    if (gameMode === 'ava') return; // No undo in AI vs AI

    // Undo two moves (human + AI) — or one move if playing as black and AI hasn't moved
    let undoCount = 2;
    // If it's the very first move (only 1 move in history), undo just 1
    if (gs.history.length === 1) undoCount = 1;

    for (let i = 0; i < undoCount; i++) {
      const m = gs.undoMove();
      if (!m) break;
      if (gs.moveLog.length > 0) gs.moveLog.pop();
    }
    lastMove = null;
    selected = null;
    legalCache = [];
    renderBoard();
    updateStatus();
    updateEval();
    updateCaptured();
    rebuildMoveList();
  });

  // Difficulty
  document.querySelectorAll('.diff-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      aiDepth = parseInt(btn.dataset.depth);
      statDepth.textContent = aiDepth;
    });
  });

  // Color choice (only relevant in Human vs AI mode)
  document.getElementById('playWhite').addEventListener('click', () => {
    humanColor = 'w';
    gameMode   = 'hva';
    document.getElementById('playWhite').classList.add('active');
    document.getElementById('playBlack').classList.remove('active');
    newGame();
  });

  document.getElementById('playBlack').addEventListener('click', () => {
    humanColor = 'b';
    gameMode   = 'hva';
    document.getElementById('playBlack').classList.add('active');
    document.getElementById('playWhite').classList.remove('active');
    newGame();
  });

  // Game mode toggle
  document.getElementById('modeHvA').addEventListener('click', () => {
    gameMode = 'hva';
    humanColor = 'w';
    document.getElementById('modeHvA').classList.add('active');
    document.getElementById('modeAvA').classList.remove('active');
    document.getElementById('colorChoice').style.display = '';
    document.getElementById('playWhite').classList.add('active');
    document.getElementById('playBlack').classList.remove('active');
    newGame();
  });

  document.getElementById('modeAvA').addEventListener('click', () => {
    gameMode = 'ava';
    humanColor = null;
    document.getElementById('modeAvA').classList.add('active');
    document.getElementById('modeHvA').classList.remove('active');
    document.getElementById('colorChoice').style.display = 'none';
    newGame();
  });

  // ─── Init ────────────────────────────────────────────────────────────────────
  function init() {
    initParticles();
    renderBoard();
    updateStatus();
    updateEval();
    updateCaptured();

    // In Human vs AI: if human plays black, AI (white) goes first
    if (gameMode === 'hva' && gs.turn !== humanColor) {
      setTimeout(triggerAI, 800);
    }
    // In AI vs AI mode: start the loop
    if (gameMode === 'ava') {
      setTimeout(triggerAI, 800);
    }
  }

  init();

})();
