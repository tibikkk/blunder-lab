# Blunder Lab

Zjisti, **kde prohráváš partie**. Blunder Lab stáhne tvoje partie z Chess.com, každý tah rozebere lokálním **Stockfishem** a řekne ti, ve které fázi hry, v jakých zahájeních a jakými chybami ztrácíš nejvíc. Tvoje vlastní hrubky navíc změní na **úlohy**.

[English](README.md)

- Běží **lokálně**. Partie se rozebírají na tvém počítači, nic se nikam nenahrává. Jediné síťové volání jde na veřejné API Chess.com.
- Bez účtu a bez API klíče.
- Funguje jako příkazový řádek a jeho logika je malý modul (závisí jen na chess.js) (`src/coach.js`), který jde použít jinde.

## Co dostaneš

| Výstup | Co ti řekne |
|---|---|
| **Přehled ratingu** | Aktuální, průměrný, z posledních 20 partií a nejlepší rating pro každý herní mód |
| **Chyby podle fáze** | Průměrná ztráta šance na výhru na tah v zahájení, střední hře a koncovce, počty nepřesností, chyb a hrubek |
| **Zahájení** | Partie, procento výher a přesnost podle zahájení, chyby v prvních 10 tazích |
| **Moje zahájení** | Zahájení zadáš jako sadu tahů, které hraješ (na pořadí nezáleží, volitelně zrcadlově král ↔ dáma) a uvidíš, v kolika partiích jsi ho hrál a jak dopadly |
| **Rady** | Krátký seznam konkrétních věcí k procvičení podle tvých čísel |
| **Úlohy z tvých hrubek** | Pozice z tvých partií, kde jsi udělal chybu, s nejlepším tahem |

## Vyzkoušej to za 10 vteřin

Bez účtu na Chess.com a bez enginu. Vypíše celý report na 7 slavných ukázkových partiích (rozebraných předem Stockfishem, časy na hodinách jsou pro ukázku vygenerované):

```bash
git clone https://github.com/tibikkk/blunder-lab.git
cd blunder-lab && npm install
node src/cli.js --demo
```

![Ukázka reportu](docs/images/demo.png)

## Rychlý start

Potřebuješ Node.js 22.5 nebo novější.

```bash
git clone https://github.com/<ty>/blunder-lab.git
cd blunder-lab
npm install                        # stáhne i Stockfish WASM (asi 200 MB)
node src/cli.js --user tvoje_jmeno_na_chesscom --months 3 --limit 10
```

Volby:

| Volba | Výchozí | Význam |
|---|---|---|
| `--user` | povinné | Uživatelské jméno na Chess.com |
| `--months` | `3` | Kolik posledních měsíců partií stáhnout |
| `--limit` | `10` | Nejvýš tolik **nových** partií rozebrat za jedno spuštění (výsledky se ukládají do `data/`) |
| `--opening` | žádná | Report jen pro jednu skupinu zahájení, např. `"Sicilian Defense"` |

Rozbor trvá asi 100 až 150 ms na tah, takže partie o 40 tazích zabere kolem 10 sekund. Pusť to víckrát a nasbíráš větší vzorek. Statistiky mají smysl až od desítek rozebraných partií.

## Návod krok za krokem (pro začátečníky)

Programovat neumíš a nemusíš. Stačí počítač s internetem a asi 10 minut.

**1. Nainstaluj Node.js** (program, který nástroj spouští). Stáhni verzi 22.5 nebo novější z <https://nodejs.org> a nainstaluj ji. Ověř to v terminálu: `node --version` musí vypsat `v22.5.0` nebo víc.

**2. Nainstaluj Git**, pokud ho nemáš (<https://git-scm.com/downloads>). Ověř `git --version`.

**3. Stáhni projekt**
```bash
git clone https://github.com/tibikkk/blunder-lab.git
cd blunder-lab
```
(Bez Gitu: na GitHubu zelené tlačítko *Code* → *Download ZIP*, rozbal a otevři terminál v té složce.)

**4. Nainstaluj závislosti** (stáhne se i šachový engine Stockfish, trvá to minutu dvě)
```bash
npm install
```

**5. Zjisti své jméno na Chess.com.** Je to jméno z adresy profilu, `chess.com/member/<jméno>`.

**6. Nejdřív to zkus na pár partiích**
```bash
node src/cli.js --user tvoje_jmeno_na_chesscom --months 1 --limit 5
```
Uvidíš, jak se partie stahují a rozebírají jedna po druhé, a pak report.

**7. Spusť to znovu a rozeber další.** Každé spuštění rozebere nejvýš `--limit` *nových* partií a ty staré si pamatuje ve složce `data/`. Vzorek tak můžeš postupně zvětšovat. Až budeš chtít, zkus `--limit 30` a nech to pár minut běžet.

### Jak číst report

- **Rating** ukazuje aktuální a průměrný rating pro každý herní mód.
- **Kde děláš chyby** je nejdůležitější část. Číslo je, kolik *šance na výhru* ztrácíš na průměrném tahu v dané fázi. Menší je lepší. Fáze s největším číslem je ta, kterou procvičuj.
- **Zahájení** jsou zahájení, která hraješ nejčastěji, s procentem výher. Nízké procento z 10 a více partií stojí za prostudování.
- **Co procvičit** z toho udělá krátký seznam úkolů.
- **Nejhorší chyby** vypíše pozici (jako FEN, který vložíš do jakékoli šachovnice, třeba <https://lichess.org/analysis>) a tah, který jsi měl zahrát.

### Když něco nejde

| Problém | Co udělat |
|---|---|
| `node: command not found` | Node.js není nainstalovaný, nebo jsi terminál otevřel před instalací. Nainstaluj ho a otevři nový terminál. |
| `Chess engine (Stockfish) is not installed` | Spusť `npm install` znovu ve složce projektu. |
| `Chess.com returned 404` | Zkontroluj, jak máš napsané uživatelské jméno. |
| `Chess.com returned 429` | Moc požadavků. Počkej pár minut a spusť to znovu. |
| V reportu je `rozebráno: 0` | Zvyš `--limit` (výchozí je 10 nových partií za spuštění) a spusť znovu. |
| Je to pomalé | Rozbor trvá asi 10 sekund na partii. Pro rychlý náhled sniž `--months` nebo `--limit`. |

## Jak to funguje

```
Chess.com API ──> PGN ──> Stockfish (každá pozice) ──> cache (data/) ──> coach.js ──> report
```

1. **Stažení**: měsíční archivy z veřejného API Chess.com.
2. **Rozbor**: Stockfish (WASM, jedno vlákno, malá síť) ohodnotí každou pozici.
3. **Klasifikace**: o označení tahu rozhoduje *ztráta šance na výhru*: nejlepší, výborný, dobrý, nepřesnost (5 až 10 %), chyba (10 až 20 %), hrubka (nad 20 %). Šance na výhru se počítá ze skóre v setinách pěšce stejnou křivkou jako na Lichessu.
4. **Souhrn**: `src/coach.js` seskupí tahy podle fáze a zahájení a sestaví seznam úloh.

Podrobněji v [docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md).

## Omezení

- Rozbor je rychlý (asi 120 ms na tah) a používá malou síť, takže to není hluboká analýza. Jednotlivá hodnocení ber s rezervou, věř trendům z mnoha partií.
- Jen standardní šachy, žádné varianty.
- Fáze se poznávají jednoduše: prvních 10 tahů je zahájení, pozice s nejvýš 6 figurami kromě králů a pěšců je koncovka.

## Dashboard

Stejnou logiku používá stránka *Šachy* mého osobního dashboardu, která přidává interaktivní úlohy, stavění zahájení se soupeřem na úrovni začátečníka a rozbor partie tah po tahu.

## Licence

MIT, viz [LICENSE](LICENSE). Stockfish je GPL-3.0 a instaluje se z npm, v tomto repozitáři není obsažen.
