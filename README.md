# counterweight-siege

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Ethan-Zen/counterweight-siege/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Ethan-Zen/counterweight-siege/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

**Counterweight** is a siege physics sandbox in the browser. You are the engineer on the west bank
of a gorge, with a counterweight trebuchet made of parts you can also place yourself: an A-frame
bolted to the bank, a throwing arm on an axle, a lead counterweight on its short end, and one stone
in a rope sling. Aim it by building it — a heavier weight, a longer arm, a stiffer frame, a spliced
brace — then pull the pin and watch the weight fall, the arm swing and the sling let go. Masonry
gives way where it is struck: blocks crack, crack through, and come down when what is under them
goes. Three contracts (a keep, a gatehouse and a curtain wall) each name a number of blocks to
bring down within a budget, and a result sheet scores the shot.

Everything runs from `game/` with no build step and no network request: Matter.js is vendored under
`game/vendor/`, the art is drawn procedurally on a canvas, and the same seeds give the same shot
every time.

Controls: **1–6** pick a part, **drag** between joints to cut a beam, **click** to set a block,
**right-click** to pull a part, **space** to fire, **R** to reset the bench, **N** for the next
contract.

## Run it

```sh
cd game && python3 -m http.server 8080
```

Then open <http://localhost:8080>. The entry's own program is `main.ts`: `MAKEFUN_OUTPUT_DIR=out
node main.ts` copies `game/` and `screenshots/` into `out/` and writes `out/dossier.json`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=rywn2b8e&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
