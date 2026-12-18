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

const { clockTimes, timeControl, moveTimes } = require('../src/coach');

const CLOCKED = '[Event "x"]\n\n1. e4 {[%clk 0:09:58.3]} 1... e5 {[%clk 0:09:57.0]} 2. Nf3 {[%clk 0:09:50.1]} 2... Nc6 {[%clk 0:09:40]} 3. Bb5 {[%clk 0:09:30.5]} 3... a6 {[%clk 0:09:20]} *';

test('clockTimes reads the remaining time after every move', () => {
  assert.deepStrictEqual(clockTimes(CLOCKED), [598.3, 597, 590.1, 580, 570.5, 560]);
  assert.deepStrictEqual(clockTimes('1. e4 e5 *'), []);
});

test('timeControl understands base and increment, ignores daily games', () => {
  assert.deepStrictEqual(timeControl('600'), { base: 600, inc: 0 });
  assert.deepStrictEqual(timeControl('180+2'), { base: 180, inc: 2 });
  assert.strictEqual(timeControl('1/86400'), null);
});

test('moveTimes: time spent is the clock drop plus the increment', () => {
  const mt = moveTimes(CLOCKED, '600');
  assert.strictEqual(mt.length, 6);
  assert.ok(Math.abs(mt[0].spent - 1.7) < 1e-9);      // first move: 600 - 598.3
  assert.ok(Math.abs(mt[2].spent - 8.2) < 1e-9);      // 598.3 - 590.1
  assert.ok(Math.abs(mt[4].spent - 19.6) < 1e-9);
  assert.strictEqual(moveTimes('1. e4 e5 *', '600'), null);
  assert.ok(Math.abs(moveTimes(CLOCKED, "600+5")[2].spent - 13.2) < 1e-9);
});

// 10 games where the quick moves are the mistakes: the report must notice
function timedGame(i) {
  const g = new Chess();
  const sans = ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O', 'h3', 'Nb8', 'd4', 'Nbd7'];
  const clk = [600, 600];
  let txt = '';
  const moves = [];
  sans.forEach((s, k) => {
    const m = g.move(s);
    const side = k % 2;
    const quick = k > 12;
    clk[side] -= quick ? 1 : 6;
    txt += `${side === 0 ? `${k / 2 + 1}. ` : ''}${s} {[%clk 0:${String(Math.floor(clk[side] / 60)).padStart(2, '0')}:${String(Math.floor(clk[side] % 60)).padStart(2, '0')}.0]} `;
    const bad = quick && k % 4 === 0;
    moves.push({ ply: k + 1, color: side === 0 ? 'white' : 'black', san: m.san, from: m.from, to: m.to, fen: g.fen(), eval: bad ? -300 : 20, mate: null, loss: bad ? 25 : 1, accuracy: bad ? 30 : 95, class: bad ? 'blunder' : 'best', bestSan: 'a3', bestUci: bad ? 'a2a3' : null });
  });
  const url = `https://example.test/game/${i}`;
  return {
    g: { url, t: 1700000000 + i * 86400, time_class: 'rapid', time_control: '600', color: 'white', result: i % 2 ? 'win' : 'loss', how: i % 4 === 0 ? 'timeout' : 'checkmated', my_rating: 900 + i, accuracy: 70, opponent: `o${i}`, opening: 'Ruy Lopez', pgn: `[Event "x"]\n\n${txt}*` },
    a: { url, my_color: 'white', acc_white: 70, acc_black: 60, data: { start: { fen: START, eval: 20 }, moves } },
  };
}

test('buildCoach: time management shows quick moves as the costly ones', () => {
  const all = [...Array(10)].map((_, i) => timedGame(i));
  const coach = buildCoach(all.map((x) => x.g), all.map((x) => x.a), '', { lang: 'en' });
  assert.ok(coach.time, 'time section exists');
  assert.strictEqual(coach.time.timeouts, 3);
  const [rush, mid] = coach.time.bySpent;
  assert.ok(rush.moves > 0 && mid.moves > 0);
  assert.ok(rush.badPct > mid.badPct, 'moves under 3 s go wrong more often');
  assert.ok(coach.advice.some((a) => /under 3 seconds/.test(a.text)), 'advice mentions the rushed moves');
  assert.ok(coach.advice.some((a) => /lost on time 3 times/.test(a.text)));
});

test('buildCoach: no time section without clocks', () => {
  const g = { url: 'u', t: 1, time_class: 'rapid', time_control: '600', color: 'white', result: 'win', my_rating: 900, opening: '', pgn: '1. e4 e5 *' };
  const a = { url: 'u', my_color: 'white', acc_white: 80, acc_black: 70, data: { start: { fen: START, eval: 20 }, moves: [] } };
  assert.strictEqual(buildCoach([g], [a], '', { lang: 'en' }).time, null);
});
