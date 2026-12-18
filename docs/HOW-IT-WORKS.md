# How it works

## Pipeline

```mermaid
flowchart LR
    A["Chess.com public API<br/>monthly archives"] --> B["PGN of each game"]
    B --> C["Stockfish WASM<br/>evaluates every position"]
    C --> D[("data/ cache<br/>per game")]
    D --> E["coach.js<br/>phases, openings, puzzles"]
    E --> F["Report in the terminal<br/>(or a UI)"]
```

## Win chance and move labels

Stockfish returns a score in centipawns (cp) from White's point of view. It is converted to a **win chance** with the logistic curve Lichess uses:

```
winChance(cp) = 50 + 50 * (2 / (1 + exp(-0.00368208 * clamp(cp, -1000, 1000))) - 1)
```

For each of your moves the loss is `winChance(before) - winChance(after)` from your side. Labels:

| Loss of win chance | Label |
|---|---|
| move equals the engine's best, or ≤ 0.5 % | best |
| < 2 % | excellent |
| < 5 % | good |
| < 10 % | inaccuracy |
| < 20 % | mistake |
| ≥ 20 % | blunder |

Per-move accuracy is `103.1668 * exp(-0.04354 * loss) - 3.1669`, clamped to 0 to 100. The game accuracy is the mean of the average and the harmonic mean of the per-move values.

## Game phases

| Phase | Rule |
|---|---|
| Opening | ply 1 to 20 (the first 10 moves of each side) |
| Endgame | after that, when there are 6 or fewer pieces besides kings and pawns |
| Middlegame | everything else |

## Openings

Chess.com names openings very precisely (`Sicilian Defense Open Najdorf Variation ...`). Names are shortened to the family (`Sicilian Defense`) so there are enough games per entry.

## Your own openings ("systems")

A system is a list of moves written as `from → to` squares (for example `e2e3`, `g2g3`, `c1b2`). A game counts for the system when **every** move appears among your moves in that game, in any order. With *mirroring* on, each move also matches its mirror image (files a↔h, b↔g, c↔f, d↔e), so `e3 + d4` and `d3 + e4` are the same system.

## Puzzles

Every analysed move of yours labelled *mistake* or *blunder* becomes a puzzle: the position **before** the move, the best move found by the engine, the move you played, how much win chance it lost, and the engine's best reply to it. The explanation is built from those facts (evaluation swing, material lost, whether the best move captures or gives check).

## Testing

`npm test` runs unit tests on the pure logic (`src/coach.js`): opening family names, phases, parsing PGN, order-independent matching with mirroring, and puzzle extraction.
