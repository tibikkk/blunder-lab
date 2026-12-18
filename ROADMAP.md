# Roadmap

Done:
- [x] Fetch games from the public Chess.com API
- [x] Local Stockfish analysis with a per-game cache
- [x] Accuracy and move classification (best, excellent, good, inaccuracy, mistake, blunder)
- [x] Mistakes by game phase, opening statistics, advice
- [x] Your own opening systems (order-independent, optional king/queen-side mirroring)
- [x] Puzzles from your own blunders
- [x] Unit tests for the pure logic, run on every push (GitHub Actions)
- [x] `--demo` mode with sample games (no account needed)

Ideas:
- [ ] Analyse deeper on demand (higher movetime) for important games
- [ ] Opening tree with the moves you actually played in each position
- [x] Time-trouble detection from the clock comments in the PGN
- [ ] A small web UI (an interactive version already exists in the author's personal dashboard)
- [ ] Support for Lichess games
- [ ] Export puzzles to a file you can import into other tools

Contributions and ideas are welcome, open an issue.
