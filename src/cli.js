#!/usr/bin/env node
// Šachový trenér (CLI): stáhne partie z Chess.com, rozebere je Stockfishem a vypíše, kde děláš chyby.
//   node src/cli.js --user <chess.com username> --months 3 --limit 10 [--lang en|cs]
const fs = require('fs');
const path = require('path');
const { analyzePgn } = require('./chess-analysis');
const { buildCoach } = require('./coach');

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : def; };
const demo = process.argv.includes('--demo');
const user = demo ? 'demo' : String(arg('user', '')).toLowerCase();
const months = Number(arg('months', 3));
const limit = Number(arg('limit', 10)); // kolik nových partií rozebrat při jednom spuštění
const opening = arg('opening', '');
const lang = arg('lang', 'en') === 'cs' ? 'cs' : 'en';
if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log('Usage: blunder-lab --user <chess.com username> [--months 3] [--limit 10] [--opening "Sicilian Defense"] [--lang en|cs]\n       blunder-lab --demo        (report on 7 famous sample games, no Chess.com account needed)');
  process.exit(0);
}
if (!user) { console.error('Usage: node src/cli.js --user <chess.com username> [--months 3] [--limit 10] [--opening "Sicilian Defense"] [--lang en|cs]'); process.exit(1); }

const DATA = path.join(__dirname, '..', 'data');
const CACHE = path.join(DATA, `${user}-analysis.json`);
const UA = { 'User-Agent': 'blunder-lab (github.com/tibikkk/blunder-lab)' };
const DRAW = new Set(['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient']);
const result = (code) => (code === 'win' ? 'win' : DRAW.has(code) ? 'draw' : 'loss');
const openingFromPgn = (pgn) => {
  const m = String(pgn || '').match(/\[ECOUrl "[^"]*\/openings\/([^"]+)"\]/);
  if (!m) return '';
  const parts = [];
  for (const t of m[1].split('-')) { if (/^\d+\./.test(t)) break; parts.push(t); }
  return parts.join(' ').replace(/\.{2,}.*$/, '').trim();
};
const get = async (url) => { const r = await fetch(url, { headers: UA }); if (!r.ok) throw new Error(`Chess.com returned ${r.status} (${url})`); return r.json(); };

async function fetchGames() {
  const archives = (await get(`https://api.chess.com/pub/player/${user}/games/archives`)).archives || [];
  const out = [];
  for (const url of archives.slice(-months)) {
    for (const g of (await get(url)).games || []) {
      if (g.rules !== 'chess' || !g.white || !g.pgn) continue;
      const white = g.white.username.toLowerCase() === user;
      const me = white ? g.white : g.black; const opp = white ? g.black : g.white;
      out.push({ url: g.url, t: g.end_time, time_class: g.time_class, time_control: g.time_control, how: opp.result === 'win' ? me.result : opp.result, color: white ? 'white' : 'black', opponent: opp.username, my_rating: me.rating,
        result: result(me.result), accuracy: g.accuracies ? g.accuracies[white ? 'white' : 'black'] ?? null : null, opening: openingFromPgn(g.pgn), pgn: g.pgn });
    }
  }
  return out.sort((a, b) => b.t - a.t);
}

if (demo) {
  // sample games with ready-made Stockfish analysis (see examples/build-sample.js), no network and no engine needed
  const sample = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'examples', 'sample.json'), 'utf8'));
  report(sample.games, sample.analyses);
} else {
(async () => {
  fs.mkdirSync(DATA, { recursive: true });
  const cache = fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, 'utf8')) : {};
  console.log(`Fetching games of ${user} (last ${months} months)…`);
  const games = await fetchGames();
  console.log(`Found ${games.length} games, ${Object.keys(cache).length} already analysed.`);
  let n = 0;
  for (const g of games) {
    if (n >= limit) break;
    if (cache[g.url]) continue;
    process.stdout.write(`Analysing ${++n}/${limit}: vs ${g.opponent} … `);
    try {
      const r = await analyzePgn(g.pgn, { movetime: 120 });
      cache[g.url] = { url: g.url, my_color: g.color, acc_white: r.accuracy.white, acc_black: r.accuracy.black, data: { start: r.start, moves: r.moves, counts: r.counts } };
      fs.writeFileSync(CACHE, JSON.stringify(cache));
      console.log('done');
    } catch (e) { console.log(`failed (${e.message})`); }
  }
  report(games, games.filter((g) => cache[g.url]).map((g) => cache[g.url]));
})().catch((e) => { console.error(e.message); process.exit(1); });
}

function report(games, analyses) {
  const c = buildCoach(games, analyses, opening, { lang });
  const L = lang === 'cs'
    ? { head: 'ŠACHOVÝ TRENÉR', games: 'Partií', analysed: 'rozebráno', acc: 'průměrná přesnost', rating: 'Rating', now: 'nyní', avg: 'průměr', last20: 'posledních 20', best: 'nejlepší', mist: 'Kde děláš chyby (ztráta šance na výhru na tah)', bl: 'hrubky', mi: 'chyby', ina: 'nepřesnosti', op: 'Zahájení (nejčastější)', g: 'partií', w: 'výher', adv: 'Co procvičit', worst: 'Nejhorší chyby (najdi lepší tah)', played: 'zahrál jsi', better: 'lépe bylo', loss: 'ztráta', V: 'V', R: 'R', P: 'P' }
    : { head: 'BLUNDER LAB', games: 'Games', analysed: 'analysed', acc: 'average accuracy', rating: 'Rating', now: 'now', avg: 'average', last20: 'last 20', best: 'best', mist: 'Where you make mistakes (win chance lost per move)', bl: 'blunders', mi: 'mistakes', ina: 'inaccuracies', op: 'Openings (most played)', g: 'games', w: 'wins', adv: 'What to practise', worst: 'Worst mistakes (find the better move)', played: 'you played', better: 'better was', loss: 'loss', V: 'W', R: 'D', P: 'L' };

  console.log(`\n=== ${L.head}: ${user} ===`);
  console.log(`${L.games}: ${c.games} (${c.record.win} ${L.V} / ${c.record.draw} ${L.R} / ${c.record.loss} ${L.P}), ${L.analysed}: ${c.analyzed}, ${L.acc}: ${c.avgAccuracy ?? '–'} %`);
  console.log(`\n${L.rating}:`); c.ratings.forEach((r) => console.log(`  ${r.class.padEnd(7)} ${L.now} ${r.current}, ${L.avg} ${r.average}, ${L.last20}: ${r.last20}, ${L.best} ${r.peak}`));
  if (c.analyzed) {
    console.log(`\n${L.mist}:`);
    c.phases.forEach((p) => console.log(`  ${p.name.padEnd(12)} ${String(p.avgLoss).padStart(5)} %   ${L.bl} ${p.blunders}, ${L.mi} ${p.mistakes}, ${L.ina} ${p.inaccuracies}`));
  }
  if (c.time) {
    console.log(`\n${lang === 'cs' ? 'Čas na hodinách (tahy od 6. tahu)' : 'Time management (moves from move 6 on)'}:`);
    [...c.time.bySpent, ...c.time.byLeft].forEach((r) => console.log(`  ${r.label.padEnd(32)} ${String(r.moves).padStart(4)} ${lang === 'cs' ? 'tahů' : 'moves'}, ${lang === 'cs' ? 'chyby a hrubky' : 'mistakes+blunders'} ${r.badPct == null ? '–' : r.badPct} %`));
    if (c.time.timeouts) console.log(`  ${lang === 'cs' ? 'Prohry na čas' : 'Lost on time'}: ${c.time.timeouts}`);
  }
  console.log(`\n${L.op}:`);
  c.openings.slice(0, 8).forEach((o) => console.log(`  ${o.name.padEnd(28)} ${String(o.games).padStart(3)} ${L.g}, ${String(o.winPct).padStart(3)} % ${L.w}`));
  if (c.advice.length) { console.log(`\n${L.adv}:`); c.advice.forEach((a, i) => console.log(`  ${i + 1}. ${a.text}`)); }
  if (c.puzzles.length) {
    console.log(`\n${L.worst}:`);
    c.puzzles.slice(0, 5).forEach((p) => console.log(`  ${p.fen}\n    ${L.played} ${p.played}, ${L.better} ${p.best} (${L.loss} ${Math.round(p.loss)} %)`));
  }
}
