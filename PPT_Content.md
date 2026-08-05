# ♟ AI Chess — PPT Content Guide (6 Slides)
## Minimax Algorithm with Alpha-Beta Pruning

---

## SLIDE 1 — Title Slide

**Title:** AI Chess: Adversarial Search in Game Playing

**Subtitle:** Minimax Algorithm with Alpha-Beta Pruning

**Content:**
- Course: Artificial Intelligence (Semester 6)
- Implementation: Browser-based Chess Engine (Vanilla JS)
- Topics: Minimax · Alpha-Beta Pruning · Quiescence Search · Piece-Square Tables

**Visuals:**
- Screenshot of the running chess project
- Student name(s) + date

---

## SLIDE 2 — Problem Statement & Game Tree

**Title:** Why Chess? The Game Tree Problem

**Content:**

**Why Chess is Hard:**
- ~10^120 possible game states (Shannon Number)
- Average 30 legal moves per position
- At depth 6: 30^6 = 729,000,000 positions to check!

**Representing Chess as a Game Tree:**
```
              [Current Position]
             /        |        \
         [Move A]  [Move B]  [Move C]
         /    \       ...
       [A1]  [A2]
```
- Root = current board; Branches = legal moves; Leaves = evaluated positions
- Goal: Find the branch (move) that leads to the best outcome

**Key Insight:**
> "We cannot search everything — we must be SMART about which branches we explore."

---

## SLIDE 3 — Minimax Algorithm

**Title:** Minimax — The Core Algorithm

**Content:**

**Core Idea:**
- MAX player (AI) picks the move with the highest score
- MIN player (opponent) picks the move with the lowest score
- Scores back-propagate from leaf nodes to the root

**Pseudocode:**
```
minimax(position, depth, isMaximizing):
    if depth == 0 or game_over:
        return evaluate(position)
    if isMaximizing:
        return max over all moves: minimax(child, depth-1, FALSE)
    else:
        return min over all moves: minimax(child, depth-1, TRUE)
```

**Example (Depth 2):**
```
        MAX node (AI's turn)
       /              \
  MIN(A)             MIN(B)
  /    \             /    \
[3]    [5]         [2]    [9]
 |                  |
min=3              min=2
         \        /
          max = 3  <- AI picks Move A
```

Properties: Guarantees optimal play · Time: O(b^d) · Space: O(b×d)

---

## SLIDE 4 — Alpha-Beta Pruning

**Title:** Alpha-Beta Pruning — Cutting the Fat

**Content:**

**The Problem:** Pure Minimax at depth 5 = 24 million nodes (~30 seconds)

**The Solution — Alpha-Beta Pruning:**
- Alpha: Best score MAX can guarantee → starts at −∞
- Beta:  Best score MIN can guarantee → starts at +∞
- Prune when: alpha >= beta (remaining branches cannot affect the result)

**Visual Example:**
```
        MAX (a=-inf, b=+inf)
       /              \
  MIN(A)             MIN(B)
  /    \             /      \
[3]   [5]          [2]   [PRUNED]
         |
  MAX sees alpha=3 → MIN(B) already found 2 < 3 → skip!
```
Same answer. Fewer nodes.

**Performance Gain:**

| Depth | Pure Minimax  | With Alpha-Beta | Speedup  |
|-------|---------------|-----------------|----------|
| 3     | ~27,000       | ~800            | 34x      |
| 4     | ~810,000      | ~8,000          | 100x     |
| 5     | ~24,000,000   | ~60,000         | 400x     |

Best-case complexity: O(b^(d/2)) — effectively doubles search depth!

**Our code (Negamax variant):**
```javascript
// Negamax: max(a,b) = -min(-a,-b)
// Every node maximizes; negate score when passing to parent
const score = -negamax(child, depth-1, -beta, -alpha, stats);
if (alpha >= beta) { stats.pruned++; break; } // Beta cutoff
```

---

## SLIDE 5 — Evaluation & Optimizations

**Title:** Making the AI Smart — Evaluation & Search Enhancements

**Content:**

### Static Evaluation Function
```
score = sum of (material_value + positional_bonus) for every piece
```
Positive = White advantage · Negative = Black advantage · Unit: centipawns

| Piece  | Value  | Piece-Square Table Bonus     |
|--------|--------|------------------------------|
| Pawn   | 100    | Advance toward promotion     |
| Knight | 320    | Centralize (+20 center, -50 edge) |
| Bishop | 330    | Control long diagonals       |
| Rook   | 500    | Open files & 7th rank        |
| Queen  | 900    | Flexible positioning         |
| King   | 20,000 | Stay safe in middlegame      |

### Move Ordering (improves pruning efficiency)
Search the best moves first so Alpha-Beta prunes more branches:
1. Captures — MVV-LVA: 10 x victim_value - attacker_value
2. Promotions — 2 x promoted_piece_value
3. En Passant / Castling — small bonus
4. Quiet moves — last (score = 0)

### Quiescence Search (fixes Horizon Effect)
At depth 0, the AI could stop just before a piece is captured — giving a misleading score.
Solution: At leaf nodes, keep searching capture moves only until the position is "quiet".

---

## SLIDE 6 — Project Demo & Results

**Title:** Project Architecture, Demo & Takeaways

**Content:**

### Architecture (Zero Dependencies)
```
index.html  ->  chess.js          ai.js           ui.js
               ---------         ----------       ----------
               GameState         negamax()        renderBoard()
               legalMoves()      evaluate()       onSquareClick()
               applyMove()       orderMoves()     triggerAI()
               isCheckmate()     quiescence()     modals & log
```
Pure HTML + CSS + JavaScript · Open index.html to play · No install required

### Features
- 6 difficulty levels (Depth 1-6) · Human vs AI and AI vs AI modes
- Real-time stats: nodes searched, branches pruned, time (ms), eval score
- Live evaluation bar · Move history (algebraic notation) · Promotion modal

### Measured Performance (Depth 3)
- Nodes searched per move: ~500–2,000
- Pruning efficiency: >70% of branches cut
- Time per move: 10–50 ms

### Key Takeaways
1. Minimax models optimal adversarial play with a simple recursive idea
2. Alpha-Beta gives the exact same answer as Minimax — just 99%+ fewer nodes
3. Move Ordering is a free boost — same algorithm, better input order
4. Quiescence Search is essential — naive leaf evaluation produces a blundering AI
5. Evaluation function quality is the ceiling on how smart the AI can be

> "Chess is the Drosophila of Artificial Intelligence." — Alexander Kronrod

---

# Presentation Tips

## Slide Timing (15–20 min talk)
| Slide | Topic                     | Time     |
|-------|---------------------------|----------|
| 1     | Title                     | 1 min    |
| 2     | Problem & Game Tree       | 2-3 min  |
| 3     | Minimax Algorithm         | 3-4 min  |
| 4     | Alpha-Beta Pruning        | 4-5 min  |
| 5     | Evaluation & Optimizations| 3 min    |
| 6     | Demo & Takeaways          | 3-4 min  |

## Design Theme
- Dark background (matches the app's dark theme)
- Accent color: Blue-violet #7c5cbf or gold #f5c542
- Font: Outfit or Inter (same as the app)
- Code blocks: Dark card with monospace font (Fira Code)

## Live Demo Flow
1. Open index.html → show board and UI
2. Make a move → AI responds → point to stats panel (nodes, pruned, time)
3. Watch the evaluation bar shift
4. Switch to AI vs AI mode → observe both sides playing
5. Change difficulty to Hard (Depth 4) → show more nodes searched
