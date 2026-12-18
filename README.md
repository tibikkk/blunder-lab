# Blunder Lab

[![tests](https://github.com/tibikkk/blunder-lab/actions/workflows/test.yml/badge.svg)](https://github.com/tibikkk/blunder-lab/actions/workflows/test.yml)

Find out **where you lose games**. Blunder Lab downloads your games from Chess.com, analyses every move with a local **Stockfish** engine, and tells you which phase of the game, which openings and which kinds of mistakes cost you the most. It also turns your own blunders into **puzzles**.

[Česky](README.cs.md)

- Runs **locally**. Your games are analysed on your computer, nothing is uploaded anywhere. The only network calls go to the public Chess.com API.
- No account, no API key.
- Works as a command-line tool, and its logic is a small module (it only depends on chess.js) that you can reuse (`src/coach.js`).

![Blunder Lab demo report](docs/images/demo.gif)

## What you get

| Report | What it tells you |
|---|---|
| **Rating overview** | Current, average, last-20 and peak rating per time control |
| **Mistakes by phase** | Average win-chance lost per move in the opening, middlegame and endgame, plus counts of inaccuracies, mistakes and blunders |
| **Time management** | How much time you spend per move and how much is left, and whether your mistakes come from rushed moves or from time trouble (needs the clock times Chess.com puts in the PGN) |
| **Openings** | Games, win rate and accuracy per opening family, plus mistakes in the first 10 moves |
| **Your own openings** | Define an opening as a set of moves you play (order does not matter, optionally mirrored king side ↔ queen side) and see how many of your games used it and how they went |
| **Advice** | A short list of concrete things to practise, based on your own numbers |
| **Puzzles from your blunders** | Positions from your games where you went wrong, with the best move |

## Try it in 10 seconds

No Chess.com account and no engine needed. This prints a full report on 7 famous sample games (analysed in advance with Stockfish, clock times are generated for the demo):

```bash
git clone https://github.com/tibikkk/blunder-lab.git
cd blunder-lab && npm install
node src/cli.js --demo
```

[Full screenshot of the report](docs/images/demo.png)

## Quick start

Requires Node.js 22.5 or newer.

```bash
git clone https://github.com/<you>/blunder-lab.git
cd blunder-lab
npm install                        # also downloads the Stockfish WASM engine (about 200 MB)
node src/cli.js --user your_chess_com_username --months 3 --limit 10
```

Options:

| Option | Default | Meaning |
|---|---|---|
| `--user` | required | Chess.com username |
| `--months` | `3` | How many recent months of games to fetch |
| `--limit` | `10` | Analyse at most this many **new** games per run (results are cached in `data/`) |
| `--opening` | none | Show the report for one opening family only, e.g. `"Sicilian Defense"` |

Analysis takes roughly 100 to 150 ms per move, so a 40-move game needs around 10 seconds. Run it a few times to build up a larger sample, the statistics only get meaningful after a few dozen analysed games.

## Step-by-step tutorial (for beginners)

You do not need to know how to code. You need a computer with internet and about 10 minutes.

**1. Install Node.js** (the program that runs the tool). Download version 22.5 or newer from <https://nodejs.org> and install it. Check it works: open a terminal and run `node --version`, it should print `v22.5.0` or higher.

**2. Install Git** if you do not have it (<https://git-scm.com/downloads>). Check with `git --version`.

**3. Download the project**
```bash
git clone https://github.com/tibikkk/blunder-lab.git
cd blunder-lab
```
(No Git? Use the green *Code* button on GitHub, then *Download ZIP*, unzip it and open a terminal in that folder.)

**4. Install the dependencies** (this also downloads the Stockfish chess engine, so it takes a minute or two)
```bash
npm install
```

**5. Find your Chess.com username.** It is the name on your profile page, `chess.com/member/<username>`.

**6. Run it on a few games first**
```bash
node src/cli.js --user your_chess_com_username --months 1 --limit 5
```
You will see the games being downloaded and analysed one by one (`Analysing 1/5 ...`), then the report.

**7. Run it again to analyse more.** Each run analyses up to `--limit` *new* games and remembers the old ones in the `data/` folder, so you can build up a bigger sample over several runs. Try `--limit 30` when you are ready to leave it running for a few minutes.

### How to read the report

- **Rating** shows your current and average rating for each time control.
- **Where you make mistakes** is the key part. The number is how much *win chance* you lose on an average move in each phase. Lower is better. The phase with the biggest number is where to practise.
- **Openings** lists the openings you play most, with your win rate. A low win rate over 10 or more games is worth studying.
- **What to practise** turns those numbers into a short to-do list.
- **Worst mistakes** prints a position (as a FEN string you can paste into any chess board, for example <https://lichess.org/analysis>) and the move you should have played.

### Troubleshooting

| Problem | What to do |
|---|---|
| `node: command not found` | Node.js is not installed or the terminal was opened before installing it. Install it and open a new terminal. |
| `Chess engine (Stockfish) is not installed` | Run `npm install` again in the project folder. |
| `Chess.com returned 404` | Check the spelling of your username. |
| `Chess.com returned 429` | Too many requests. Wait a few minutes and run again. |
| The report says `analysed: 0` | Raise `--limit` (the default analyses 10 new games per run) and run again. |
| It feels slow | Analysis takes about 10 seconds per game. Lower `--months` or `--limit` for a quick look. |

## Example output

```
=== BLUNDER LAB: your_username ===
Games: 27 (13 W / 2 D / 12 L), analysed: 2, average accuracy: 71.4 %

Where you make mistakes (win chance lost per move):
  Opening        4.4 %   blunders 1, mistakes 1, inaccuracies 1
  Middlegame     6.3 %   blunders 1, mistakes 6, inaccuracies 3
  Endgame        9.8 %   blunders 3, mistakes 2, inaccuracies 2

What to practise:
  1. You lose the most win chance in the "Endgame" ...
```

## How it works

```
Chess.com API ──> PGN ──> Stockfish (every position) ──> cache (data/) ──> coach.js ──> report
```

1. **Fetch**: monthly archives from the public Chess.com API.
2. **Analyse**: Stockfish (WASM, single thread, "lite" network) evaluates each position, around 120 ms per move.
3. **Classify**: each move's *win-chance loss* decides its label: best, excellent, good, inaccuracy (5 to 10 %), mistake (10 to 20 %), blunder (over 20 %). Win chance comes from the centipawn score with the same logistic curve Lichess uses.
4. **Aggregate**: `src/coach.js` groups the moves by game phase and opening and builds the puzzle list.

More detail in [docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md).

## Project layout

```
src/cli.js              command-line tool: fetch, analyse, print the report
src/chess-analysis.js   Stockfish wrapper, accuracy and move classification
src/coach.js            pure logic: phases, openings, own openings, puzzles, advice
test/                   unit tests (node --test)
docs/                   how it works
```

## Tests

```bash
npm test
```

## Limitations

- The analysis is quick (about 120 ms per move) and uses the small Stockfish network, so it is not a deep analysis. Treat single evaluations loosely, trust the trends over many games.
- Standard chess only, no variants.
- Phase detection is simple: the first 10 moves are the opening, a position with 6 or fewer pieces besides kings and pawns is an endgame.
- Opening names come from the Chess.com game data.

## Dashboard

The same logic powers the *Chess* page of my personal dashboard, which adds interactive puzzles, an opening builder with a beginner-level opponent and move-by-move game review.

## License

MIT, see [LICENSE](LICENSE). Stockfish is GPL-3.0 and is installed from npm, it is not bundled in this repository.
