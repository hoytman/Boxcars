const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  api, SP, HE, DI, CL, C, Jk,
  blankBoard, placeRun, setupComputer, boardLegal,
  driveComputerTurn, randomBoard, randomHandCard,
} = require('./helpers/game');

// --- The core invariant: the computer never makes an illegal move, and always
// finishes its turn (no infinite loop / no action that reports false progress).
for (const level of ['strong', 'weak']) {
  test(`AI (${level}): 300 random turns are always legal and terminate`, () => {
    api.startGame(2);
    for (let t = 0; t < 300; t++) {
      api.board = randomBoard();
      const hand = Array.from({ length: 3 + api.randInt(3) }, randomHandCard);
      setupComputer(api.board, hand, 10 + api.randInt(15), level);
      const r = driveComputerTurn(level);
      assert.equal(r.illegal, null, `illegal move: ${r.illegal}`);
      assert.equal(r.terminated, true, 'the turn must terminate under the cap');
    }
  });
}

test('AI: replacing an opponent-owned joker is the top priority', () => {
  api.startGame(2);
  const j = Jk(); j.value = api.RANKS.indexOf('6'); j.owner = 'p1'; // opponent's joker
  const board = blankBoard();
  placeRun(board, 1, 5, [C('5', SP), j, C('7', SP)]);
  setupComputer(board, [C('6', HE), C('2', DI)], 15, 'strong');

  assert.equal(api.computerDoOneAction(), true);
  assert.equal(api.board[1][6].isJoker, false, 'the joker was replaced');
  assert.equal(api.board[1][6].owner, 'p2', 'by a card the computer now owns');
  assert.ok(api.players.p2.hand.some((h) => h && h.isJoker), 'the joker returns to hand');
});

test('AI: merges two rank-compatible runs into one group', () => {
  api.startGame(2);
  const board = blankBoard();
  placeRun(board, 2, 2, [C('5', SP), C('6', SP)]);   // 5,6
  placeRun(board, 4, 9, [C('7', SP), C('8', SP)]);   // 7,8 — should join after 5,6
  setupComputer(board, [], 15, 'strong');

  assert.equal(api.doMerge(), true);
  assert.equal(boardLegal(), null);
  const runs = api.boardRuns();
  assert.ok(runs.some((r) => r.len === 4), 'the two runs became a single 4-card group');
});

test('AI (strong): holds jokers until the deck is down to 8', () => {
  const build = () => { const b = blankBoard(); placeRun(b, 2, 6, [C('5', SP), C('6', SP)]); return b; };
  const hasJokerOnBoard = () => api.board.flat().some((x) => x && x.isJoker);

  // Deck of 20 (> 8): the joker must stay in hand.
  setupComputer(build(), [Jk(), C('9', HE)], 20, 'strong');
  api.compTurn = { jokersEarly: false, keepCards: 1 };
  for (let i = 0; i < 20 && api.computerDoOneAction(); i++) {}
  assert.equal(hasJokerOnBoard(), false, 'deck > 8: joker held');
  assert.ok(api.players.p2.hand.some((h) => h && h.isJoker), 'joker still in hand');

  // Deck of 5 (<= 8): now the joker may be played (into the group, worth 40).
  setupComputer(build(), [Jk(), C('2', DI)], 5, 'strong');
  api.compTurn = { jokersEarly: false, keepCards: 1 };
  for (let i = 0; i < 20 && api.computerDoOneAction(); i++) {}
  assert.equal(hasJokerOnBoard(), true, 'deck <= 8: joker played');
});

test('AI: doSingle keeps 1 card (strong) but 2-3 cards (weak)', () => {
  const play = (level, keepCards) => {
    api.board = blankBoard();
    api.currentPlayer = 'p2';
    api.vsComp = true;
    api.compLevel = level;
    api.compTurn = { jokersEarly: false, keepCards };
    api.players.p2.hand = [C('3', SP), C('7', HE), C('9', DI), C('J', CL), null];
    let placed = 0;
    while (api.doSingle(api.players.p2.hand.filter(Boolean), 'p2')) placed++;
    return placed;
  };
  assert.equal(play('strong', 1), 3, 'strong empties from 4 down to 1 (plays 3)');
  assert.equal(play('weak', 3), 1, 'weak keeps 3 (plays only 1)');
});

test('AI: findEmptyStrip is central and isolated, never the top border', () => {
  api.board = blankBoard();
  const strip = api.findEmptyStrip(3, new Set());
  assert.ok(strip, 'a strip exists on an empty board');
  assert.ok(strip.r >= 2 && strip.r <= 3, `central row, got row ${strip.r}`);
  // Flanks must be clear so a relocated group cannot abut a neighbour.
  const left = strip.c - 1;
  const right = strip.c + 3;
  assert.ok(left < 0 || api.board[strip.r][left] === null, 'left flank clear');
  assert.ok(right >= api.BOARD_COLS || api.board[strip.r][right] === null, 'right flank clear');
});

test('AI: farEmptyCell prefers open, central space away from the border', () => {
  api.board = blankBoard();
  const spot = api.farEmptyCell();
  assert.ok(spot.r >= 2 && spot.r <= 3, `central row, got row ${spot.r}`);
  assert.ok(spot.c >= 2 && spot.c <= 12, `off the left/right border, got col ${spot.c}`);
});

test('AI: strong plays tighter than weak (fewer cards left, no wasted jokers)', () => {
  const sample = (level, turns) => {
    let cardsLeft = 0;
    let jokerPlays = 0;
    for (let t = 0; t < turns; t++) {
      const board = randomBoard();
      const hand = Array.from({ length: 4 + api.randInt(2) }, randomHandCard);
      setupComputer(board, hand, 12 + api.randInt(10), level); // deck > 8 the whole time
      const before = api.board.flat().filter((x) => x && x.isJoker).length;
      driveComputerTurn(level);
      const after = api.board.flat().filter((x) => x && x.isJoker).length;
      jokerPlays += after - before;
      cardsLeft += api.players.p2.hand.filter(Boolean).length;
    }
    return { avgCards: cardsLeft / turns, jokerPlays };
  };

  const strong = sample('strong', 1500);
  const weak = sample('weak', 1500);

  // Deterministic: with the deck always > 8, the strong player never spends a joker.
  assert.equal(strong.jokerPlays, 0, 'strong holds every joker while the deck is deep');
  // The weak player squanders jokers early (huge margin over 1500 turns).
  assert.ok(weak.jokerPlays > 0, 'weak plays jokers early');
  // The weak player lazily leaves more cards behind (~2.4 vs ~1.1).
  assert.ok(
    weak.avgCards > strong.avgCards + 0.3,
    `weak should hoard more cards (weak ${weak.avgCards.toFixed(2)} vs strong ${strong.avgCards.toFixed(2)})`
  );
});
