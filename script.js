// Boxcars - Card Game

// ----------------------------------------------------------------------------
// Card model
// ----------------------------------------------------------------------------
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['♠️', '♥️', '♦️', '♣️'];
const JOKER_SUIT = '😊';

let nextCardId = 0;

class Card {
  constructor(rank, suit, isJoker = false) {
    this.id = 'c' + (nextCardId++);
    this.rank = rank;
    this.suit = suit;
    this.isJoker = isJoker;
    this.value = null; // jokers only: gained rank index, or null while wild
  }
  get label() { return this.rank + this.suit; }
  get isRed() { return this.suit === '♥️' || this.suit === '♦️'; }
}

// A 52-card deck plus 2 jokers = 54 unique cards (no duplicates).
function buildDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push(new Card(rank, suit));
    }
  }
  deck.push(new Card('J', JOKER_SUIT, true));
  deck.push(new Card('J', JOKER_SUIT, true));
  return deck;
}

// Fisher-Yates shuffle (in place).
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ----------------------------------------------------------------------------
// Deal
// ----------------------------------------------------------------------------
const HAND_SIZE = 5;
const DECK_CELLS = 22; // number of draw-deck display cells

// Turn a slice of the deck into a player: the first 5 cards are the hand slots,
// the rest are the draw pile. A hand slot holds a Card, or null once played.
function dealPlayer(cards) {
  return {
    hand: cards.slice(0, HAND_SIZE),
    draw: cards.slice(HAND_SIZE),
    score: 0,
  };
}

// Per-player display info.
const PLAYER_COLOR = { p1: 'blue', p2: 'red', p3: 'green' };
const PLAYER_NAME = { p1: 'P1', p2: 'P2', p3: 'P3' };
const PLAYER_FULL = { p1: 'Player 1', p2: 'Player 2', p3: 'Player 3' };

// In Vs Comp / Vs Comp+ mode P2 is the computer, so label it "Com" / "Comp".
function playerName(pk) { return vsComp && pk === 'p2' ? 'Com' : PLAYER_NAME[pk]; }
function playerFull(pk) { return vsComp && pk === 'p2' ? 'Comp' : PLAYER_FULL[pk]; }

// Board dimensions. board[row][col] holds a Card or null.
const BOARD_COLS = 15;
const BOARD_ROWS = 6;

// Game state — (re)initialised by startGame() so the mode buttons can re-deal.
let mode = 2;         // number of players
let deck = [];
let players = {};
let playerOrder = []; // turn order, e.g. ['p1','p2','p3']
let currentPlayer = 'p1';
let cardsById = {};   // id -> Card
let board = [];
let gameOver = false; // guards against recording a game's scores twice
let vsComp = false;         // 2-player game where P2 is the computer
let compLevel = 'strong';   // 'weak' (Vs Comp) or 'strong' (Vs Comp+)
let computerThinking = false; // true while the computer is taking its turn

// Deal a fresh game and render it.
//   1 player : all 54 cards to one player (5 hand + 49 draw), no turns.
//   2 players: 27 each (5 hand + 22 draw).
//   3 players: 18 each (5 hand + 13 draw).  (13 + 5) * 3 = 54.
function startGame(numPlayers) {
  mode = numPlayers === 1 || numPlayers === 3 ? numPlayers : 2;
  deck = shuffle(buildDeck());
  cardsById = {};
  for (const c of deck) cardsById[c.id] = c;

  if (mode === 1) {
    playerOrder = ['p1'];
    players = { p1: dealPlayer(deck) };
  } else if (mode === 3) {
    playerOrder = ['p1', 'p2', 'p3'];
    players = {
      p1: dealPlayer(deck.slice(0, 18)),
      p2: dealPlayer(deck.slice(18, 36)),
      p3: dealPlayer(deck.slice(36, 54)),
    };
  } else {
    playerOrder = ['p1', 'p2'];
    players = {
      p1: dealPlayer(deck.slice(0, 27)),
      p2: dealPlayer(deck.slice(27, 54)),
    };
  }
  currentPlayer = playerOrder[0];
  gameOver = false;
  vsComp = false;          // the mode buttons always start a human game
  compLevel = 'strong';
  computerThinking = false;
  board = Array.from({ length: BOARD_ROWS }, () => Array(BOARD_COLS).fill(null));

  // Restore the modal to its ready-popup form and hide it.
  const box = document.querySelector('#modal .modal-box');
  box.innerHTML = '<p id="modal-msg"></p><button id="modal-yes">Yes</button>';
  document.getElementById('modal').classList.add('hidden');

  for (let r = 0; r < BOARD_ROWS; r++) renderRow(r); // clear the board DOM
  renderTopRow();
}

// Drag state (set on dragstart — dataTransfer can't be read during dragover):
//   dragging = { fromHand, cards:[{card, oldR, oldC, offset}], ids:Set }
// The whole group moves together; `offset` is each card's column distance from
// the grabbed card. highlightedCells are the tds tinted during this drag.
let dragging = null;
let highlightedCells = [];

// ----------------------------------------------------------------------------
// Card elements
// ----------------------------------------------------------------------------
// Face text: a joker that has gained a value shows [rank]; otherwise rank+suit.
function cardText(card) {
  if (card.isJoker && card.value !== null) return '[' + RANKS[card.value] + ']';
  return card.label;
}

// `score` undefined renders a hand card (rank+suit only); a number renders a
// board card with the rank+suit raised and a black score beneath.
function makeCardEl(card, score) {
  const el = document.createElement('div');
  el.className = 'card ' + (card.isRed ? 'red' : 'black');
  if (card.owner) el.classList.add('owner-' + card.owner); // tint once played
  if (card.isJoker) el.classList.add('joker');
  el.dataset.cardId = card.id;

  if (score === undefined) {
    el.textContent = cardText(card);
  } else {
    el.classList.add('scored');
    const face = document.createElement('div');
    face.className = 'card-face';
    face.textContent = cardText(card);
    const sc = document.createElement('div');
    sc.className = 'card-score';
    sc.textContent = score;
    el.append(face, sc);
  }

  el.draggable = true; // draggable from hand and while on the board
  el.addEventListener('dragstart', (e) => {
    e.dataTransfer.setData('text/plain', card.id);
    e.dataTransfer.effectAllowed = 'move';
    startDrag(card);
    // Dim every card in the group so the whole group reads as "being moved".
    for (const d of dragging.cards) {
      const cel = document.querySelector('.card[data-card-id="' + d.card.id + '"]');
      if (cel) cel.classList.add('dragging');
    }
    // Drag an image of the whole group (not just the grabbed card).
    if (dragging.cards.length > 1) setGroupDragImage(e);
  });
  el.addEventListener('dragend', endDrag);
  return el;
}

// A face-down card: a plain tile in the draw-deck colour, so a hidden hand
// looks like the backs of cards. Not draggable — it carries no card identity.
function makeCardBack() {
  const el = document.createElement('div');
  el.className = 'card-back';
  return el;
}

// Find a card currently on the board by id, or null.
function findOnBoard(cardId) {
  for (let r = 0; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      if (board[r][c] && board[r][c].id === cardId) return { r, c };
    }
  }
  return null;
}

// The maximal contiguous horizontal run (a "group") in row r containing col c.
function getGroup(r, c) {
  let s = c;
  let e = c;
  while (s - 1 >= 0 && board[r][s - 1]) s--;
  while (e + 1 < BOARD_COLS && board[r][e + 1]) e++;
  const cells = [];
  for (let col = s; col <= e; col++) cells.push({ card: board[r][col], r, c: col });
  return cells;
}

// Begin dragging: a hand card moves alone; a board card drags its whole group.
function startDrag(card) {
  const pos = findOnBoard(card.id);
  if (pos) {
    const group = getGroup(pos.r, pos.c);
    dragging = {
      fromHand: false,
      cards: group.map((g) => ({
        card: g.card,
        oldR: g.r,
        oldC: g.c,
        offset: g.c - pos.c, // column distance from the grabbed card
      })),
      ids: new Set(group.map((g) => g.card.id)),
    };
  } else {
    dragging = {
      fromHand: true,
      cards: [{ card, offset: 0 }],
      ids: new Set([card.id]),
    };
  }
}

function endDrag() {
  dragging = null;
  clearHighlight();
  document
    .querySelectorAll('.card.dragging')
    .forEach((el) => el.classList.remove('dragging'));
}

// Build an off-screen replica of the group as a board row and use it as the
// drag image, so the cards appear exactly as they'll sit on the board (same
// size, orientation, and collapsed borders) and move together with the cursor.
function setGroupDragImage(e) {
  const sorted = [...dragging.cards].sort((a, b) => a.offset - b.offset);
  const minOffset = sorted[0].offset;
  const table = document.createElement('table');
  table.className = 'board drag-image';
  const tr = document.createElement('tr');
  for (const d of sorted) {
    const td = document.createElement('td');
    const el = makeCardEl(d.card, cardScore(d.oldR, d.oldC));
    el.draggable = false;
    td.appendChild(el);
    tr.appendChild(td);
  }
  table.appendChild(tr);
  document.body.appendChild(table);
  // Cursor over the grabbed card (offset 0); board cell pitch is ~64px.
  const grabIndex = 0 - minOffset;
  e.dataTransfer.setDragImage(table, grabIndex * 64 + 34, 44);
  setTimeout(() => table.remove(), 0);
}

// The <td> for a board cell.
function boardTd(r, c) {
  return document.querySelector(
    '#board td[data-row="' + r + '"][data-col="' + c + '"]'
  );
}

// Empty a board cell in the DOM.
function clearCell(r, c) {
  const td = boardTd(r, c);
  if (td) td.innerHTML = '';
}

// (Re)render a board cell from the model.
function renderCell(r, c) {
  const td = boardTd(r, c);
  if (!td) return;
  td.innerHTML = '';
  if (board[r][c]) td.appendChild(makeCardEl(board[r][c], cardScore(r, c)));
}

// (Re)render every cell in a board row (used after a placement anchors jokers).
function renderRow(r) {
  for (let c = 0; c < BOARD_COLS; c++) renderCell(r, c);
}

// ----------------------------------------------------------------------------
// Placement rules & drag highlight
// ----------------------------------------------------------------------------
// Rank order is cyclic: A < 2 < ... < K < A, so K and A are adjacent.
function mod13(x) {
  return ((x % RANKS.length) + RANKS.length) % RANKS.length;
}

// Effective rank of a card: normal card -> its rank; joker -> its gained value
// (null while still wild); empty cell -> null.
function effRank(card) {
  if (!card) return null;
  if (card.isJoker) return card.value;
  return RANKS.indexOf(card.rank);
}

// The card occupying a cell, treating any card in the dragged group as empty
// (the group is being moved out of its cells).
function cellCard(r, c) {
  const cell = board[r][c];
  if (cell && dragging && dragging.ids.has(cell.id)) return null;
  return cell;
}

// Validate one contiguous run (hypo[s..e], all occupied). A run must be a
// strictly ascending consecutive sequence mod 13, at most 13 cards long. Fixed
// cards (normal + valued jokers) pin one base; wild jokers are free. Returns
// null if invalid, else the value each joker takes (null = still wild).
function validateRun(hypo, s, e) {
  if (e - s + 1 > 13) return null; // a group holds at most 13 cards

  let base = null;
  for (let col = s; col <= e; col++) {
    const cell = hypo[col];
    const fixed = cell.isJoker ? cell.value : RANKS.indexOf(cell.rank);
    if (fixed !== null && fixed !== undefined) {
      const b = mod13(fixed - (col - s));
      if (base === null) base = b;
      else if (base !== b) return null; // fixed cards disagree
    }
  }

  const assignments = [];
  for (let col = s; col <= e; col++) {
    const cell = hypo[col];
    if (cell.isJoker) {
      assignments.push({
        card: cell,
        value: base === null ? null : mod13(base + (col - s)),
      });
    }
  }
  return { assignments };
}

// Evaluate moving the dragged group so the grabbed card lands on (destR,destC).
// Returns { valid, positions, jokerAssignments }.
function evaluateMove(destR, destC) {
  if (!dragging) return { valid: false };

  const positions = dragging.cards.map((d) => ({
    card: d.card,
    r: destR,
    c: destC + d.offset,
  }));

  // Every card must land on the board and not overlap a non-group card.
  for (const p of positions) {
    if (p.c < 0 || p.c >= BOARD_COLS) return { valid: false };
    const occ = board[p.r][p.c];
    if (occ && !dragging.ids.has(occ.id)) return { valid: false };
  }

  // Hypothetical destination row: vacate the group, then drop it at its new spot.
  const hypo = board[destR].slice();
  for (let c = 0; c < BOARD_COLS; c++) {
    if (hypo[c] && dragging.ids.has(hypo[c].id)) hypo[c] = null;
  }
  for (const p of positions) hypo[p.c] = p.card;

  // Every run in the row must be a valid sequence.
  const jokerAssignments = [];
  let c = 0;
  while (c < BOARD_COLS) {
    if (!hypo[c]) { c++; continue; }
    let e = c;
    while (e + 1 < BOARD_COLS && hypo[e + 1]) e++;
    const res = validateRun(hypo, c, e);
    if (!res) return { valid: false };
    jokerAssignments.push(...res.assignments);
    c = e + 1;
  }
  return { valid: true, positions, jokerAssignments };
}

// The board <td>s the dragged group would occupy (those that are on the board).
function footprintCells(destR, destC) {
  const tds = [];
  for (const d of dragging.cards) {
    const c = destC + d.offset;
    if (c >= 0 && c < BOARD_COLS) {
      const td = boardTd(destR, c);
      if (td) tds.push(td);
    }
  }
  return tds;
}

// A hand card may replace an occupied cell of the same effective rank. Jokers
// add no points, so any same-rank card may replace one; replacing a normal card
// requires raising the score at that cell (a better-matching suit).
function canReplace(card, target, r, c) {
  const er = effRank(card);
  const et = effRank(target);
  if (er === null || et === null || er !== et) return false;
  if (target.isJoker) return true;
  return scoreCardAt(card, r, c) > scoreCardAt(target, r, c);
}

// Highlight the given cells yellow (valid) or red (invalid).
function setHighlight(cells, valid) {
  clearHighlight();
  for (const td of cells) {
    td.classList.add(valid ? 'valid' : 'invalid');
    highlightedCells.push(td);
  }
}

function clearHighlight() {
  for (const td of highlightedCells) td.classList.remove('valid', 'invalid');
  highlightedCells = [];
}

function spacerCell() {
  const td = document.createElement('td');
  td.className = 'space-cell';
  return td;
}

// ----------------------------------------------------------------------------
// Scoring
// ----------------------------------------------------------------------------
// Points a card earns from one neighbour: +5 same suit, +2 same colour
// (different suit), +1 different colour.
function pairPoints(a, b) {
  if (a.suit === b.suit) return 5;
  if (a.isRed === b.isRed) return 2;
  return 1;
}

// Score `card` as if it sat at (r, c), using the current board neighbours (max
// 10). A full group of 13 wraps: its two edge cards also neighbour each other.
// Jokers never score and never contribute value to a neighbour.
function scoreCardAt(card, r, c) {
  if (!card || card.isJoker) return 0;

  const group = getGroup(r, c);
  const gs = group[0].c;
  const ge = group[group.length - 1].c;
  const wrap = group.length === 13;

  let left = c - 1 >= 0 ? board[r][c - 1] : null;
  if (!left && wrap && c === gs) left = board[r][ge]; // wrap to the right edge
  let right = c + 1 < BOARD_COLS ? board[r][c + 1] : null;
  if (!right && wrap && c === ge) right = board[r][gs]; // wrap to the left edge

  let s = 0;
  for (const nb of [left, right]) {
    if (!nb || nb.isJoker || nb === card) continue;
    s += pairPoints(card, nb);
  }
  return Math.min(s, 10);
}

// A board card's score at its current cell.
function cardScore(r, c) {
  return scoreCardAt(board[r][c], r, c);
}

// A player's score: the total score of the cards they own on the board, plus a
// 40-point bonus for each joker they own on the board.
function computePlayerScore(player) {
  let total = 0;
  for (let r = 0; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      const card = board[r][c];
      if (!card || card.owner !== player) continue;
      total += card.isJoker ? 40 : cardScore(r, c);
    }
  }
  return total;
}

// Cards a player still holds unplayed (hand + draw pile).
function unplayedCount(player) {
  const p = players[player];
  return p.hand.filter(Boolean).length + p.draw.length;
}

// End-of-game score: board score minus 5 for each unplayed card still held.
function finalScore(player) {
  return computePlayerScore(player) - 5 * unplayedCount(player);
}

// ----------------------------------------------------------------------------
// Render the current player's top row
// ----------------------------------------------------------------------------
function renderTopRow() {
  const row = document.getElementById('top-row');
  row.innerHTML = '';
  const p = players[currentPlayer];

  // Player label — blue for P1, red for P2.
  const label = document.createElement('td');
  label.className = 'player-label';
  const h1 = document.createElement('h1');
  h1.textContent = playerName(currentPlayer);
  h1.style.color = PLAYER_COLOR[currentPlayer];
  label.appendChild(h1);
  row.appendChild(label);

  row.appendChild(spacerCell());

  // 5 hand slots; an empty slot stays green after its card is played. The
  // computer's hand is shown face-down (card backs) so the human can't see it.
  const hideHand = vsComp && currentPlayer === 'p2';
  for (let i = 0; i < HAND_SIZE; i++) {
    const slot = document.createElement('td');
    slot.className = 'hand-slot';
    if (p.hand[i]) slot.appendChild(hideHand ? makeCardBack() : makeCardEl(p.hand[i]));
    row.appendChild(slot);
  }

  row.appendChild(spacerCell());

  // 22 draw-deck cells: the leftmost (22 - remaining) are cleared (drawn).
  const cleared = DECK_CELLS - p.draw.length;
  for (let i = 0; i < DECK_CELLS; i++) {
    const td = document.createElement('td');
    td.className = i < cleared ? 'deck-card drawn' : 'deck-card';
    row.appendChild(td);
  }

  // Info cell: one score line per active player, plus End turn (2+ players).
  row.appendChild(makeInfoCell());
}

function makeInfoCell() {
  const td = document.createElement('td');
  td.className = 'info-cell';
  const box = document.createElement('div');
  box.className = 'info';

  for (const pk of playerOrder) {
    const line = document.createElement('div');
    // Score, then how many cards that player still holds (hand + draw deck).
    line.textContent =
      playerName(pk) + ': ' + computePlayerScore(pk) + ' Card:' + unplayedCount(pk);
    line.style.color = PLAYER_COLOR[pk];
    if (pk === currentPlayer && mode > 1) line.style.textDecoration = 'underline';
    box.appendChild(line);
  }

  if (mode > 1) {
    const btn = document.createElement('button');
    btn.textContent = 'End turn';
    btn.addEventListener('click', () => { if (!computerThinking) endTurn(); });
    box.appendChild(btn);
  }

  td.appendChild(box);
  return td;
}

// ----------------------------------------------------------------------------
// Board
// ----------------------------------------------------------------------------
function renderBoard() {
  const table = document.getElementById('board');
  for (let r = 0; r < BOARD_ROWS; r++) {
    const tr = document.createElement('tr');
    for (let c = 0; c < BOARD_COLS; c++) {
      const td = document.createElement('td');
      td.dataset.row = r;
      td.dataset.col = c;
      wireDropTarget(td);
      tr.appendChild(td);
    }
    table.appendChild(tr);
  }
}

// Recompute ownership after a move: a card that is alone (a group of 1) is
// unowned (white); an unowned card now in a group is claimed by the current
// player. Already-owned grouped cards keep their owner.
function updateOwnership() {
  for (let r = 0; r < BOARD_ROWS; r++) {
    let c = 0;
    while (c < BOARD_COLS) {
      if (!board[r][c]) { c++; continue; }
      let e = c;
      while (e + 1 < BOARD_COLS && board[r][e + 1]) e++;
      const alone = e === c;
      for (let col = c; col <= e; col++) {
        const card = board[r][col];
        if (alone) card.owner = null;
        else if (!card.owner) card.owner = currentPlayer;
      }
      c = e + 1;
    }
  }
}

// Apply a validated group move: vacate old cells, place at new, assign jokers.
function applyMove(result) {
  const affectedRows = new Set([result.positions[0].r]);

  if (dragging.fromHand) {
    const card = dragging.cards[0].card;
    const hand = players[currentPlayer].hand;
    const idx = hand.findIndex((h) => h && h.id === card.id);
    if (idx !== -1) hand[idx] = null;
  } else {
    for (const d of dragging.cards) {
      board[d.oldR][d.oldC] = null;
      affectedRows.add(d.oldR);
    }
  }

  for (const p of result.positions) board[p.r][p.c] = p.card;
  for (const a of result.jokerAssignments) {
    if (a.card.isJoker) a.card.value = a.value;
  }

  updateOwnership(); // lone -> unowned; an unowned card that joined -> current player

  // 1-player: immediately draw a replacement for a played hand card.
  if (mode === 1 && dragging.fromHand) refillHand('p1');

  for (const r of affectedRows) renderRow(r);
  renderTopRow();

  if (mode === 1) checkSinglePlayerEnd();
}

// Apply a hand-card replacement: swap the card in, send the replaced one back.
function doReplacement(card, target, r, c) {
  const hand = players[currentPlayer].hand;
  const idx = hand.findIndex((h) => h && h.id === card.id);
  if (idx !== -1) hand[idx] = null;
  card.owner = null; // ownership is decided by grouping in updateOwnership
  board[r][c] = card;

  const slot = hand.findIndex((h) => !h);
  if (slot !== -1) {
    target.owner = undefined;                  // back in hand: no board tint
    if (target.isJoker) target.value = null;   // wild again in the hand
    hand[slot] = target;
  }
  updateOwnership();
  renderRow(r);
  renderTopRow();
}

function wireDropTarget(td) {
  const rc = () => [+td.dataset.row, +td.dataset.col];

  td.addEventListener('dragover', (e) => {
    if (!dragging || computerThinking) return;
    const [r, c] = rc();

    // A single hand card over an occupied cell is a potential replacement.
    if (dragging.fromHand) {
      const target = cellCard(r, c);
      if (target) {
        const valid = canReplace(dragging.cards[0].card, target, r, c);
        setHighlight([td], valid);
        if (valid) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
        }
        return;
      }
    }

    // Otherwise a group/single move onto empty cells.
    const res = evaluateMove(r, c);
    setHighlight(footprintCells(r, c), res.valid);
    if (res.valid) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
    }
  });

  td.addEventListener('drop', (e) => {
    e.preventDefault();
    clearHighlight();
    if (!dragging || computerThinking) return;
    const [destR, destC] = rc();

    // Replacement: a hand card dropped on an occupied same-rank cell.
    if (dragging.fromHand) {
      const target = cellCard(destR, destC);
      if (target) {
        if (canReplace(dragging.cards[0].card, target, destR, destC)) {
          doReplacement(dragging.cards[0].card, target, destR, destC);
        }
        return; // invalid replacement: leave the card where it started
      }
    }

    // Group / single move onto empty cells.
    const res = evaluateMove(destR, destC);
    if (res.valid) applyMove(res);
  });
}

// ----------------------------------------------------------------------------
// Turns
// ----------------------------------------------------------------------------
// Draw from the top of a player's deck into their empty hand slots (up to 5).
function refillHand(pk) {
  const p = players[pk];
  for (let i = 0; i < HAND_SIZE; i++) {
    if (!p.hand[i] && p.draw.length > 0) p.hand[i] = p.draw.shift();
  }
}

// 1-player: the game ends the moment the hand is empty (deck exhausted too).
function checkSinglePlayerEnd() {
  if (players.p1.hand.every((s) => !s)) showGameOver();
}

function endTurn() {
  refillHand(currentPlayer);
  renderTopRow(); // show refilled hand + cleared deck cells

  const idx = playerOrder.indexOf(currentPlayer);
  const next = playerOrder[(idx + 1) % playerOrder.length];

  // The game ends if the next player would start their turn with no cards.
  if (players[next].hand.every((slot) => !slot)) {
    showGameOver();
    return;
  }

  // Vs Comp: one human (P1). No hotseat popup — the board stays visible and the
  // computer (P2) plays automatically when it's its turn.
  if (vsComp) {
    currentPlayer = next;
    renderTopRow();
    if (next === 'p2') {
      computerThinking = true; // lock the human out until the computer finishes
      setTimeout(runComputerTurn, 500);
    }
    return;
  }

  showReadyPopup(playerFull(next) + ' ready?', () => {
    currentPlayer = next;
    renderTopRow();
  });
}

function showReadyPopup(message, onYes) {
  const modal = document.getElementById('modal');
  document.getElementById('modal-msg').textContent = message;
  modal.classList.remove('hidden');

  const yes = document.getElementById('modal-yes');
  const handler = () => {
    yes.removeEventListener('click', handler);
    modal.classList.add('hidden');
    onYes();
  };
  yes.addEventListener('click', handler);
}

// Winner message based on the highest final score among active players.
function congratsText() {
  if (playerOrder.length === 1) return 'Well played!';
  let best = -Infinity;
  let winners = [];
  for (const pk of playerOrder) {
    const s = finalScore(pk);
    if (s > best) { best = s; winners = [pk]; }
    else if (s === best) winners.push(pk);
  }
  if (winners.length > 1) return "It's a tie!";
  return 'Congratulations, ' + playerFull(winners[0]) + '! 🎉';
}

// End-of-game popup: final scores, a congratulations, and the mode buttons
// (which start a fresh game) in place of a single Play again button.
function showGameOver() {
  if (gameOver) return;
  gameOver = true;
  recordHighScores();

  const modal = document.getElementById('modal');
  const box = modal.querySelector('.modal-box');
  box.innerHTML = '';

  const title = document.createElement('p');
  title.textContent = 'Game Over';
  box.appendChild(title);

  const scores = document.createElement('p');
  scores.innerHTML = playerOrder
    .map((pk) => playerFull(pk) + ': ' + finalScore(pk))
    .join('<br>');
  box.appendChild(scores);

  const congrats = document.createElement('p');
  congrats.textContent = congratsText();
  box.appendChild(congrats);

  // Mirror every title-bar button here, in the same order, so a new game (or
  // the How to Play / High Scores popups) can be started from Game Over.
  const btns = document.createElement('div');
  btns.className = 'title-buttons';

  const mkBtn = (label, className, handler) => {
    const b = document.createElement('button');
    b.textContent = label;
    if (className) b.className = className;
    b.addEventListener('click', handler);
    return b;
  };

  btns.appendChild(mkBtn('How to Play', 'howto-btn btn-blue',
    () => document.getElementById('howto-modal').classList.remove('hidden')));

  const modeDiv = document.createElement('div');
  modeDiv.className = 'mode-buttons';
  for (const [m, label] of [[1, '1 Player'], [2, '2 Players'], [3, '3 Players']]) {
    modeDiv.appendChild(mkBtn(label, '', () => startGame(m)));
  }
  btns.appendChild(modeDiv);

  btns.appendChild(mkBtn('Vs Comp', 'howto-btn btn-red', startVsComp));
  btns.appendChild(mkBtn('Vs Comp+', 'howto-btn btn-red-plus', startVsCompPlus));
  btns.appendChild(mkBtn('High Scores', 'howto-btn btn-green', showHighScores));

  box.appendChild(btns);

  modal.classList.remove('hidden');
}

// ----------------------------------------------------------------------------
// High scores (persisted in the browser via localStorage)
// ----------------------------------------------------------------------------
const HIGHSCORE_KEY = 'boxcars-highscores';

function loadHighScores() {
  try {
    return JSON.parse(localStorage.getItem(HIGHSCORE_KEY)) || [];
  } catch (e) {
    return [];
  }
}

function saveHighScore(entry) {
  const scores = loadHighScores();
  scores.push(entry);
  scores.sort((a, b) => b.score - a.score);
  scores.splice(100); // keep the best 100
  try {
    localStorage.setItem(HIGHSCORE_KEY, JSON.stringify(scores));
  } catch (e) {
    /* storage unavailable (e.g. private mode) — ignore */
  }
}

// Record each active player's final score at game over.
function recordHighScores() {
  const date = new Date().toLocaleDateString();
  for (const pk of playerOrder) {
    saveHighScore({ date, score: finalScore(pk), player: playerFull(pk) });
  }
}

// Populate and open the High Scores popup (top 10, highest first).
function showHighScores() {
  const scores = loadHighScores().slice(0, 10);
  const content = document.getElementById('hs-content');

  if (scores.length === 0) {
    content.innerHTML = '<p class="hs-empty">No scores yet — finish a game!</p>';
  } else {
    let html =
      '<table class="hs-table"><thead><tr>' +
      '<th>#</th><th>Date</th><th>Score</th><th>Player</th>' +
      '</tr></thead><tbody>';
    scores.forEach((s, i) => {
      html +=
        '<tr><td>' + (i + 1) + '</td><td>' + s.date + '</td><td>' +
        s.score + '</td><td>' + s.player + '</td></tr>';
    });
    html += '</tbody></table>';
    content.innerHTML = html;
  }
  document.getElementById('hs-modal').classList.remove('hidden');
}

// ----------------------------------------------------------------------------
// Init
// ----------------------------------------------------------------------------
renderBoard(); // build the empty board table once

document.querySelectorAll('.mode-buttons button').forEach((b) =>
  b.addEventListener('click', () => startGame(Number(b.dataset.mode)))
);

// How to Play popup: open, close (X or click the backdrop).
const howto = document.getElementById('howto-modal');
document.getElementById('howto-btn').addEventListener('click', () =>
  howto.classList.remove('hidden')
);
document.getElementById('howto-close').addEventListener('click', () =>
  howto.classList.add('hidden')
);
howto.addEventListener('click', (e) => {
  if (e.target === howto) howto.classList.add('hidden');
});

// High Scores popup: open, close (X or click the backdrop).
const hsModal = document.getElementById('hs-modal');
document.getElementById('hs-btn').addEventListener('click', showHighScores);
document.getElementById('hs-close').addEventListener('click', () =>
  hsModal.classList.add('hidden')
);
hsModal.addEventListener('click', (e) => {
  if (e.target === hsModal) hsModal.classList.add('hidden');
});

// Vs Comp / Vs Comp+: start a 2-player game against the weak / strong computer.
document.getElementById('vscomp-btn').addEventListener('click', startVsComp);
document.getElementById('vscompplus-btn').addEventListener('click', startVsCompPlus);

startGame(2); // default: 2-player game

// ============================================================================
// Computer opponent (Vs Comp mode — P2)
// ============================================================================
// The computer takes its turn as a sequence of single actions, each rendered
// with a short pause so the human can watch. Every action is validated through
// the same rules the human's drag-and-drop uses (evaluateMove / canReplace), so
// the computer can never make an illegal move.
//
// Each iteration it performs the FIRST available action in this priority order:
//   0. Replace a joker owned by the opponent (deny them the 40-point bonus).
//   1. Combine groups/singles on the board into bigger groups (merges).
//   2. Replacement that matches the SUIT of a neighbour (+5).
//   3. Play a hand card to a group matching SUIT (+5).
//   4. Replacement that matches the COLOUR of a neighbour (+2).
//   5. Play a hand card to a group matching COLOUR (+2).
//   6. Play a hand card to a group (rank only — legal but no suit/colour bonus).
//   7. Play a single (until only one non-joker card remains in hand).
//
// There are two opponents, chosen by which button starts the game:
//   'strong' (Vs Comp+) — ruthlessly plays the best available move every time,
//             holds jokers until the deck is low, and empties its hand each turn.
//   'weak'   (Vs Comp)  — the same strategy but prone to blunders: it plays
//             jokers early, sometimes takes a low-value move over a better one,
//             and often ends its turn with cards still in hand.
const MAX_AI_ACTIONS = 80; // safety cap against a runaway turn
const COMP_DECK_JOKER_THRESHOLD = 8;

// Weak-player blunder probabilities.
const WEAK_JOKER_EARLY = 0.6; // this turn, willing to play jokers before deck<=8
const WEAK_SUBOPTIMAL = 0.4;  // within a tier, pick a careless (non-best) option
const WEAK_LOWFIRST = 0.35;   // try a low-value move before the premium ones
const WEAK_STOP = 0.15;       // end the turn early, leaving cards in hand

let compTurn = { jokersEarly: false, keepCards: 1 }; // per-turn weak-player mood

const chance = (p) => Math.random() < p;
const randInt = (n) => Math.floor(Math.random() * n);

// Of a tier's candidate moves, the best one — or, for the weak player, sometimes
// a careless lower-value pick. Each candidate carries a numeric `key` to rank by.
function pickCandidate(cands) {
  if (!cands.length) return null;
  if (compLevel === 'weak' && chance(WEAK_SUBOPTIMAL)) return cands[randInt(cands.length)];
  return cands.reduce((a, b) => (b.key > a.key ? b : a));
}

function startVsComp() { startVsCompGame('weak'); }      // Vs Comp  (blunders)
function startVsCompPlus() { startVsCompGame('strong'); } // Vs Comp+ (ruthless)

function startVsCompGame(level) {
  startGame(2);
  vsComp = true;      // startGame reset it — turn it back on for this game
  compLevel = level;
}

// Drive the computer's turn one action at a time, with a pause between each.
function runComputerTurn() {
  computerThinking = true;
  // The weak player picks a fresh "mood" each turn: whether to squander jokers,
  // and how many cards to lazily leave behind.
  compTurn = {
    jokersEarly: compLevel === 'weak' && chance(WEAK_JOKER_EARLY),
    keepCards: 2 + randInt(2), // leave 2 or 3 cards (the strong player leaves 1)
  };
  let count = 0;
  const step = () => {
    if (gameOver) { computerThinking = false; return; }
    // The weak player may quit while it's ahead — but only after doing something.
    const bail = compLevel === 'weak' && count > 0 && chance(WEAK_STOP);
    if (!bail && count++ < MAX_AI_ACTIONS && computerDoOneAction()) {
      setTimeout(step, 350);
    } else {
      computerThinking = false; // let the human act again during the handover
      endTurn();
    }
  };
  setTimeout(step, 350);
}

// Perform the single highest-priority action available, or return false if the
// computer has nothing worthwhile left to do (which ends its turn).
function computerDoOneAction() {
  const me = currentPlayer;
  const weak = compLevel === 'weak';
  // Jokers are held back until the deck is low — unless the weak player is in a
  // squander-jokers mood this turn.
  const allowJoker =
    players[me].draw.length <= COMP_DECK_JOKER_THRESHOLD || (weak && compTurn.jokersEarly);
  const hand = players[me].hand.filter((h) => h && (allowJoker || !h.isJoker));

  // Denying the opponent their joker bonus is always the top priority.
  if (replaceOpponentJoker(hand)) return true;

  // The ordered strategy, best value first.
  const steps = [
    () => doMerge(),                    // 1 combine groups/singles
    () => doReplacementTier(hand, 5),   // 2 suit replacement
    () => doGroupPlayTier(hand, 5),     // 3 suit play
    () => doReplacementTier(hand, 2),   // 4 colour replacement
    () => doGroupPlayTier(hand, 2),     // 5 colour play
    () => doGroupPlayTier(hand, 1),     // 6 rank-only play
    () => doSingle(hand, me),           // 7 single
  ];

  // Weak-player blunder: grab a low-value move before the best one is considered.
  if (weak && chance(WEAK_LOWFIRST)) {
    const lower = [3, 4, 5, 6][randInt(4)]; // colour replace / colour play / rank play / single
    if (steps[lower]()) return true;
  }

  for (const step of steps) if (step()) return true;
  return false;
}

// ---- Low-level appliers (reuse the human drag/replace code paths) ----------

// Play a hand card onto an empty cell (a lone single or a group extension).
function aiApplyHandPlace(card, r, c) {
  dragging = { fromHand: true, cards: [{ card, offset: 0 }], ids: new Set([card.id]) };
  const res = evaluateMove(r, c);
  if (res.valid) { applyMove(res); dragging = null; return true; }
  dragging = null;
  return false;
}

// Move the whole run occupying (run.r, run.s) so its left card lands at destC.
function aiMoveRun(run, destR, destC) {
  startDrag(board[run.r][run.s]); // grabs the run's leftmost card (offset 0)
  const res = evaluateMove(destR, destC);
  if (res.valid) { applyMove(res); dragging = null; return true; }
  dragging = null;
  return false;
}

// ---- Board inspection ------------------------------------------------------

// The rank the leftmost card of a run represents (null if the run is all wild
// jokers). Cards further right follow consecutively, mod 13.
function runBaseCards(cards) {
  for (let i = 0; i < cards.length; i++) {
    const cell = cards[i];
    const fixed = cell.isJoker ? cell.value : RANKS.indexOf(cell.rank);
    if (fixed !== null && fixed !== undefined) return mod13(fixed - i);
  }
  return null;
}

// A run descriptor: position, cards, id set, edge cards, and start/end ranks.
function makeRun(r, s, e) {
  const cards = [];
  for (let col = s; col <= e; col++) cards.push(board[r][col]);
  const len = e - s + 1;
  const base = runBaseCards(cards);
  return {
    r, s, e, len, cards,
    idset: new Set(cards.map((c) => c.id)),
    leftCard: cards[0],
    rightCard: cards[len - 1],
    start: base,
    end: base === null ? null : mod13(base + len - 1),
  };
}

// The run containing (r, c), or null if that cell is empty.
function findRunAt(r, c) {
  if (!board[r][c]) return null;
  let s = c;
  let e = c;
  while (s - 1 >= 0 && board[r][s - 1]) s--;
  while (e + 1 < BOARD_COLS && board[r][e + 1]) e++;
  return makeRun(r, s, e);
}

// Every maximal horizontal run currently on the board.
function boardRuns() {
  const runs = [];
  for (let r = 0; r < BOARD_ROWS; r++) {
    let c = 0;
    while (c < BOARD_COLS) {
      if (!board[r][c]) { c++; continue; }
      let e = c;
      while (e + 1 < BOARD_COLS && board[r][e + 1]) e++;
      runs.push(makeRun(r, c, e));
      c = e + 1;
    }
  }
  return runs;
}

// Best points `card` would earn from a real (non-joker) neighbour at (r, c):
// 5 same suit, 2 same colour, 1 different colour, 0 no scoring neighbour.
function matchQuality(card, r, c) {
  if (card.isJoker) return 0;
  let best = 0;
  for (const nc of [c - 1, c + 1]) {
    if (nc < 0 || nc >= BOARD_COLS) continue;
    const nb = board[r][nc];
    if (!nb || nb.isJoker) continue;
    best = Math.max(best, pairPoints(card, nb));
  }
  return best;
}

// The score improvement from replacing `target` at (r, c) with `card`.
function replaceGain(card, target, r, c) {
  return scoreCardAt(card, r, c) - scoreCardAt(target, r, c);
}

// The smallest Chebyshev distance from any card outside `excludeIds` to the
// strip [r, cStart..cEnd] — i.e. how clear of other cards the strip sits.
function stripClearance(r, cStart, cEnd, excludeIds) {
  let best = BOARD_ROWS + BOARD_COLS;
  for (let rr = 0; rr < BOARD_ROWS; rr++) {
    for (let cc = 0; cc < BOARD_COLS; cc++) {
      const cell = board[rr][cc];
      if (!cell || (excludeIds && excludeIds.has(cell.id))) continue;
      const dc = cc < cStart ? cStart - cc : cc > cEnd ? cc - cEnd : 0;
      best = Math.min(best, Math.max(Math.abs(rr - r), dc));
    }
  }
  return best;
}

// The BEST empty region of `len` contiguous cells with empty (or off-board)
// flanks on both sides — an *isolated* strip. Cells belonging to `excludeIds`
// count as empty, since those cards are about to move; requiring clear flanks
// guarantees a group relocated here can't abut, and so accidentally join or
// invalidate, a neighbouring run. Rather than the first strip found (always a
// top-border row), it picks the one furthest from the borders and from other
// cards, so moved groups settle in open, central space. Returns its left cell.
function findEmptyStrip(len, excludeIds) {
  const free = (r, c) => {
    if (c < 0 || c >= BOARD_COLS) return true; // an off-board flank is clear
    const cell = board[r][c];
    return !cell || (excludeIds && excludeIds.has(cell.id));
  };
  let best = null;
  for (let r = 0; r < BOARD_ROWS; r++) {
    for (let c = 0; c + len <= BOARD_COLS; c++) {
      let ok = true;
      for (let k = 0; k < len; k++) { if (!free(r, c + k)) { ok = false; break; } }
      if (!ok || !free(r, c - 1) || !free(r, c + len)) continue;

      const cEnd = c + len - 1;
      const rowBorder = Math.min(r, BOARD_ROWS - 1 - r);
      const colBorder = Math.min(c, BOARD_COLS - 1 - cEnd);
      const borderDist = Math.min(rowBorder, colBorder);       // off any border
      const clearance = Math.min(stripClearance(r, c, cEnd, excludeIds), 5);
      // Away from borders first, then clear of other cards, then most central.
      const score = borderDist * 1000 + clearance * 10 + (rowBorder + colBorder);
      if (!best || score > best.score) best = { r, c, score };
    }
  }
  return best ? { r: best.r, c: best.c } : null;
}

// Which end(s) of `run` a card can legally extend (by rank), space aside.
function cardFitsRun(card, run) {
  const sides = [];
  if (run.len >= 13) return sides; // a full group takes no more cards
  if (card.isJoker) { sides.push('right', 'left'); return sides; }
  if (run.start === null) { sides.push('right', 'left'); return sides; } // wild run
  const er = RANKS.indexOf(card.rank);
  if (er === mod13(run.end + 1)) sides.push('right');
  if (er === mod13(run.start - 1)) sides.push('left');
  return sides;
}

// ---- Action: replace an opponent-owned joker (highest priority) ------------
function replaceOpponentJoker(hand) {
  let best = null;
  for (let r = 0; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      const t = board[r][c];
      if (!t || !t.isJoker) continue;
      if (!t.owner || t.owner === currentPlayer) continue; // must be the opponent's
      for (const card of hand) {
        if (card.isJoker) continue;
        if (!canReplace(card, t, r, c)) continue; // needs the joker's rank
        const q = matchQuality(card, r, c);
        if (!best || q > best.q) best = { card, t, r, c, q };
      }
    }
  }
  if (best) { doReplacement(best.card, best.t, best.r, best.c); return true; }
  return false;
}

// ---- Action: merge two runs into a bigger group ----------------------------
function doMerge() {
  // Can run B sit immediately to the right of run A (by rank / wildness)?
  const canAppend = (A, B) =>
    A.end === null || B.start === null || mod13(A.end + 1) === B.start;

  // 1) In place: slide B next to A where the cells are already free.
  let runs = boardRuns();
  for (const A of runs) {
    for (const B of runs) {
      if (A === B || A.len + B.len > 13) continue;
      if (!canAppend(A, B)) continue;
      if (aiMoveRun(B, A.r, A.e + 1)) return true; // validated by evaluateMove
    }
  }

  // 2) Make space: relocate A to an empty strip, then bring B in after it.
  runs = boardRuns();
  for (const A of runs) {
    for (const B of runs) {
      if (A === B || A.len + B.len > 13) continue;
      if (A.start === null || B.start === null) continue; // handled in place above
      if (mod13(A.end + 1) !== B.start) continue;
      const L = A.len + B.len;
      const strip = findEmptyStrip(L, new Set([...A.idset, ...B.idset]));
      if (!strip) continue;
      if (!aiMoveRun(A, strip.r, strip.c)) continue;
      const A2 = findRunAt(strip.r, strip.c);
      aiMoveRun(B, A2.r, A2.e + 1);
      return true; // A relocated (and usually B merged) — real progress
    }
  }
  return false;
}

// ---- Action: replacement in a given match tier (5 = suit, 2 = colour) ------
function doReplacementTier(hand, q) {
  const cands = [];
  for (let r = 0; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      const t = board[r][c];
      if (!t || t.isJoker) continue; // never replace a joker here (own = -40)
      for (const card of hand) {
        if (card.isJoker) continue;
        if (!canReplace(card, t, r, c)) continue;      // same rank & improves score
        if (matchQuality(card, r, c) !== q) continue;  // in the requested tier
        cands.push({ card, t, r, c, key: replaceGain(card, t, r, c) });
      }
    }
  }
  const pick = pickCandidate(cands);
  if (pick) { doReplacement(pick.card, pick.t, pick.r, pick.c); return true; }
  return false;
}

// ---- Action: play a hand card onto a group in a given match tier -----------
// Relocating the target run to open a slot counts as "moving groups to make
// space". Jokers only ever enter at the rank-only tier (they add 40 once owned
// in a group), and are preferred there.
function doGroupPlayTier(hand, q) {
  const runs = boardRuns();
  const cands = [];
  for (const card of hand) {
    if (card.isJoker && q !== 1) continue;
    for (const run of runs) {
      const sides = cardFitsRun(card, run);
      for (const side of sides) {
        const neighbour = side === 'right' ? run.rightCard : run.leftCard;
        let tier;
        if (card.isJoker || neighbour.isJoker) tier = 1; // no suit/colour bonus
        else tier = pairPoints(card, neighbour);
        if (tier !== q) continue;

        const col = side === 'right' ? run.e + 1 : run.s - 1;
        let needsSpace = false;
        if (col >= 0 && col < BOARD_COLS && !board[run.r][col]) {
          needsSpace = false;                              // slot already free
        } else if (findEmptyStrip(run.len + 1, run.idset)) {
          needsSpace = true;                               // can move the run
        } else {
          continue;                                        // no way to fit it
        }
        // Prefer jokers (worth 40), then a direct play over one needing a shuffle.
        const key = (card.isJoker ? 40 : tier) - (needsSpace ? 0.5 : 0);
        cands.push({ card, run, side, needsSpace, key });
      }
    }
  }
  const pick = pickCandidate(cands);
  if (!pick) return false;

  let spot;
  if (pick.needsSpace) {
    spot = relocateRunForAdjacency(pick.run, pick.side);
    if (!spot) return false;
  } else {
    spot = {
      r: pick.run.r,
      col: pick.side === 'right' ? pick.run.e + 1 : pick.run.s - 1,
    };
  }
  return aiApplyHandPlace(pick.card, spot.r, spot.col);
}

// Move `run` to an empty strip so there's a free cell on the requested side;
// returns that adjacent cell, or null if no strip is available.
function relocateRunForAdjacency(run, side) {
  const strip = findEmptyStrip(run.len + 1, run.idset);
  if (!strip) return null;
  let newLeft, adjCol;
  if (side === 'right') { newLeft = strip.c; adjCol = strip.c + run.len; }
  else { newLeft = strip.c + 1; adjCol = strip.c; }
  if (!aiMoveRun(run, strip.r, newLeft)) return null;
  return { r: strip.r, col: adjCol };
}

// ---- Action: play a lone single into open space ----------------------------
// The strong player empties down to one non-joker card; the weak player lazily
// stops sooner, leaving 2-3 cards behind.
function doSingle(hand, me) {
  const keep = compLevel === 'weak' ? compTurn.keepCards : 1;
  const nonJokers = hand.filter((c) => !c.isJoker);
  const jokers = hand.filter((c) => c.isJoker);
  let card = null;
  if (nonJokers.length > keep) card = nonJokers[0]; // keep `keep` non-jokers in hand
  else if (jokers.length > 0) card = jokers[0];     // spend jokers before the last cards
  if (!card) return false;

  const spot = farEmptyCell();
  if (!spot) return false;
  return aiApplyHandPlace(card, spot.r, spot.c);
}

// Chebyshev distance from (r, c) to the nearest occupied cell (large if none).
function nearestCardDist(r, c) {
  let best = BOARD_ROWS + BOARD_COLS;
  for (let rr = 0; rr < BOARD_ROWS; rr++) {
    for (let cc = 0; cc < BOARD_COLS; cc++) {
      if (!board[rr][cc]) continue;
      best = Math.min(best, Math.max(Math.abs(rr - r), Math.abs(cc - c)));
    }
  }
  return best;
}

// The open cell furthest from the border and from other cards — a horizontally
// isolated empty cell (so the card lands as a lone single), scored by distance.
function farEmptyCell() {
  let best = null;
  for (let r = 0; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      if (board[r][c]) continue;
      if (c - 1 >= 0 && board[r][c - 1]) continue;  // keep it a single
      if (c + 1 < BOARD_COLS && board[r][c + 1]) continue;
      const rowBorder = Math.min(r, BOARD_ROWS - 1 - r);
      const colBorder = Math.min(c, BOARD_COLS - 1 - c);
      const distBorder = Math.min(rowBorder, colBorder);
      const distCard = nearestCardDist(r, c);
      // Off any border first, then away from other cards, then most central —
      // so singles land in open, central space rather than hugging an edge.
      const score = distBorder * 1000 + Math.min(distCard, 5) * 10 + (rowBorder + colBorder);
      if (!best || score > best.score) best = { r, c, score };
    }
  }
  return best;
}

console.log('Boxcars loaded.');
