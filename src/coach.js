// Šachový trenér: z odehraných partií a rozborů (Stockfish) spočítá, kde děláš chyby, jak ti jdou zahájení,
// a vybere pozice z tvých partií na procvičení. Čistá logika bez sítě a databáze, proto jde použít i mimo dashboard.

const { Chess } = require('chess.js');

const PHASES = { opening: 'Zahájení', middle: 'Střední hra', endgame: 'Koncovka' };
const PHASES_EN = { opening: 'Opening', middle: 'Middlegame', endgame: 'Endgame' };

// "Sicilian Defense Open Najdorf Variation 6 Be3" -> "Sicilian Defense"; bez klíčového slova prvních 3 slova
function openingFamily(name) {
  const w = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!w.length) return 'Neznámé zahájení';
  const i = w.findIndex((x) => /^(Defense|Defence|Opening|Gambit|Game|Attack|System|Countergambit)$/i.test(x));
  return w.slice(0, i >= 0 ? i + 1 : Math.min(3, w.length)).join(' ');
}

// Fáze podle čísla půltahu a materiálu (koncovka = nanejvýš 6 figur kromě pěšců a králů)
function phaseOf(ply, fenBefore) {
  if (ply <= 20) return 'opening';
  const pieces = (fenBefore.split(' ')[0].match(/[qrbnQRBN]/g) || []).length;
  return pieces <= 6 ? 'endgame' : 'middle';
}


const winPct = (cp) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1000, Math.min(1000, cp)))) - 1);

// SAN tahy z PGN (bez hlaviček, komentářů, hodin a čísel tahů)
function sanTokens(pgn) {
  const body = String(pgn || '').replace(/\[[^\]]*\]\s*/g, '').replace(/\{[^}]*\}/g, '').replace(/\([^)]*\)/g, '').replace(/\d+\.(\.\.)?/g, ' ').replace(/\s+/g, ' ').trim();
  return body.split(' ').filter((t) => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t));
}

// Strom tahů ze všech partií zahájení: uzel = {path, san, n, win, draw, loss}; path jsou předchozí tahy oddělené mezerou
function moveTree(games) {
  const nodes = new Map();
  for (const g of games) {
    const seq = sanTokens(g.pgn).slice(0, 12);
    seq.forEach((san, k) => {
      const path = seq.slice(0, k).join(' ');
      const key = `${path}|${san}`;
      const nd = nodes.get(key) || { path, san, n: 0, win: 0, draw: 0, loss: 0 };
      nd.n++; nd[g.result === 'win' ? 'win' : g.result === 'loss' ? 'loss' : 'draw']++;
      nodes.set(key, nd);
    });
  }
  return [...nodes.values()].sort((a, b) => b.n - a.n).slice(0, 400);
}

// Nejčastější sled tahů z tvých partií (do 12 půltahů) s pozicemi po každém tahu
function mainLine(pgns) {
  let pool = pgns.map((p) => sanTokens(p).slice(0, 12)).filter((x) => x.length);
  const total = pool.length;
  const line = [];
  for (let ply = 0; ply < 12 && pool.length; ply++) {
    const cnt = new Map();
    pool.forEach((q) => { if (q[ply]) cnt.set(q[ply], (cnt.get(q[ply]) || 0) + 1); });
    const [best, n] = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0] || [];
    if (!best || n < Math.min(2, total) || (total > 4 && n < total * 0.25)) break;
    pool = pool.filter((q) => q[ply] === best);
    line.push(best);
  }
  const g = new Chess();
  const out = [];
  for (const san of line) {
    try { const m = g.move(san); out.push({ san: m.san, from: m.from, to: m.to, color: m.color === 'w' ? 'white' : 'black', fen: g.fen() }); } catch (e) { break; }
  }
  return out;
}

const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const r1 = (n) => (n == null ? null : Math.round(n * 10) / 10);

// games: [{url, t, time_class, color, result, my_rating, accuracy, opening}]
// analyses: [{url, my_color, data: {start, moves, counts}}]
function buildCoach(games, analyses, opening = '', { lang = 'cs' } = {}) {
  const en = lang === 'en';
  const PH = en ? PHASES_EN : PHASES;
  const famOf = new Map(games.map((g) => [g.url, openingFamily(g.opening)]));
  const gameOf = new Map(games.map((g) => [g.url, g]));

  // Zahájení ze všech partií
  const by = new Map();
  for (const g of games) {
    const k = famOf.get(g.url);
    const o = by.get(k) || { name: k, games: 0, win: 0, draw: 0, loss: 0, acc: [], white: 0, black: 0 };
    o.games++; o[g.result === 'win' ? 'win' : g.result === 'loss' ? 'loss' : 'draw']++; o[g.color]++;
    if (g.accuracy != null) o.acc.push(g.accuracy);
    by.set(k, o);
  }
  // Průměrná ztráta v prvních 10 tazích a chyby u rozebraných partií daného zahájení
  const lossOpen = new Map();
  for (const a of analyses) {
    const k = famOf.get(a.url);
    if (!k) continue;
    const mine = a.data.moves.filter((m) => m.color === a.my_color);
    const l = lossOpen.get(k) || { loss: [], bad: 0, n: 0 };
    mine.filter((m) => m.ply <= 20).forEach((m) => l.loss.push(m.loss));
    l.bad += mine.filter((m) => m.ply <= 20 && (m.class === 'mistake' || m.class === 'blunder')).length;
    l.n++;
    lossOpen.set(k, l);
  }
  const openings = [...by.values()].map((o) => {
    const l = lossOpen.get(o.name);
    const mine = games.filter((g) => famOf.get(g.url) === o.name);
    const variantCount = new Map();
    mine.forEach((g) => { if (g.opening) variantCount.set(g.opening, (variantCount.get(g.opening) || 0) + 1); });
    return {
      myColor: o.white >= o.black ? 'white' : 'black',
      variants: [...variantCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, n]) => ({ name, n })),
      line: o.games >= 2 ? mainLine(mine.filter((g) => g.pgn).map((g) => g.pgn)) : [],
      tree: moveTree(mine.filter((g) => g.pgn)),
      name: o.name, games: o.games, win: o.win, draw: o.draw, loss: o.loss, winPct: Math.round((o.win / o.games) * 100),
      accuracy: r1(avg(o.acc)), analyzed: l ? l.n : 0, avgLossEarly: l ? r1(avg(l.loss)) : null, earlyMistakes: l ? l.bad : 0,
      white: o.white, black: o.black,
    };
  }).sort((a, b) => b.games - a.games);

  // Rozbory (případně jen jedno zahájení)
  const use = analyses.filter((a) => !opening || famOf.get(a.url) === opening);
  const phase = { opening: [], middle: [], endgame: [] };
  const counts = { inaccuracy: 0, mistake: 0, blunder: 0 };
  const puzzles = [];
  let thrown = 0; // chyby udělané ve vyhrané pozici (výhoda aspoň 65 %)
  for (const a of use) {
    const g = gameOf.get(a.url);
    const mv = a.data.moves;
    mv.forEach((m, i) => {
      if (m.color !== a.my_color) return;
      const before = i === 0 ? a.data.start.fen : mv[i - 1].fen;
      const ph = phaseOf(m.ply, before);
      phase[ph].push(m);
      if (counts[m.class] != null) counts[m.class]++;
      if ((m.class === 'mistake' || m.class === 'blunder') && m.bestUci) {
        const evBefore = i === 0 ? a.data.start.eval : mv[i - 1].eval;
        const myBefore = m.color === 'white' ? winPct(evBefore) : 100 - winPct(evBefore);
        if (myBefore >= 65) thrown++;
        puzzles.push({
          evBefore, evAfter: m.eval, mateAfter: m.mate, refutation: mv[i + 1] ? (mv[i + 1].bestSan || mv[i + 1].san) : null,
          url: a.url, ply: m.ply, fen: before, color: m.color, played: m.san, playedUci: `${m.from}${m.to}`, best: m.bestSan, bestUci: m.bestUci, loss: m.loss, class: m.class, winBefore: Math.round(myBefore),
          phase: ph, opening: famOf.get(a.url) || '', date: g ? g.t : null, opponent: g ? g.opponent : null,
        });
      }
    });
  }
  const phases = Object.entries(phase).map(([id, list]) => ({
    id, name: PH[id], moves: list.length, avgLoss: r1(avg(list.map((m) => m.loss))), accuracy: r1(avg(list.map((m) => m.accuracy))),
    mistakes: list.filter((m) => m.class === 'mistake').length, blunders: list.filter((m) => m.class === 'blunder').length,
    inaccuracies: list.filter((m) => m.class === 'inaccuracy').length,
  }));
  puzzles.sort((a, b) => b.loss - a.loss);

  // Přehled ratingu a výsledků
  const byClass = {};
  for (const g of games) (byClass[g.time_class] = byClass[g.time_class] || []).push(g);
  const ratings = Object.entries(byClass).map(([cls, list]) => {
    const asc = [...list].sort((a, b) => a.t - b.t);
    const rs = asc.map((g) => g.my_rating);
    return { class: cls, games: list.length, current: rs[rs.length - 1], average: Math.round(avg(rs)), last20: Math.round(avg(rs.slice(-20))), peak: Math.max(...rs), low: Math.min(...rs) };
  }).sort((a, b) => b.games - a.games);
  const wins = games.filter((g) => g.result === 'win').length;
  const losses = games.filter((g) => g.result === 'loss').length;
  const accs = analyses.map((a) => (a.my_color === 'white' ? a.acc_white : a.acc_black)).filter((x) => x != null);
  const bad = phases.reduce((s, p) => s + p.blunders + p.mistakes, 0);
  const weakest = [...phases].filter((p) => p.moves >= 10).sort((a, b) => b.avgLoss - a.avgLoss)[0];

  // Rady: každá má akci, kterou jde rovnou spustit (úlohy z fáze, trénink zahájení)
  const advice = [];
  const phaseLabel = (id) => (en ? `Puzzles: ${PH[id]}` : `Úlohy: ${PH[id]}`);
  if (weakest) advice.push({ text: en
    ? `You lose the most win chance in the "${weakest.name}": ${weakest.avgLoss} % per move on average, ${weakest.blunders} blunders and ${weakest.mistakes} mistakes. Practise positions from it.`
    : `Nejvíc šance na výhru ztrácíš ve fázi „${weakest.name}“: průměrně ${weakest.avgLoss} % na tah, ${weakest.blunders} hrubek a ${weakest.mistakes} chyb. Procvič si pozice z ní.`,
  action: { type: 'phase', id: weakest.id, label: phaseLabel(weakest.id) } });
  if (bad >= 5 && thrown) advice.push({ text: en
    ? `${thrown} of your ${bad} mistakes came in a winning position (advantage of at least 65 %). When you are ahead, check what your opponent can take or attack before you move.`
    : `${thrown} z ${bad} svých chyb jsi udělal ve vyhrané pozici (výhoda aspoň 65 %). Když vedeš, zkontroluj před tahem, co soupeř vezme nebo napadne.`,
  action: { type: 'phase', id: 'all', label: en ? 'Puzzles: all mistakes' : 'Úlohy: všechny chyby' } });
  const weakOpening = openings.filter((o) => o.games >= 5).sort((a, b) => a.winPct - b.winPct)[0];
  if (weakOpening && weakOpening.winPct < 50) advice.push({ text: en
    ? `The "${weakOpening.name}" is not working for you: ${weakOpening.winPct} % wins from ${weakOpening.games} games. Review your main line and try it again.`
    : `Zahájení „${weakOpening.name}“ ti nejde: ${weakOpening.winPct} % výher z ${weakOpening.games} partií. Projdi si hlavní variantu a vyzkoušej ji.`,
  action: { type: 'opening', name: weakOpening.name, label: en ? 'Open opening' : 'Otevřít zahájení' } });
  const topOpening = openings[0];
  if (topOpening && topOpening !== weakOpening) advice.push({ text: en
    ? `You play the "${topOpening.name}" most often (${topOpening.games} games, ${topOpening.winPct} % wins). The better you know it, the more games you win.`
    : `Nejčastěji hraješ „${topOpening.name}“ (${topOpening.games} partií, ${topOpening.winPct} % výher). Čím víc ho znáš, tím víc partií vyhraješ.`,
  action: { type: 'opening', name: topOpening.name, label: en ? 'Open opening' : 'Otevřít zahájení' } });

  return {
    games: games.length, analyzed: analyses.length, record: { win: wins, loss: losses, draw: games.length - wins - losses },
    avgAccuracy: r1(avg(accs)), counts, perGame: use.length ? { inaccuracy: r1(counts.inaccuracy / use.length), mistake: r1(counts.mistake / use.length), blunder: r1(counts.blunder / use.length) } : null,
    ratings, phases, openings, puzzles: puzzles.slice(0, 300), puzzleTotal: puzzles.length, mistakesTotal: bad, thrown, advice, selected: opening || null,
  };
}

// Moje zahájení jako sada tahů: partie se počítá, když v ní (za příslušnou barvu) padly všechny tahy ze setup[] v libovolném pořadí.
// Tah je určený polem odkud a kam (např. e2e3), takže nezáleží, jestli nejdřív pěšec a pak střelec, nebo naopak.
function myMoveKeys(pgn, color, maxPlies = 60) {
  const g = new Chess();
  const keys = new Set();
  const seq = sanTokens(pgn).slice(0, maxPlies);
  for (let i = 0; i < seq.length; i++) {
    let m;
    try { m = g.move(seq[i]); } catch (e) { break; }
    if ((m.color === 'w') === (color === 'white')) keys.add(`${m.from}${m.to}`);
  }
  return keys;
}
const mirrorSq = (sq) => `${String.fromCharCode(97 + 7 - (sq.charCodeAt(0) - 97))}${sq[1]}`;
function matchSystems(games, systems) {
  const out = {};
  const cache = new Map();
  for (const sys of systems) {
    // zrcadlově (král <-> dáma): každý tah platí i s prohozenými sloupci a-h, b-g, c-f, d-e
    const want = (sys.setup || []).map((x) => (sys.mirror === false ? [`${x.from}${x.to}`] : [`${x.from}${x.to}`, `${mirrorSq(x.from)}${mirrorSq(x.to)}`]));
    const hits = [];
    if (want.length) {
      for (const g of games) {
        if (g.color !== sys.color || !g.pgn) continue;
        const ck = `${g.url}|${sys.color}`;
        if (!cache.has(ck)) cache.set(ck, myMoveKeys(g.pgn, sys.color));
        const keys = cache.get(ck);
        if (want.every((alts) => alts.some((k) => keys.has(k)))) hits.push(g);
      }
    }
    const win = hits.filter((g) => g.result === 'win').length, loss = hits.filter((g) => g.result === 'loss').length;
    out[sys.id] = {
      games: hits.length, win, loss, draw: hits.length - win - loss, winPct: hits.length ? Math.round((win / hits.length) * 100) : null,
      accuracy: r1(avg(hits.map((g) => g.accuracy).filter((x) => x != null))),
      recent: [...hits].sort((a, b) => b.t - a.t).slice(0, 6).map((g) => ({ url: g.url, t: g.t, opponent: g.opponent, result: g.result, time_class: g.time_class })),
    };
  }
  return out;
}

module.exports = { matchSystems, myMoveKeys, sanTokens, buildCoach, openingFamily, phaseOf, PHASES };
