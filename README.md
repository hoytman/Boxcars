# Boxcars

A card game played on a shared board. Build and improve groups of sequential
cards, claim ownership of the valuable ones, and finish with the highest score.
Runs entirely in the browser — no build step, no dependencies — and you can play
against another person (hotseat) or against the computer.

- **Vs Comp** — a casual opponent that makes human-like mistakes.
- **Vs Comp+** — a ruthless opponent that squeezes out every point.

---

## Running the game

It's a static site (`index.html` + `style.css` + `script.js`). Any of these work:

**Open the file directly**

```
Open index.html in your browser.
```

**Serve it locally** (recommended — some browsers restrict `file://`)

```bash
npm start          # serves the folder at http://localhost:8080
# or, with Python:
python3 -m http.server 8080
```

**Docker**

```bash
docker build -t boxcars .
docker run -p 8080:80 boxcars   # http://localhost:8080
```

---

## Controls

- The **top row** shows the current player's hand, their face-down draw deck, and
  a score box. In Vs Comp modes the computer's hand is shown face-down.
- **Drag** a card from your hand onto the board to play it.
- **Drag** a card or a whole group around the board to move or merge it.
- Drop a hand card **onto a matching card** to replace it (see *Replacements*).
- Click **End turn** when you're done; you then draw back up to five cards.

The header buttons — **How to Play**, **1 / 2 / 3 Player**, **Vs Comp**,
**Vs Comp+**, and **High Scores** — are also available on the Game Over screen.

---

## How to Play

### Objective

Build and improve groups of sequential cards on a shared play area while claiming
ownership of valuable cards. At the end of the game, the player with the highest
score wins.

### Components

- One standard 54-card deck (including two Jokers).
- Two players (3-player and solo variants are also supported).

### Setup

- Shuffle the deck thoroughly.
- Deal half of the deck face down to each player to form their draw deck.
- Each player draws five cards.
- Players may only have a maximum of five cards in hand at any time.
- Players take turns performing actions, gaining points.

### The Play Area

- Players place cards into a shared play area (the **board**), one at a time.
- A card can be placed as a **single** (no left or right neighbor) or to the left
  or right of another card, forming or building upon a **group**.
- Singles are ownerless. When a single becomes part of a group, the current
  player takes ownership of that single (not the whole group).
- Groups can contain cards owned by multiple players.

### Groups

- Groups contain between 2 and 13 cards and must be built in ascending sequential
  rank order from left to right:

  ```
  → A → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → J → Q → K →
  ```

- "Rank" refers to a card's number or letter, and ignores suit.
- Ace may appear either before a Two or after a King.
- Either player may move groups and singles (for neatness or to merge them).
- Groups and singles can be merged into a larger group only if the result is 13
  cards or fewer and stays in ascending sequence.
- Groups move as a unit and cannot be broken up. Once a group reaches 13 cards no
  more can be added — but its cards can be **replaced**.

### Score

A card in a group earns points based on its neighbors:

- **+5** next to a card of the **same suit**.
- **+2** next to a card of the **same color** (different suit).
- **+1** next to a card of a **different color**.

> **Example:** 5♠ – 6♠ – 7♣ – 8♥
> - 5♠ is worth **5**.
> - 6♠ is worth **7** (2 + 5).
> - 7♣ is worth **3** (1 + 2).
> - 8♥ is worth **1**.

- A card can be worth at most **10** points on the board (both neighbors same suit).
- In a full 13-card group the two edge cards are neighbors for scoring (they
  "wrap around").
- At the end of the game, players lose **5 points** for each card left in their
  hand or deck.

### Jokers

- Jokers are wild, with no suit, and can represent any rank in a group.
- A Joker can also be played as a single with no rank.
- Jokers never give or receive points and are always worth **0** on the board.
- A Joker on the board gives **40 bonus points** to its owner.
- A Joker in a group takes the rank needed to continue the sequence (but no suit).
  In `J – 5♠ – 6♠` the Joker is a 4; in `J – J – 8♠` the Jokers are 6 and 7.
- Because Jokers add no points, they can be replaced by any card of the matching
  rank.

### Replacements

You may replace any card on the board with a card from your hand if:

- it has the **same rank**, and
- it **improves** the point value of the replaced card.

> **Example:** 5♠ – 6♠ – 7♣ – 8♥ – 9♠
> - 7♣ → 7♠ or 7♥ raises its value from 3 to 6.
> - 8♥ → 8♣ or 8♠ raises its value from 2 to 7.
> - 9♠ → 9♥ raises its value from 1 to 5.
> - 5♠ and 6♠ cannot be improved, so they can't be replaced.

- A replaced card goes to the current player's hand.
- The card put into play is owned by the current player.

### Ownership

- Singles played outside a group are unowned.
- Whenever an ownerless single becomes part of a group, the current player
  becomes its owner.
- A card played as a replacement is owned by the current player.
- Groups that are moved or merged keep their existing ownership.

### Turns

On your turn you may perform any number of the following, in any order:

- Play a card from your hand to the board.
- Move or merge a single or a group.
- Replace a card in a group.

End your turn at any time, then draw until you have five cards (or the deck is
empty).

### Final Scoring

The game ends when a player starts a turn with no cards in hand. Each player's
final score is:

- the point values of their cards on the board, **plus**
- 40 points for each Joker on the board they own, **minus**
- 5 points for every card remaining in their hand or deck.

The highest final score wins.

---

## The computer opponents

- **Vs Comp+ (strong)** always takes the best available move: it builds and
  merges groups, prefers suit matches over color matches over rank-only plays,
  denies the opponent's Joker bonuses, holds its own Jokers until the deck is
  nearly gone, and empties its hand each turn.
- **Vs Comp (weak)** follows the same strategy but blunders like a human: it
  plays Jokers early, sometimes takes a lower-value match when a better one is
  available, and often ends its turn with cards still in hand.

Every computer move is validated by the same rules the drag-and-drop uses, so the
computer can never make an illegal move.

---

## Development & tests

The game logic lives in `script.js` as plain browser globals. The test suite uses
Node's built-in test runner (Node 18+, no dependencies) and loads `script.js`
under a small DOM stub to exercise the model directly.

```bash
npm test        # or: node --test
```

The battery (`test/`) covers the card model and deck, scoring, the placement and
replacement rules, and the computer AI — including a fuzz check that the computer
never makes an illegal move and always finishes its turn, plus checks that the two
skill levels actually differ.

### Project structure

```
index.html          Page markup (board, hand row, popups, rules text)
style.css           All styling
script.js           Game logic, rendering, and the computer opponents
Dockerfile          Static nginx server for deployment
package.json        test / start scripts
test/               Node test battery
  helpers/game.js   Loads script.js under a DOM stub and exposes its internals
  *.test.js         model / scoring / rules / ai
```

---

## License

MIT.
