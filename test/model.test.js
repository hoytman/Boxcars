const { test } = require('node:test');
const assert = require('node:assert/strict');
const { api, SP, HE, C, Jk } = require('./helpers/game');

test('buildDeck: 54 unique cards, 52 rank/suit + 2 jokers', () => {
  const deck = api.buildDeck();
  assert.equal(deck.length, 54);
  assert.equal(deck.filter((c) => c.isJoker).length, 2);

  const faces = deck.filter((c) => !c.isJoker).map((c) => c.rank + c.suit);
  assert.equal(faces.length, 52);
  assert.equal(new Set(faces).size, 52, 'every non-joker rank/suit is unique');

  const ids = deck.map((c) => c.id);
  assert.equal(new Set(ids).size, 54, 'every card has a unique id');
});

test('Card: label and colour', () => {
  assert.equal(C('7', SP).label, '7' + SP);
  assert.equal(C('7', HE).isRed, true, 'hearts are red');
  assert.equal(C('7', SP).isRed, false, 'spades are black');
});

test('shuffle: preserves the multiset (a permutation)', () => {
  const deck = api.buildDeck();
  const before = deck.map((c) => c.id).sort();
  const after = api.shuffle(deck).map((c) => c.id).sort();
  assert.deepEqual(after, before);
});

test('mod13: wraps cyclically (K and A are adjacent)', () => {
  assert.equal(api.mod13(0), 0);
  assert.equal(api.mod13(13), 0);
  assert.equal(api.mod13(-1), 12);
  assert.equal(api.mod13(14), 1);
});

test('effRank: normal card, wild joker, valued joker', () => {
  assert.equal(api.effRank(C('A', SP)), 0);
  assert.equal(api.effRank(C('K', SP)), 12);
  assert.equal(api.effRank(null), null);

  const j = Jk();
  assert.equal(api.effRank(j), null, 'a wild joker has no rank');
  j.value = 5;
  assert.equal(api.effRank(j), 5, 'a valued joker takes its value');
});

test('dealPlayer: 5-card hand, rest to the draw pile', () => {
  const deck = api.buildDeck();
  const p = api.dealPlayer(deck.slice(0, 27));
  assert.equal(p.hand.length, 5);
  assert.equal(p.draw.length, 22);
  assert.equal(p.score, 0);
});

test('startGame: deals each mode correctly and clears the board', () => {
  api.startGame(2);
  assert.deepEqual(api.playerOrder, ['p1', 'p2']);
  assert.equal(api.players.p1.hand.filter(Boolean).length, 5);
  assert.equal(api.players.p1.draw.length, 22);
  assert.equal(api.currentPlayer, 'p1');
  assert.equal(api.vsComp, false, 'a plain game is not vs the computer');
  assert.ok(api.board.flat().every((c) => c === null), 'board starts empty');

  api.startGame(3);
  assert.deepEqual(api.playerOrder, ['p1', 'p2', 'p3']);
  assert.equal(api.players.p3.draw.length, 13); // (13 + 5) * 3 = 54

  api.startGame(1);
  assert.deepEqual(api.playerOrder, ['p1']);
  assert.equal(api.players.p1.draw.length, 49); // 54 - 5
});

test('playerName/playerFull: computer is labelled Com/Comp in Vs Comp', () => {
  api.startGame(2);
  api.vsComp = false;
  assert.equal(api.playerName('p2'), 'P2');
  assert.equal(api.playerFull('p2'), 'Player 2');

  api.vsComp = true;
  assert.equal(api.playerName('p2'), 'Com');
  assert.equal(api.playerFull('p2'), 'Comp');
  assert.equal(api.playerName('p1'), 'P1', 'the human is unaffected');
});
