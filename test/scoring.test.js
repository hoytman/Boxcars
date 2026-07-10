const { test } = require('node:test');
const assert = require('node:assert/strict');
const { api, SP, HE, DI, CL, C, Jk, blankBoard, placeRun } = require('./helpers/game');

test('pairPoints: +5 same suit, +2 same colour, +1 different colour', () => {
  assert.equal(api.pairPoints(C('5', SP), C('6', SP)), 5, 'same suit');
  assert.equal(api.pairPoints(C('5', SP), C('6', CL)), 2, 'both black, different suit');
  assert.equal(api.pairPoints(C('5', HE), C('6', DI)), 2, 'both red, different suit');
  assert.equal(api.pairPoints(C('5', SP), C('6', HE)), 1, 'different colour');
});

test('scoreCardAt: matches the rulebook example 5♠ 6♠ 7♣ 8♥', () => {
  // From "How to Play": 5♠=5, 6♠=7 (2+5), 7♣=3 (1+2), 8♥=1.
  api.board = blankBoard();
  placeRun(api.board, 2, 3, [C('5', SP), C('6', SP), C('7', CL), C('8', HE)]);
  assert.equal(api.scoreCardAt(api.board[2][3], 2, 3), 5, '5♠');
  assert.equal(api.scoreCardAt(api.board[2][4], 2, 4), 7, '6♠');
  assert.equal(api.scoreCardAt(api.board[2][5], 2, 5), 3, '7♣');
  assert.equal(api.scoreCardAt(api.board[2][6], 2, 6), 1, '8♥');
});

test('scoreCardAt: capped at 10 (both neighbours same suit)', () => {
  api.board = blankBoard();
  placeRun(api.board, 1, 0, [C('5', SP), C('6', SP), C('7', SP)]);
  assert.equal(api.scoreCardAt(api.board[1][1], 1, 1), 10, 'middle card: 5 + 5 = 10');
});

test('scoreCardAt: jokers never score', () => {
  api.board = blankBoard();
  const j = Jk();
  j.value = 5; // acts as a 6 in the run
  placeRun(api.board, 0, 0, [C('5', SP), j, C('7', SP)]);
  assert.equal(api.scoreCardAt(j, 0, 1), 0, 'a joker is always worth 0 on the board');
});

test('scoreCardAt: a full 13-card group wraps at the edges', () => {
  api.board = blankBoard();
  const spades = api.RANKS.map((r) => C(r, SP)); // A..K all spades
  placeRun(api.board, 3, 0, spades);
  // Without wrap the A (left edge) would see only the 2 → 5. With wrap it also
  // neighbours the K → 5 + 5, capped at 10.
  assert.equal(api.scoreCardAt(api.board[3][0], 3, 0), 10, 'edge card wraps to the other edge');
});

test('computePlayerScore: owned card scores plus 40 per owned joker', () => {
  api.startGame(2);
  api.board = blankBoard();
  const a = C('5', SP); a.owner = 'p1';
  const b = C('6', SP); b.owner = 'p1';
  const j = Jk(); j.value = api.RANKS.indexOf('7'); j.owner = 'p2';
  placeRun(api.board, 2, 0, [a, b, j]);
  // p1 owns 5♠ (neighbour 6♠ → 5) and 6♠ (neighbours 5♠ + joker → 5 + 0 = 5).
  assert.equal(api.computePlayerScore('p1'), 10);
  assert.equal(api.computePlayerScore('p2'), 40, 'a joker on the board is worth 40 to its owner');
});

test('unplayedCount / finalScore: -5 per card still held', () => {
  api.startGame(2);
  api.board = blankBoard();
  const a = C('5', SP); a.owner = 'p1';
  const b = C('6', SP); b.owner = 'p1';
  placeRun(api.board, 2, 0, [a, b]);
  // Fresh 2-player deal: 5 in hand + 22 in the draw pile = 27 unplayed.
  assert.equal(api.unplayedCount('p1'), 27);
  assert.equal(api.finalScore('p1'), 10 - 5 * 27);
});
