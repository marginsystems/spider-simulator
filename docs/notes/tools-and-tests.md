# Notes: tools and tests

What each tool does, the command that runs it, and what the tests protect, as far as only the comments knew it.

## `tools/arcade-pack.ts`

- Repacks the standalone material maps offline: scan textures to AVIF, the light map to lossless WebP. Run `npm install --prefix /tmp/image --no-save sharp@0.35.6`, then `NODE_PATH=/tmp/image/node_modules node tools/arcade-pack.ts adventure/static dist-arcade`.
- `sharp` is needed for this artwork step only, so it is not a dependency of the game.
- The sources are the uncompressed scan exports in `adventure/`, and the `light.png` of the current Cycles bake.
- The generated files are committed, Vite only copies them.
- After a new bake, run only the last command with `--light-only` appended.
- `compare` checks the decoded samples that the renderer reads, including the angle of every tangent-space normal.
- The ARM map is bound only as `roughnessMap`.
- `street/Diffuse.webp` and every texture that a glTF file refers to stay unchanged. The names listed in the tool belong to the standalone loaders in passage, street and towel.

## `tools/arcade.ts`

- Stands in for Open Web Arcade, to look at the open kitchen without it. It is not run by itself: a Playwright script calls `page.addInitScript(arcade, recordings)`.
- The kitchen is empty until `window.friend(state)` makes somebody come in. `friend(null)` makes them leave. An id and a name after the state make more than one.
- What the game saves is in `window.saved`.
- `window.shared` holds the last state the game sent, the same that a second browser would receive.

## `tools/beginner.ts`

- Plays the first round by the real rules, without a picture, as somebody who has never played: slow to react, bad at steering, runs at every fly until told not to. Run `node tools/beginner.ts [rounds]`.
- It says how long the first catch takes in the timed hunt and in the open kitchen.
- `--old` leaves out the first fly, as for somebody who has caught one before.
- `shared` is the open kitchen with one player in it, who also hosts it. The flies go where the table says, as in `join.ts`.
- `reads` is how many seconds somebody looks at the controls before touching them.

## `tools/blame.ts`

- Tells which of our own functions was at work while the picture stood still. It is a helper for the measuring tools and has no command.
- Call `start(cdp)` before and `report(cdp, page, waits)` after. `waits` are `[end, length]` in milliseconds of `performance.now()` on the page.
- `syncing` is a stretch of work that can be recognised in the profile. It ties the clock of the profile to the clock of the page.

## `tools/check-coats.ts`

- Checks Coats with real saves and inputs against the packaged game, without debug hooks. Run `npm run build`, then `npm run check:game -- panels`. `fitCoats` runs in `npm run check:game -- screens`.
- `Math.random` is seeded at the click on `#play`. The menu animation can use up random numbers while Playwright waits to click.
- Let the live table seat its first fly and let the camera turn to it before the spider walks. Moving cancels that first turn.
- Walking must stop on the very frame that shows the cue, from inside the page. A slow automation round trip can put the fly behind the spider before Space reaches it. Release the physical key in Playwright too.
- The first fly also pays for a skill point. Reassigning that point leaves the timed score alone.
- The first catch makes it a day of play. The pause says what the next day brings, and the start screen says it again when that day has come.
- The green coat is only a preview: other players still see the equipped zebra.
- `fitCoats` keeps the touch targets free under even the longest unlock message.

## `tools/check-gear.ts`

- Takes detailed views of the actual pickups in a private kitchen and writes them to `media/gear/`. Run `node tools/check-gear.ts`.
- The arcade stand-in may own only the kitchen socket. Leave Vite's development connection alone, so that it can use native event listeners. The same goes for `check-line.ts` and `check-shell.ts`.

## `tools/check-hints.ts`

- Checks the hints with the packaged page and Vite's real CSS order, without starting the simulation. Run `npm run build`, then `node tools/check-hints.ts`.
- The same markup is checked with keyboard and with touch.

## `tools/check-journey.ts`

- Checks the way down in a browser with the real room clock, wire, controls and spider movement. Run `node tools/check-journey.ts`. Draw calls are stubs, the visual pass runs separately.
- No fly notices the spiders of this check: `open` tells the flies that the spider is far below the table, as the game does while it is paused. 18 flies land where they like, and coming within 14 mm of one is a catch, so now and then a run failed with "nobody has to catch a fly first". `unnoticed` counts the frames of a walk in which the game did hand over the real position and the check withheld it. The check fails when there are none, so a renamed or moved `update` shows at once. A second way added beside `update` is not counted: it would bring the random catches back.
- `window.flies` is the wrapper of the shared kitchen, and the table asks the object below it. Something changed on the wrapper alone, such as `ahead`, never reaches the table. Change it on the prototype.
- `renderer.render` is replaced so that both simulations run without uploading two complete copies of the tunnel and the street to a software GPU. Matrix updates stay, because aim, camera tracking and the kitchen's visibility tests need them.
- A load that breaks off must leave nothing behind for the next try to stand beside. It is tried once while the files come, and once when everything is all but there.
- Only objects that the way down adds are compared. The kitchen itself still changes behind the menu: a body for whoever comes next joins it, and the backdrop of the loading screen leaves.
- The way down is prepared at the menu, where no swatter gets a spider that sits and waits.
- The observer stays in the kitchen, sheltered by the pause, while the other client streams the route. This avoids a swat during a long load on a machine with only a CPU.

## `tools/check-line.ts`

- Weaves at the top of the alarm clock, then drives the spider on the line with real keys in a private kitchen: climb, stop, turn back, leap off, catch it in the air, stay on until it gives way. Run `node tools/check-line.ts`. Pictures go to `media/line/`.
- `CHROME=/path/to/chrome` picks the browser. `LINE_FAST=1` draws nothing.
- `MERGESTORM_BOX=1` marks a Mergestorm machine. On Linux it makes Chrome use the graphics card through EGL, on Windows the check then demands an NVIDIA card. The same goes for `check-gear.ts`, `check-shell.ts` and `check-social.ts`.
- The line lives in wall time, so `performance.now` is replaced: a second is sixty frames, however slowly the machine draws them.
- `watch` counts on every frame how many claws hold and how far a holding claw has slid along the silk. The push of a leap is left out, because the legs straighten and let go there.
- Silk 26 mm from the lens must still look like a thread. It is measured by what changes in the picture when the silk is taken out.
- While the silk sweeps by there may be no dotted second thread beside it. Straight across the strand the light may only fall away from the middle. Where it is gone and climbs again, there is a second line. The shallow groove between the two plies does not count.
- Glints on something dark far behind the silk melt into the blur, so none may stand sharp at its edge. A point there that is lighter than the whole ring around it, strand included, is a loose dot.
- The countdown goes on through aiming, leaping and catching the strand again.
- For the leap, aim steeply up along the strand, so that it comes past again on the way down.
- One catch comes out of a long fall beside the strand, faster than a frame can see.
- When the time runs out with the spider on it, the strand creaks first and then lets go.

## `tools/check-path.ts`

- Walks the whole way with real keys: towel, spool, crossing, street, reunion, then the earring maze. Run `node tools/check-path.ts`.
- The browser process stays muted while the sound switch in the game is on, so the actual mix is exercised.
- A spider released on the wall comes to rest softly, and then it stays.
- The cast cancels a held pounce. Releasing or tapping it while crossing must clear the button and never bank a jump on the way out.
- The maze uses the same WASD as the street. The starting point is set outside the mouth, after the reunion.
- In the maze, release the key before the centre of a cell. The spider takes another 12 mm to plant its feet as it turns onto the next leg.

## `tools/check-portal.ts`

- Opens a build for another site the way that site does, in a frame, and plays a little. Run `npm run build:portal itch`, then `npm run check:portal itch`.
- It fails on any error, on any request to somewhere else, and if no bot comes in.
- The site around the game has another address, so the game is a stranger there.
- Drawing is only counted. Without a graphics card it would take minutes.
- For `crazygames` it stays in the menu as long as somebody who reads it (6 s) before it counts the bytes that came before the first round.

## `tools/check-rooms.ts`

- Checks the built game in an arcade frame against a relay with protocol v1, then the complete route against the local relay with test hooks that exist in dev only. Run `npm run build`, then `npm run check:rooms`.
- `away` is a network that lets the hello through and never brings anything back.
- Without the others the same hunt goes on: no pause, no way out to the menu, and they are back by themselves.
- The network comes back only after the first tries have come to nothing.
- Nobody moves the spider here, so the swatter may find it. `over` is the only other screen that is allowed.
- `preview()` sets `NODE_ENV=production`. The hooks for dev therefore run in a fresh process (`check-journey.ts`), so that the mode of the packaged game does not change.

## `tools/check-shell.ts`

- Picks up the shell in a muted, isolated kitchen and lets it meet the swatter. Run `node tools/check-shell.ts`. It captures the moving plates to `media/shell/`.
- Use `SHELL_FAST=1` on machines with only a CPU, for the gameplay checks alone.

## `tools/check-social.ts`

- Runs two real game clients on the local Vite server and writes screenshots to `media/social`. Run `node tools/check-social.ts`.
- Playwright acts as the relay: it passes each event to the other client and sends out the latest states at 20 Hz. There is no production room, no credentials, no recording service and no leaderboard.
- `SOCIAL_FAST=1` skips drawing on machines with only a CPU, as in `check.ts`. `SOCIAL_SWIFT=1` draws in software.
- `SOCIAL_PORTRAIT=1` captures the fully equipped rival through the real lens of the second client.
- `SOCIAL_SILK=1` lets a touch player weave and drive its spider on the line while a desktop peer watches. `SOCIAL_SILK=1 SOCIAL_CHASE=1` tests two spiders on the same silk.
- The save starts one hit short of the next level, so the real pounce must earn it.
- For the portrait all startup draws stay (sun, reflection probe, eyes). On a CPU only the gameplay frames between loading and the portrait are skipped.
- `lineUp` puts both on bare tabletop, facing each other. From there all movement uses game input and the same snapshots, collision, pounce and scoring code as play.
- Both marks of `lineUp` stay clear of the old spawn during delayed playback. A reset after a walk-over teleports the walker back across its peer, so let that old path leave both playback buffers before fixing the marks.
- `checkBearing`: Fern stays 6.8 cm due north of Pip, and turning left puts her to the right of the camera. The roster must update even when nobody scores or moves.
- `photographRival` ticks once so that the new dimensions reach the fur and shadow uniforms too. Several shots collect subpixel samples on one pose without advancing the match.
- The first frame after a long pause clears any pending swat.
- `checkEquipment` visits the active sites and sets no inventory flags, so each pickup passes through the shared clock, the collision and the outgoing pose. The camera stays on the receiving client, and the plates get time to seat.
- Only the two scripted swats may fire in `checkEquipment`. A random strike by the host, or its old locked target, could redirect either one.
- The movement check on the line also turns random strikes off, on the swatter itself: the multiplayer wrapper calls `start` on the underlying swatter directly.
- `up` lifts only the finger that is named, the others stay on the glass. `stick` takes 1 for all the way up and -1 for all the way down.
- After the leap off the line the silk button is held until the claws have the strand again.
- A pause shares an inactive pose (`over`). The owner keeps the countdown, but peers stop drawing this spider's silk until play goes on.
- When the time is up the strand gives way for both.
- `checkChase` counts the strands that are handed to the real renderer, including a local copy made by accident.
- Pip's fall starts just before the real keydown reaches the game, so that even a slow machine cannot miss the short time in reach of Fern's silk.
- The heal check places a fly by the injured spider. The normal collision and the verdict of the host award it, then the real HUD and the HP shared back to the attacker are checked.
- A peaceful neighbour does not set off a display by being near. Only the emote lifts the front legs, and only while the bubble is there.

## `tools/check-spider.ts`

- Checks My spider against the packaged game: the panel, its keys, and what is left of the window for the animal. Run `npm run build`, then `npm run check:game -- panels` and `npm run check:game -- screens`.
- Tab goes round what can be seen and reaches nothing behind this screen. An offer to save the spider waits behind it too.
- A save from before the days were counted, written today, counts today already.
- The spider's name stands over it and nowhere else.
- The title buttons have dark words, so they have to stay bright under the mouse.
- The photo is saved by the game itself here. Its keys stay with the picture, and the focus comes back.
- Enter presses the button it is on. It must never start a round from here.
- Coats opened from here comes back here, and Escape leaves for the menu.
- In a round My spider pauses first, and closing it goes back to the pause.
- Nest: a returning player can start with the newest find, rename the spider, or cancel a drag without losing a hanging piece.
- `checkBadge` puts a page around the game that answers like the arcade. Nothing is bought.
- The badge preview goes along to Coats and back, and ends with the screen. Once bought, the badge stays and the offer goes.
- The frame may not download anything. The page around it gets the picture, also when that page says so only after the shot.
- A call or an interrupted gesture must leave both the tray and the hanging pieces alone. The next ordinary tap still selects the drop.
- `fitSpider` measures with the longest of everything: a full name, a high level and the badge on offer.
- Trying the badge on changes the words but never moves what is below them.
- The name hangs over the middle of the animal, so its place tells where the animal is in the space that the words leave.
- The badge hangs above the name and a title. It keeps clear of the corner buttons and of the edge.
- The print is checked with everything it can offer and with its longest line.

## `tools/check-stack.ts`

- One real client joins seven existing players over a local 20 Hz fixture, to exercise the keyboard and both directions of the wire. Run `node tools/check-stack.ts`.
- `tower` sends the top first, so that the decoder cannot depend on getting the root first.
- `state[9]` and `state[11]` are written by hand as full grip, no lag, root 2. Keep them independent of the player's encoder.
- A held approach should stop on the crown. After that only the seven peers move.

## `tools/check-walkover.ts`

- Lets one of two live Vite clients walk over the other, with a 20 Hz loopback relay like the one in `check-social.ts`. Run `node tools/check-walkover.ts`.
- `WALKOVER_RELAY=ws://127.0.0.1:8798/v1/spider-simulator` uses a local relay instead.
- Both face along the same strip of bare tabletop. Wait for both remote tracks to settle after placement before measuring. From then on only keys move them.
- Random swats are kept out of this contact test, PvP stays on.

## `tools/check.ts`

- Opens the built game in a real browser, plays a little and fails on any error. Run `npm run build`, then `npm run check:game` for every part or `npm run check:game -- hunt` for one. The parts are `panels`, `hunt`, `company` and `screens`. GitHub runs them side by side.
- Drawing is swapped for a counter, because without a graphics card it would take minutes. Shaders are still built.
- `CHROME=/path/to/chrome` picks the browser, otherwise it is the installed Chrome. `CHECK_OUT_DIR` picks another build than `dist`.
- `BOXES` is the game's box on the arcade's page, on windows 1280, 1366, 1536 and 1720 wide: 793x446, 857x482, 966x543 and 1083x609.
- `open`: these browsers have no graphics card and say so, and the game would tell the player. They therefore name one, unless `soft` is set.
- `open` holds the four panels still that slide into place (`#menu`, `#notes`, `#closet`, `#journal`). The spring takes 0.8 s, and after a change of the window size Play travels more than 130 px. Playwright presses as soon as a button has the same place in two frames, which is also true for the first two of the spring. On a slow machine Play then left between the finger and the click, and `screens` waited two minutes for a round that never began.
- `expected` takes out errors that a check caused itself.
- `panels` covers what is beside the animal: My spider, the Supporter badge and Coats.
- `hunt` covers loading, a first hunt with its facts and tips, and files or graphics that go missing.
- `hunt` refuses the sky once, as a bad connection would, and holds the first geometry piece until an independent download starts. The kitchen is missing the first time in one check.
- `hunt`: the first leap brings the first fact. It stays, also through the pause, until it is closed or read in the notebook.
- `hunt` resets the graphics twice, the second time before the pictures are back from the first. The larger pictures arrive right in the middle of it.
- `hunt`: a quiet hunt still has an aiming mark and earns field notes. What is really visible is checked on both sides of a leap.
- `hunt`: a legacy invite still uses the public relay. Pausing and resuming must neither offer a separate game nor make another connection.
- `company` covers recorded rivals, bots, friends, the swatter and a slow computer.
- `company`: with nobody else there, two recorded rounds hunt along and really catch flies. Under the swatter a life ends and the next one begins, without a menu.
- `company` walks into the open and waits for a real step, because the renderer may be slow. Events are written down as they happen. In its next life the spider leaps, so that this life counts as well.
- `company`: with nobody recorded either, two bots hunt along and say what they are, also when Play is pressed at once.
- `company`: somebody new who only reads the controls gets no swatter, and no fact in the way.
- `company`: on a slow computer (every frame takes 30 ms) the picture gives up sharpness. A new size empties the canvas, so it has to be drawn again each time before anyone sees it. The watcher comes first in a frame, so it sees what the frame before has left.
- `screens` covers a phone in the hand, and every panel at every size.
- `screens` resets the phone's graphics once with most of the pictures sent. None may be sent empty after that.
- `screens` starts with a save at level 3, because a phone shows no facts before that.
- `screens` uses real pointer capture. Both thumbs can move past the buttons, and an interruption must cancel a crouch without taking the first leap.
- The game makes the real health segments only where others hunt along.
- `screens` shows everything a round can show at once with the longest texts: on phones held both ways, and in a narrow window on a computer, which has a mouse and no buttons for thumbs. The arcade adds its own class, so the check does too.
- A window that lost the mouse to the other page is on its pause by then.
- The game folds a card after a while. The whole card is measured.
- When the invitation is inline, `#corner` already includes it.
- `#signals` is hidden during the first hunt.
- `#shut` is measured as laid out, because it is drawn a little smaller while pressed.
- The panels move once the hint is measured. The game goes on during those frames and may write to any of this, so everything is put back before it is measured.
- In the menu, the end of a round, the pause and the notebook, text counts as wide as its words.
- Restart exists only on the solo table. That edition has no multiplayer roster or invitation row (`createTogether`).
- The arcade opens a box in the corner while the game starts, down to 212 px. On a laptop the title keeps clear of it, and the menu keeps clear of the maker's line.
- Alone in the kitchen there is no list, not even an empty box.

## `tools/first-minute.ts`

- Shows the first minute as a new visitor has it: the built game, its own buttons, stick and arrow, no test handles, no sound. Run `npm run build && node tools/first-minute.ts [desktop phone tall box]`. It writes `.cook-out/first/`.
- Mergestorm machines only: on macOS it refuses to run without `MERGESTORM_BOX=1`. `DIST` picks another build, `OUT` another folder for the pictures.
- Each screen has a kitchen of its own.
- A surface that got no colour at all comes out pure black, which nothing in the kitchen is. The tool looks for that four times a second. The drawing buffer has to be kept for it, or the picture may be gone by then.
- It pushes the stick to where the arrow is, seen from the spider in the middle. It turns the view that way too, unless the arrow points behind.

## `tools/frame-cost.ts`

- Measures what one frame costs on a phone while somebody plays: script time by function at a phone's speed, draw calls and corners by thing and by pass, and the graphics card's time for each pass. Run `node tools/frame-cost.ts [desktop|phone] [how many times slower than this machine, 6]`.
- Muted. Mergestorm machines only, with an NVIDIA card.
- `MADE=1` draws the player's spider the way it is made, in 88 pieces, as it is on a desktop. `QUERY` adds to the address of the page.

## `tools/pack.ts`

- Compresses the exported level: meshopt geometry, Basis textures, WebP light atlas. Run `node tools/pack.ts [-v]`. It calls `basisu` and `cwebp`, which have to be installed.
- `far` lists textures that the player can never get near. They stay small.

## `tools/pieces.ts`

- Cuts the kitchen into the pieces that `getPieces` asks for. It has no command: the build gets the pieces instead of the whole file, and `npm run dev` cuts them out as they are asked for.

## `tools/pilot.ts`

- Plays the game by itself as a careful player would: walk, stalk, crouch, pounce. It is for balance runs and for filming. Dev only: open `/?test`, then run `(await import('/tools/pilot.ts'))` in the page.

## `tools/portal.ts`

- Builds the game for another site that takes a zip. Run `npm run build:portal itch`. `src/portal.ts` has what is different there.
- The folder is `dist-<name>`, and the zip lies next to it.
- The build for `y8` needs `Y8_APP_ID` and `Y8_GAME_ID` in the environment.
- Sites that allow no links get a build that names no outside address.
- `INERT` lists names that nobody ever fetches: the SVG and XHTML namespaces, a paper cited in a shader of three.js, and the notices that the fonts' licence wants to keep in `credits.txt`.
- `corner`: the line in the corner leads to the kitchen with real players, or it is not there.
- `unlinked`: the scans are CC0. Their makers stay named, the addresses of their pages can go.

## `tools/recorded.ts`

- Plays whole rounds with the pretend player of `beginner.ts`, grown a little better, records them, and lets each one hunt again in an empty kitchen. Run `node tools/recorded.ts [rounds]`. It says how many of its catches a recording still makes with live flies.
- `--write FILE` saves the recordings as text, for looking at them in the game.
- `--bots` makes `src/net/bots.ts`, the ones that hunt along while there are no recordings of players: some who catch little, some who catch a lot, and two for the swatter.
- `play` is one round alone as the game runs it. A leap and a catch are seen in slow motion, and each catch adds time.
- `again` is the same round at a table where the player only sits and watches from the far corner.
- `cut` ends a round early, on the table with a few flies eaten, where the swatter hits it whichever way it is turned. Part of that test is written as in `main.ts`, so change both together.
- `WANTED` is how many flies each bot catches, `FLAT` which two the swatter gets. A recording is only taken if it catches all of its flies again.

## `tools/split.ts`

- Cuts the packed kitchen into what the game loads, in the order it needs it. Run `node tools/split.ts <kitchen.glb>` after `tools/pack.ts`.
- `kitchen.glb` has the shapes and materials, with a number where each picture goes. It is the same for everyone.
- `pictures-1` has every picture small, enough to open the curtains.
- `pictures-2` has what a phone is still missing. A phone stops there, because it closes a page that takes too much memory.
- `pictures-3` has what a computer is still missing.
- Basis pictures carry every smaller size inside them, so nothing is compressed a second time and nothing is downloaded twice.
- `largest` is the largest size a phone gets, in pixels. The table fills the picture from a spider's height, so it keeps more.

## `tools/start-time.ts`

- Measures how long a first visit waits for the menu and what for: the built game on a line of its own, with nothing kept from before. Run `npm run build && node tools/start-time.ts [desktop phone] [megabits a second, 30] [--profile]`.
- `DIST=other folder` measures another build. `CACHE=1` leaves the browser's cache on. Mergestorm machines only.
- `--profile` needs the names of the functions in the build: `npx vite build --base=./ --minify false`.
- `LIMIT` is how long it waits until it counts as stuck, in seconds, 90 by default. A machine without a graphics card needs more.

## `tools/table.ts`

- Writes the shape of everything the spider can touch, as the game builds it, for `tools/walks.ts`. Run `node tools/table.ts table.bin`.
- `shape` gives three corners for each triangle, as x y z. `keep` picks the things by their name.

## `tools/walks.ts`

- Walks all over a table and scores the view: how long something stands between the lens and the animal, how often a hole has to be cut, how close the lens gets and how fast it turns. Run `node tools/walks.ts table.bin [view.ts]`.
- `solid` is how much solid stuff lies between two points. A cup is a thin wall, air, and a thin wall. A cutting board is 4 cm of wood.
- `inner` is the share of the picture that shows the inner side of something: rays from the lens that meet a back face first, past whatever the see-through hole has taken away. This is what a hollow cutting board looks like.
- `veiled` is how much of the body is behind something, taken at seven places on it, past the see-through hole. 0 means all is in sight.
- `ONLY` takes the names of the spots to walk, with commas between them. `WHERE=1` prints the worst places. `WHY=1` prints how the spider comes to hang upside down.

## `tools/way-down.ts`

- Shows what it is like while the way down loads behind the game on a line of its own: how long it takes, every hitch, and what somebody sees who climbs down the towel before it is there. Run `node tools/way-down.ts [desktop|phone] [megabits a second, 30] [--climb]`. It writes `.cook-out/down/`.
- Muted. Mergestorm machines only, with an NVIDIA card.

## `tools/cook/film.ts`

- Takes silent pictures of the cook in the real kitchen, drawn by the game's own lens. Run `node tools/cook/film.ts stills [names] | clip <names> | cost [--phone] [--cost] [--without]`. It writes `.cook-out/film/`. Mergestorm machines only.
- An entry of `STILLS` is `[where the net lands [x, z], turn, phase, seconds into it, camera, looks at, lens in degrees, sharp at m, aperture]`.
- A part of `CLIPS` has where, turn, how fast the swatter comes (null for breakfast only), the seconds before it starts and after it is gone, then the camera.
- The clips of play use the game's own tick, camera, warning and hit. The view is turned towards the cook, and the spider runs for it.
- The kitchen that everybody shares calls the strikes by the clock on the wall. So the tool waits for a strike and films as fast as the card can. Beginners are left alone, so it takes two flies first.
- `down` goes down the towel in the middle of a strike, across the floor to the slippers, and out on the street, where there is no breakfast. The way down loads only when somebody goes there, so it has to be prepared first.
- `dispose` throws the cook away, makes it again and checks that everything is given back.
- `cost` is what the cook costs: whole frames of the game, finished on the card, with and without the cook. It only means something on a real card.

## `tools/cook/grip.ts`

- Shows where the end of the swatter's rod really goes: every phase, the corners and the middle of the table, and the widest turns. Run `node tools/cook/grip.ts`.
- The rod ends at .68. The point it measures is `GRIP + .06`, which is .62: 6 cm in from the end.

## `tools/cook/heights.ts`

- Works out how high the breakfast stands, for the cook's handle to clear, and writes `src/cook/table.ts` from the kitchen. Run `node tools/cook/heights.ts`.

## `tools/cook/kitchen.ts`

- Opens the real game with its test handles, always without sound, for the pictures and the light of the cook. It is a helper (`openKitchen`) without a command. Mergestorm machines only.
- Without a graphics card a frame takes a second. So nothing is drawn on the way in, and day breaks at once.
- Whatever goes wrong, on the way in or later, the browser and the server are closed too.
- In the open kitchen the swatter is wrapped. `own` is the tool itself.
- `LOUD=1` prints the console of the page.

## `tools/cook/manifest.ts`

- Writes `assets-src/cook/sources.json`: every original that the cook is made of, where it came from, its licence, size and checksum. Run `node tools/cook/manifest.ts`, on remote machines only, after `tools/cook/textures.sh` has fetched the originals.

## `tools/cook/pack.ts`

- Packs the built cook: quantized, meshopt, keys that change nothing left out. Run `node tools/cook/pack.ts <in.glb> <out.glb>`.
- The performances have 15 pictures a second. Each bone's turn is put on top of how it rests. Bones that never move are left out.

## `tools/cook/reach.ts`

- Tries every place and turn that the swatter can strike: does the hand stay on the handle, is the table clear, do the feet stay put, can a wrist do this. Run `node tools/cook/reach.ts [-v] [--roll=a,b,c]`.

## `tools/cook/rooms.ts`

- Puts two players in a real open kitchen, each with a cook, on a slow line. Run `node tools/cook/rooms.ts [seconds, 60]`. It checks that the hand stays on the handle when the host moves a strike, and after the loop stood still for three seconds.
- Drawing is left out, everything else runs. Mergestorm machines only.
- One player's loop stands still for three seconds, twice, as in a hidden tab.

## `tools/cook/stage.ts`

- Has the cook and the real swatter without a screen, for `reach.ts` and the tests. It is a helper without a command.
- `kitchen` is the kitchen as the swatter sees it, from the same heights. `bare` is a bare table.

## `tools/release/play.ts`

- Serves its own folder and opens the game. `tools/release/pack.ts` puts it into the download as `play.mjs`. There the double-click launchers and `node play.mjs` both land in it.

## `tools/release/relay.ts`

- Development and downloaded builds speak the arcade protocol on the HTTP server that already serves the game. The hosted game uses its OWA ticket.

## `test/anatomy.test.ts`

- The clash check: legs, feelers, jaws, eyes and head against each other on a flat floor, while standing, looking, waving, crouching, aiming, holding a fly, walking and pouncing. `SHOW=1 node --test test/anatomy.test.ts` prints the clashes pose by pose.
- Distances are in millimetres, from skin to skin. The coat on a leg stands about .3 mm off the skin.
- `beads` makes each limb a row of balls along its axis. `jawSkin` takes both jaws and their fangs point by point, as drawn.
- Past its joint with the body, a leg stays out of the head, the feelers, the jaws and the other legs.
- The poses of the notebook are checked too: the pressure let out of the legs and back in, the back legs straightening, wiping the face.
- So are the poses of a fight: the threat display while it stands, looks, walks, waves and takes aim, a hit out of each, and lying beaten.
- Being swatted is checked on its own, in every pose the spider can be caught in, because the crushed body is another shape.
- From the results to the notebook the spider gets up. A new round starts at once.
- In the shadow map a hair is left out as a whole. Deciding it at each corner once stretched single hairs into shadows across the table.

## `test/arcade.test.ts`

- Closing and reopening My spider during a checkout must keep the request ID.
- My spider opens again without a badge preview.
- An answer that nobody waits for changes nothing.
- My spider covers the offer to save and gives it back.

## `test/beginner.test.ts`

- The first half minute decides whether someone stays, so a beginner needs a fly in sight and a catch soon.

## `test/bent.ts`

- `bend` takes the palette out of the patched shader of a body and bends its corners the way the shader does. The tests of the walkers and the roaches compare that with the rig.

## `test/brawler.test.ts`

- A rival that was hit fights back on the real table: it finds its foe, can be dodged and never gets lost.
- At the point 20 cm away the tabletop is under another surface, so `near` puts the foe on top of that one.
- `fight` lets it fight for some seconds, looks at every pose, and counts its leaps and hits.
- The chase puts the foe 35 cm away, on the very edge of the table too.

## `test/breaks.test.ts`

- Checks who gets the rest of the kitchen when.
- `game` has a clock of its own: `ms` is how long its frames take, `play` is when somebody hunts.

## `test/camera.test.ts`

- Checks the camera on every screen, around a spider on an empty table.
- Once round on the turntable the lens keeps its distance and never jumps.
- The lowest part of a photo is kept free for the name.

## `test/check-parts.test.ts`

- `main` asks for the job `tests` alone, so a job that `tests` does not wait for could fail unseen. A release is made after that.

## `test/coat.test.ts`

- The other spiders share one coat: the hairs are the same, the colour is each one's own.

## `test/cook.test.ts`

- The cook only watches the swatter. The blow, the warning and the timing stay the game's own.
- `src/net/fused.ts` is imported because in the game others are in the kitchen, and then every body of the page is drawn their way.
- Slippers and legs are checked where they stand at first, and where strikes at both ends of the table leave them.
- `outside` says how far a point is outside a shape, with the same round ends as `constrain()` in `adventure/travel.ts`.
- The shapes may not be much bigger than the feet, or the spider would stop at nothing.

## `test/crawl.test.ts`

- The crawler must never end up inside something it is walking on.
- Phidippus princeps, level jumps (Hill 2006): 3 cm at 57.3 plus or minus 4.9 cm/s, 6 cm at 83.3 plus or minus 3.1 cm/s.
- Phidippus regius, level 6 cm (Nabawy et al. 2018): 0.95 m/s at 26.5 degrees.
- The quickest part of the way back after a fall moves at about 2.2 m/s, which is 3.7 cm a frame.
- Under the table the lens is below, behind and looks up, as `view.ts` has it. Up in the picture is towards the lens there.

## `test/crossing.test.ts`

- The first announcement of the bite is skipped, and the bite must be picked up from a later state.

## `test/days.test.ts`

- Checks when a day of play counts and what it brings.
- 23:30 on the 30th in Los Angeles is already the 31st in UTC. The day is the one where the player is.

## `test/effects.test.ts`

- The dots show the leap that will really happen, and crumbs come to rest on the table.

## `test/fetch.test.ts`

- The kitchen is 58 MB and has to arrive over a connection that stops and starts.
- `plan` says for each request what happens: stop after `cut` bytes by failing or by going silent, or answer with a status.

## `test/fight.test.ts`

- Fights between several players over a make-believe relay that takes its time.
- The local bounce of each client clears `leaping` before either hit message arrives. Hits that cross must still count as a clash.

## `test/fighthud.test.ts`

- Checks the health beside the score and over the others.
- The page is left alone while nothing changes: the fake page counts every change that is made to it.

## `test/flies.test.ts`

- Flies are animals too: they go over things, come in from the room, and get away from a spider they have seen.
- `table` has a row of tall jugs and a low bowl on it, so most straight lines are blocked.
- A new fly appears in the room all at once. No flight covers 10 cm in a frame.
- One test puts jars all over the table with the fly under one of them. The fly may take a few steps.
- Of 3,000 corners about one in seventy has only a slow way out.

## `test/fly-moves.test.ts`

- Checks how flies stand, walk, land, drink and clean themselves, by where the drawn parts are, frame by frame.
- `kitchen` puts `count` flies on an empty table. `step` goes on by one picture and returns the matrices of a fly, in its own units.
- A step while the fly turns moves 1.1 of these units in one picture.
- A flight begins in two ways: `leave`, and the shared kitchen, which writes down where from, where to and how far along it is.
- One test pushes the fly about without rest, much faster than it walks.

## `test/fused.test.ts`

- The other spiders are drawn fused: a few meshes instead of 88. Both ways are worked out corner by corner and hair by hair, the way the graphics card does it, and must end up in the same places. Lengths are in metres.
- At a pole of a shape there is no normal to compare.
- The skinned meshes are skin, feelers and jaws. The plain ones are rims and fangs.
- `strands` is one row of hairs as the shader sees it: where each of them grows, which way, how long, and its colour.

## `test/gear.test.ts`

- The next piece of leg gear begins, and the claws end, where the bone does.
- The nearest place of the skin is found by going round it. The abdomen hangs with its middle 1 mm behind the waist it turns about.
- Only the coat on the abdomen and the legs parts under the gear (`under`). No other part knows about it.

## `test/goals.test.ts`

- What the pause says must be within reach.
- `rush` is a day of "Catch 4 flies", at three in the morning.

## `test/journey.test.ts`

- A save from when two flies were needed still counts.

## `test/knock.test.ts`

- Fights and crowds: how a spider flies off when it is hit, springs back off another one, and shares the ground with others.

## `test/lifecycle.test.ts`

- Rapid hiding and showing never leaves more than one pending RAF. A second `visibilitychange` to visible must not start a second RAF chain.
- The first frame after a hidden pause of 60 s gets a clamped small delta, not 60,000 ms.
- A RAF timestamp slightly earlier than `performance.now()` clamps to 0 and is never negative.
- A visibility change while the graphics context is lost must not resume RAF.
- A restore starts a fresh timer of 6000 ms that covers the wait. When the restore settles, the timer is cleared, `last` is reset and RAF resumes. The old deadline of the loss no longer counts.
- A restore that resolves after the timeout must not resume RAF or call `onRestored`.
- A second loss replaces a restore that is still in flight. Its rejection and its resolution are both ignored.
- A restore while hidden clears the loss and runs `onRestored`, but RAF stays paused until the page is visible.
- A loss that is not recovered calls `onStuck` after 6000 ms.
- A persisted `pagehide` (BFCache) must not dispose anything. A persisted `pageshow` resumes if RAF had been paused.
- Repeated `pagehide` without BFCache, or repeated `dispose()`, does nothing more. After it, a restore that settles, visibility events and context events are ignored.
- `disposeScene` leaves a background that is a plain Color alone and does not throw.
- `releaseRenderer` skips `loseContext()` on a context that is already lost. It swallows inputs that throw and inputs that are null.
- `createLens`: `setSize` calls dispose inside, so the counters are reset after the first resize.
- `createLens` has 17 render targets, the ones of `createSteady` included: 1 frame, 5 (beams, beams2, pre, rough, bokeh), 5 mips, 4 ups and 2 steady (now, past).
- It has 9 materials: 1 steady and 8 lens passes (`mBeam`, `mSoft`, `mPre`, `mBokeh`, `mFill`, `mDown`, `mUp`, `mEnd`).
- After dispose, a resize event and calls to `size` and `render` do nothing.
- When room B replaces room A, disposing A must not clear the environment of B. Disposing B clears `scene.environment` and disposes once.
- `createSky` disposed in the middle of unpacking closes the bitmap and makes no cubemap.
- The sound switch of the site around the game wins. What the player chose comes back after it.
- Audio disposed before it ever started does nothing, and blocks a later start.

## `test/line-net.test.ts`

- An older version counts the distance from the knot that the spider left.
- `v123` is what version 1.23.0 makes of the 16 numbers of a state, copied from its `track.ts`.
- One test feeds a second player's game with nothing but packets.
- The very first pose of somebody is handed on as it came, without a look ahead.

## `test/line-path.test.ts`

- `clock` strings a line from the handle of the alarm clock down to the table.
- `step` is one frame, with everything that has to be true in every one of them.
- `dip` is compared with the camera as it is built when it looks through the eyes.

## `test/nest.test.ts`

- `place` returns `hung` when a spare from the tray is hung: a second copy, or a piece that replaces a different kind. It returns `moved` when both copies are already hanging.
- One test starts from a save of version 1.46. No piece in it is marked as new (`fresh` is empty).

## `test/net.cover.test.ts`

- Puts a fruit of six centimetres between two spiders and uses the game's actual cover test.
- A claim that was rejected may be tried again after moving around the obstacle.
- In the kitchen the actual peel is found on either side of the fruit, and each body is put 6 mm outside it.

## `test/net.flies.test.ts`

- In the open kitchen only the plan of a flight is sent. The table has to know the same way as the fly itself.
- The wobble of a flight is 2 cm each way.

## `test/net.test.ts`

- The open kitchen, played by several players over a make-believe relay that is late and loses messages.
- `kitchen`: `late` is how long a message takes from one to another, `lose` decides which ones never arrive. Who is only in the `menu` is connected, but not among those who hunt. It also checks the length of every message.
- What the host has just changed is still on its way, so only what is older than that is compared.
- Contested bite: b bit 90 ms before now, c bit 48 ms before now, and c's claim is ahead on the way.
- When everybody is back in the menu, the next one goes on where they left it.
- When the answers to b are lost for a second, b keeps asking.
- For a bite on a fly that has just been scared off, the test asks the way b would have if it had not heard of that yet.
- Somebody the host has not seen anywhere gets no catch.
- A fly that has not moved for a few seconds must be the same everywhere.
- A host that falls asleep is replaced, and so is one that says first that it goes.
- The swatter gets impatient with each player by how long that one has been alive. The next life starts calm again, and time spent in a pause does not count.
- The search is for whoever hides. Somebody new who sits right beside the cover is left alone.
- A beginner who runs at its fly does not scare it, where somebody who knows how to hunt would have by then.
- The test with smooth rivals has 15 snapshots a second at .2 m/s, 90 to 130 ms on the way, and every fifth one lost.
- `relay` can be reached or not, and records what the game hears of it. A line may stay closing for as long as it takes.
- Lost connection: b goes on alone for 12 seconds, and its flies fly much more than those at the table.
- Taking over is tried with time for only one message, which has room for some of the flies.
- `hide` goes to another tab: one last step says so, then nothing but listening.
- A player who was alone for a while catches fly after fly, so its records run ahead of those in the kitchen. When it comes back and hosts again, a third one bites the flies as they get to the same numbers.
- `claims` is what somebody could send who means harm, or whose game is broken. The host is whoever says so with the highest number, and there is only one kitchen.
- The next host takes over as if nothing had happened, and the swatter still comes for everybody to see.

## `test/notes.test.ts`

- Checks the facts, and what the spider does while one is being read.

## `test/pace.test.ts`

- Sharpness is given up only when it helps, and it comes back.
- `settle` gives the seconds until the picture is as small as it has to be, on a graphics card that takes `cost` for each size.
- A computer whose processor is the slow part does the same work for every size. Some seconds are worse than others while the rest of the kitchen loads.
- One case is slow at first because of the loading, a little faster afterwards, and never slow because of the graphics card. Its picture must come back.

## `test/phone.test.ts`

- Phones get smaller pictures of the same kitchen, and computers never do.
- One picture can be in several places. Then the most demanding one decides its size.

## `test/pictures.test.ts`

- Pictures leave main memory once the graphics card has them, and come back from the packed file after a reset.
- `table` is a card that takes what is there at that moment, with pictures whose data is their own name.

## `test/pieces.test.ts`

- The kitchen is sent in pieces, because the arcade cannot go on from the middle of a `.glb` file.
- `serve`: every answer starts at the front, whatever was asked. `drop(i, n)` is how much of piece i arrives the n-th time.

## `test/pins.test.ts`

- Names of players on another level wait at the edge of the picture. They go into the picture and out of it again without a step.
- Names on one edge are stacked. Under the score they go down instead of up.

## `test/points.test.ts`

- Points must not rise through a message. The windows are a computer, phones upright and on their side, and the smallest box, each with the width and height of the window and of the message in it.

## `test/portal.test.ts`

- The builds for other sites have a kitchen without a server, the SDK of that site, and no links where none are allowed.
- `page` is a page whose scripts arrive when the test says so.

## `test/poses.test.ts`

- The poses of a fight: the threat display, a hit, and lying beaten on its back. Lengths are in millimetres.
- `tips` gives the tips of the legs as they are drawn, seen from the middle of the spider.

## `test/remix.test.ts`

- `REMIX.md` is written for people and agents who have never seen this code, so everything it names has to be there.
- `MADE` lists the files that whoever follows the example makes, so they may be missing.

## `test/return-line.test.ts`

- `route` is strung between two posts, high enough to hang from. Its ends are where a jump of the player began and ended.
- `visitor` passes heartbeats, changes of strand and departures through the game's own encoder and receiver.

## `test/room.test.ts`

- After a graphics reset the sun and every reflection used to stay gone, because their pictures were only taken once.

## `test/round.test.ts`

- Checks the rules of a round, without a page, a camera or a graphics card.

## `test/search.test.ts`

- Out of sight: when they start to look for the spider, where they strike, and that its cover holds.
- `hide` looks for `seconds` and writes down when a blow came. After each blow the swatter is busy for two seconds.
- In the sweep of the real kitchen, places in the open, too low or inside of something are skipped.
- Between the books and the plates the net finds no open place, and just bangs about. So not every hiding place must have a blow in the open.

## `test/session.test.ts`

- `WIDE` is the number of corners across the first plate of the shell, from side to side: 53, in 19 rows.

## `test/shader-safety.test.ts`

- three.js counts whatever lies in front of the shadow picture or beyond its end as lit, so the whole kitchen has to fit in between.
- What stops the sun on its way to the far wall is the ceiling and the wall over the window.
- What is not a number must never get into the picture of the past. It would be black for good there and grow by some dots every frame.
- `broken` looks at the bits, because the compiler may leave out `x != x`.

## `test/shared-path.test.ts`

- `receive` uses the real wire format, so the receiver has only rounded points and no contact normals.

## `test/silk-gait.test.ts`

- `rig` is a strand between two points and a spider that is taken along it by hand, the body 9 mm below.
- `tip` is where a claw is. `off` compares it with where its hold is on the strand, as the strand is bent now.

## `test/sound.test.ts`

- What the player hears of the flies: nothing while they sit, and each one from where it is.
- `Card` is just enough of a sound card to read the settings back.
- `sent` is what one call sends to the sound card: every source, and the volume and side it goes through.

## `test/stack-room.test.ts`

- The players approach in single file. The order of arrival differs from the seat order.
- Each client keeps its own stable handles for all seven remote contacts.
- The roster of every client is resolved before anyone moves in that tick.

## `test/still.test.ts`

- Protects against what made the old version feel broken: legs that never rested, legs through plates, and a view that swung on its own.
- `PLACES`: a saucer is a thin dish whose rim stands off the table, a basket is sticks with gaps between them, a ball is fruit.
- Less than a second after letting go nothing moves any more.
- A leg with nothing under it: half of the animal hangs over nothing, there is no foothold behind z = 0.

## `test/stride.test.ts`

- `room` measures the gap between neighbouring legs, feelers, head and eyes the way `test/anatomy.test.ts` does. The start and the stop follow the acceleration of `src/player.ts`.

## `test/sun.test.ts`

- Shadows keep still while the close map moves, and the line of the loading screen only goes forward.
- `texel` is where a fixed point of the table falls on the close map, in texels.

## `test/supply.test.ts`

- A spider that ran past the pickup before the host answered still gets what it won.
- When the first verdict is lost, the next beat includes both independent winners.
- One test lets two remote poses arrive together, the contact 250 ms old and the later pose already outside the pickup. The contest lasts another 150 ms.

## `test/swatter.test.ts`

- The net stops at the highest thing under it. What is lower than that is not hit.
- `strike` lets it come down on a spider that never moves.
- `high` is the highest thing there is below the lights, which begin at 42 cm.

## `test/tape.test.ts`

- A round that somebody played, written down, sent to the arcade and hunted again in an empty kitchen.
- `played` walks from fly to fly and leaps at each. `flights` are caught in the air.
- When a recording starts later, its reel starts later too.

## `test/together.test.ts`

- Checks what the menu says about the open kitchen.
- A room in an invitation link must pass the pattern of what the arcade passes on: letters, digits and hyphens, 1 to 32 of them.

## `test/touch.test.ts`

- The two thumbs can move, lift and lose capture independently.

## `test/visit.test.ts`

- The kitchen starts the next life by itself. It counts once the player moves in it.
- A timed hunt that ran out sets `game.over` as well, so the next one is a life of its own.
- A kitchen that is opened again starts its own count, and its first win is one more.
- The time told to the arcade leaves out the hidden time: three seconds and one look.

## `test/wait.test.ts`

- Checks the loading line with a page of cardboard.
