const test = require('node:test');
const assert = require('node:assert');
const { Chess } = require('chess.js');
const { buildCoach, openingFamily, phaseOf, sanTokens, matchSystems } = require('../src/coach');

const START = new Chess().fen();

test('openingFamily shortens long Chess.com names', () => {
  assert.strictEqual(openingFamily('Sicilian Defense Open Najdorf Variation'), 'Sicilian Defense');
  assert.strictEqual(openingFamily('Kings Pawn Opening Leonardis Variation'), 'Kings Pawn Opening');
  assert.strictEqual(openingFamily(''), 'Neznámé zahájení');
});

test('phaseOf: opening by move number, endgame by material', () => {
  assert.strictEqual(phaseOf(10, START), 'opening');
  assert.strictEqual(phaseOf(30, START), 'middle');
  assert.strictEqual(phaseOf(30, '8/8/8/4k3/8/8/4K3/R7 w - - 0 1'), 'endgame');
});

test('sanTokens strips tags, clocks and move numbers', () => {
  const pgn = '[Event "x"]\n\n1. e4 {[%clk 0:03:00]} e5 2. Nf3 Nc6 1-0';
  assert.deepStrictEqual(sanTokens(pgn), ['e4', 'e5', 'Nf3', 'Nc6']);
});

const setup = ['e2e3', 'b2b3', 'g2g3', 'c1b2', 'f1g2', 'd2d4'].map((k) => ({ from: k.slice(0, 2), to: k.slice(2, 4) }));
const g1 = { url: 'a', t: 1, color: 'white', result: 'win', accuracy: 80, pgn: '1. e3 e6 2. b3 b6 3. g3 g6 4. Bb2 Bb7 5. Bg2 Bg7 6. d4 d5' };
const g2 = { url: 'b', t: 2, color: 'white', result: 'loss', accuracy: 60, pgn: '1. d3 d6 2. g3 g6 3. b3 b6 4. Bg2 Bg7 5. Bb2 Bb7 6. e4 e5' }; // mirrored centre pawns
const g3 = { url: 'c', t: 3, color: 'black', result: 'win', pgn: '1. e4 e5' };

test('matchSystems: order does not matter, mirroring is optional', () => {
  const on = matchSystems([g1, g2, g3], [{ id: 's', color: 'white', setup, mirror: true }]).s;
  assert.strictEqual(on.games, 2);
  assert.strictEqual(on.win, 1);
  const off = matchSystems([g1, g2, g3], [{ id: 's', color: 'white', setup, mirror: false }]).s;
  assert.strictEqual(off.games, 1);
});

test('buildCoach turns a blunder into a puzzle from the position before the move', () => {
  const g = new Chess();
  const m1 = g.move('e4');
  const afterE4 = g.fen();
  const analysis = {
    url: 'u', my_color: 'black', acc_white: 90, acc_black: 50,
    data: {
      start: { fen: START, eval: 20 },
      moves: [
        { ply: 1, color: 'white', san: 'e4', from: m1.from, to: m1.to, fen: afterE4, eval: 30, mate: null, loss: 0, accuracy: 99, class: 'best', bestSan: null, bestUci: null },
        { ply: 2, color: 'black', san: 'a6', from: 'a7', to: 'a6', fen: 'x', eval: 150, mate: null, loss: 12, accuracy: 40, class: 'mistake', bestSan: 'e5', bestUci: 'e7e5' },
      ],
      counts: {},
    },
  };
  const game = { url: 'u', t: 1, color: 'black', result: 'loss', my_rating: 800, time_class: 'rapid', opening: 'Kings Pawn Opening', opponent: 'x' };
  const c = buildCoach([game], [analysis]);
  assert.strictEqual(c.puzzles.length, 1);
  assert.strictEqual(c.puzzles[0].fen, afterE4);
  assert.strictEqual(c.puzzles[0].bestUci, 'e7e5');
  assert.strictEqual(c.counts.mistake, 1);
});
