# Tumbleworks — Physics Sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/nugian10/physics-sandbox-game/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/nugian10/physics-sandbox-game/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

A 2D physics sandbox game for the make.fun bounty
**best-physics-sandbox-game-20261129-0300** ("Make the best physics sandbox game").

## What it is

Build towers, carts and chaos from beams, crates, boulder balls and rolling
wheels — then knock it all down. The game runs entirely offline as static
files: open `game/index.html` in desktop Chrome, no network request, keyboard
+ mouse.

- **Demo scene on load:** a cross-braced crate tower, a motor cart that drives
  itself down a ramp, and a swinging wrecking ball — all live physics.
- **Build toolbar:** Grab, Beam, Box, Ball, Wheel, Bomb, Erase (keys 1–7).
  Drag to lay beams and crates, click to drop balls and wheels, detonate bombs
  that snap beams, grab and flick anything.
- **Collapse you can see:** beams strain red before they snap, crates tumble,
  sparks fly, and the HUD tracks parts, broken beams, standing %, a live chaos
  meter and your best chaos (saved locally).
- **Extras:** Space pause, D rebuilds the demo, C clears the sandbox,
  G flips gravity upside down. Synthesized WebAudio thuds, snaps and booms —
  no audio files.

## How it works

A hand-written verlet physics core (`game/src/physics.js`): point masses joined
by breakable distance constraints, circle-vs-circle and circle-vs-segment
collision, a flat ground and a ramp collider. No library, no engine vendored.

## Play it

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Screenshots are real renders of the game running in a browser, staged by
`game/src/shots.js` through `?shot=start|play|end&seed=1` (see `shots.json`).

## Hand-in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library (`vendor/makefun-game.ts`).

## License

MIT — see LICENSE.
