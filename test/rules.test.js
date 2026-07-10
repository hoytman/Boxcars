const { test } = require('node:test');
const assert = require('node:assert/strict');
const { api, SP, HE, DI, CL, C, Jk, blankBoard, placeRun } = require('./helpers/game');

// validateRun takes a full row array plus the start/end columns of one run.
function runOf(cards) {
  const row = Array(api.BOARD_COLS).fill(null);
  cards.forEach((c, i) => { row[i] = c; });
  return { row, s: 0, e: cards.length - 1 };
}

test('validateRun: accepts an ascending consecutive run', () => {
  const { row, s, e } = runOf([C('5', SP), C('6', HE), C('7', CL)]);
  assert.ok(api.validateRun(row, s, e));
});

test('validateRun: rejects a non-consecutive run', () => {
  const { row, s, e } = runOf([C('5', SP), C('7', SP)]);
  assert.equal(api.validateRun(row, s, e), null);
});

test('validateRun: A may follow K (cyclic)', () => {
  const { row, s, e } = runOf([C('K', SP), C('A', HE)]);
  assert.ok(api.validateRun(row, s, e), 'K then A is a legal wrap');
});

test('validateRun: rejects a run longer than 13', () => {
  const cards = api.RANKS.map((r) => C(r, SP)).concat(C('A', HE)); // 14 cards
  const { row, s, e } = runOf(cards);
  assert.equal(api.validateRun(row, s, e), null);
});

test('validateRun: assigns a joker its rank from fixed neighbours', () => {
  const { row, s, e } = runOf([C('5', SP), Jk(), C('7', SP)]);
  const res = api.validateRun(row, s, e);
  assert.ok(res);
  const a = res.assignments.find((x) => x.card.isJoker);
  assert.equal(a.value, api.RANKS.indexOf('6'), 'the joker becomes a 6');
});

test('validateRun: two lone jokers stay wild (no fixed base)', () => {
  const { row, s, e } = runOf([Jk(), Jk()]);
  const res = api.validateRun(row, s, e);
  assert.ok(res);
  assert.ok(res.assignments.every((x) => x.value === null), 'both jokers remain rankless');
});

test('canReplace: only same rank AND a score improvement', () => {
  api.board = blankBoard();
  // Run 5♠ 6♠ 7♣ 8♥ — the 7♣ (worth 3) can be improved by a 7♠ (worth 6).
  placeRun(api.board, 2, 0, [C('5', SP), C('6', SP), C('7', CL), C('8', HE)]);
  const target = api.board[2][2]; // 7♣

  assert.equal(api.canReplace(C('7', SP), target, 2, 2), true, '7♠ (worth 6) improves 7♣');
  assert.equal(api.canReplace(C('8', SP), target, 2, 2), false, 'different rank');
  assert.equal(api.canReplace(C('7', DI), target, 2, 2), false, '7♦ (also worth 3) is no better');
});

test('canReplace: any same-rank card may replace a joker', () => {
  api.board = blankBoard();
  const j = Jk(); j.value = api.RANKS.indexOf('6');
  placeRun(api.board, 1, 0, [C('5', SP), j, C('7', SP)]);
  assert.equal(api.canReplace(C('6', HE), api.board[1][1], 1, 1), true);
  assert.equal(api.canReplace(C('7', HE), api.board[1][1], 1, 1), false, 'wrong rank');
});

test('evaluateMove: a hand card validly extends a run, but not onto a card', () => {
  api.board = blankBoard();
  placeRun(api.board, 2, 3, [C('5', SP), C('6', SP)]); // cols 3-4
  const seven = C('7', SP);
  api.dragging = { fromHand: true, cards: [{ card: seven, offset: 0 }], ids: new Set([seven.id]) };

  assert.equal(api.evaluateMove(2, 5).valid, true, 'extends the run to the right');
  assert.equal(api.evaluateMove(2, 8).valid, true, 'lands as a lone single');
  assert.equal(api.evaluateMove(2, 3).valid, false, 'cannot drop onto an occupied cell');

  const four = C('4', HE); // rank 4 cannot sit right of a 6
  api.dragging = { fromHand: true, cards: [{ card: four, offset: 0 }], ids: new Set([four.id]) };
  assert.equal(api.evaluateMove(2, 5).valid, false, 'a 4 does not continue ...5,6');
  api.dragging = null;
});

test('updateOwnership: lone cards are unowned; grouped cards join the current player', () => {
  api.startGame(2);
  api.currentPlayer = 'p2';
  api.board = blankBoard();
  const lone = C('9', HE);          // a single
  const g1 = C('5', SP);            // a two-card group, initially unowned
  const g2 = C('6', SP);
  api.board[2][10] = lone;
  placeRun(api.board, 4, 2, [g1, g2]);

  api.updateOwnership();
  assert.equal(lone.owner, null, 'a lone card is ownerless');
  assert.equal(g1.owner, 'p2', 'a grouped unowned card is claimed by the current player');
  assert.equal(g2.owner, 'p2');
});
