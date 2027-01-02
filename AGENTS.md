# Spider Simulator, for agents and people who change it

A third-person browser game: you are a jumping spider on a breakfast table, you creep up on flies, pounce, fight other players' spiders and stay clear of a flyswatter. Then you follow Pip down the towel, through the pipes and across the street. It is built with Three.js, WebGL 2, Vite and strict TypeScript. It is live on Open Web Arcade with real players in one shared kitchen, so a change that looks harmless can reach them all.

[README.md](README.md) is for players, [REMIX.md](REMIX.md) for people who make their own version of the game.

## Folders

| Folder | What is in it |
| --- | --- |
| `src/` | The kitchen game. `main.ts` starts everything and runs the loop, `remix.config.ts` holds the values that are meant to be changed |
| `src/net/` | The shared kitchen: the wire to the relay, the player who settles catches (`table.ts`), rivals, fights, silk lines, recordings and bots |
| `src/cook/` | The person at breakfast who holds the swatter |
| `adventure/` | The way down: towel, pipes, garden and maze. `adventure/street/` is the crossing with its shoes |
| `adventure/static/`, `public/` | Files that go into the build as they are, with their credits. `public/basis/` is vendored and stays JavaScript |
| `test/`, `adventure/*.test.ts` | Tests for plain Node.js, without a browser |
| `tools/` | Browser checks, packers and measuring tools. `tools/release/` is what players download, `tools/cook/` builds the cook, `tools/typescript/` belongs to the move to TypeScript |
| `blender/`, `assets-src/` | The scene and where its originals come from |
| `docs/notes/` | What the code cannot say by itself, see below |

## Commands

Use Node.js 22.18 or newer. It runs the `.ts` files directly, so there is no compile step for tests and tools.

| Command | What it does |
| --- | --- |
| `npm run dev` | The game at `http://localhost:5199` |
| `npm run build` | The finished game in `dist/` |
| `npm run check` | Types, lint, format and tests. Run it before every push, CI runs the same |
| `npm run typecheck`, `npm run lint`, `npm run format` | One of them alone, `format` writes |
| `npm test` | The tests alone |
| `npm run check:game` | Plays the build in a real browser. One part alone: `npm run check:game -- hunt` (also `panels`, `company`, `screens`) |
| `npm run check:rooms` | The arcade frame, the relay and the way down |
| `npm run build:portal itch`, `npm run check:portal itch` | A build for another site, and its check |

The browser checks need a build first and take the installed Chrome. `CHROME=/path/to/chrome` picks another one.

## Testing

- **Always muted.** Start every browser with `--mute-audio` before the first page opens. The checks assert it. With `?test` the game itself starts without sound too.
- A new test file is named after the file it tests: `src/hunt.ts` has `test/hunt.test.ts`.
- Drawing without a graphics card takes minutes. The checks replace the draw calls with a counter, shaders are still built.
- `npm run dev` with `/?test` puts `game`, `player`, `flies`, `swatter`, `lens`, `shot()` and `tick()` on `window`. `/?phone=1` shows the phone version.

## What must not change by accident

- **What travels between players.** The pose array, event names, bit fields and `v: 1` in `src/net/wire.ts` are shared with players on older builds and with the relay. The layouts are in [docs/notes/shared-kitchen.md](docs/notes/shared-kitchen.md).
- **What is saved.** The `localStorage` keys (`spider-best`, `spider-life`, `spider-taught`, `spider-skills-v1` and so on) and their formats hold people's progress.
- **Recordings.** `src/net/tape.ts` has a revision number. `test/tape.test.ts` tells you when it has to go up.
- **Shader text.** Several shaders patch code of Three.js by exact text and throw when it is not found.
- **Source that other source reads.** `tools/table.ts` reads `HOVER` in `src/world.ts`, `tools/cook/kitchen.ts` patches `src/main.ts` while serving it, `test/check-parts.test.ts` reads `tools/check.ts` and the workflow, `test/remix.test.ts` checks that `REMIX.md` still quotes the code.
- **Generated files.** `src/net/bots.ts` comes from `node tools/recorded.ts --bots`, `src/cook/table.ts` from `node tools/cook/heights.ts`.
- **Credits.** Licence and attribution notices stay, in the code, in `public/credits.txt` and in `adventure/static/**/credits.txt`.
- **The download.** `node tools/release/pack.ts` writes `play.mjs` and `relay.mjs` into `dist/`. Players run them with Node.js 18.

## Rules

- **Strict TypeScript only.** No new `.js`, `.mjs`, `.cjs` or `.jsx`. Vendored files and built output keep their language.
- No `any`, no `@ts-ignore`, no `@ts-nocheck`, no `eslint-disable`, no cast through `unknown`. Give the game's own things named types instead of casts. What comes from `JSON.parse`, `fetch` or the relay gets its type where it enters.
- Node.js and the build only erase types. So no enums, no namespaces, no parameter properties, and class fields that exist only for the type checker are written `declare name: T`. A bare `name: T` adds a field at run time.
- Imports carry the `.ts` ending. Types come in with a separate `import type` line, because an emptied `import {type X}` still loads the file.
- **No comments.** Names, types and tests carry the meaning. A measured number, a reason or a trap that they cannot carry goes into `docs/notes/`. Licence notices are the exception.
- A new source file stays under 1,000 lines.
- No browser-default controls: buttons, sliders, dialogs and scroll bars are styled like the rest of the game.
- Text a player reads is short, plain English.
- The repository is public: no keys, no private data, no player numbers.
- Every change goes through a pull request. Never push to `main`. Releases are made by the maintainers.

## Format

Prettier formats code, JSON and Markdown at 120 columns. `.prettierignore` leaves out what must stay byte for byte: `index.html` and `public/` are shipped as they are, custom properties in the stylesheets would gain spaces in the shipped file, and some JSON files are written by scripts.

## Notes

Read the one that covers the file you change, and add to it.

- [spider-and-kitchen.md](docs/notes/spider-and-kitchen.md): spider, flies, camera, light, room, sound
- [rules-and-pages.md](docs/notes/rules-and-pages.md): rules, menus, saves, loading, stylesheets
- [shared-kitchen.md](docs/notes/shared-kitchen.md): multiplayer, fights, silk lines, recordings
- [cook.md](docs/notes/cook.md) and [tools/cook/README.md](tools/cook/README.md): the person at breakfast
- [adventure.md](docs/notes/adventure.md): towel, pipes, maze and street
- [scene-tools.md](docs/notes/scene-tools.md): Blender, Python and shell scripts, the workflow
- [tools-and-tests.md](docs/notes/tools-and-tests.md): what each tool and test is for, and how to run it
- [typescript.md](docs/notes/typescript.md): the move to TypeScript, the same-bytes check, carrying an old branch over
