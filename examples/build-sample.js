// Builds examples/sample.json: a few famous public games, analysed with Stockfish, so the report can be
// tried without a Chess.com account:  node src/cli.js --demo
// The clock times are GENERATED for the demo (the original games have none), everything else is real.
const fs = require('fs');
const path = require('path');
const { Chess } = require('chess.js');
const { analyzePgn } = require('../src/chess-analysis');

const GAMES = [
  { name: 'Opera Game, Paris 1858', color: 'white', result: 'win', opening: 'Philidor Defense', rating: 1180,
    san: '1.e4 e5 2.Nf3 d6 3.d4 Bg4 4.dxe5 Bxf3 5.Qxf3 dxe5 6.Bc4 Nf6 7.Qb3 Qe7 8.Nc3 c6 9.Bg5 b5 10.Nxb5 cxb5 11.Bxb5+ Nbd7 12.O-O-O Rd8 13.Rxd7 Rxd7 14.Rd1 Qe6 15.Bxd7+ Nxd7 16.Qb8+ Nxb8 17.Rd8#' },
  { name: 'The Immortal Game, London 1851', color: 'black', result: 'loss', opening: 'Kings Gambit Accepted', rating: 1185,
    san: '1.e4 e5 2.f4 exf4 3.Bc4 Qh4+ 4.Kf1 b5 5.Bxb5 Nf6 6.Nf3 Qh6 7.d3 Nh5 8.Nh4 Qg5 9.Nf5 c6 10.g4 Nf6 11.Rg1 cxb5 12.h4 Qg6 13.h5 Qg5 14.Qf3 Ng8 15.Bxf4 Qf6 16.Nc3 Bc5 17.Nd5 Qxb2 18.Bd6 Bxg1 19.e5 Qxa1+ 20.Ke2 Na6 21.Nxg7+ Kd8 22.Qf6+ Nxf6 23.Be7#' },
  { name: 'The Evergreen Game, Berlin 1852', color: 'black', result: 'loss', opening: 'Italian Game Evans Gambit', rating: 1190,
    san: '1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.b4 Bxb4 5.c3 Ba5 6.d4 exd4 7.O-O d3 8.Qb3 Qf6 9.e5 Qg6 10.Re1 Nge7 11.Ba3 b5 12.Qxb5 Rb8 13.Qa4 Bb6 14.Nbd2 Bb7 15.Ne4 Qf5 16.Bxd3 Qh5 17.Nf6+ gxf6 18.exf6 Rg8 19.Rad1 Qxf3 20.Rxe7+ Nxe7 21.Qxd7+ Kxd7 22.Bf5+ Ke8 23.Bd7+ Kf8 24.Bxe7#' },
  { name: 'Legal Trap, Paris 1750', color: 'white', result: 'win', opening: 'Philidor Defense', rating: 1195,
    san: '1.e4 e5 2.Nf3 d6 3.Bc4 Bg4 4.Nc3 g6 5.Nxe5 Bxd1 6.Bxf7+ Ke7 7.Nd5#' },
  { name: 'Lasker vs Thomas, London 1912', color: 'white', result: 'win', opening: 'Dutch Defense', rating: 1205,
    san: '1.d4 e6 2.Nf3 f5 3.Nc3 Nf6 4.Bg5 Be7 5.Bxf6 Bxf6 6.e4 fxe4 7.Nxe4 b6 8.Ne5 O-O 9.Bd3 Bb7 10.Qh5 Qe7 11.Qxh7+ Kxh7 12.Nxf6+ Kh6 13.Neg4+ Kg5 14.h4+ Kf4 15.g3+ Kf3 16.Be2+ Kg2 17.Rh2+ Kg1 18.Kd2#' },
  { name: 'Reti vs Tartakower, Vienna 1910', color: 'white', result: 'win', opening: 'Caro-Kann Defense', rating: 1215,
    san: '1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Nf6 5.Qd3 e5 6.dxe5 Qa5+ 7.Bd2 Qxe5 8.O-O-O Nxe4 9.Qd8+ Kxd8 10.Bg5+ Kc7 11.Bd8#' },
  { name: 'Byrne vs Fischer, New York 1956', color: 'white', result: 'loss', opening: 'Grunfeld Defense', rating: 1200,
    san: '1.Nf3 Nf6 2.c4 g6 3.Nc3 Bg7 4.d4 O-O 5.Bf4 d5 6.Qb3 dxc4 7.Qxc4 c6 8.e4 Nbd7 9.Rd1 Nb6 10.Qc5 Bg4 11.Bg5 Na4 12.Qa3 Nxc3 13.bxc3 Nxe4 14.Bxe7 Qb6 15.Bc4 Nxc3 16.Bc5 Rfe8+ 17.Kf1 Be6 18.Bxb6 Bxc4+ 19.Kg1 Ne2+ 20.Kf1 Nxd4+ 21.Kg1 Ne2+ 22.Kf1 Nc3+ 23.Kg1 axb6 24.Qb4 Ra4 25.Qxb6 Nxd1 26.h3 Rxa2 27.Kh2 Nxf2 28.Re1 Rxe1 29.Qd8+ Bf8 30.Nxe1 Bd5 31.Nf3 Ne4 32.Qb8 b5 33.h4 h5 34.Ne5 Kg7 35.Kg1 Bc5+ 36.Kf1 Ng3+ 37.Ke1 Bb4+ 38.Kd1 Bb3+ 39.Kc1 Ne2+ 40.Kb1 Nc3+ 41.Kc1 Rc2#' },
];

// the same pseudo-random numbers every time, so the sample file is reproducible
let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

function withClocks(sans, lastTimeTrouble) {
  const clk = [180, 180];
  let out = '';
  sans.forEach((san, i) => {
    const side = i % 2;
    const base = i < 10 ? 5 : 2.6;
    let spent = base * (0.4 + rnd() * 1.4);
    if (lastTimeTrouble && i > sans.length - 24) spent = 0.4 + rnd() * 0.9;       // short on time at the end
    clk[side] = Math.max(1, clk[side] - spent);
    const c = clk[side];
    const stamp = `${Math.floor(c / 3600)}:${String(Math.floor((c % 3600) / 60)).padStart(2, '0')}:${(c % 60).toFixed(1).padStart(4, '0')}`;
    out += `${side === 0 ? `${i / 2 + 1}. ` : ''}${san} {[%clk ${stamp}]} `;
  });
  return out.trim();
}

(async () => {
  const games = [], analyses = [];
  let t = 1735000000;
  for (const [i, def] of GAMES.entries()) {
    const chess = new Chess();
    const sans = [];
    for (const tok of def.san.replace(/\d+\.(\.\.)?/g, ' ').split(/\s+/).filter(Boolean)) { sans.push(chess.move(tok).san); }
    const pgn = `[Event "${def.name}"]\n[Result "${def.color === 'white' ? (def.result === 'win' ? '1-0' : '0-1') : (def.result === 'win' ? '0-1' : '1-0')}"]\n\n${withClocks(sans, def.result === 'loss')} *`;
    const url = `https://example.org/sample/${i + 1}`;
    t += 86400 * 3;
    games.push({ url, t, time_class: 'rapid', time_control: '180', color: def.color, opponent: 'sample-opponent', my_rating: def.rating, result: def.result, how: def.result === 'win' ? 'win' : 'checkmated', accuracy: null, opening: def.opening, pgn, title: def.name });
    process.stdout.write(`Analysing ${def.name} … `);
    const r = await analyzePgn(pgn, { movetime: 200 });
    analyses.push({ url, my_color: def.color, acc_white: r.accuracy.white, acc_black: r.accuracy.black, data: { start: r.start, moves: r.moves, counts: r.counts } });
    console.log('done');
  }
  fs.writeFileSync(path.join(__dirname, 'sample.json'), JSON.stringify({ note: 'Famous public games, analysed with Stockfish. Clock times are generated for the demo.', games, analyses }));
  console.log(`Wrote examples/sample.json (${games.length} games)`);
})().catch((e) => { console.error(e); process.exit(1); });
