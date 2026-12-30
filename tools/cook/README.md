# The cook

The person who holds the swatter. Everything of theirs lives in `src/cook/`, `public/data/cook/`, `assets-src/cook/`, `tools/cook/` and `test/cook.test.js`.

```js
import {createCook} from './cook/index.js'
const cook = createCook({scene, renderer, swatter, room}) // the tool from createSwatter; `room` is the group they stand in and vanish with
cook.update(dt)                                            // every frame, right after swatter.update
cook.shoes                                                 // what slippers and legs take up on the floor right now
await cook.ready                                           // true once they are there, false if disposed first, rejects if a file is missing
cook.dispose()                                             // any time
```

`main.js` makes them 2.5 s after the menu is up (with the light menu: once a round runs), so nothing on the way into the game waits. They go on with breakfast while the spider is on the towel or the floor, and are gone with the kitchen on the street. `adventure/outside.js` walks spider and camera round `cook.shoes`.

## What it may and may not do

- It reads `g`, `phase`, `t`, `at`, `yaw`, `speed` and `top` of the swatter and writes none of them. It has no clock for the attack, so a strike that starts late, is moved by the room or is called off finds the cook where it needs them.
- It hides the three meshes inside `swatter.g` once everything is ready and draws its own swatter in their place. `dispose()` shows them again. If loading fails, the game looks as it does without a cook.
- The warning mark, `blow()` and the hit area are not touched.

## Why the swatter is drawn differently

The game's rod is straight, 2.3 mm thick and lies flat on the table at the blow. In a first sweep over 36 targets and turns, a fist round it sat up to 30 mm inside the tabletop in 14 of them. While it aims the game also leans it by up to 53 degrees with the hand end up; no fixed grip can hold both that and the flat blow, the hand would have to turn over by about 150 degrees in between.

The smallest change to the picture that fixes it: the net, its middle, height and turn stay exactly the game's. The wire rises by 68 mm on its way to the hand (more over tall things, at most 200 mm) and ends in a handle. While it aims, the net leans the other way by 0.3 of the game's angle, so in the wind-up its tilt differs from the game's by up to 69 degrees. At the blow and while it lies there it is the game's own to the micrometre.

## Rebuilding

Linux machines only: `bash tools/cook/build.sh make`, `node tools/cook/pack.mjs .cook-out/build/cook.glb public/data/cook/cook.glb` (and `cook-phone.glb` to `phone/cook.glb`), `bash tools/cook/textures.sh public/data/cook`, `bash tools/cook/light.sh`, `node tools/cook/manifest.mjs`. `build.py` also looks how closed in every corner of the figure is and keeps it as `_SHADE`, which `looks.js` takes off the light that comes from all around. `reach.mjs` sweeps every target, `film.mjs` takes silent pictures, `rooms.mjs` plays with two people.
