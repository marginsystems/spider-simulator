# Remix Spider Simulator

Spider Simulator is a 3D browser game about a real jumping spider on a very large breakfast table. The player crawls, creeps up on flies, crouches and pounces, and has to be somewhere else when the flyswatter lands, all before the alarm rings. It is built with Three.js, TypeScript and Vite: the spider, the flies, the swatter and every sound are made in code, and only the kitchen is a model file.

## Start here

Use Node.js 22.18 or newer. You need no key, no Blender and no other program.

```sh
npm ci
npm run dev      # http://localhost:5199, or the next free port: use the address it prints
npm test         # about a minute, needs no browser
npm run check    # types, lint, format and the tests
npm run build    # writes the finished game to dist/
npm run preview  # serves dist/ at http://localhost:5198
```

1. Set `openKitchen` to `false` in `src/remix.config.ts`. The shared kitchen needs our multiplayer server, which a remix does not have. The game then opens with the timed hunt, and the 12 field notes about the other spiders in that kitchen are left out.
2. Change the numbers, the words and the animals, as below.
3. Build, look at it, and go through [Check your remix](#check-your-remix).

Work in your own copy or fork, not in a branch of this repository. To publish the remix, follow `https://openwebarcade.com/games/spider-simulator/remix.md`. `openwebarcade.json`, `cover.jpg` and the page description in `index.html` still describe the original: give your remix its own words, name and picture (`cover.jpg` is a 1600 by 900 JPEG). In `openwebarcade.json`, `developer`, `developer_url` and `source_url` are you and your own copy. The README and `package.json` are not part of the game.

## Change the numbers

They are all in `src/remix.config.ts`. Units and sensible ranges are in the table below and, value by value, in [docs/notes/rules-and-pages.md](docs/notes/rules-and-pages.md). The game reads them from there and nowhere else.

| Value | What a player notices | Range |
| --- | --- | --- |
| `openKitchen` | `false`: the timed hunt alone, no server | `false` in a remix |
| `texts.title`, `texts.story`, `texts.start` | The two title lines, the sentence below, the big button | short |
| `texts.prey` | What is hunted, in every hint and in the results: `['a kitten', 'kittens']` | one and many |
| `texts.swatted`, `texts.morning` | The two ways a round ends: two title lines and a sentence | short |
| `round.seconds`, `round.secondsPerCatch` | How long a round is, and what a catch wins back | 30 to 180, 0 to 10 |
| `round.points`, `round.airTimes`, `round.dodgePoints` | Points for a catch, for one in mid leap, for a near miss | 10 to 1000, 1 to 5, 0 to 1000 |
| `round.nervePoints` | Points for sitting still under cover until they stop looking | 0 to 1000 |
| `round.comboMost`, `round.comboSeconds` | How high a row of catches counts, how long it lasts | 1 to 20, 2 to 20 |
| `round.lessonSeconds` | How long the clock waits for a new player's first catch | 0 to 60 |
| `spider.walk`, `spider.stalk` | Walking speed, and the part of it that is left with Shift | .1 to .35, .1 to .6 |
| `spider.leap`, `spider.gravity` | How far and how high it pounces | .7 to 1.6, 4 to 15 |
| `spider.crouchSeconds`, `spider.slowMotion` | How long to hold Space for the longest leap, how slow a leap looks | .2 to 1.5, 1 to 10 |
| `spider.fur`, `spider.coat` | How thick the fur is, and which of 12 real species it looks like | .2 to 1.3, 0 to 12 |
| `spider.skin`, `spider.ink`, `spider.smoke`, `spider.rust`, `spider.cream`, `spider.spots`, `spider.jaws`, `spider.jawsLow` | Its colours, while `spider.coat` is 0 | colours |
| `flies.count`, `flies.size` | How many there are, and how big | 4 to 30, .6 to 2.5 |
| `flies.shy`, `flies.shyFirst`, `flies.hears` | How easily they startle, the same for a new player, and from how far | 0 to 3, 0 to 3, .04 to .15 |
| `flies.staySeconds`, `flies.backSeconds` | How long one sits, how soon a new one comes | 1 to 30, 0 to 10 |
| `flies.reach`, `flies.buzz` | How exact a leap has to be, the pitch of the hum | .015 to .05, 60 to 600 |
| `flies.body`, `flies.shine`, `flies.belly`, `flies.eyes` | The colours of a fly | colours |
| `swatter.firstSeconds`, `swatter.patience`, `swatter.rest`, `swatter.speed` | When the swatter first comes, how long you may sit still, how often and how fast it strikes | 0 to 60, 2 to 20, 1 to 30, .4 to 2.5 |
| `swatter.colour` | Its plastic | a colour |
| `light.sun`, `light.bulbs`, `light.exposure` | Sunlight, the strings of lights, how bright it all is | colours, .4 to 1.4 |
| `sound.volume`, `sound.music`, `sound.beat`, `sound.tune`, `sound.bass` | Loudness, tempo and the melody | 0 to 1, 0 to 1, .1 to .4 seconds a note, 32 and 16 MIDI notes |

`flies.count` may only change while `openKitchen` is `false`: the shared kitchen counts on 18.

## Change what things are

### The prey: flies

`bottleFly()` in `src/bottle.ts` builds the shape, `bottleSkin()` its surface, `bottleWing()` a wing. `createFlies()` in `src/flies.ts` puts them together, says where they go and decides when they are caught. `src/fly-moves.ts` is how a fly stands, walks, lands, drinks and cleans itself: its body has 32 parts that move, listed at the top of `src/bottle.ts` and in [docs/notes/spider-and-kitchen.md](docs/notes/spider-and-kitchen.md). A replacement can be much simpler and gives back `{body, fronts, hips}`:

- `body`: one merged geometry. +Z is forward, +Y is up, the origin is the middle of the body, the feet stand on y = -2 (`FLOOR`). One unit is 1.85 mm, so about 5 units long and 2 to 4 high fits. `flies.size` makes all of it bigger.
- `fronts`: two geometries, right and left front leg, each with its hip at the origin. The game swings them while the animal washes. `hips`: where those two sit on the body.
- The wings are added in `src/flies.ts`. They beat in flight and lie on the back at rest. To leave them out, give back `wings: false` as well. The animal flies all the same.
- To use a model file, put a `.glb` in `public/data/`, load it in `start()` in `src/main.ts` before `createFlies()` is called, with an address like `new URL('data/cat.glb', document.baseURI).href`, and use its geometry as `body`. Scale it to the units above. A material on anything that moves goes through `lit()` from `src/light.ts`, or it stays dark.

### Example: turn the flies into cats

1. Make a new file, `src/cat.ts`. Every part is `finish(shape, colour, metal, roughness)`. A colour can also be a function of the place: here `tabby` paints stripes. The front legs are parts of their own, because the game moves them: here the cat washes its paws.

```ts
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {blob, rod, finish, FLOOR} from './bottle.ts'
import {lit} from './light.ts'

const V = T.Vector3,
  FUR = new T.Color(0xe08a3c),
  DARK = new T.Color(0x9c4a14),
  WHITE = new T.Color(0xfff1de),
  PINK = new T.Color(0xe88a8a),
  EYE = new T.Color(0x9be04a),
  BLACK = new T.Color(0x0a0808)
const {smoothstep} = T.MathUtils

const tabby = (p: T.Vector3, n: T.Vector3, c: T.Color) =>
  c
    .copy(FUR)
    .lerp(DARK, smoothstep(Math.sin(p.z * 6), 0.3, 0.8) * (p.y > -0.4 ? 1 : 0))
    .lerp(WHITE, smoothstep(-n.y, 0.35, 0.8))

function leg(list: T.BufferGeometry[], x: number, z: number, top: number, bottom: number) {
  list.push(
    finish(rod(new V(x, top, z), new V(x, bottom + 0.15, z), 0.24, 0.2, 10), FUR, 0, 0.9),
    finish(blob([x, top, z], [0.24, 0.24, 0.24], null, 14, 10), FUR, 0, 0.9),
    finish(blob([x, bottom + 0.17, z + 0.1], [0.26, 0.17, 0.34], null, 12, 8), WHITE, 0, 0.9),
  )
}

export function catBody() {
  const body = finish(blob([0, -0.35, -0.7], [0.8, 0.78, 1.5]), tabby, 0, 0.9)
  const head = finish(blob([0, 0.45, 1.15], [0.86, 0.76, 0.72]), tabby, 0, 0.9)
  const muzzle = finish(blob([0, 0.22, 1.72], [0.4, 0.27, 0.3], null, 16, 10), WHITE, 0, 0.9)
  const nose = finish(blob([0, 0.36, 1.99], [0.1, 0.07, 0.07], null, 10, 8), PINK, 0, 0.5)
  const parts = [body, head, muzzle, nose]
  for (const s of [-1, 1]) {
    const ear = new T.ConeGeometry(0.32, 0.62, 4).rotateZ(-0.25 * s).translate(0.5 * s, 1.24, 1.05)
    const inner = new T.ConeGeometry(0.19, 0.42, 4).rotateZ(-0.25 * s).translate(0.5 * s, 1.19, 1.17)
    const eye = blob([0.36 * s, 0.56, 1.7], [0.19, 0.22, 0.12], null, 14, 10)
    const pupil = blob([0.37 * s, 0.56, 1.79], [0.06, 0.17, 0.06], null, 10, 8)
    parts.push(finish(ear, FUR, 0, 0.9), finish(inner, PINK, 0, 0.9))
    parts.push(finish(eye, EYE, 0, 0.15), finish(pupil, BLACK, 0, 0.1))
    for (const up of [-0.06, 0.06]) {
      const whisker = rod(new V(0.2 * s, 0.24, 1.9), new V(1.15 * s, 0.24 + up * 3, 1.75), 0.014, 0.006, 3)
      parts.push(finish(whisker, WHITE, 0, 0.5))
    }
    leg(parts, 0.45 * s, -1.6, -0.6, FLOOR)
  }
  const path = [new V(0, -0.1, -2), new V(0, 0.3, -2.7), new V(0, 1.2, -2.9), new V(0.2, 1.9, -2.6)]
  const tail = new T.TubeGeometry(new T.CatmullRomCurve3(path), 20, 0.17, 8)
  parts.push(finish(tail, tabby, 0, 0.9))
  parts.push(finish(blob([0.2, 1.9, -2.6], [0.19, 0.19, 0.19], null, 10, 8), WHITE, 0, 0.9))
  const fronts = [1, -1].map(() => {
    const list: T.BufferGeometry[] = []
    leg(list, 0, 0, 0.1, FLOOR + 0.72)
    return mergeGeometries(list)
  })
  return {body: mergeGeometries(parts), fronts, hips: [1, -1].map(s => new V(0.42 * s, -0.72, 0.45))}
}

export const catSkin = () => lit(new T.MeshStandardMaterial({vertexColors: true, roughness: 0.85}))
```

2. In `src/flies.ts`, use it:

```diff
-import {bottleFly, bottleSkin, bottleWing, UNIT} from './bottle.ts'
+import {bottleWing, UNIT} from './bottle.ts'
+import {catBody, catSkin} from './cat.ts'
-  const model: Prey = bottleFly(),
-    skin = bottleSkin(),
+  const model: Prey = catBody(),
+    skin = catSkin(),
     wing = bottleWing()
```

3. In `src/remix.config.ts` set `openKitchen: false`, `texts.title: ['Kitten', 'Pounce']`, `texts.story: 'Eight legs. One breakfast.\nCatch kittens before the alarm rings.'`, `texts.prey: ['a kitten', 'kittens']`, `flies.size: 1.6` and `flies.buzz: 70`, which turns the hum into a purr.
4. A meow for every catch: in `src/audio.ts`, put `tone({f: 560, f1: 940, d: .12, v: .2, type: 'sawtooth', a: .03}); tone({f: 940, f1: 480, d: .3, v: .18, type: 'sawtooth', t: now() + .12});` right behind `snap: k => {`, each call on a line of its own.
5. The words outside the config are in `src/notes.ts`: the `how` lines of the notes `ruler`, `fly` and `many` tell the player to catch a fly, and so does one line in `JUMPS`. Put the new name in those four. The `text` lines are true facts about real animals, with a source. Leave them, or rewrite the note `fly` as a fact about cats with a source of its own. Keep the number of notes, a test counts them.

These cats keep the wings, because they still fly. Their colours are in `src/cat.ts`, so `flies.body`, `flies.shine`, `flies.belly` and `flies.eyes` do nothing any more. The swatter, the spider and the kitchen stay as they are unless you want them changed too.

### The enemy: the swatter

`createSwatter()` in `src/swatter.ts` builds it from `head`, `neck` and `rod`, in metres. The head lies flat at y = 0 with its handle towards +Z. For a giant cat's paw instead:

```diff
   const g = new T.Group()
-  g.add(head, neck, rod)
+  const fur = lit(new T.MeshStandardMaterial({color: 0xe08a3c, roughness: 0.9}))
+  const arm = new T.Mesh(new T.CapsuleGeometry(0.03, 0.6, 8, 20).rotateX(Math.PI / 2), fur)
+  arm.position.set(0, 0.03, 0.36)
+  const ball = (x: number, y: number, z: number, a: number, b: number, c: number) => {
+    const m = new T.Mesh(new T.SphereGeometry(1, 28, 20), fur)
+    m.scale.set(a, b, c)
+    m.position.set(x, y, z)
+    return m
+  }
+  const toes = [-0.036, -0.012, 0.012, 0.036].map(x => ball(x, 0.014, 0.012 - D, 0.014, 0.015, 0.018))
+  g.add(arm, ball(0, 0.022, 0, W, 0.023, D), ...toes)
```

Keep the size: `W` and `D` also set what it hits and the red mark on the table. The holes of the net in that mark are drawn by the shader in the same file. Its sounds are `warn`, `lock`, `swing`, `slam` and `squash` in `src/audio.ts`.

### The player: the spider

`createSpider()` in `src/spider.ts` builds the whole animal in millimetres and moves its legs. The feet, the jump, the swatted pose and the eyes all depend on its eight legs and two body parts, so change it, do not replace it:

- A different animal in a minute: `spider.coat` from 1 to 12, or the colours in the config.
- Its shape: `headShape()`, `tailShape()`, `EYES` and `LEGS`. Its markings: `headTint()` and `tailTint()`.
- Something on its head: add a mesh to `head` in `createSpider()`, for instance cat ears. The top of the head is near `(0, 3.6, 2.5)`. Use `lit()` for its material.

### Props on the table

The kitchen is one packed file, `public/data/kitchen.glb`, with its light baked in, so the props cannot be moved one by one. You can add your own in `build()` in `src/world.ts`, for instance a red block that the spider can climb:

```diff
   const bulbs: Coating[] = [],
     settled: string[] = []
+  const paint = new T.MeshStandardMaterial({color: 0xc03030, roughness: 0.6})
+  const block = new T.Mesh(new T.BoxGeometry(0.08, 0.05, 0.08), paint)
+  block.name = 'light:block'
+  block.position.set(-0.4, 0.025, 0.1)
+  gltf.scene.add(block)
```

The name has to begin with `light:`, or it looks for baked light and stays black. The table top is y = 0 and reaches from -.86 to .86 in x and from -.48 to .48 in z. Stay under .4 high and away from `START` in `src/player.ts`, where the round begins.

## Change the look, the sound and the levels

- **Interface**: colours and type are at the top of `src/style.css` (`--butter`, `--paper`, `--ink`, `--jam`), the page is `index.html`. Its words in double braces come from the config. The hints are in `coach()` in `src/main.ts`.
- **Picture**: blur, sunbeams, bloom and grain are in `src/lens.ts`, the wood under the menu in `src/stage.ts`. These are shaders, so their numbers stay there.
- **Sun and sky** settings live in `public/data/level.json`. The bounced light is baked for the sun we have, so small changes look best. Every device uses the same 4096 × 2048 panorama in `public/data/sky.webp`.
- **Coats** use the markings in `src/coats.ts`, the small illustrations in `src/swatch.ts` and the goals in `src/trials.ts`. Keep coat numbers in sync across those three files.
- **Sound**: everything is synthesised in `src/audio.ts`. `sounds` has one line for each effect, made of `hiss()` and `tone()`. There are no audio files.
- **Rules**: `src/round.ts` has the clock, the score and the swatter's patience. It knows nothing of the page and is easy to test.

## How the code is laid out

| File | What it does |
| --- | --- |
| `src/main.ts` | Starts everything, the loop, the rules in play, menus and hints |
| `src/remix.config.ts` | The values above |
| `src/player.ts`, `src/input.ts` | How the spider walks, climbs and leaps; keys, mouse and touch |
| `src/spider.ts`, `src/hair.ts`, `src/coats.ts` | Its body, its fur, the 12 other species |
| `src/flies.ts`, `src/bottle.ts`, `src/fly-moves.ts`, `src/hunt.ts` | The flies, how one is built, how it moves, which one is aimed at |
| `src/swatter.ts`, `src/round.ts` | The enemy and the rules |
| `src/world.ts`, `src/light.ts`, `src/lens.ts` | The kitchen, its light, the picture |
| `src/hud.ts`, `src/notes.ts` | Words over the picture, the field notes |
| `src/net/` | The shared kitchen. Off with `openKitchen: false` |

## Keep it working

- Only relative paths, and no requests to other servers. No camera and no multiplayer server in a remix.
- Phones load other files: `src/phone.ts` picks them and `public/data/phone/` holds two of them. Look at your remix with `?phone=1` too.
- These look unused and are needed: `public/basis/`, `public/data/probes.bin`, `src/net/` and `tools/pieces.ts`, which cuts the big files into pieces during the build.
- Saves work on the arcade: it keeps `localStorage` for each game and player. Still, nothing may depend on it: every read and write in the code is allowed to fail.
- The sound starts with the player's first press, and the speaker button and M turn it off for good. Keep that, and keep the field notes' sources next to their facts.

## Check your remix

1. `npm run build`, then `npm run preview`, and open `http://localhost:5198`. The spider appears within seconds, the kitchen fades in, and the button starts a round at once.
2. Catch something. Then start a new round, walk out into the open and sit still: after 13 seconds or more a red mark appears and the round ends under the swatter. Beside or under something it may miss. Play another until the clock runs out. In a player's first round the clock waits up to `round.lessonSeconds` for the first catch, and the swatter waits with it.

   An agent needs a browser with WebGL 2: any Chromium with `--mute-audio --use-angle=swiftshader --enable-unsafe-swiftshader` works without a graphics card, but draws slowly. Run `npm run dev`, open `/?test&phone=1&fur=.2` in a small window, start a round, and paste this in the page for ten seconds of play without drawing:

   ```js
   const {pilot} = await import('/tools/pilot.ts'), play = pilot(), draw = lens.render
   window.__manual = 1; lens.render = () => {}
   for (let i = 0; i < 600; i++) { play(1 / 60); tick(1 / 60) }
   lens.render = draw; tick(1 / 60)
   ```

   To reach the end of a round, call only `tick(1 / 60)` until `game.over`: `play` keeps winning time back. `game`, `player`, `flies` and `swatter` are there to look at. For a close look at an animal: `const p = flies.flies[0].pos; shot([p.x + .03, p.y + .02, p.z + .03], [p.x, p.y, p.z], 34, .045)`. That is where the lens is, what it looks at, how wide it sees in degrees and how far away it is sharp, in metres. Pick one that sits (`trip` is 1) in the light, and step back for bigger animals.

3. Open `http://localhost:5198/?phone=1` as well. The browser console stays free of errors.
4. `npm run check`: types, lint, format and tests. Some tests hold the original's own numbers: if you changed the rules, `test/round.test.ts` tells you which one, and that number in the test may change with it. The same goes for `test/crawl.test.ts` and `test/still.test.ts` when you change how it leaps or walks, and for `test/beginner.test.ts` when there are fewer flies. `test/remix.test.ts` only checks this guide. `npm run check:game` plays the original with its shared kitchen, so it does not fit a remix.
5. Get the uploader with `curl -O https://openwebarcade.com/cli/openwebarcade.mjs`, outside this folder, and run `node openwebarcade.mjs check dist`. It has to find no problems.

## Credit

`LICENSE` and every copyright line stay as they are. `public/credits.txt` stays in the build, and so does the "Built by Mergestorm" link on the start screen (`#maker` in `index.html`). Add your own name next to them if you like.
