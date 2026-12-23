# Tamerlane Chess (*Shatranj al-Kabīr* / Temur shatranji) — Official Rules & Configuration

## 1. Historical Overview
Tamerlane Chess (*Shatranj al-Kabīr* — "Great Chess") is a 14th-century large chess variant developed in Central Asia under the Timurid Empire and famously associated with Amir Temur (Tamerlane). Historical accounts by Ibn Arabshāh and Sharaf ad-Dīn Ali Yazdī describe Temur playing this expanded form of Shatranj, and detailed rule manuscripts were preserved and analyzed by chess historian H. J. R. Murray in *A History of Chess* (1913).

---

## 2. Board Geometry
- **Main Board:** 11 files (`a` through `k`, left to right) by 10 ranks (`1` through `10`, bottom to top) = **110 squares**.
- **Citadels (*Husun*):** Two extra protruding sanctuary squares (total **112 squares**):
  - **White's Citadel (`l2`):** Attached to the right of `k2` (Rank 2, file index `11`, rank index `1`).
  - **Black's Citadel (`z9` / `09`):** Attached to the left of `a9` (Rank 9, file index `-1`, rank index `8`).
- White plays upward (Rank `1` → Rank `10`); Black plays downward (Rank `10` → Rank `1`).

---

## 3. Pieces & Starting Setup (28 Pieces per Side)

### 3.1 Major, Minor, and Royal Pieces (17 per side)
| Piece Key | Uzbek Name | Historical Name | Movement Rule |
| :--- | :--- | :--- | :--- |
| `K` | Shoh | *Shāh* (King) | Moves **1 square** in any direction (orthogonal or diagonal). |
| `PR` | Shahzoda | *Shāhzāda* (Prince) | Appears via promotion of the King's Pawn (`f`-file). Moves like a King (**1 square** any direction). |
| `AK` | Sunʼiy Shoh | *Shāh Masnūʿī* (Adventitious King) | Appears via 3rd-stage promotion of the Pawn of Pawns. Moves like a King (**1 square** any direction) and is the **only** piece allowed to enter its own citadel. |
| `G` | Farzin | *Ferz* (General) | Moves **1 square diagonally**. |
| `V` | Vazir | *Wazīr* (Vizier) | Moves **1 square orthogonally**. |
| `R` | Rux | *Rukh* (Rook) | Slides any number of unobstructed squares **orthogonally**. |
| `N` | Ot | *Faras* (Knight) | Standard `(2, 1)` **leaper**; jumps over intervening pieces. |
| `C` | Tuya | *Jamal* (Camel) | Extended `(3, 1)` **leaper**; jumps over intervening pieces. |
| `E` | Fil | *Pīl / Al-Fīl* (Elephant) | `(2, 2)` **diagonal leaper**; jumps over the intervening diagonal square. |
| `D` | Dabboba | *Dabbāba* (War Engine) | `(2, 0)` **orthogonal leaper**; jumps over the intervening orthogonal square. |
| `T` | Qorovul | *Talīʿa* (Picket / Scout) | Slides diagonally like a bishop, but **must move at least 2 squares** (cannot stop on the 1st diagonal square, though that square must be empty to pass through). |
| `Z` | Jirafa | *Zurāfa* (Giraffe) | Moves **1 step diagonally**, then **3 or more squares orthogonally outward** (away from the starting square along either orthogonal axis matching that diagonal quadrant). **Cannot jump**: the 1st diagonal square and all passed orthogonal squares (including the 2 passed-through orthogonal squares) must be empty. |

### 3.2 Starting Positions (Default: Masculine Array)
**White:**
- **Rank 1:** `a1` Elephant, `c1` Camel, `e1` Dabbaba, `g1` Dabbaba, `i1` Camel, `k1` Elephant (`b1, d1, f1, h1, j1` empty).
- **Rank 2:** `a2` Rook, `b2` Knight, `c2` Picket, `d2` Giraffe, `e2` General (Ferz), `f2` King, `g2` Vizier, `h2` Giraffe, `i2` Picket, `j2` Knight, `k2` Rook.
- **Rank 3 (11 distinct Pawns):**
  - `a3`: Pawn of Pawns (`PP`)
  - `b3`: Pawn of Dabbabas (`PD`)
  - `c3`: Pawn of Camels (`PC`)
  - `d3`: Pawn of Elephants (`PE`)
  - `e3`: Pawn of Generals (`PG`)
  - `f3`: Pawn of Kings (`PK`)
  - `g3`: Pawn of Viziers (`PV`)
  - `h3`: Pawn of Giraffes (`PZ`)
  - `i3`: Pawn of Pickets (`PT`)
  - `j3`: Pawn of Knights (`PN`)
  - `k3`: Pawn of Rooks (`PRK`)

**Black (180° rotationally symmetric):**
- **Rank 10:** `a10` Elephant, `c10` Camel, `e10` Dabbaba, `g10` Dabbaba, `i10` Camel, `k10` Elephant.
- **Rank 9:** `a9` Rook, `b9` Knight, `c9` Picket, `d9` Giraffe, `e9` Vizier, `f9` King, `g9` General (Ferz), `h9` Giraffe, `i9` Picket, `j9` Knight, `k9` Rook.
- **Rank 8 (11 distinct Pawns, reversed `k8` → `a8`):**
  - `k8`: Pawn of Pawns (`PP`)
  - `j8`: Pawn of Dabbabas (`PD`)
  - `i8`: Pawn of Camels (`PC`)
  - `h8`: Pawn of Elephants (`PE`)
  - `g8`: Pawn of Generals (`PG`)
  - `f8`: Pawn of Kings (`PK`)
  - `e8`: Pawn of Viziers (`PV`)
  - `d8`: Pawn of Giraffes (`PZ`)
  - `c8`: Pawn of Pickets (`PT`)
  - `b8`: Pawn of Knights (`PN`)
  - `a8`: Pawn of Rooks (`PRK`)

---

## 4. Pawns & Promotion Rules
1. **Standard Pawn Movement:** Every pawn moves **1 square straight forward** (no initial 2-square push, no *en passant*) and captures **1 square diagonally forward**.
2. **Typed Promotion:** When a typed pawn reaches the farthest rank (Rank `10` for White, Rank `1` for Black), it automatically promotes to the specific piece it represents:
   - `PD` → Dabbaba, `PC` → Camel, `PE` → Elephant, `PG` → General, `PV` → Vizier, `PZ` → Giraffe, `PT` → Picket, `PN` → Knight, `PRK` → Rook.
   - `PK` (Pawn of Kings) → **Prince (`PR`)**.
3. **Pawn of Pawns (`PP`) Multi-Stage Promotion:**
   - **Stage 1 (first arrival at far rank):** Cannot be captured while resting on the far rank and cannot make normal pawn moves. On a subsequent turn, when a legal destination square exists that either **(a)** forks two enemy pieces (excluding Kings unless in normal attack), or **(b)** attacks an enemy piece that cannot escape capture, it jumps to that square (removing any non-royal piece currently occupying that square, or enemy royal if applicable under multi-royal rules—friendly royals cannot be displaced).
   - **Stage 2 (second arrival at far rank):** Immediately moves/teleports to the player's own King's Pawn starting square (`f3` for White, `f8` for Black), removing any non-royal piece occupying it (if occupied by a friendly/enemy royal, waits or uses fallback per `RuleSet`).
   - **Stage 3 (third arrival at far rank):** Promotes to **Adventitious King (`AK`)**.

---

## 5. Special Rules & Ambiguities (`RuleSet` Configuration)
Historical manuscripts leave several edge cases ambiguous or with multiple documented variants. Every such rule is represented explicitly in the engine's `RuleSet` configuration object:

| Config Key | Options | Default | Description |
| :--- | :--- | :--- | :--- |
| `startingArray` | `'masculine' \| 'feminine'` | `'masculine'` | `'masculine'` is the array in 3.2. `'feminine'` puts General, King and Vizier on `e1 f1 g1`, the Dabbabas on `e2 g2` and the King's Pawn on `f2`, leaving `f3` empty (Black is rotated by 180°). |
| `stalemateOutcome` | `'loss' \| 'draw'` | `'loss'` | Historical Tamerlane Chess rule: a stalemated player **loses** (`'loss'`). Configurable to `'draw'`. |
| `citadelRule` | `'draw_with_adventitious_block' \| 'draw_only' \| 'disabled'` | `'draw_with_adventitious_block'` | Moving the highest remaining royal piece into the **opponent's** citadel immediately claims a **draw**. Only an **Adventitious King** (`AK`) may enter its **own** citadel (blocking the opponent from entering to draw). Once per game, a King that could enter the opponent's citadel may instead send a friendly Prince or Adventitious King in and take its square (`citadel_exchange`); the game then continues. |
| `kingSwapRule` | `'once_when_checked' \| 'once_anytime' \| 'disabled'` | `'once_when_checked'` | Once per game, if a player's sole remaining royal King is in check, or the player has no other legal move, the King may **swap squares** with any friendly non-royal piece (provided the resulting position does not leave the King in check). |
| `royalCheckmateRule` | `'last_royal_only' \| 'main_king_always'` | `'last_royal_only'` | With multiple royals (King + Prince / Adventitious King), `'last_royal_only'` allows non-last royals to be captured and enforces check/checkmate only when 1 royal remains; `'main_king_always'` always treats the primary King as checkmateable. |
| `pawnOfPawnsVariant` | `'historical_3_stage' \| 'direct_adventitious' \| 'promotes_to_vizier'` | `'historical_3_stage'` | Implements the full 3-stage historical rule by default, or simplified alternatives if desired. |
| `bareKingRule` | `'continue' \| 'loss_for_bare_king'` | `'continue'` | Historical Tamerlane Chess generally does not grant an automatic win for baring the opponent's King (`'continue'`), unlike classical Shatranj (`'loss_for_bare_king'`). |
| `repetitionRule` | `'threefold_draw' \| 'disabled'` | `'threefold_draw'` | Threefold repetition triggers a draw. **Modern addition:** the historical game has no such rule. |
| `fiftyMoveRule` | `50 \| 70 \| 0` | `50` | Half-move clock draw limit without pawn moves or captures (`0` = disabled). **Modern addition:** the historical game has no such rule. |

---

## 6. Check Against the Sources (2026-12-23)
Piece moves, the masculine array, pawn promotion, the citadels and the stalemate rule agree with sources 1 and 3 below; source 2 and the books themselves could not be opened. Where the game differs from the sources or they leave room:
- Repetition and 50-move draws are added so that games always end.
- Sources 1 and 3 say the resting Pawn of Pawns *must* jump as soon as a fork or trap square exists. Here the player chooses when, because such a square often exists immediately.
- Entering the citadel ends the game at once, although the player only *may* claim the draw.

## 7. Sources
1. **Wikipedia — Tamerlane Chess:** [https://en.wikipedia.org/wiki/Tamerlane_chess](https://en.wikipedia.org/wiki/Tamerlane_chess)
2. **The Chess Variant Pages (Hans Bodlaender / Jean-Louis Cazaux) — Tamerlane Chess:** [https://www.chessvariants.com/historic.dir/tamerlane.html](https://www.chessvariants.com/historic.dir/tamerlane.html)
3. **Wikibooks — Chess Variants / Tamerlane Chess:** [https://en.wikibooks.org/wiki/Chess/Variants/Tamerlane_Chess](https://en.wikibooks.org/wiki/Chess/Variants/Tamerlane_Chess)
4. **H. J. R. Murray — *A History of Chess* (Oxford University Press, 1913):** Chapter on *Great Chess (Shatranj al-Kabīr)*.
5. **Timurid Chess / Historical Manuscripts (Ibn Arabshāh, *ʿAjāʾib al-maqdūr*; Ali Shatranjī manuscripts).**
