# ♟ AI Chess — Minimax + Alpha-Beta Pruning

> A fully functional, browser-based chess game powered by a hand-crafted AI engine using the **Minimax algorithm with Alpha-Beta Pruning**, Piece-Square Tables, Quiescence Search, and Move Ordering.

![AI Chess Banner](https://img.shields.io/badge/AI-Chess-blueviolet?style=for-the-badge&logo=chess&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-yellow?style=for-the-badge&logo=javascript)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![No Dependencies](https://img.shields.io/badge/Dependencies-None-brightgreen?style=for-the-badge)

---

## 📋 Table of Contents

- [Overview](#-overview)
- [Features](#-features)
- [Project Structure](#-project-structure)
- [Algorithm Details](#-algorithm-details)
- [Difficulty Levels](#-difficulty-levels)
- [Game Modes](#-game-modes)
- [How to Run](#-how-to-run)
- [AI Statistics Panel](#-ai-statistics-panel)
- [Chess Rules Implemented](#-chess-rules-implemented)
- [Technical Architecture](#-technical-architecture)
- [Performance](#-performance)
- [Future Improvements](#-future-improvements)

---

## 🎯 Overview

This project is a **Semester 6 AI course project** demonstrating the practical application of classic adversarial search algorithms in game playing. The chess AI is built entirely from scratch in vanilla JavaScript — no external libraries, no chess engines — just pure algorithmic logic.

The project covers:
- **Adversarial Search** (Minimax / Negamax)
- **Pruning Techniques** (Alpha-Beta Pruning)
- **Heuristic Evaluation** (Piece-Square Tables)
- **Tactical Awareness** (Quiescence Search)
- **Search Efficiency** (Move Ordering)

---

## ✨ Features

### 🤖 AI Engine
- **Negamax with Alpha-Beta Pruning** — mathematically equivalent to Minimax with half the code complexity
- **Quiescence Search** — extends search at leaf nodes to resolve tactical captures, preventing the "horizon effect"
- **Move Ordering** — evaluates captures (MVV-LVA), promotions, castling first to maximize pruning efficiency
- **Piece-Square Tables (PSTs)** — positional awareness for all 6 piece types
- **Configurable search depth** — 1 to 6 plies (moves)

### 🎮 Gameplay
- **Human vs AI** — play as White or Black
- **AI vs AI** — watch two AIs battle each other
- **Undo move** — step back through move history
- **Board flip** — view from either player's perspective
- **Pawn promotion modal** — choose Queen, Rook, Bishop, or Knight

### ♟ Chess Rules
- Full legal move generation for all pieces
- **Castling** (kingside & queenside, with all legality checks)
- **En passant** capture
- **Pawn promotion**
- **Check**, **Checkmate**, **Stalemate** detection
- **Insufficient material** draw detection
- **50-move rule** enforcement

### 📊 Real-Time Analytics
- Nodes searched per move
- Branches pruned by Alpha-Beta
- Time taken (ms)
- Best evaluation score (in centipawns)
- Live evaluation bar (visual advantage indicator)
- Complete move history in algebraic notation

### 🎨 UI / UX
- Dark glassmorphism design with animated background particles
- Drag-and-drop & click-to-select piece movement
- Last move highlighting
- Legal move hints (dots on valid squares)
- Check highlighting (red king square)
- Smooth animations and transitions

---

## 📁 Project Structure

```
AI/
├── index.html      # Main HTML — layout, modals, panels
├── style.css       # Complete styling — dark theme, animations, glassmorphism
├── chess.js        # Core chess engine — GameState, rules, move generation
├── ai.js           # AI engine — Minimax, Alpha-Beta, evaluation, quiescence
└── ui.js           # UI controller — board rendering, drag/drop, event handling
```

### Module Responsibilities

| File | Exports | Responsibility |
|---|---|---|
| `chess.js` | `window.ChessEngine` | Game state, legal move generation, chess rules |
| `ai.js` | `window.ChessAI` | Minimax search, evaluation, move ordering |
| `ui.js` | *(none)* | DOM rendering, user interaction, game loop |

---

## 🧠 Algorithm Details

### Minimax

Minimax is a recursive decision-making algorithm used in two-player zero-sum games. It assumes:
- The **maximizing player** always picks the move with the highest score
- The **minimizing player** always picks the move with the lowest score

The algorithm builds a **game tree** to a given depth and evaluates leaf nodes with a static evaluation function.

```
minimax(node, depth, isMaximizing):
    if depth == 0 or game over:
        return evaluate(node)
    if isMaximizing:
        best = -∞
        for each child:
            best = max(best, minimax(child, depth-1, false))
        return best
    else:
        best = +∞
        for each child:
            best = min(best, minimax(child, depth-1, true))
        return best
```

**Time Complexity:** O(b^d) where b = branching factor (~30 in chess), d = depth

---

### Alpha-Beta Pruning

Alpha-Beta Pruning eliminates branches that **cannot possibly influence the final decision**.

- **Alpha (α):** The best score the maximizer can guarantee so far
- **Beta (β):** The best score the minimizer can guarantee so far

If at any point `α ≥ β`, the current branch is **pruned**.

**Best case:** O(b^(d/2)) — effectively doubles the search depth for the same computation!

---

### Negamax Formulation

This project uses the **Negamax** variant. It relies on:

> **max(a, b) = −min(−a, −b)**

Every node **maximizes** from the current player's perspective, and the score is **negated** when returned to the parent. This halves the code complexity while being mathematically identical to standard Minimax.

---

### Move Ordering

Alpha-Beta Pruning is most effective when the **best moves are searched first**:

| Priority | Type | Bonus Formula |
|---|---|---|
| 1st | Captures (MVV-LVA) | `10 × victim_value − attacker_value` |
| 2nd | Pawn Promotion | `2 × promoted_piece_value` |
| 3rd | En Passant | `+100` |
| 4th | Castling | `+50` |
| Last | Quiet moves | `0` |

---

### Quiescence Search

At depth 0, calling `evaluate()` can give misleading scores — the AI might stop just before a piece is captured (the **Horizon Effect**).

Quiescence Search **extends the search** at leaf nodes to resolve all tactical captures before evaluating the position.

---

### Evaluation Function

The static evaluation assigns a score in **centipawns**:

```
score = Σ (piece_material_value + piece_square_table_bonus)
```

**Piece Material Values:**

| Piece | Value |
|---|---|
| Pawn | 100 |
| Knight | 320 |
| Bishop | 330 |
| Rook | 500 |
| Queen | 900 |
| King | 20,000 |

Every piece also has an 8×8 **Piece-Square Table** providing positional bonuses (e.g., knights rewarded for center, kings penalized in open positions).

---

## 🎚 Difficulty Levels

| Level | Search Depth | Approx. Nodes | Behavior |
|---|---|---|---|
| Novice | 1 | ~30 | Plays random-ish moves |
| Easy | 2 | ~900 | Avoids obvious blunders |
| **Medium** | **3** | **~27,000** | **Default — decent play** |
| Hard | 4 | ~810,000 | Strong tactical play |
| Expert | 5 | ~24M | Near-master level |
| Master | 6 | ~700M+ | Very strong |

> Node counts are theoretical worst-case. Alpha-Beta + move ordering reduce them by 50–80% in practice.

---

## 🎮 Game Modes

### Human vs AI (Default)
- Play as White or Black
- AI responds automatically after each of your moves
- Move hints show valid squares for selected pieces

### AI vs AI
- Both sides controlled by the same AI algorithm
- Useful for observing algorithm behavior and testing evaluation biases

---

## 🚀 How to Run

No build tools, no npm install, no dependencies.

1. Clone or download this repository
2. Open `index.html` in any modern browser

```bash
# Option 1: Just open the file
start index.html   # Windows
open index.html    # macOS

# Option 2: Serve locally (recommended)
npx serve .
# or
python -m http.server 8000
```

**Browser compatibility:** Chrome 90+, Firefox 88+, Edge 90+, Safari 14+

---

## 📊 AI Statistics Panel

After each AI move, the statistics panel updates with:

| Stat | Description |
|---|---|
| **Nodes Searched** | Total game-tree nodes evaluated |
| **Pruned Branches** | Branches skipped by Alpha-Beta |
| **Time (ms)** | Wall-clock time for the AI's decision |
| **Best Eval** | Score of chosen move (centipawns) |
| **Depth** | Current search depth (ply) |

---

## ♟ Chess Rules Implemented

| Rule | Status |
|---|---|
| Standard piece movement | ✅ |
| Pawn double push (initial) | ✅ |
| En Passant | ✅ |
| Castling (kingside & queenside) | ✅ |
| Pawn Promotion (all 4 pieces) | ✅ |
| Check detection | ✅ |
| Checkmate detection | ✅ |
| Stalemate detection | ✅ |
| Insufficient material draw | ✅ |
| 50-move rule | ✅ |
| Illegal moves filtered (king safety) | ✅ |

---

## 🏗 Technical Architecture

```
┌─────────────────────────────────────────────────────────┐
│                      index.html                         │
│              (DOM Structure + Layout)                   │
└─────────────────────┬───────────────────────────────────┘
                      │
        ┌─────────────┼─────────────┐
        ▼             ▼             ▼
  ┌──────────┐  ┌──────────┐  ┌──────────┐
  │ chess.js │  │  ai.js   │  │  ui.js   │
  │          │  │          │  │          │
  │GameState │  │ negamax  │  │ render   │
  │legalMoves│  │ evaluate │  │ events   │
  │applyMove │  │ orderMvs │  │ gameLoop │
  │isCheck   │  │quiescence│  │ modals   │
  └──────────┘  └──────────┘  └──────────┘
  window.ChessEngine    window.ChessAI
```

---

## ⚡ Performance

| Depth | Without Pruning | With Alpha-Beta | Speedup |
|---|---|---|---|
| 3 | ~27,000 nodes | ~800 nodes | ~34× |
| 4 | ~810,000 nodes | ~8,000 nodes | ~100× |
| 5 | ~24M nodes | ~60,000 nodes | ~400× |

---

## 🔮 Future Improvements

- [ ] **Transposition Table** — cache previously evaluated positions (Zobrist hashing)
- [ ] **Iterative Deepening** — search deeper incrementally to use time budgets
- [ ] **Late Move Reduction (LMR)** — reduce depth for late-ordered quiet moves
- [ ] **Opening Book** — pre-computed database for the first ~10 moves
- [ ] **Endgame Tablebases** — perfect play for K+Q vs K, etc.
- [ ] **Web Worker** — move AI to a background thread for smooth UI at depth 6
- [ ] **Time-based search** — think for a fixed time budget instead of fixed depth

---

## 👨‍💻 Author

**Name:** — Krish Patel
**Date:** — 5-Aug-26

Built as part of the **Artificial Intelligence** coursework to demonstrate adversarial search in game playing.

---

*"Chess is the Drosophila of artificial intelligence." — Alexander Kronrod*
