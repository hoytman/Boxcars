// Test harness for Boxcars.
//
// script.js is a browser script (globals, no exports) that touches the DOM at
// load time. This loader stubs just enough of the DOM, runs the file, and
// exposes its internal functions/state through a plain object so the Node test
// runner can exercise the game logic directly — no browser required.
//
// Every mutable module variable is exposed as a get/set property; functions and
// constants are exposed by reference. Rendering is a no-op (the stubbed DOM),
// so tests drive and inspect the model, not pixels.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

// A DOM element that supports every method/property script.js pokes at, all
// no-ops. Enough to load and render without throwing.
function stubEl() {
  const el = {
    classList: { add() {}, remove() {}, contains() { return false; } },
    style: {},
    dataset: {},
    draggable: false,
    set innerHTML(_v) {},
    get innerHTML() { return ''; },
    set textContent(_v) {},
    get textContent() { return ''; },
    append() {},
    appendChild(c) { return c; },
    addEventListener() {},
    removeEventListener() {},
    querySelector() { return stubEl(); },
    querySelectorAll() { return []; },
    remove() {},
  };
  return el;
}

function loadGame() {
  global.document = {
    createElement() { return stubEl(); },
    getElementById() { return stubEl(); },
    querySelector() { return stubEl(); },
    querySelectorAll() { return []; },
    body: stubEl(),
  };
  global.localStorage = { getItem() { return null; }, setItem() {} };
  global.setTimeout = () => {}; // turns are driven synchronously by the tests

  // The names to surface. Mutable `let`s get get/set; the rest are by reference.
  const mutable = [
    'mode', 'deck', 'players', 'playerOrder', 'currentPlayer', 'cardsById',
    'board', 'gameOver', 'vsComp', 'compLevel', 'computerThinking', 'compTurn',
    'dragging', 'nextCardId',
  ];
  const refs = [
    'Card', 'RANKS', 'SUITS', 'JOKER_SUIT', 'buildDeck', 'shuffle', 'HAND_SIZE',
    'DECK_CELLS', 'dealPlayer', 'PLAYER_NAME', 'PLAYER_FULL', 'playerName',
    'playerFull', 'BOARD_COLS', 'BOARD_ROWS', 'cardText', 'findOnBoard',
    'getGroup', 'startDrag', 'mod13', 'effRank', 'cellCard', 'validateRun',
    'evaluateMove', 'canReplace', 'pairPoints', 'scoreCardAt', 'cardScore',
    'computePlayerScore', 'unplayedCount', 'finalScore', 'updateOwnership',
    'applyMove', 'doReplacement', 'refillHand', 'startGame', 'endTurn',
    'MAX_AI_ACTIONS', 'COMP_DECK_JOKER_THRESHOLD', 'WEAK_JOKER_EARLY',
    'WEAK_SUBOPTIMAL', 'WEAK_LOWFIRST', 'WEAK_STOP', 'chance', 'randInt',
    'pickCandidate', 'startVsComp', 'startVsCompPlus', 'startVsCompGame',
    'runComputerTurn', 'computerDoOneAction', 'aiApplyHandPlace', 'aiMoveRun',
    'runBaseCards', 'makeRun', 'findRunAt', 'boardRuns', 'matchQuality',
    'replaceGain', 'stripClearance', 'findEmptyStrip', 'cardFitsRun',
    'replaceOpponentJoker', 'doMerge', 'doReplacementTier', 'doGroupPlayTier',
    'relocateRunForAdjacency', 'doSingle', 'nearestCardDist', 'farEmptyCell',
  ];

  const shim =
    '\n;globalThis.__game = {' +
    mutable
      .map((n) => `get ${n}(){return ${n};}, set ${n}(v){${n}=v;}`)
      .join(', ') +
    ',' +
    refs.map((n) => `${n}`).join(', ') +
    '};';

  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'script.js'), 'utf8');

  // Silence the one-line load banner while we run the file.
  const realLog = console.log;
  console.log = () => {};
  try {
    vm.runInThisContext(src + shim, { filename: 'script.js' });
  } finally {
    console.log = realLog;
  }
  return globalThis.__game;
}

// Load once for this test file's process (node --test isolates files, and
// top-level `let`/`const` can't be redeclared in a realm — so load a single time).
const api = loadGame();

// ---- Convenience builders --------------------------------------------------
const [SP, HE, DI, CL] = api.SUITS; // ♠ ♥ ♦ ♣

const C = (rank, suit) => new api.Card(rank, suit);
const Jk = () => new api.Card('J', api.JOKER_SUIT, true);

function blankBoard() {
  return Array.from({ length: api.BOARD_ROWS }, () => Array(api.BOARD_COLS).fill(null));
}

// Place `cards` left-to-right starting at (r, cStart).
function placeRun(board, r, cStart, cards) {
  cards.forEach((card, i) => { board[r][cStart + i] = card; });
  return board;
}

// Give the computer (P2) a fresh scenario.
function setupComputer(board, hand, drawCount, level = 'strong') {
  api.board = board;
  api.players.p2.hand = hand.concat(Array(Math.max(0, 5 - hand.length)).fill(null)).slice(0, 5);
  api.players.p2.draw = Array.from({ length: drawCount }, () => C('2', CL));
  api.currentPlayer = 'p2';
  api.vsComp = true;
  api.compLevel = level;
  api.compTurn = { jokersEarly: false, keepCards: 1 };
}

// Is every run on the board a legal ascending sequence? Returns null or a reason.
function boardLegal() {
  const b = api.board;
  for (let r = 0; r < api.BOARD_ROWS; r++) {
    let c = 0;
    while (c < api.BOARD_COLS) {
      if (!b[r][c]) { c++; continue; }
      let e = c;
      while (e + 1 < api.BOARD_COLS && b[r][e + 1]) e++;
      if (!api.validateRun(b[r], c, e)) return `illegal run at row ${r}, cols ${c}-${e}`;
      c = e + 1;
    }
  }
  return null;
}

// Run the computer's whole turn synchronously (mirrors runComputerTurn, including
// the weak player's early-stop and keep-cards mood). Returns stats for the turn.
function driveComputerTurn(level, maxSteps = 300) {
  api.compLevel = level;
  api.vsComp = true;
  api.computerThinking = true;
  api.compTurn = {
    jokersEarly: level === 'weak' && api.chance(api.WEAK_JOKER_EARLY),
    keepCards: 2 + api.randInt(2),
  };
  let steps = 0;
  let illegal = null;
  while (steps < maxSteps) {
    const bail = level === 'weak' && steps > 0 && api.chance(api.WEAK_STOP);
    if (!bail && api.computerDoOneAction()) {
      illegal = boardLegal();
      if (illegal) break;
      steps++;
    } else break;
  }
  api.computerThinking = false;
  return { steps, illegal, terminated: steps < maxSteps };
}

// A random but legal-ish board of a few ascending runs (for fuzzing).
function randomBoard() {
  const b = blankBoard();
  const nRuns = api.randInt(6);
  for (let i = 0; i < nRuns; i++) {
    const r = api.randInt(api.BOARD_ROWS);
    const len = 1 + api.randInt(5);
    const start = api.randInt(api.BOARD_COLS - len);
    let free = true;
    for (let k = -1; k <= len; k++) {
      const cc = start + k;
      if (cc >= 0 && cc < api.BOARD_COLS && b[r][cc]) free = false;
    }
    if (!free) continue;
    const baseRank = api.randInt(13);
    for (let k = 0; k < len; k++) {
      const card = C(api.RANKS[(baseRank + k) % 13], api.SUITS[api.randInt(4)]);
      card.owner = len === 1 ? null : (api.randInt(2) ? 'p1' : 'p2');
      b[r][start + k] = card;
    }
  }
  return b;
}

function randomHandCard() {
  if (api.randInt(18) === 0) return Jk();
  return C(api.RANKS[api.randInt(13)], api.SUITS[api.randInt(4)]);
}

module.exports = {
  api, SP, HE, DI, CL, C, Jk,
  blankBoard, placeRun, setupComputer, boardLegal,
  driveComputerTurn, randomBoard, randomHandCard,
};
