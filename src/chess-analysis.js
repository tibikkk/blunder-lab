// Rozbor šachových partií: Stockfish (WASM, běží jako samostatný proces) + chess.js.
// Pro každý tah spočítá vyhodnocení, ztrátu šance na výhru, klasifikaci tahu a přesnost hráčů (vzorec podle Lichess).
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { Chess } = require('chess.js');

function findEngineFile() {
  const dir = [path.join(__dirname, '..', 'node_modules', 'stockfish'), path.join(__dirname, 'node_modules', 'stockfish')].find((d) => fs.existsSync(d)) || path.join(__dirname, '..', 'node_modules', 'stockfish');
  const candidates = [];
  const walk = (d, depth = 0) => {
    if (depth > 3) return;
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, f.name);
      if (f.isDirectory()) walk(full, depth + 1);
      else if (/\.js$/.test(f.name) && /stockfish/i.test(f.name)) candidates.push(full);
    }
  };
  try { walk(dir); } catch (e) { return null; }
  // preferuj malou jednovláknovou NNUE verzi, která běží v Node bez další konfigurace
  const rank = (f) => (/lite/.test(f) ? 0 : 5) + (/single/.test(f) ? 0 : 3) + (/nnue|17|18|16|19/.test(f) ? 0 : 1);
  return candidates.sort((a, b) => rank(a) - rank(b))[0] || null;
}

class Engine {
  constructor(file) {
    this.proc = spawn(process.execPath, [file], { stdio: ['pipe', 'pipe', 'pipe'] });
    this.buf = '';
    this.waiters = [];
    this.proc.stdout.on('data', (d) => {
      this.buf += d.toString();
      let i;
      while ((i = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, i).trim();
        this.buf = this.buf.slice(i + 1);
        this.waiters = this.waiters.filter((w) => !w(line));
      }
    });
    this.proc.stderr.on('data', () => {});
  }
  send(cmd) { this.proc.stdin.write(`${cmd}\n`); }
  waitFor(pred, timeoutMs = 20000) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Engine did not respond in time')), timeoutMs);
      this.waiters.push((line) => { if (pred(line)) { clearTimeout(t); resolve(line); return true; } return false; });
    });
  }
  async init() {
    this.send('uci'); await this.waitFor((l) => l === 'uciok', 30000);
    this.send('setoption name Threads value 1');
    this.send('isready'); await this.waitFor((l) => l === 'readyok', 30000);
  }
  // Vrací { cp (z pohledu bílého, oříznuté), mate, best } pro danou pozici.
  async evaluate(fen, movetime) {
    this.send(`position fen ${fen}`);
    let last = null;
    const handler = (line) => {
      if (line.startsWith('info') && / score (cp|mate) /.test(line) && !/ (lowerbound|upperbound) /.test(line)) last = line;
      return false;
    };
    this.waiters.push(handler);
    this.send(`go movetime ${movetime}`);
    const bm = await this.waitFor((l) => l.startsWith('bestmove'), movetime + 20000);
    this.waiters = this.waiters.filter((w) => w !== handler);
    const best = (bm.split(/\s+/)[1] || '').trim();
    let cp = 0, mate = null;
    if (last) {
      const m = last.match(/ score (cp|mate) (-?\d+)/);
      if (m) { if (m[1] === 'cp') cp = Number(m[2]); else { mate = Number(m[2]); cp = mate > 0 ? 10000 : -10000; } }
    }
    const white = fen.split(' ')[1] === 'w';
    return { cp: white ? cp : -cp, mate: mate == null ? null : (white ? mate : -mate), best: best && best !== '(none)' ? best : null };
  }
  quit() { try { this.send('quit'); this.proc.kill(); } catch (e) { /* už skončil */ } }
}

const winPct = (cp) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1000, Math.min(1000, cp)))) - 1);
const moveAccuracy = (before, after) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * (before - after)) - 3.1669));
const classify = (lossPct, isBest) => (isBest || lossPct <= 0.5 ? 'best' : lossPct < 2 ? 'excellent' : lossPct < 5 ? 'good' : lossPct < 10 ? 'inaccuracy' : lossPct < 20 ? 'mistake' : 'blunder');
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const harmonic = (a) => (a.length ? a.length / a.reduce((x, y) => x + 1 / Math.max(y, 1), 0) : null);
const gameAccuracy = (list) => (list.length ? Math.round(((avg(list) + harmonic(list)) / 2) * 10) / 10 : null);

// pgn -> { moves: [...], accuracy: { white, black } }
async function analyzePgn(pgn, { movetime = 200, onProgress, engineFile } = {}) {
  const file = engineFile || findEngineFile();
  if (!file) throw new Error('Chess engine (Stockfish) is not installed. Run npm install.');
  const game = new Chess();
  game.loadPgn(String(pgn).replace(/\{[^}]*\}/g, ''));
  const history = game.history({ verbose: true });
  const replay = new Chess();
  const fens = [replay.fen()];
  for (const m of history) { replay.move(m.san); fens.push(replay.fen()); }

  const engine = new Engine(file);
  try {
    await engine.init();
    const evals = [];
    for (let i = 0; i < fens.length; i++) {
      // koncové pozice (mat/pat) engine nevyhodnotí
      const over = new Chess(fens[i]).isGameOver();
      evals.push(over ? { cp: new Chess(fens[i]).isCheckmate() ? (fens[i].split(' ')[1] === 'w' ? -10000 : 10000) : 0, mate: null, best: null } : await engine.evaluate(fens[i], movetime));
      if (onProgress) onProgress(i + 1, fens.length);
    }
    const moves = [];
    const accW = [], accB = [];
    const counts = { white: {}, black: {} };
    history.forEach((m, i) => {
      const white = m.color === 'w';
      const before = winPct(evals[i].cp) , after = winPct(evals[i + 1].cp);
      const myBefore = white ? before : 100 - before;
      const myAfter = white ? after : 100 - after;
      const loss = Math.max(0, myBefore - myAfter);
      const isBest = !!evals[i].best && evals[i].best === `${m.from}${m.to}${m.promotion || ''}`;
      const acc = moveAccuracy(myBefore, myAfter);
      const cls = classify(loss, isBest);
      (white ? accW : accB).push(acc);
      const c = counts[white ? 'white' : 'black'];
      c[cls] = (c[cls] || 0) + 1;
      let bestSan = null;
      if (evals[i].best && !isBest) {
        try { const t = new Chess(fens[i]); bestSan = t.move({ from: evals[i].best.slice(0, 2), to: evals[i].best.slice(2, 4), promotion: evals[i].best[4] }).san; } catch (e) { /* nezobrazím */ }
      }
      moves.push({
        ply: i + 1, color: white ? 'white' : 'black', san: m.san, from: m.from, to: m.to, fen: fens[i + 1],
        eval: evals[i + 1].cp, mate: evals[i + 1].mate, loss: Math.round(loss * 10) / 10, accuracy: Math.round(acc * 10) / 10,
        class: cls, bestSan, bestUci: isBest ? null : evals[i].best,
      });
    });
    return {
      start: { fen: fens[0], eval: evals[0].cp },
      moves, counts,
      accuracy: { white: gameAccuracy(accW), black: gameAccuracy(accB) },
    };
  } finally { engine.quit(); }
}

module.exports = { analyzePgn, findEngineFile };
