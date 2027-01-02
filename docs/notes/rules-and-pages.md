# Notes: rules, menus, saves and loading

Facts and reasons behind the page, the rules of a round, the saves, the loading and the stylesheets that the code alone does not tell.

## `src/arcade.ts`

- The arcade (Open Web Arcade, the page around the game) owns account state and checkout. No receipts, user IDs or entitlement flags are stored next to the spider's local progress.
- `fromArcade`: only the page around the game may answer the badge row, and only when that page is the arcade.
- `tell`: nobody watches a closed row, so only an open one changes its words in motion.
- `preview`: the tried badge shows on your own spider, on this screen only. The room never hears of it. It is taken off once the real one is owned, and `status()` opens My spider without a preview from the last time.
- `close`: the pointer can still be locked during the short multiplayer death animation. Leave the lock alone and offer keyboard actions (G and L).
- `covered`: My spider hides the save offer for a while. The offer then takes no keys, since nobody can see them, and comes back with the menu.
- `told` resolves once the arcade has said for the first time whether the badge is owned, or did not answer.
- `update`: the same offer stays open on the results screen, but never across a respawn.

## `src/breaks.ts`

- What still loads behind the hunt: sharper pictures, whoever holds the swatter, the way down. Most computers do that on the side. One that hardly keeps up with the hunt would stutter for its whole first minute, the one in which people decide whether they stay. It gets everything in the breaks instead: at the menu, in a pause, after a swat.
- `before(most)`: what never found a break starts `most` ms into the hunt after all. `hurried` means somebody needs it now.
- `LONG` is 36 ms for a frame. `WARM` is 25 frames before anything is said about a computer.
- `frame`: a single hitch says little, so no frame counts for more than 250 ms.
- Nothing has been measured in the first second of a hunt, so whatever wants to begin then waits for it.

## `src/coats.ts`

- `COATS`: twelve real jumping spiders painted from photographs, then three fantasy coats. The three special coats are rewards and are never used for a species in the field notes.
- Every hair is dyed by where it stands on the body, in millimetres: +Z forward, +Y up. The head ends at z 8.5, the abdomen runs from z -1 to -12.7.
- `spot` gives 1 inside and 0 outside. `ragged` is there because no edge on an animal is a straight line.
- `ringed`: `on` says where a ring sits along each piece of a leg, in the order thigh, shin, foot.
- `ring` is the colour of the name and of the dot in the list. `skin` shows between the hairs: colour, roughness, how much like metal. The jaws are green metal underneath and `jaws` is laid over that.
- `zebra`: four pale bars that lean back towards the sides. Only the first goes all the way across.
- `green`: shows the red and white mask of the female, like lace over the eyes.
- `peacock`: the fan is folded away, so what shows is the back, red stripes and crossbars on blue green. The third pair of legs is the one it waves.
- `ant`: orange red with blue patches in front, black behind, and one pale line where they meet.
- `copper`: the bright yellow feelers are how one knows it.
- `waver`: the third pair of legs is orange and black with a white tip and is held up like a flag.
- `wildfire`: three curling chevrons with hot tips. `sun-crown`: the eight rays alternate in length so the sun reads even from across the table.
- `shine`: shimmering scales, the colour wanders from one to the other along the body.
- `coat(n)`: coats are one-based. 0 means that a rival has not picked a colour yet and gives the original fallback, the last of `SPECIES`.
- `createWardrobe` lets the player's own spider wear a coat for a while, also for the notebook. The hairs change over one after the other.
- `accent` colours single tufts on the player's abdomen, in the same local millimetres as the coat.
- `dye(kind, g, into)`: `g` says in its `userData` which piece it is, `into` holds three numbers for each hair.

## `src/collection.ts`

- `browse`: the original coat is outside the grid, so it is entered at the near end in either direction. The grid is two rows of six species, then three special coats of double width.
- The first catch earns a coat, but the lesson and the swatter warnings keep their own space on the screen.
- `quick.onpointerdown`: a second thumb may not make a click while the stick is held, so touch and pen act on `pointerdown`.
- `update` counts only the time in which the reward can be seen. Compact touch windows get a button instead of a card. A tiny desktop embed (330 px high or less) has neither.
- `spare`: the screen is needed for the hunt, so the tracker stays away.

## `src/days.ts`

- The first catch, hit or rescue of a day claims the reward of that day, and so does a finished hunt. The reward grows up to the seventh day and stays there.
- Only days somebody played are counted, so a day away costs nothing.
- `times(day)`: how often `XP.day` is paid, for `skills.gain`. The first day pays nothing: it is for finding out what a spider can do.
- `nextCoat` gives 0 when all coats for days are earned.
- `brings`: the space before XP is one that never breaks, so a narrow phone keeps "+50 XP" on one line.

## `src/fetch.ts`

- `get`: when nothing arrives for a while the request is dropped and asked for again, from where it stopped if the server can do that, from the start if it cannot.
- `STALL` 20000 ms, `QUIET` 7000 ms, `TRIES` 8 tries in a row that bring nothing, `REST` 1000 ms, doubled each time up to eight seconds.
- `flow` counts whatever arrives, for any download. As long as others bring something, a silent one may only stand in line behind them and has the whole `STALL`. Once nothing at all comes in, waiting on does not help and `QUIET` is enough.
- `onBytes(n)`: n new bytes. Bytes that come a second time are not counted twice. `onWait(true)` when it has to ask again, `onWait(false)` when bytes come in again. `whole` is the size, if known.
- The deadline runs as two timers of half its length. That gives queued network events a turn if a long shader compile blocked the main thread, and a silent connection still expires after the same time.
- Wrong size: either cut short on the way or pieces that do not fit, so it is asked for again. The same size twice in full means that this is how the server has it, and it is accepted.
- `resume`: a server that will not go on from the middle is asked for all of it.
- `downloads(limit)` shares its slots across files and single pieces. The stall clock only starts once a slot is ours.
- `PIECE` is 2 MB. A server that packs a file while it sends it cannot go on from the middle, and the arcade does that to `.glb` files. So the kitchen is cut into pieces when the game is built (`tools/pieces.ts`), and a lost connection costs one piece.
- `got.transfer?.(0)` in `getPieces` gives the memory of a piece back at once.

## `src/goals.ts`

- Most visits end in the pause, so that is the place to say what one more minute is good for, or one more day: next level, next coat, today's hunt, what tomorrow brings.
- `within` is plain and has no page in it. `createGoals` draws it.
- `EFFORT`: how long the rest of a task takes, counted in flies. What nobody can finish in one sitting comes last.
- `within` returns a list of `{task, gives, value, goal, left}` and `line`, the nearest of them in one sentence. A coat may be missing (all can be earned), the hunt too once it is done, and the day until somebody has played one.
- `played` is how many days were played, `today` says this one counts already. `solo` means nobody is there to be hit, so the hunt of the day can only be done with flies.
- Hits and rescues finish the hunt of the day as well. Whichever of the two ways is further along is the one shown.
- `greeting` is for somebody who comes back on another day. It is empty on the first day and once today counts.
- `draw` is called when the pause opens and when somebody comes back to it from one of the pages: a point may be spent by then.

## `src/hud.ts`

- `swap`: the old words leave upward while the new ones spring in, so no text is ever replaced between two frames. A button is always as wide as its words, and a change starts from the width the last change had got to.
- `flow`: whatever moves because something above it grew or shrank glides to its new place. Leaving words are shifted too, since the box itself moved.
- `show`: a button comes in by growing out of the row and leaves by closing up, so its neighbours never jump.
- `roll` rolls the text of an element up until only what stands above it is left, or puts it back.
- `toast`: what comes after a dot (`·`) is the small print and stands below in a line of its own.
- `hint`: one line at a time, the old one leaves before the next comes in. `ms` 0 keeps it until something else is said.
- `--hint`: on an upright screen the panels below a hint make room for every line it has. The styles need the height for that, so a `ResizeObserver` writes it.
- `RISE` 58 px is how far points rise. Where that would lead through a message they go above it, or start further down where the message stands high up. Those already on their way glide there. `beside` gives the new start, or null if they are in nobody's way.
- `createLab` shows the same numbers that the physics is about to use.
- `createNerve`: the shield can still protect a peaceful player, so it shows without hit points. Session stats belong to combat only.
- `struckFrom(angle)`: 0 is ahead, which is the top of the screen. Positive angles are to the right.
- `dressTag` is asked every frame, so what a tag wears is remembered as one number and nothing is touched while that stays the same.
- `createMarks` dirty-checks transform and CSS custom property writes (`--s`, `--o`, `--r`), and `createLab` caches its HUD elements.
- `index.html` preloads `data/pictures-1.0.bin`, `data/pictures-1.1.bin`, `data/pictures-1.2.bin` (the three 2 MiB chunks `tools/pieces.ts` cuts from `public/data/pictures-1.bin`, deleting the unsplit file in `dist/data/`) and `data/phone/light.webp` on `(pointer: coarse)`.

## `src/journal.ts`

- A career belongs to the player, not to the room. Only settled local outcomes advance it. Never take another player's totals from a snapshot.
- `untilNext`: the next hunt opens at midnight UTC, which is a different hour for everybody, so the page says how long that is.
- `zone` and `date`: played days follow the player's own calendar, so that "tomorrow" is what they call it. The hunt changes at the same moment for everybody, this does not.
- `records`: `days` counts finished hunts of the day, `played` counts days that counted (see `days.ts`).
- `titles`: stable one-based IDs that are sent to the room. Zero leaves the name without a title.
- `on` is the last day that counted as played. A saved `on` further than one day ahead is ignored: a clock that was wrong once must not close the days for good.
- Old saves without `played`: every finished hunt was a day of its own, and any catch at all makes one. They wrote the hunt of the day with every catch, so a hunt of today says that today was one of the days.
- `record`: jumps alone make no day of play, unless they finished the hunt.

## `src/keepsakes.ts`

- `open`: editing from the nest keeps the web and the selected find underneath, so an open `#silkNest` dialog does not block it.

## `src/ktx.ts`

- Pictures come in steps. The first file has each one small, the next ones only what is missing for the larger sizes. This puts them together again: a Basis ETC1S picture (`.ktx2`) keeps every size as a piece of its own.
- Bytes: `HEAD` 80 is the header, `ENTRY` 24 a size in the index, `IMAGE` 20 a size in the code book, `INFO` 20 the code book's own header.
- `build` takes `sizes` largest first, each as `[entry in the index, entry in the code book, data]`. In the file the data of the smallest size lies first.
- `smaller(file, drop)` gives the same picture without its `drop` largest sizes. `rest(file, from, to)` gives the sizes `from` up to `to`, counted from the largest, as one piece that `taller` puts back on top.
- `pack` format for many pieces in one file: how many there are, how long each one is (little endian 32 bit numbers), then all of them. `where` reads the places back.

## `src/lifecycle.ts`

- It covers the frame loop, the pause when the page is hidden, the recovery of the WebGL context, and freeing the graphics card on `pagehide`. A `pagehide` with `persisted` set tears nothing down, because the page may come back.

## `src/main.ts`

### State, menu and rounds

- `double` is the same spider in few strokes, for phones. `cook` is whoever holds the swatter. `net` exists only in the open kitchen, see `src/net`.
- `store` is the best score of a timed hunt, `life` the best of one life in the open kitchen.
- `ordered` is a photo that the next frame takes.
- `aims`: back at the pause from one of the pages, a skill point may be spent by now or another coat tracked.
- `morning`: who comes back on another day reads at the start what it brings. A day can also begin while the pause is open.
- `setScreen` keeps `data-at` on the menu, so it keeps the lines it had while it fades.
- `shelve`: the recording of a life goes on the shelf when the life ends, or when the player leaves, who may not come back.
- `restart`: a life in the open kitchen goes on, so there the button is hidden and its key does nothing.
- `finish` and `rules`: a life in the open kitchen has no end of its own, so only its first 75 seconds are kept as a recording.
- `report`: on Open Web Arcade the best round goes on the leaderboard. Anywhere else this does nothing.
- `treasure`: a life in the open kitchen may end by closing the page, so its best is saved as it goes.
- `earn` is for points that are not for a fly: for a fight or for a favour.
- `able` and `enter`: one connection owns both the table and the journey, and reconnects stay on that object. A full reload starts a fresh session.
- `#maker`: the arcade's frame opens no new windows by itself, the page around it does that for the game (`OWA.open`).

### Lessons, hints and field notes

- `coach`: the first round says one thing at a time, when it is needed. The clock waits for the first catch, 40 seconds at most.
- `coach` says "close enough" at 9 cm and holds it up to 10 cm. That leaves room to react to the tip: at 11 cm even a full jump on level ground can fall short.
- `onward`: where the next fly sits is said once, when it is there.
- `below`: crawling over the edge is easy, finding back is not, so it is said each time somebody new stays under the table.
- `lead`: in the open kitchen the first fly may sit off to the side. The view finds it by itself until somebody takes over.
- `game.tips` only controls what pops up. The grace period of the first hunt and the discoveries still count.
- `PAUSE` 12000 ms and `quiet`: a card is for a quiet moment, some seconds after the last one and not while the spider aims, leaps or has to run. It stays until the player closes it, also in the pause and after the round. What does not get its turn is in the notebook all the same.
- `reading`: somebody new who has neither walked nor leapt yet is reading the controls. No fact gets in the way of those, it comes the next time.
- `learn` shows no card to a novice on a phone, because it would cover the next fly.
- `nextCard`: on an upright screen the card, the message and the hint share one spot, so the card waits. In the smallest box only its name fits, and with nothing to read it closes by itself. On any other phone it covers a third of the kitchen: after time to read it only its name stays, and soon nothing.
- `chat`: now and then, when nothing is going on, a note turns up by itself. Who has them all sees an old one again, once a round.
- `closeNotes`: Enter goes on with the round, and it also presses the button that was clicked last.

### Play

- `slacken`: after the landing the thread goes slack. It hangs a little where there is room under it and never through a table.
- `events.jump`: another spider does not hold still for slow motion, so a leap at a rival uses `DUEL` and not `FILM`.
- `FILM`: a real pounce is over in about a tenth of a second, so it is shown the way it is studied, through a high-speed camera. `filmed` is how slow this leap is shown, decided when the feet let go.
- `swat.hit`: `roofed` means it came down on the roof over the spider. A blind blow more than 0.35 m away was for somebody else.
- `swatOnCloth`: the swatter cannot reach a spider that hangs over the edge, and hanging there is no dodge either. One that is still on the tabletop it can reach.
- `control`: forward is away from the lens. While a direction is held it stays what it was, even if the view walks around something. On silk the keys climb and the view aims.
- `look` and `places`: alone, the round itself strikes blind for a spider out of sight. In the open kitchen the host does that for everybody.
- `target`: the fly it is looking at, or another spider. On its way there it still counts.
- `exposed`: under a plate or between two books the swatter cannot reach.
- `sight` is what the one with the swatter sees of this spider: nothing while something is over it (`roof`, `high` above it) or while it clings to a steep side. `at` is where they saw it last, `out` how long it has been in the open.
- `lostYou`: only the first of the blind blows says what is going on. The others are only heard and seen.
- `silkSounds`: claws and sliding silk, quiet when it hangs still.
- `shadeGround`, the order of `blockers`: 0 and 1 the two halves of the body, 2 to 9 the feet, 10 to 13 the nearest flies.
- `interfaceMarks`: the nearest fly may be behind the spider while a different one is in its sights, so the mark goes to `game.prey` when ready, locked or in a duel.

### The frame

- `tick` in a solo pause: time stands still. The lens only finishes its move (2.5 s), then rests.
- A round may have ended in slow motion, so My spider runs at its own speed (`dt` is `real` there).
- Left alone for 3.2 s, the spider turns around to see who is playing. In the menu it looks at the pointer, and around the room when nothing moves for 4 s.
- To look at something a jumping spider turns its whole body, so it does that before the view moves in (`game.facing`).
- `game.met`: close to another kind of spider for 0.4 s, its page comes. On that page the player's own spider wears the coat.
- `cam.grey`: the grey of a lost life lifts by degrees for a close-up and settles again behind the results.
- `strand.frame` runs before the legs are placed, so that they hold the thread where it is drawn.
- `hairScreen` is set before `cam.frame`, since `lens.size()` may give the camera another shape.
- During a solo close-up (coats, notes, My spider) the camera and the fur still move, but the hunt stays paused, even mid-swat.
- `hunt` is replaced by the `net.guide` fly so that the arrow, the hint and the view all mean the same one.
- Spider vision: the retinas wander, then settle on the nearest fly in view.
- `daylight.follow`: the close shadow map follows the action.
- `eyesight.update`: from straight behind only the two rear eyes show, and they are small, so their reflections are not taken again.
- `tubes`, the eyes seen through the head, are made when that page is first opened.
- `develop` (the photo for My spider) draws the same light and lens 24 times with the lens a hair to the side, until it is smooth.
- `adapt`: eyes open up in the shade (`SHADE` 2.5), more under a roof (`ROOF` 3.8), and most on the dark wood under the table (`HANG` 9).
- `loop`: one bad frame must not end the game, so the next is asked for first. More than 30 bad frames in a row, half a second, is told to the player.

### Start and recovery

- A graphics reset wipes every picture on the card. The game waits (`steady`: nothing may be drawn before the pictures are back), then takes them again and fades back in. `room.picture()` comes last: if it fails, the round still goes on. Away from the table it needs the kitchen's light back for a moment, see `indoors` in `adventure/threshold.ts`.
- `mark` writes `boot: ` performance marks for `tools/start-time.ts`.
- `software(...)`: without the graphics card loading alone takes minutes, so that is said right away.
- `next`: on a phone every step of the loading waits until the graphics chip has finished the one before (`src/graphics.ts`). JavaScript hands out drawing work faster than an older iPhone can do it. Four of them lost the picture 4 to 16 seconds after opening the game, between 1 and 2 January 2027, and WebKit takes the whole context away when a single drawing job fails. No such phone was at hand, so the cause is a guess.
- `wakeGraphics`: after such a loss the next page got no WebGL at all for a while. It asks four times within 2.1 seconds before the game says so.
- `start` order: first the spider, alone, on a level bit of nothing. Then the kitchen, built out of sight: its shapes come first and are put together while the driver is still busy with the spider. While the pictures are on their way, all shaders are built and everything is drawn once where nobody sees it.
- The towel's weave follows once the kitchen's own pictures are in. Until then, or without it, it is plain cotton.
- `others`: if `net/join.ts` does not load here, `enter()` asks again and says so.
- `twin`: everybody down on the street has the same fur in another colour, so it is grown only once.
- `late`: the swatter, the others and whatever a leap or a bite leaves behind stay out of the scene at first. Their shaders come right behind the menu, so that nobody waits for them there.
- Compiling needs the meshes and lights. Only the first draw needs the finished sky.
- `sky.fill()`: the sky draws itself with a shader of its own. Asked for any earlier it would stand in line behind all of the kitchen's, and everything with it.
- `world.sharpen`: sharper pictures slide in one by one, slower while somebody plays. A computer that hardly keeps up gets them in the breaks (see `breaks.ts`).
- The cook comes last of all, once a round runs, so that nothing on the way to the menu waits for it. Only then comes the way down (`journey.prepare`). A phone waits with that until somebody comes near the towel: it has neither the memory nor the time to spare.
- `cook.update` also runs while the spider is on the floor, and so do the flies and the swatter during the way down: the kitchen above goes on without it.

## `src/nest-art.ts`

- `pieces`: the knot, the collection and the mission all show the same tiny object.
- `knots`: percentages of the web's width and height that fit the curved silk anchors as well as the six touch targets.

## `src/nest-book.ts`

- The three daily missions share a clock with the XP hunt (midnight UTC). Only their counters expire. Each route gives all four of its treasures in turn, even after a break.
- `plan`: a kitchen web catch is an alternative to the challenge. The spool on Pip's trail is a separate exploration milestone, even on the same day.
- `exclusive`: all writers to shared storage take the same origin lock before they read the save again. Opaque arcade frames use a private storage shim and can deny Web Locks, then the change runs without a lock. A write that already started is never repeated.
- `fresh` is a hint, never an inventory: one marker per kind, newest find first.
- `copies(1)` is always 1: a welcome gift, so a spider can decorate before the first hunt.
- `place`: picking from the tray hangs a spare copy or moves one. Dragging a hanging piece swaps those exact knots, even with duplicate pieces. The change is classified under the lock with the latest copy counts, and `expected` guards against a web that changed in another tab during the gesture.

## `src/nest-drag.ts`

- The same buttons handle taps and keyboard input. They stay in place and a copy is carried, so native focus and pointer capture survive the entire drag.
- `hit`: in a short embed the sticky header can cover a knot that was scrolled off, so `elementFromPoint` has to find the web first.
- `pointerup` without a visible copy does nothing, to let a tap click the button.
- `suppress`: a captured pointer can still click its source after a drop or a cancel. Keyboard clicks have `detail` 0 and are let through, and the next `pointerdown` starts afresh.

## `src/nest.ts`

- A mission can invite a visit, but only the player can interrupt the hunt.
- `offer.onpointerdown`: no click is guaranteed with another thumb already on the stick.
- `back.onclick`: the canvas may still be regaining pointer lock, so `blur()` keeps keyboard focus off the hidden Resume button in the meantime.
- The panel stops `keydown`, `pointerdown` and `wheel`, because turning the spider and the game shortcuts listen on the window, also while a profile is behind the nest. Escape is left to the native dialog.
- In the shortest embeds the tray and the web do not fit together, so choosing a treasure scrolls back up to the web.
- `links`: the reminder stays on the menus until the piece is placed. The invitation in the game only appears for finds of this hunt and goes away on the first visit.

## `src/news.ts`

- Short messages beside the level, one at a time. A new level puts its own words there and goes first (see `training.ts`). The message it pushed away comes back after it.

## `src/notes.ts`

- Field notes are true things about jumping spiders. Every figure comes from the `source` named with it. Most are earned by doing the thing they explain. The ones marked `quiet` turn up by themselves in a calm moment.
- `shot` is where the camera goes in the notebook, in body millimetres from the spider: `[angle from its face in radians, height, distance, look at z, look at y]`.
- Some pages show their fact happening, see `STORIES` in `show.ts`. `now` is only said in the notebook, not on the card during a round, which has only `text` (`told`).
- The notes with a `coat` are the other spiders in the kitchen. Each is a real kind (see `coats.ts`), and its page comes when the player gets close to one. They are left out without the shared kitchen, since they are only there.
- `JUMPS` is one line per jump, on the panel with the numbers, about what is happening right then. Sources by line:
  - "Only the two back pairs of legs push": Nabawy et al. 2018.
  - "A silk thread is already glued down behind you": Hill 2006.
  - "How blurry the fly looks tells you how far it is": Nagata et al. 2012.
  - "In the air you tip back, belly to the target": Hill 2006.
  - "Near the end you brake on your own thread": Hill 2006.
  - "All eight legs reach out for the catch": Hill 2006.
  - "Fluid pressed into the legs helps to straighten them": Parry and Brown 1959.
  - "Once your feet let go, only gravity steers": Nabawy et al. 2018.
  - "Longer jumps start steeper": Nabawy et al. 2018.

## `src/pace.ts`

- `createPace` gives up sharpness only when that makes the game run better, and takes it back when things are calm: some screens are held at 30 frames a second by the phone, and one slow moment says nothing about the next. It takes the length of one frame and gives back how sharp to draw, 0.5 to 1.
- `SLOW` 21 is in ms. `SETTLE` 12, `LOOK` 45, `CALM` 600 and `REST` 3600 are in frames.
- `LONG` 33 ms: a longer frame counts for several, so a slow computer finds its size in seconds and not in a minute. `HITCH` 200 ms: one such frame is a pause, three in a row are not.
- After a change the first frames do not count, then it looks whether the change helped. A big step has to help more than a small one.
- Half the picture gone and no faster means that it is something else, so the sharpness comes back.
- `probe`: at the smallest picture and still slow, it tests whether that was worth it. If a larger picture is slower, the graphics card is the slow part and the small one stays. If not, it is the processor, and a small picture does nothing for that.
- The time a picture takes goes by its area at most, so the square root in the step down never goes further than it has to.
- `software`: a browser with graphics acceleration switched off, or without a driver for the card, draws every point with the processor, a few pictures a second at best. Nothing the game leaves out makes up for it. Only the player can change that, so they are told.

## `src/phone.ts`

- A browser on a phone or tablet closes the page when it takes too much memory, and the full kitchen takes over a gigabyte. So it gets the same kitchen with smaller pictures, cut by `tools/split.ts`.
- `LOOKS`: pictures come in steps, each with the next larger sizes. `first` opens the curtains, `later` follows while the game runs.
- A computer always gets the full game. `?phone=1` shows the phone's version there, `?phone=0` the full one.
- `files` lists the shapes first: there is much to get ready with them while the pictures are on their way.
- `PARTS` are the files that come in pieces of 2 MB, see `fetch.ts`.

## `src/photo.ts`

- The photo button in My spider makes a clean picture of your own spider from the side you turned to you, with its name under it. `main.ts` draws it, this file prints it, shows it and hands it over.
- `wording`: an account without a name of its own is called `p-` and a number, a guest `Guest-` and a number. Nobody wants that on a picture, so it says "My spider".
- `print`: `game` and `place` say where the picture comes from. A site that names no other site gets no `place`.
- `createKeeper`: a game on the arcade sits in a frame that may neither save nor share, so the page around it does it. Both ways answer `done`, `cancelled` or `failed`.
- `ask` counts its wait in steps of 250 ms: a moment in which the game is busy is one step, so it cannot use up the time for the answer.
- `look` is asked when My spider opens. A picture waits for the answer, so its buttons are right from the start.
- On an iPhone a download ends up among the files. The share sheet puts it with the photos, so there only sharing is offered.
- `createPhoto`: `take()` gives the bare picture on a canvas, `words()` what to write on it, once `sure()` is done.
- On another site the frame may refuse a download without a word. Saving the picture by hand (`byHand`) still works, so the note says how.
- `button.focus()` comes before `showModal()`, because closing the dialog hands the focus back to it.
- Both `shot` and `sheet` canvases are zeroed (`width = height = 0`) as soon as `print()` / `sheet.toBlob()` completes (and in `finally`) to release detached IOSurface memory immediately.

## `src/portal.ts`

- `PORTAL` says where this copy runs when it is not Open Web Arcade. Other sites take the game as a zip and give it no server, so the kitchen opens without one and the bots come in (`net/still.ts`). `npm run build:portal itch` fills in the name. In every other build it is empty and none of this code is in there.
- `LINKED`: only itch and gamejolt let a game link to a page of its own. The others refuse a build that names any outside address.
- `LIGHT_MENU`: CrazyGames allows 50 MB before the first round begins, so there the largest pictures wait for it.
- `crazygames`: the SDK says when it is ready and wants to know when somebody is playing. The game never waits for it, because an ad blocker may keep it out.
- `y8`: Y8 sends a game back that starts without its Game ID. The game itself asks for no ads.
- `follow` follows the screens of the game: loaded once, then in play or not.

## `src/profile.ts`

- `screen(name)` goes to a screen. The spider in My spider is the real one in the kitchen: `camera.ts` frames it, `orbit.ts` turns it.
- `sure`: an owner's badge belongs on the very first picture too, but nobody waits long for a slow answer (1.5 s).
- `catches` counts on this visit, since the day began.
- `measure`: how much of the window the words leave to the animal. It uses offsets, because they ignore the slide into view.
- `alone`: no rivals to hit, so the second way to do the hunt is hidden.
- `draw(settled)`: `settled` means that the panel is in view, so words that change do it in motion.
- Once the hunt is complete, only the way it was done is left.
- `close` hands the focus back to what opened the page, so Enter and Tab go on from there.
- `toggle(part)`: `part` is the section to show first, for whoever comes from one of the goals.
- `record`: once a visit, on the third catch, when the hunt is on its way, it says what the next day brings.
- `tick`: a kitchen can stay open for days. The shown hunt is kept current even in the menu, and at once for who comes back to the tab.
- `update` draws again when the coat changed in Coats, which comes back to this page (see `collection.ts`). It caches `matchMedia('(pointer:coarse)')` and `#tracker`, reuses its nameplate view object, and skips `plate.update` while closed.

## `src/graphics.ts`

- `ASKED` has to say exactly what three.js asks for with the options in `createLens`. The first call decides what the canvas gets, three.js then receives the same context.
- `createCatchUp`: a fence changes its state only between tasks, so it is read once per frame. `LONGEST` is a second at 60 frames: a browser that never answers must not stop the loading.

## `src/remix.config.ts`

- The fun parts of the game in one place: plain values, no logic. `npm run dev` shows a change at once. `REMIX.md` says what each value does and how to swap the animals.
- Lengths are metres in a kitchen of real size: a fly is .01 long, the spider about .02, the table 1.72 by .96.
- Colours written as `[red, green, blue]` go from 0 to 1 and are linear, so they look brighter than the numbers suggest: `[.05, .3, .13]` is a strong green. Colours written as `0xrrggbb` are the ones known from the web.
- `openKitchen`: the kitchen and the full journey share a single realtime session. `false` makes a standalone timed table.
- `texts.title`: the two lines of the title, also the name of the page. `texts.story`: `\n` starts a new line, two lines fit. `texts.start`: 1 to 3 words.
- `texts.prey`: one with its a or an, then many, in small letters. Used in every hint and in the results.
- `texts.swatted` and `texts.morning`: how a round ends under the swatter or with the alarm, two title lines and a sentence.
- `round.seconds`: 30 to 180. `round.secondsPerCatch`: what a catch wins back, never above `seconds`, 0 to 10.
- `round.points`: for a catch, 10 to 1000. `round.airTimes`: a catch in mid leap counts this many times, 1 to 5.
- `round.comboMost`: each catch in a row is worth one more time `points`, up to this, 1 to 20. `round.comboSeconds`: how long the row lasts without a catch, 2 to 20.
- `round.dodgePoints`: for jumping clear of the swatter in the last moment, 0 to 1000. `round.nervePoints`: for sitting still under cover while it is looked for, 0 to 1000.
- `round.lessonSeconds`: how long at most the clock waits for a new player's first catch, 0 to 60.
- `spider.walk`: m/s, .1 to .35, faster than that and it stumbles over rims. `spider.stalk`: part of the walking speed while Shift is held, .1 to .6, but keep `walk * stalk` under .06 or the flies hear it.
- `spider.leap`: the fastest take-off in m/s, it sets how far a pounce can reach, .7 to 1.6. `spider.gravity`: m/s2, less makes high, slow leaps, 4 to 15.
- `spider.crouchSeconds`: how long Space is held for the longest leap without a target, .2 to 1.5. `spider.slowMotion`: a pounce is shown this many times slower, 1 to 10.
- `spider.fur`: 1 is about 140,000 hairs, .2 to 1.3, more is slower to draw.
- `spider.coat`: 0 is its own coat, 1 to 12 are the real species in `src/coats.ts` (3 is a zebra spider, 6 a peacock spider).
- Colours of its own coat: `skin` under the hair, `ink` the dark hair that covers most of it, `smoke` the lighter hairs in between, `rust` the sides of the abdomen and over the eyes, `cream` the lower face, the feelers and the rings on the legs, `spots` the heart on its back and the spots around it, `jaws` the metal of the jaws in the upper half, `jawsLow` further down.
- `flies.count`: on the table at once, 4 to 30, each is up to 27,000 triangles. Only change it with `openKitchen: false`, the shared kitchen counts on 18.
- `flies.size`: times the real size, .6 to 2.5. `flies.shy`: how fast they startle when you run at them, 0 never, 3 at once. `flies.shyFirst`: the same until a new player's first catch.
- `flies.hears`: m, running closer than this scares them, .04 to .15. `flies.reach`: m, how near a leap has to come to catch one, .015 to .05.
- `flies.staySeconds`: the least time one sits before it moves on, 1 to 30. `flies.backSeconds`: the least time until a new one comes for one that was caught, 0 to 10.
- `flies.buzz`: the pitch of its hum in Hz, a small one is higher, 60 to 600.
- Colours of a fly: `body` is the metal of the body, `shine` the gleam on its back, `belly` underneath.
- `swatter.firstSeconds`: it never comes before this, 0 to 60, and 9999 means never.
- `swatter.patience`: seconds you may stay in one place, at the start and after a minute and a half, 2 to 20. `swatter.rest`: least seconds between two blows, at the start and later, 1 to 30. `swatter.speed`: how fast it comes down, at the start and later, .4 to 2.5.
- `light.sun` is the colour of the sunlight. How strong it is stands in `public/data/level.json`. `light.bulbs`: the strings of lights over the table. `light.exposure`: .4 is dusk, 1.4 is noon.
- `sound.volume`: everything, once the player turns the sound on, 0 to 1. `sound.music`: the music alone, 0 to 1. `sound.beat`: seconds from note to note, less is faster, .1 to .4.
- `sound.tune`: 32 steps, piano keys as MIDI numbers, 60 is middle C, 0 is a rest. `sound.bass`: 16 notes, one for every second step.

## `src/room.ts`

- The room never changes, so two pictures of it are taken once and kept on the graphics card: where the sun reaches, and what everything reflects. A graphics reset wipes both. Phones do that to save power and busy computers do it too, so the pictures can be taken again, with everything that moves out of shot.
- `film`: every reflection is seen from the middle of the table.
- `fixed` is what never moves: the room and its lights.
- `picture` turns reflections down to nothing (`environmentIntensity` 0) and does not take them off. Without them every shader of the kitchen would be built once more, just for this. The sun's shadow is drawn along with the first face of the cube.
- `furnish` takes the picture of the finished kitchen behind the loading screen, one of the six sides per pause. In one go it was the longest job of the whole start: about 660 draws. Nothing else is drawn meanwhile (`awake`), the dark last frame stays on screen. A graphics reset in between calls `picture`, which takes all of it at once and ends the one under way.

## `src/round.ts`

- The rules know nothing about the page, the sound or the camera. They work on a plain object `g` and say what happened, so they can be tested and run anywhere.
- `ROUND` is in seconds, `DODGE` is points for a swat that just missed, `NERVE` points for sitting still while it is looked for, `LESSON` the seconds a first round teaches at most.
- `take(g, air, far)`: `far` is in metres from where the leap began. A fly caught in the air counts more.
- `run`: the clock waits while the first round teaches.
- `fade`: after the end time runs slow and the colour goes. It returns true once it is time for the results.
- `hunted`: the swatter goes for spiders that stay around one spot, sooner and faster as the round goes on. It gives back how fast it comes, or 0. `reach()` says whether it could hit the spider where it is now.
- `held`: called when a blind blow came down and the spider did not move. Surviving the last one of a search pays the first time in a life and again only after each new fly, so nobody gets rich by staying there. It gives the points, 0 for none, or `null` while the search goes on.
- `spotted`: they saw it run out in the middle of a search, so the next blow is for it.

## `src/search.ts`

- What the one with the swatter does about a spider that is out of sight. After a while they strike blind: once on top of whatever it went under, then on the open places beside it, where it would run out. Under its cover it stays safe. The round of one player and whoever hosts the open kitchen both ask this. It knows nothing about the page or the wire.
- `BLOWS` 3 blows in one search. `BLIND` 1.5 is how fast each comes: a good second to get out from under it.
- `WAIT` in seconds: the first is out of sight before the first search, the others from the end of one search to the next. That is a while to slip away in, and shorter every time for whoever stays.
- `GLIMPSE` .3 s in the open until they have seen it, `FORGET` 6 s in the open until they start from the beginning.
- `look` is one look, `dt` s after the last. `ready` means the swatter is free. It gives the next blind blow or nothing. `seen` is true for the one look that finds the spider running out in the middle of a search.
- `flat(x, z, yaw)`: how far the net would lie from flat at a place and how high that is, in m, from the heights of what stands on the table.
- `places(at, seen)`: both are `[x, y, z]`, `seen` is where they saw it last. `free(x, z)` can rule a place out. The nearest open places come first, and the side it went in from a little more often. Where so much stands about that the net finds no open place, it bangs on something else near by.

## `src/show.ts`

- What the spider does while a page of the notebook is open, so that the fact on it can be seen happening. Everything follows a clock, so it always eases in and out. A new page starts its story from the beginning.
- `glance`: jumping spiders do not sway their heads. They look at one thing, keep still, and snap round to the next.
- `createTubes`: the lens of a big eye is part of the head and cannot turn. A long tube hangs behind it with a narrow, bent strip of light cells at the end (bent like a boomerang), and six muscles swing and twist that tube [Land 1969]: side to side every 1 to 2 seconds, a slow twist of about 50 degrees every 5 to 15 seconds, and quick jumps to something new in between.
- `update` of the tubes sets where the strips are behind the lenses, which is what the eyes in the picture follow.
- `STORIES.pump`: the pressure goes and the legs fold, it comes back and they fill again.
- `STORIES.push`: the back legs snap straight, about sixty times slower than a real spider does it.
- `STORIES.sleep`: legs drawn in, with a burst of twitches every so often.

## `src/signals.ts`

- `signals`: only these drawings and words can appear over a player. The wire carries a small index and no text.

## `src/skills.ts`

- One spider across all its coats and lives. Only the local hunt can award XP.
- `starXP`: there are no extra combat points after level 10, only stars.
- `createSkills` credits the catches that the coat collection already knows, only on first use.
- `refresh`: a timed hunt and an open kitchen can be in different tabs. The save is read again before each change, even when a background tab has not seen its storage event yet.
- `save(up)`: `up` is how many levels it went up, a day's reward can be worth two.
- `novice` is below level 3 (35 XP), which is a few flies in all lives together.

## `src/swatch.ts`

- Tiny views from above, in coat order starting with the original. Draw markings on the right half, `pair` folds them over the midline.
- `patterns`: the first three entries are the colours of the legs, the head and the abdomen, then the markings. Keep the distinctive patches big enough to see on a phone.

## `src/together.ts`

- `link`: everybody is in the same kitchen, so the link for a friend only names a room if this is one of its own.
- `parseRoom` accepts a plain room code or a pasted invite URL and normalises it with `roomOf`. It returns an empty string when blank or invalid.
- `SOFT` replaces `STORY` where the browser draws without the graphics card, see `pace.ts`.
- `company`: `net` is null for who hunts alone.
- `copy`: the game may sit in a frame that has no right to the clipboard, and there only the old way (`execCommand`) works.
- `createTogether`: one Play button and one public room. Without a connection the same kitchen opens for one, and the others come in once they can be reached (`net/wire.ts`). Old invitation links lead to the same table. With `able` false a standalone remix keeps the original timed table.

## `src/trials.ts`

- Every trial is live, even when another is pinned. Only local play feeds these counters, never the room's scores or recordings. Coats do not change the score.
- `queueRewards`: climbing can earn a coat during the first hunt, while the lesson hides the tracker. The first catch goes first so that Wear can introduce naming.
- `createTrials` credits the feats that older saves can prove. A finished hunt of the day was a day of play.
- `route`: for a coat with two routes it tracks the one nearest completion and never mixes the totals.
- `save` ignores a storage error, so that one keeps playing in memory.

## `src/visit.ts`

- How far a visit gets, for the people who make the game: which steps were reached and when, a few counts, and the last screen. It only looks at the game and never changes it. The arcade around it passes the numbers on. Nothing is sent anywhere else, and nothing here says who is playing.
- `look(dt, {game, player, net, skills, dialog, failed, sharp, soft, day})` is called a few times a second with the seconds in between.
- `n.join`: seconds at the menu until the kitchen was open. `n.drops`: how often the line to the others broke. `n.alone`: it runs without them.
- `n.sharp` is per cent of the full picture (see `pace.ts`), `n.soft` means the browser draws without the graphics card, `n.day` is which day of playing this is for them (see `days.ts`).
- A new life starts at no catches again, so `n.catches` adds up only the increases.
- `frame` counts only while somebody plays, because a menu may rest.
- `tellVisit` looks five times a second and tells the page around the game once a second. On its own page there is nobody to tell.
- `event`: a pause on loss of focus may be the last thing we hear, so it is captured before the timer sleeps.

## `src/wait.ts`

- `late`: the connection has gone quiet. `bytes`: how much has come down, up to 1. `jobs`: what is done with it meanwhile, each up to 1.
- `built`: each job counts for about the time it takes, so the line moves on evenly. The graphics driver needs the longest (`shaders` .6).
- `step`: the line runs after the real number and never goes back. Between two steps it creeps on a little, so it never looks stuck.
- `fail`: from here the button loads the page again.

## `adventure/journey.css`

- `body.below #hint`: the base HUD anchors hints from the top. Keep only one vertical anchor, even while fading, so the backdrop always hugs the words.
- With a mouse, on landscape windows up to 1280 px wide and at least 621 px high, the hint moves to the top, to keep the field note at the bottom right and the cast button free.

## `src/collection.css`

- `#shade::before`: close-ups darken the side with the words a little more. It is a layer of its own that fades in, since a gradient cannot change by degrees.
- `#coatHeading` reserves the second line, so a longer species name never moves the next button under a finger.
- `#tracker` on upright screens: under the spider it stood in the way of the hunt. At the top the numbers of a jump and the facts take turns with it.

## `src/keepsakes.css`

- `#rivals` is hidden in the menu of the smallest windows (330 px high and 480 px wide or less): the menu already says how many play here, and the greeting needs the room.

## `src/nest.css`

- `#nestShortcut` shares the menu row when the longer mission link has no space.
- `#nestFind` is fixed to the left of Pause, to keep that button and Sound under the same finger.
- After the first hunt the emotes take the top row on phones. `#nestFind` then uses the space under the level and yields to any instruction that needs that line.
- In a tiny landscape embed `#nestFind` is hidden, use the Nest button in Pause.

## `src/profile.css`

- `#ledger` is the one part that scrolls in a low window. It ends in a fade, and its last line clears that.
- The box on the arcade's page is 446 to 609 px high on most computers, and a phone is narrow. There the title takes one line, and each goal too. A browser leaves an upright phone about 620 px. Below 600 px only the nearest goal has room, in the line under the title.
- On upright phones 600 to 759 px high the goals take the place of the controls (`#keys`), or the words would cover the spider.
- Upright there is room for three goals. Once there is a tomorrow to speak of, the hunt of the day is read in My spider.
- `#support`: the arcade answers a moment later, so the row opens up instead of pushing the rest down between two frames.
- `.tag .supporter`: the name, the earned title, the emotes and the pounce cue each keep a lane of their own.
- `#guestSave` is wide enough on narrow screens to cover the menu's own buttons.
- The pressed look of `#titles button` on hover is only for `(hover:hover)`: a finger leaves no mouse behind on what it pressed.
- `#nameplate` is larger than the names in the kitchen because the view is closer.
- `.tag.safe`: a shield replaces the colour dot only during protection. The name and the remaining hits stay readable, also while a rematch is off limits.
- Narrow columns (`@container`): the badge gets a line of its own above its two buttons, and the titles stand one in a row, so none is cut off.
- `#photo` takes its size from the room the window has, never from the picture, so nothing moves when the picture arrives.
- `#snap` stands lower in a window up to 330 px high: side by side the two corner buttons would reach the name over the animal.

## `src/return-line.css`

- `#tracker` and the Weave button share a place at the bottom: the task stands on the button and steps aside for a hint there or a fact above.
- A phone on its side has room for the task where the hint goes, between the stick and the buttons. Any higher it stands on the spider.
- On a low screen (330 px or less) the button sits right on Eyes, clear of a fact. Hints and messages keep to the strip between it and the stick.
- On a narrow screen on its side, the strip between the stick and the button is all there is. A small, nearly square frame has no strip left: the hint stands above the controls, a fact is its headline only, and one thing shows at a time.
- The game page's own small box: the button is one line at the bottom, the hint stands on it and lets a message go first. On the way below, the hint has the bottom and the button its place above it.
- The same box on the narrowest phones is 340 by 213 px. The words get the column between the stick and the eyes, and a fact ends above the eyes.
- The smallest desktop window: the health bar reaches the middle, so the emotes move over. The arcade's own buttons already push the bar lower, so there they stay. Names in the list are shorter, so that it ends before the clock and the task.

## `src/social.css`

- `#signals`: in the shared kitchen the emotes take the place of the hunt timer.
- At the smallest landscape size the compact roster starts at 46 px. Keep the full touch targets of the emotes and leave four pixels between the two.

## `src/style.css`

- `.arcade #menu`: the arcade opens a box in the corner for the first seconds, down to 212 px. The title stays below it where there is room.
- Buttons are as big as their words: 9 px at each side, the capitals centred by their own height (`text-box`).
- `#go` and `#wait`: while the room comes in, a line of silk is pulled across. When it is there the line lets go and the buttons spring up.
- `#table`: the shared table has a row of its own, always as high, so nothing moves when it is joined or left.
- `button:focus-visible`: the focused button rises and lights up from inside, with no ring around it.
- `#card`: a fact stays until it is closed, in the pause and after the round too. Only its button takes touches, so the view can be turned right over it. In the pause and after the round it shows only where there is room beside or above the menu. On smaller screens it waits for the round to go on, and Field notes opens at it.
- On `(pointer:coarse)` the finger target reaches past a button (`:after`), the button itself stays small.
- A phone on its side: the note stays above the buttons, the numbers stand beside the stick and the hint takes the free strip between the thumbs.
- After a round on a phone or in a low window the help (`#keys`) makes way for the results, and upright the score takes a line of its own.
- The smallest phones, upright: the end of a round has the most to say, so its title and numbers move closer together.
- A game page on a phone gives the game a box about 230 px high. The title takes one line there and everything still fits. In that small box a note is its headline only, the rest waits in the notebook.
- `#rivals`: the field note takes the same place while it is up.
- `#rivals i.bearing` uses the slot of the dot. Its arrow follows the view and does not depend on score changes.
- With tips off the results sit higher, next to the longest recorded name. Leave a gutter between the jump distance and the score list.
- `.tag .far`: for somebody on another level or far off, how far, and up or down. It hangs under the name and moves nothing.
- `.tag.safe`: a tag hides by its own opacity, so a safe one is made fainter by a filter.
- Upright, `#rivals` keeps the markers, levels and scores. The names stand over the spiders. Beside the two-line title on small phones, the whole next row is left for the result.
- The smallest windows (330 px high and 480 px wide or less) have room for the menu's words or for names in the list, not for both. A mouse gets the same short list there as a thumb.
- `.arcade #score` is moved down because Open Web Arcade keeps its own small button in the top left corner.
- Upright, the first line of a hint has its place above the panels. With more lines it pushes them down (`--hint`, `--line`).
- Upright, a short message always stands below the panels, not only while a fact is up: higher it covered the numbers of the leap and the scores. `.low` is for phones on their side, where only a fact is in its way.
- A small window on a computer or a small tablet on its side: the fact reaches the middle, so the hint goes below, over the silk button.
- On a narrow screen there is room for one panel: the numbers (`#lab`) step aside while a note is up.

## `src/vitality.css`

- `#score` has a minimum width to leave the score room to grow without moving the health bar on each catch.
- In portrait the score, the health and the level share the line below the emotes. News of the level stands above the stick, beside Eyes, and higher on phones up to 365 px wide, because Weave is there.
- On phones up to 330 px wide the level news moves with the message: a long hint moves the message down, and a whole fact and a message leave no room for the news at all.
- Small windows have something right below a message, so its second line stands beside the first.
- In short landscapes the leap panel sits beside the stick. Health is stacked under the score, which leaves the centre clear for the emote buttons. The level news stands below the level there, since beside it the scores cut it off, and its number is hidden because it stands right above.

## `vite.config.ts`

- `words` and `fill` put the words from `src/remix.config.ts` into `index.html` (`{{name}}` and so on).
- `wayDown` (`__WAY_DOWN__`) is how many bytes the pictures and models on the way down have, for the line that says how much is still missing.
