# Notes: the spider, its prey and the kitchen

What the code of the animal, the flies, the camera, the light and the room does not say by itself: numbers, reasons, traps and sources.

## `src/audio.ts`

- The sound is on unless the player turned it off last time, which `spider-sound` in `localStorage` keeps as `on` or `off`. With `?test` it starts off.
- `wake` hears every press. A browser plays nothing before the first one, and a finger only counts once it lifts, so a context made too early is woken by the next press.
- `heard.flies` are the flies that may be heard. `heard.ear` is where the listener is, and its first column is which way is right.
- `boot`: the reverb stands for a small bright room, with an impulse of 0.9 s.
- `rest`: out of sight the game is silent and the audio context is suspended, so the sound card may sleep. The same function wakes it after a phone call, which on a phone stops the context for good otherwise.
- `voice`: a fly hums with its wings, about 200 beats a second. One that sits makes no sound at all.
- `hum`: a voice changes hands only for a fly that is twice as loud. Otherwise two flies that are equally loud would keep swapping it.
- The music is a tiptoe pizzicato of sixteen bars that never quite settle.
- Silk sounds: claws are only just heard (`grip`), a catch rings, and a strand that is let go hums on for a moment.
- `thud` is the blow of `slam` heard from under a book.
- `thud` and `struck` each have a triangle tone (215 to 95 Hz, and 260 to 120 Hz) for phones, which cannot play the lowest tone.
- Fight sounds: a hit of mine (`strike`) is dry and bright, one I take (`struck`) is low and dull, so the two are told apart without looking.
- `reach`: a sound in the kitchen is at full volume up to 5 cm away, at a quarter at 30 cm, and fades out completely between 60 cm and 1.2 m.
- `hush`: the site around the game has a sound switch of its own, and that one wins. Afterwards the sound is as the player left it.
- `at` plays a sound from a place in the kitchen. While the sound is being made, `out` points at its own volume and side.
- `at`: within 3 cm of the ear the stereo side fades to the middle, so the sound does not jump from one side to the other.
- `update`: `fly` is how far away the nearest fly is. In the menu there is none, and when the game is paused all is quiet.

## `src/bottle.ts`

- The prey is a green bottle fly, Lucilia sericata, about 10 mm long. It is made from shapes in code, with no model file. One unit is 1.85 mm, +Z is forward, +Y is up.
- Its proportions were read off close-up footage of living flies: a boxy thorax with a groove across it, an abdomen of four plates, a silver face between two dark eyes, and legs longer than the body is wide.
- A fly has 32 parts (`PARTS`): body, head, two mouth parts, abdomen, 24 leg parts from `LEGS` = 5, two wings from `WINGS` = 29 and `BEAT` = 31. A leg has four parts: thigh, shin, and the foot in two halves.
- Every point belongs to exactly one part and is written in the frame of that part. So a fly is one shape and one draw, however it stands. The poses are in `src/fly-moves.ts`.
- `follow` writes the attribute `skinIndex` as [part, number of the ghost wing, 1 for the left wing]. The last two are only for the beating wings.
- `JOINTS` gives the joints for the right side only, legs from front to back: the hip, and the length of each part.
- `finish` writes the attribute `surf` as [metalness, roughness, mark]. The mark is 1 for faceted eyes and 0.25 for hairs.
- `hair`: a hair has three sides, is bent once and ends in a point. It is black all through, so that it does not glitter.
- `hull`: where the ball was cut open, both edges take the same normal. Otherwise a line shows.
- `metal`: green that turns to copper where it faces up and to blue below, darker in every seam.
- The knobs behind the wing root are the halteres that steer: what is left of the second pair of wings.
- The mouth folds away under the head: a first part, a second part, then two soft lips that dab and drink.
- Each foot ends in two claws and two pale pads that hold on to glass.
- The hairs come last in the index, so a fly can be drawn without them. `solid` is the index count where they begin.
- `rigid`: `REMIX.md` asks for something simpler, one body and two front legs that swing. It is turned into a shape of the same kind.
- `rigid`: a model from a file may have no colours, a texture instead, and numbers packed in its own way. `mergeGeometries` needs all pieces alike, so all get the same plain attributes.
- `ONE`: each point follows one part, so the shader reads one matrix for it and not four that are then blended.
- `jointed` makes any material follow the parts of a fly, also a material of a remix.
- The relief in `bottleSkin` is in fly units while positions are in metres, so it is multiplied by `UNIT`.
- `wingPicture`: the bent "elbow vein" is what marks a blow fly.
- `GHOSTS`: while the wings beat, a second shape takes over with nine copies of each wing, spread over the part of the beat that passes while the picture is taken. Together they are the soft fan behind a flying fly. In slow motion they close up into two wings again.
- How far along the beat is, and how much of it is shown, is stored in the `BEAT` matrix next to the parts of the fly: [how visible the fan is, angle of the beat, angle covered while the shutter is open, how far the wings are spread for the beat, 0 to 1].
- `bottleWing`: one sees through a wing, so its far side is drawn first and then the near one. three.js can do that with one two-sided material, but then it looks up the shader for each side of every wing in every frame. Two materials (`BackSide` and `FrontSide`) avoid that.
- `film`: a clear film still shines, and its colour follows its thickness.

## `src/camera.ts`

- This file decides where the camera is on every screen. How it stays clear of things in play is worked out in `src/view.ts`.
- `SIDES` lists turns away from the wanted view of a notebook page, nearest first.
- `depth` is the distance straight out from the lens, because the blur is measured from that and not from the straight line to the point.
- `swing` moves on an arc, so the lens never cuts through the animal at `centre`.
- `cam.turn` ignores moves of zero: pointer lock can fire stationary moves while the menu fades. Only a real turn takes over from the guide to the first fly or delays the camera following again.
- `cam.frame`: `step` is the time that passes in the game, `real` the time that passes in the room.
- `cam.settle`: a new screen glides into place. After that the view follows the hand exactly.
- Notebook pages: when the game is paused beside a plate, the wanted seat may be inside the plate. Then the camera looks from the nearest open side.
- Menu: a portrait shot in which the spider looks at whoever holds the screen, who can turn it around. My spider shows the whole animal instead, from a little higher and three quarters on, facing what is written about it.
- `game.free` is the share of the window that the words leave free, on the right or at the top. All eight legs fit into the middle of that.
- Coming back from the notebook the camera glides on an arc that never passes through the animal.
- Focus in the menu: from the front the eyes are sharp, from anywhere else all of the animal is.
- `cam.drift`: left alone, the view drifts in behind the direction of travel. It waits until that direction is clearly somewhere else.
- `cam.round`: on its thread the spider is seen from outside the table, a little from the side, which is also the way back. This overrules a hand on the view, because from the inside the lens would have to come up through the table top.
- Tower view: leave room for feet and a raised front pair as the player turns the view. Only the horizontal part of a leaning tower needs extra width.
- After a swat, once the swatter is gone, the view rises to look at what is left.
- `cam.quick`: caught by its thread, the spider moves faster than at any other time, so the camera follows faster.
- `cam.sink` lowers the point the camera looks at, so the animal stays clear of the results on a portrait screen.
- `cam.aim`: when leaving a close-up, the view starts from where that one was looking, beside the animal, and not straight at it.
- Focus in play keeps the hunter sharp, and the hunted with it.
- Leaping along a strand can put the next spider just beyond the focus plane. Both sets of claws are kept sharp without steering the view.
- `cam.still` is for a photo: all of the animal, in the middle, with room under it for its name. It moves only the lens, the next `cam.frame` puts it back, and it returns what is sharp.

## `src/companion.ts`

- A nickname belongs to this save. It never goes into a player packet, a photo or a play log.

## `src/crushed.ts`

- The abdomen is a soft bag: it is pressed flat, sinks and keeps the print of the net. The head is a hard shell, so it only sags and tips over.
- Two joints of every leg have no muscle to straighten them, only blood pressure (Parry and Brown 1959). When a spider dies the pressure goes, only the muscles that bend the legs are left, and the legs curl in under the body (Yap et al. 2022, Necrobotics).
- How long that takes is in neither paper. The few seconds here are chosen so that it can be watched.
- Lengths are millimetres in the frame of the body, +Y up, floor at `-RIDE`.
- `sunk` includes one bar of the net that crossed the abdomen at a slant.
- `crushable` returns a function of 0 (whole) to 1 (flat). Both shapes are kept, so a new round starts whole.
- `crushable`: several spiders may share the same hairs and only one is pressed flat, so shared attributes are cloned first.
- `FOLDED` holds each pair of legs, front to back, for a left leg: ankle and tip of the foot as [x, z], `knee` as [outward, forward] for the left and then the right leg, and `round`, how wide the knee swings on the way there.
- When folded, the knee stands up and out beside the body, the shin comes back in and the foot hooks under the hip, whether or not there is ground to touch.
- The numbers in `FOLDED` were searched for: on the way nothing goes through anything else.
- `FILLED` is the same for a living spider, whose body is higher and rounder.
- `FLAT` is how far from straight out each pair is pressed flat, in degrees forward.
- `EACH` is keyed by "row side" and holds: when the leg starts (s), how long it takes (s), how far it folds, and to which side its knee gives way. No two legs do the same.
- `BLOW` = 0.07 s is how long the pressing flat takes. `LIFTED` = 0.8 s is when the swatter is out of the way.
- `folding` only ever goes one way.
- `pose`: a pose of a leg is where its foot is (y above the ground), which way the last part points from there, and to which side the knee goes. Every pose is mixed from two of them, so nothing jumps and no part changes length.
- `mix`: between leaning one way and leaning the other, the foot stands up on its tip, as a closing hand does.
- `bendTo`: the hip and the knee decide how far away the ankle can be. The foot then follows along the ground.
- `createRemains.leave`: `where` is the matrix of the body, `surface(point, out)` gives the nearest place on whatever it lies on.
- `reach` in the remains is 1 at the uneven edge of the stain. The stain seeps out from under the body and then stops.

## `src/effects.ts`

- Dust shows only where the sun reaches, which is read from the shadow map.
- `createCrumbs`: `burst` throws crumbs out where the swatter lands. `fall` lets a few come loose from whatever is `high` over the spider and fall around it.
- `createTufts`: hairs knocked off a spider in a fight. `amount` is how many, `dir` is the way the blow went. They are so light that the air soon stops them.
- The tuft mesh is always in the scene, so its shader is ready before the first hit. When all are in use the oldest make room.
- `createArc` draws the dotted path of a leap while the spider takes aim.

## `src/fit.ts`

- This file says where the bionic parts sit on the spider. The metal is made from these outlines and the coat parts along the same ones: what lies under a plate lies flat, what grows beside it leans over its rim. Lengths are millimetres.
- The abdomen is measured as a ball, before `src/spider.ts` gives it its shape: by `w`, from 1 at the waist to -1 at the spinnerets, and by the angle from the middle of the back.
- Six plates lie over each other like those of an armadillo. Plate `i` goes from `LINES[i]` to `LINES[i + 1]` and `REACH[i]` radians down the sides. `LAP` is how far a plate reaches back over the next one.
- `LONG` = 6.1 mm is a whole `w`, `ROUND` = 4.05 mm is one radian around.
- `sweep`: every line comes to a small point on the back and runs forward down the sides.
- `side(i, v)`: how far down plate `i` reaches at `v`, from 0 at its front line to 1 at the next. Its corners are round.
- Shell and legs both come out in about one second. `unfolds` and `extends_` return [when a piece begins, how long it takes] as a share of that. `reached` is the inverse: when a piece has come this far.
- `LEAD` = 0.08: the hair makes way a moment before the metal is there.
- `underShell` and `underLeg` fill `out` as [when the hair makes way, how much of its length can still be seen then, how much of the light between the plates falls on it]. The first is below zero for the legs and 0 for never.
- Hair ahead of the shell is combed back over its front rim, but not far. At the back it comes out from under the last plate.
- `SLEEVES`: where the sleeve of thigh, shin and foot begins and ends, as a share of its length. No hair is left on the legs. The foot ends in two claws at the very tip, where the foot of the spider stands.
- `underLeg`: `t` is the place along the piece, and is below zero for the hair over its joint.
- `LAMPS` are the colours of the light between the plates and in the joints.

## `src/flies.ts`

- `SEAT` is the distance from where a fly stands to its middle, in m.
- The 32 matrices of a fly stand in a small texture of its own (`boneTexture`), which is filled in just before that fly is drawn.
- `heard.ear` is copied from the camera of a render only if that camera has no parent: the six cameras of a reflection belong to a parent, the player's does not. So flies are heard from where they are seen.
- `seat` looks for somewhere level: the table, a croissant, the top of a book.
- `room` = 0.13 m: no fly sits this close to where the menu films the spider. While `reset` places the flies for the start of a round it is 0.22 m around the point where the round begins, and 0.13 m again after that.
- `ahead` and `greet`: a round begins with a fly in plain sight, a short walk ahead, down on the table, with room for a leap all the way, which is beside the apple. The round begins looking at it, so it is visible on a narrow screen too. It stays a while.
- `ahead` checks the line of sight twice, at 4 mm for the spider and at 30 mm for the lens above it.
- `ahead` probes the way at 2 cm height with a limit of 0.019 m, because the table itself is 2 cm below.
- `ahead` with `wide` is for somebody in the middle of things, who may stand in a corner. Then the fly may also be further off or to the side.
- `shy`: how easily flies startle. It is lower until the first catch of someone's first round.
- `place`, `leave` and `arrive` take a `goal`, `{home, up}`. With it the fly goes there and nowhere else.
- `way`: where a fly is on its trip, from 0 to 1. A startled one is off in a tenth of a second, the others gather speed.
- `open` tries the lowest arch with nothing in the way. `PIECES` = 28 straight pieces per flight are tested: with half as many, one flight in 130 cut through the rim of something.
- `open(f, shun)`: at the edge of the table a startled fly may have nowhere to go but back over the spider. Then it goes up first: a way that sets out towards the spider counts as blocked.
- `leave`: boxed in, a fly stays where it is and tries again later. Only a startled one squeezes out regardless.
- `leave`: a fly may have walked a little since it landed. It starts from where it is now, also when the flight is reckoned from where it landed (`step`).
- `arrive`: a new fly comes in from the room, high and well off the table.
- `walk`: first a fly turns, then it runs, then it stops short. On its feet it cannot turn faster than they can follow. In the air it leans into the turn.
- `bristly`: the bristles are 0.03 mm wide. Once one is thinner than a tenth of a pixel they are left out, and in the shadow always.
- `update`: `spider.speed` matters. Running at a fly scares it, creeping up does not, but sitting right next to it (under 3.5 cm) for half a second does.
- `met`: all flies are drawn once, seen or not, so the graphics card has met them. After that only those in the picture are drawn, because each is up to 27,000 triangles.
- `f.open = dt * 628` is the part of the wing beat, in radians, while a shutter would be open: half the time between two pictures, at 200 beats a second.
- A caught fly: the jaws close on it over 45 ms, then it is carried crosswise.
- `f.flight` counts flights by noticing that `trip` fell back. That also works when the shared kitchen sets a fly going.
- Wings open at once and fold more slowly.

## `src/fly-moves.ts`

- How a fly stands, walks, lands, drinks and cleans itself is copied from close-up footage of living flies.
- What a fly does next follows from the clock and its number alone (`dice`), so in the shared kitchen everybody sees the same.
- `pose` runs just before a fly is drawn, so one that nobody sees costs nothing.
- `SPELL` = 2.7 s is how long a fly does one thing.
- `STANCE`, `REACH`, `TUCK` and `CURL` are the feet of the right side, front to back: where they stand, how they reach for the ground, how they are drawn up in flight, and how they hang in the jaws. `REACHED`, `TUCKED` and `CURLED` are the ankles that go with them.
- `TRIPOD`: a fly walks on three legs at a time, front and back of one side with the middle one of the other.
- `SWING` = 0.05 s is how long a step takes, `LIFT` how high the foot goes, `AWRY` how far out of place it may get before it steps (both in fly units).
- `createMoves(ground)`: `ground(p, up)` moves `p` along `up` on to whatever is there.
- `put(out, n, from, to, over)`: part `n` begins at `from`, points to `to` and has its back towards `over`.
- `open` is how far, in radians, a wing gets round its beat while the picture is taken.
- Cleaning at the front: rub the front feet, wipe the head, rub again. At the back: rub, then one leg strokes that side and then the other.
- In front of the face the feet cross and slide over each other. Then they go up over the head, which is held on its side, and pull down over eyes and face.
- The body gives when it comes down and swings back up on its legs.
- A borrowed shape of one piece (not `jointed`) stays level, because its legs do not bend.
- The mouth unfolds like a Z until its lips are on the ground, dabs, drinks and folds up again.
- In the jaws the legs hang limp and kick a little at first.
- A foot only holds on to ground from this flight (`o.flight`): nobody may have watched it leave the last one, since `pose` does not run unseen.
- The plane a fly is about to stand on lies `FLOOR` below where the body comes to rest.
- A foot that is up to be cleaned comes down where it belongs by then, so it is moved there while it is in the air.
- On the ground the foot lies almost flat and points away from the hip.

## `src/hair.ts`

- Each hair is a real strand: five triangles that face the camera, bent in the vertex shader and lit with a Kajiya-Kay model plus light passing through from behind.
- The instanced attribute `shape` is [length, width, random], and for a fused coat also the number of the part. `under` is described in `src/fit.ts`.
- In a fused coat the matrices of all parts stand in one small texture, `boneTexture` (a three.js name), four texels each: their columns.
- `fused` is how many parts there are. In `boneTexture` the last number of the matrix after them says how much thicker the hairs are drawn. The matrix after that begins with `gear`.
- `gear` is [how far the shell is out, how far the legs are out, how bright the shell shines, how bright the legs shine]. The exported `gear` is that of the player's own spider.
- A part whose matrix has scale 0 is drawn by somebody else, so its hairs are thrown out of the picture.
- Hairs lift off the skin and then lie down along the lean. Gravity plays no part.
- A hair is never drawn thinner than a pixel. A finer one covers fewer samples instead (`vCover`), so it thins out with distance and does not turn into a needle.
- In the shadow a hair is never thinner than a texel of the shadow map: fewer hairs cast, each one whole. The choice is made for the hair, never for one corner of it, or the hair would stretch across the table.
- The light that grazes the coat from behind is what parts a dark animal from dark wood in the shade.
- `castSize` is the size of the close shadow map.
- `fusedLook` and `fusedCast` are the same materials for everybody. `plainLook` is for a spider that wears no metal, whatever the player wears.
- `lot` in the script and `fract(shape.z * 57.31)` in the shader must give the same number. Hairs are stored in that order, so those that never cast a shadow are not even sent.
- `shaded` returns how many hairs of a piece cast a shadow.
- `bound` is the ball around a piece of coat, with room for the longest hair and for a swatted abdomen. Each view and each shadow map leaves out the coats outside it.
- `alike(list, make)`: growing a coat takes a while, and so do the shapes under it. For spiders that differ only in colour, the first one fills the empty list and all others share those shapes and hairs, each with a tint of its own. This depends on `once` and `grow` being called in the same order each time.
- `grow`: `sample(i, out)` fills `{root, normal, lean, tint, length, width}`, and `under` where metal can cover the hair. Returning `false` skips the hair.
- `grown` sorts plain numbers, with the place of the hair packed behind its lot (`M` = 2 ** 20). A hundred thousand hairs take a few milliseconds that way.

## `src/hunt.ts`

- `sighted` picks what the spider is looking at: in range, near the middle of the view, nothing in the way. `extra` is for whatever should only be picked if nothing better is there, such as another spider next to a fly. Passing rivals as the optional sixth argument avoids spreading arrays per frame, and `bvh.raycastFirst` is bounded to `(0, d)`.
- Hanging on a strand the spider may also leap straight down. Then the whole view counts, not only the way it faces.
- `hanging` and `edge`: there is nothing to hunt under the table, and the flies on top cannot be reached through the wood. From there the way leads over the nearest edge, which goes into `out`.
- `edge`: `was` is what it returned last. It gives 4 cm of hysteresis, so near a corner the answer does not jump from one edge to the other.

## `src/input.ts`

- This file only finds out what the player wants and passes it on through `on`. The game decides what comes of it.
- `screen()` names the screen that is open. `free` means the mouse is never caught, for tests.
- `#shut` acts on `pointerdown`, not on `click`: while the other thumb is on the stick a phone sends no click.
- A phone does not always send `blur`, so `visibilitychange` is handled too.
- `captured`: while Chrome is capturing the mouse it can send a move from the Play button to (0, 0) with `pointerLockElement` already set. So relative motion only counts as looking around after the `pointerlockchange` event.
- In the menu and the notebook a drag anywhere but on a button turns the animal.
- `steer` works in the unscaled 112 px pad, even on a small phone. The first half of the throw is for creeping up on a fly, the rim still gives full speed.
- The thumb that holds Pounce can also turn the view. The first five pixels of a press are ignored, so resting a thumb does not spoil a good aim.
- `aiming` is cleared first on `pointerup`, because the release of the pointer capture that follows must not cancel the jump.
- `#weave` acts on contact, even if the other thumb holds Pounce or the stick. Holding on keeps the front legs out for the strand.
- `#weave`: a primary finger may also generate a click. `tapped` reserves the click for the mouse, the keyboard and assistive technology.
- `clear` lets go of everything when a menu opens.
- `way` returns x right and y ahead, 1 at most. Shift stalks.

## `src/lens.ts`

- The picture is a 4x MSAA HDR frame, sun beams marched through the live shadow map, a golden-angle bokeh gather, bloom and a filmic finish.
- The tone curve is AgX by Troy Sobotka. The polynomial fit is by Benjamin Wrensch.
- `checkShaderErrors` is only on with `?test` in the address. Asking the driver for its report after every shader makes the page wait for it each time.
- `blurOf` is a signed blur radius as a fraction of the frame height. Negative is in front of the sharp band.
- `mSoft`: a linear read halfway between two adjacent texels is their average, which saves reads. The original seven positions are kept when an odd viewport makes the step fractional (`paired` is false).
- `mPre` weighs down fireflies while shrinking and keeps the nearest blur. A blur above one in its alpha says that silk is in the pixel.
- `mBokeh`: things behind the focus cannot bleed over sharp things in front of them.
- `mBokeh`: silk is laid over the blurred picture later, so it stays out of it here. Only the view through the six wide eyes sees silk in this picture.
- `mFill`: the spin noise is balanced over every 3x3 block, so one small box filter removes it. It reads the centre once and the eight neighbours in four pairs around it.
- Non-overlapping half-res `HalfFloatType` targets are aliased: `mSoft` and `mBokeh` share one `scratch` target, and the `mips` downsample reads `pre` before `mBokeh` so `mFill` writes the finished bokeh back into `pre` (bound as `mEnd.uniforms.bokeh`) with zero read-write feedback loops, freeing 2 half-res render targets (15 total).
- The view through its eyes: six wide eyes give a soft picture in which anything that moves lights up. Two big eyes are sharp, five degrees across, and free to wander.
- The grain at the end is just enough to hide banding, and it stands still.
- `settled`: the mirror of the same frame has worked out all world matrices already, so this picture does not do it again.
- `stale`: a new size empties the canvas. So it is only taken on right before drawing, or the player would see the canvas black.
- `size` is asked for on the way to a `render`, so it takes on a new size too.
- `still` draws one picture of w by h, or as near to that as a phone can go: on a phone it never takes more memory than the window does. `draw` gets the real size. Call it right before a frame, which then takes the window's own size again in the same go.
- `warm`: shaders are built by the driver in the background, so the picture never stands still for them. Asked for one by one while drawing, they hold everything up for many seconds on a first visit. With `pause` they are handed over a few per frame, so what is on screen keeps moving.
- `rehearse` pays the cost of the first draw off screen and shares the scene and shadow passes within each batch.
- `adapt` holds the frame rate by moving the resolution in small steps.

## `src/light.ts`

- The kitchen is baked in Cycles without direct sun. The sun stays live, so every hair, leg and swatter casts a real shadow.
- There are two sun shadow maps. Light 0 covers the whole kitchen and is drawn once. Light 1 follows the spider at about a tenth of a millimetre per texel and adds no light of its own. Every material takes the darker of the two shadows.
- The shader chunk of three.js is patched with regular expressions. The file throws "Three.js light chunk changed" when an upgrade of three.js no longer matches.
- The black light 1 still renders its shadow map. Its own light and shadow code is left out of every shader: it was a sixth of the time a driver needs for each of them, and all of that stands before the menu on a first visit.
- `INDOORS`: the sun comes into the kitchen through one window, and all of the window is on the first map. So whatever of the room lies beside that map is behind a wall. three.js would show it in full sun.
- `closeShadow`: the sun is a disc, so a shadow is crisp where it starts and softens with the distance from whatever casts it.
- `turn` counts frames. Every pixel looks at a different ring of points each time and the blending over frames smooths it. Whatever is thinned out with dots averages out to a smooth fade.
- `coatShadow`: inside a coat, hairs dim the light little by little instead of cutting it.
- `CLOSE.soft` is how fast the close shadow softens, in map widths per map depth.
- `field.settled` is 0 when the spider is alone in the dark and 1 when it is at home in the kitchen. `field.glint` is how much of what it reflects can be seen.
- `arrives`: the kitchen comes up out of the dark, all of it at the same pace.
- `litUp`: pictures of the room (for reflections) are taken with its lights fully up, however dark it still is on screen.
- `FILL`: close to the wood, in the shade, there is a third of the light there is above it, and a dark animal on dark wood is lost. Like the soft lamp of a film crew, it lifts what is darkest and leaves the rest nearly as it was.
- `lit` feeds the probes to a standard material on a moving object. With `still` the object is part of the room and keeps its own light, without `FILL`.
- `cutaway`: in a tight corner the lens backs into the cake, so whatever stands between it and the spider is cut away. xyz is the spider in view space, w the radius of the opening.
- `covered`: what stands on something else never saw any light in the bake where they touch, nor did the gap under the cover of a book. A spider gets in there, and a pure black picture says nothing. So there is at least this much light, 0 to 1: the first number always, the second while the cutaway is open.
- `covered` is added to the diffuse light by itself, because the inside of a book's cover counts as metal, and metal takes no soft light.
- `passageOpening`: xyz is the survey origin in kitchen metres, w switches it on. The original floor and plaster stay in place until the floorboards and the cupboard are ready to draw.
- The passage opening was measured in the coordinates used by `adventure/route.py`. Both faces of the old 16 cm wall must go, even in the reflected view. Plaster must stay behind the cupboard trim, which is narrower than the sill.
- `blockers`: the bake knows nothing about what moves, so moving bodies darken the ambient light near them. xyz is the centre in metres, w the radius. Without this they seem to hover.
- `noise` and `surfaces`: scanned textures run out at about an eighth of a millimetre, which is a leg's width to a spider. These add the next step down, and each octave fades before it can shimmer.
- Each entry of `surfaces` sets `relief` (mm), `shade` (colour factor) and `rub` (added roughness). `mm` is the position in millimetres.
- The grain of the table runs along U.
- `along`: seen from so close, the compression blocks of the scanned wood relief show as tiles. Averaged over two blocks along the grain it leaves ridges, which is what wood has.
- `peel` is wax with fine scuffs and dust, not a mirror.
- `baked`: the atlas already holds sky and bounce light, so the environment only supplies reflections, dimmed where the bake is dark.
- The walls are twice as bright as they were measured: an eye gets used to the shade at the far end of a room, this camera does not.
- In the relief normal there is a plus where three.js has a minus: `vViewPosition` points from the surface to the eye, so both tangents are negated.

## `src/line-art.ts`

- Lines that can be walked on are thicker than the safety thread. A closed section is swept around each bend, so the same fibres show from either side.
- `silkMaterial`: fine helices wind around the core. The ribbing is averaged into a smooth pearl response as soon as a pixel starts to span more than one turn.
- `anchors`: one continuous loop of seven lobes, wound in from the surface and gathered into a bead. The local Y axis of each rosette follows the surface normal.
- `pin`: the route starts 0.4 mm off the surface, so the coil is moved back by that much to sit against it.
- The preceding axis is projected onto each new section. This carries the twist across corners, even if the thread runs vertically.

## `src/line-path.ts`

- The strand comes first: from where the spinnerets glued it down to where they fasten it again, as taut as the scenery allows. The body follows from it: it stands behind a knot, rears up onto the silk, swings round it as soon as there is room below, and hangs.
- The flight that spun the strand is the upper bound for the slack it needs over a raised lip.
- `REACH` = 0.025 m: how near a claw can take hold from the ground. `HANG` = 0.009 m: from the strand to the middle of a hanging body.
- `STEP` = 0.0025 m between two known places of the body. `ROOM` = 0.013 m: how far behind a knot the body stands clear of the strand. `OFF` = 0.0004 m: how far a knot sits off its surface.
- `ROLL` = 10.5 rad/s is the fastest the body rolls over, `BRAKE` = 2.4 m/s2 how hard it brakes for that, `ARRIVE` = 0.17 m/s how fast it steps off.
- `clear`: a ray along the centre can thread a gap the spider cannot. So a sphere is swept against the static kitchen once, before the line becomes available.
- `flat(v, n, spare)` lays `v` flat on the surface. Straight up from it no way is better than another, so then `spare` says.
- `across`: one upright plane holds the flight. Its side is what the body keeps level, also where the strand falls away steeply.
- `weavePath`: `flight` is where the body was in the air, `normals` the two surfaces, `knots` where the silk is glued to them. Where a rim is in the way of a knot, the strand is fastened right under the body instead.
- `sharedPath`: another spider sends only the resting strand. The sway stays the one that claws and renderer see, but footing and the whole swept route of the body are checked against this client's kitchen.
- `sharedPath`: the knots must be at least a body apart (0.01 m).
- `sharedPath`: glue is 0.4 mm off a surface and the wire rounds each coordinate to the nearest 0.1 mm, so the check allows 0.1 mm.
- `sharedPath`: a reversal, or a segment running along the side axis, leaves no stable frame to hang from, so such a strand is refused.
- `sharedPath`: the resting thread is drawn straight between samples, but the rider follows the smooth curve, so the curve is checked too.
- `follow` returns null if the spider does not fit. Its inner `down` leaves the direction of the strand in `u` as a side effect.
- `firm`: how well a spider stands at a place, as a count of what is under its left, its right and its front feet. Behind the knot it walks on whatever is there, as far as that goes on evenly and does not get narrower.
- `turns`: how far the body is turned about the strand when it stands, seen from hanging. From upside down either way round will do.
- The body swings under as early as possible, whichever way round there is room. If the strand is too low to hang from, it balances along the top instead (`hangs` is false).
- On the ground the body lies level. It rears up while the front feet already hold the silk.
- `limits` holds the speed allowed at each place, on the way out and on the way back: it never rolls over in a flash and brakes in time for that.
- `pose`: `d` is metres along the way, from behind the first knot to behind the last. `hang` is how freely the body hangs there, `out` and `home` how fast it may go, in m/s.

## `src/mirror.ts`

- One face of a small cube is filmed from between the eyes each time the spider has moved, so the picture in the eye is the kitchen as seen from exactly there. The front legs and feelers move faster than that, so the eye shader traces them itself, every frame.
- `limbA` and `limbB` are the two ends of a limb: position in metres, and radius with coat in w. Entries 0 to 3 are the feelers, 6 to 17 the two front pairs of legs, three pieces each. Entries 4 and 5 are unused.
- `clad` is [how far the bionic legs are out, how bright they shine].
- `limbHit` returns [distance, place along the limb, which limb].
- `shoot`: sky and sunlit plaster are far brighter than the room. A wet eye reflects only three percent, so there the difference shows. Both are turned up five times while the picture is taken.
- `update(watched, every)`: `watched` means someone can see the eyes well enough for it to matter. The first time all six faces are filmed at once, after that one face every `every` frames, because a phone in the middle of a hunt has better things to do.

## `src/nameplate.ts`

- This is your name over your own spider in My spider, worn the way the others in the kitchen read it.
- The room supplies the name. Without one nobody else can see it, so nothing is shown.
- The element is only on the page while it can be seen, and 300 ms longer to fade.
- It is kept on the screen and clear of the corner buttons, however close the view comes.

## `src/orbit.ts`

- Left alone, the view goes round the animal by itself once in 38 seconds, the way The Lost Storm shows its heroes. In the notebook and the results it strolls back to where it started instead.
- `step(dt, lowest, highest, round)`: the two limits are how far the view may tip from where it rests. It gives a little at the ends.
- The way home is the short way round at a steady pace, slowing down over the last stretch.

## `src/pictures.ts`

- The pictures of the kitchen stay packed, at about a tenth of their size, and the browser may keep that on disk. A few at a time they are unpacked, sent to the graphics card and dropped again. All of them unpacked would take over 400 MB of main memory on a computer.
- A graphics reset wipes the card. Then all pictures go again.
- `later` stands in for the texture decoder while a `.glb` is read, and gives every texture out empty.
- `owner` says which picture of a `.glb` file belongs to which texture. A copy of a texture shares its source, so the map is keyed by source.
- `packed` and `plain`: `read` unpacks a picture, `place` puts it in, `drop` lets it go. What came too late to be used goes to `waste`. On phones `plain` decodes via `unpackAside` in a terminating worker so Safari releases the decoded bitmap promptly, and `drop()` nulls `texture.image` after `close()`.
- `src/sky.ts`: on browsers whose `createImageBitmap` honours `imageOrientation: 'flipY'` (`flipBitmap`), `sky.webp` uploads directly from a `Texture(bitmap)` (`flipY: false`) without allocating a 4K `<canvas>` IOSurface (worker-decoded on phones via `unpackAside`); older browsers keep the `<canvas>` fallback.
- `empty` transfers a buffer to size 0, which gives its memory back at once. Otherwise the browser lets hundreds of megabytes pile up before it cleans.
- `packed`: `file` is a Blob or anything with `arrayBuffer()`. It can change: the next time the texture is sent it is that picture, larger or smaller.
- `place` disposes the texture when the size changes, because its place on the card has the old size.
- `createPictures`: one picture goes to the card per `pause`, so the spider keeps moving. It returns true if it got to the end.
- Called again after a reset, a run starts anew once the one before has stopped.
- If one picture fails, `turn` is raised so that the others do not go on.
- `some` sends only those pictures, after what is under way. It never stops that run: after a reset, pictures would stay empty.

## `src/player.ts`

- On a surface the spider is a small ball held at ride height by the closest point of the collision mesh. So walls, undersides, cables and the rim of a teacup are all just "ground".
- Where two surfaces meet, a ball would rattle between them. There the spider finds the nearest place on the next surface with room for its whole body and climbs over in one move, or it stops.
- Units are metres and seconds, with real gravity.
- The jump follows published measurements of this genus. [N] is Nabawy et al. 2018, Sci. Rep. 8:7142 (Phidippus regius). [H] is Hill 2006, Targeted jumps by salticid spiders (Phidippus princeps).
- [N]: take-off at up to 1 m/s after a push of about 1 cm, legs III and IV doing the work. Flight is plain ballistics: drag is under 4.2 % of body weight.
- [H]: speed and angle are both tuned to the target. The body pitches backward in flight and the dragline brakes that pitch before contact.
- `STROKE` = 0.0098 m is the length of the push-off [N]. `TOP_SPEED` is in m/s [N].
- `BIONIC_SPEED`: at a fixed angle, level range grows with the launch speed squared, so the square root of 1.3 gives 30 % more range.
- `CATCH` = 0.95 s is how long the spider hangs before it climbs. A real one hangs 5 to 15 seconds.
- `SPIN` = 9 rad/s is how fast it can turn over an edge. `AHEAD_OF` holds [height above the middle, how far to look], in m.
- `EDGE` is half the size of the table top, in m.
- `START`: the spider greets the camera, then turns to the window.
- `ballistics`: below the cheapest speed that can reach a target no angle works. A jumping spider leaves about 18 % faster than that and takes the flatter of the two arcs. For a level 6 cm jump this gives 0.91 m/s at 23 degrees. Measured: 0.83 at 22 [H], 0.95 at 26.5 [N]. It returns null when the target is out of range.
- `LIFT`: the body has already moved this far when the feet let go, so the arc starts there.
- `straight(x, y, speed)` is the straightest way to a point `x` metres off and `y` up, at one speed. It returns null if that is too slow.
- State fields: `line` is its own strand. `grab` is how much longer it reaches for that in the air, in s. `tether` is how far along the strand the thread of this leap is tied, in m. `crowd` is the other spiders around, `{pos, forward}`. `touch` is how hard it walks into one of them.
- `shy`: it has just leapt off its strand and does not want it back yet.
- `closest(p, out, most)`: `most` is how far off the surface should be. The whole kitchen is only searched where nothing is that near.
- `useGround`: on a continuous seam only the BVH under the feet changes. A course held on the old ground is forgotten, so that forward is where the view looks.
- `steer` gives "away from the camera" on a surface with a given normal. `pointed` does the same for the feet, which also walk upside down: under something, up on the stick is up in the picture, whichever edge the spider came over.
- `course`: where one steering rule gives way to the other, the direction would jump. Whoever goes on holding the stick goes straight on until the stick is let go or turned. `course.over` is set after a climb over an edge, and `course.way` is where that led.
- `guard`: nothing may pass through a surface, however thin.
- `upright`: from here on the spider is right side up. What it was turned until now it makes good in the next moment, all the way round.
- `sight` does not look beyond `far`: most of these looks are a few millimetres long in a kitchen of metres. It writes the normal of the surface, turned to face the spider, into `n`.
- `lie` is the lie of the land under the whole body, not just under its middle. The body lines up with it. The last answer is reused while the body has turned by less than a degree, since a step begins where the one before it ended and nobody moves the furniture.
- `fits` tests for room for the head, the abdomen and the back.
- `climb`: when something stands in the way, it follows that surface, over a rim if need be, until the whole animal fits, then climbs there in one move. A leap over the edge of a plate goes up its side: nose up, then level again.
- `climb`: under an overhang there is room too, but the top of it is a better place to end up, so the place under it is only kept as a spare.
- `descend`: at an edge that curls under, such as the rim of a plate, the spider does not walk on round to the underside. It reaches down for what lies below and steps off, or hops off if that is further than its legs reach. Straight sides are for climbing down. Only what is hollow underneath counts.
- `climbing` rounds off the corners in the way by averaging a little stretch of it.
- `foothold`: a foot stands only where the leg can get to from the body, never on the far side of a plate. It returns false if there is nothing to stand on and leaves the foot hanging there. Over an edge or a gap it feels back under the body.
- `UNDER`: the abdomen reaches much further back than the head reaches forward, so the ground is felt further out behind. `bumps` is how far the ground is from flat, in m.
- `pin`: a struck spider lies on the nearest surface. On a rim or an edge, where a flat body cannot lie, that is the nearest place beside it where one can.
- `follow`: on a long free jump, tracing the body centre overshoots by a centimetre. So it starts at the feet and uses the midpoint velocity for each arc segment.
- `roomy` tests for room for the whole body along the arc, not just for a thin line.
- `plan`: the leap goes straight onto a fly in range, or by feel: the longer the crouch, the further the leap. Tap jumps stay precise and the extra bionic power comes in as the spider crouches.
- `plan`: hanging in the open the spider may leap any way it looks, also straight down. Off a wall or a ceiling it has to push away from the surface first [H].
- `plan`: it is locked on only if nothing is in the way of the arc itself.
- `keep`: the dragline is always tied somewhere upright, on top of the table. `root` records where the spider lets go and where the thread is glued on.
- `spring`: in the crouch the tip of the abdomen touches down behind the feet. That is where the thread is glued on [H]. The backward pitch in flight is from [H], fig. 9C.
- `land`: the spinnerets fasten the silk where they touch down, behind the feet at either end.
- `interrupt`: an interrupted jump never reached the point of trying a route, so `woven` is not called. The feedback of the knock or the rescue stays on the screen.
- `snatch`: in the air the spider takes hold of a strand where it comes closest, tested along the whole way of the step, so no fall is too fast for it.
- `snatch`: the approach to each strand is tracked separately. Crossing a second line cannot count as turning back towards the first.
- On a narrow perch at the end of a strand the spider stops where it stands. `perch`: the key that brought it up there does not carry it off again on the other side.
- `knock`: hit by another spider, the feet let go and it flies off with the speed `v`, turning over on the way. It comes down on its feet, or on its back if it is `down` for good.
- `bounce`: its own pounce found another spider. It springs back off it and keeps facing it. `n` points away from the other one.
- `LONG` and `WIDE` form an ellipse on the surface the spider is walking on, with a little room for the knees.
- `jostle`: two spiders at exactly the same spot may even face the same way. Their seat numbers (`o.side`) break the tie.
- `jostle`: the other player is drawn a little behind their latest position. A fresh approach (`o.latest`) can stop our next step early, but only the visible body can push us. Jumps and opposite sides of a surface are ignored.
- `jostle`: overlap is resolved through the normal surface steps, without a launch velocity and without cancelling movement along the contact. The speed at which late arrivals move us is limited.
- `over` is where the thread bends over the edge of the table. Below the table top there is no straight way back, unless the thread is glued on down there.
- `dragline`: the thread was glued down before the leap, so a falling spider comes to a stop on it, hangs, turns round and climbs it hand over hand, front legs first [H]. `FLIP` = 0.28 s, `HAUL` = 0.42 m/s.
- `homeward`: it let go somewhere below the table top, so it hangs under that very place and goes back there.
- `ashore`: it fell off the table, so it goes up over the edge and on to where it last stood, if that is close by and nothing is in the way. A cloth may hang down over the edge and lie on the table there (`hem`). The way goes round the outside of it and on top.
- `reeling`: the thread gives a little and swings, as a spring that is softer sideways than along its length.
- `step`: walking slowly, the spider slips under a rim that it would otherwise climb. Pushing on without getting anywhere means up.
- `step`: it slows down where the ground turns faster than it can.
- `step`: the extra bionic speed only comes in above 60 % of the stick. Shift and light stick pressure stay quiet enough to stalk a fly.
- Each substep is far shorter than the ride height (0.7 mm against 5.2 mm), so the centre never crosses a surface and the closest point always lies underfoot. Caught between two surfaces, it keeps hold of this one and goes no further.
- Push-off: feet planted, back legs straightening, constant acceleration over the stroke, a = v2 / 2s [N].
- Free flight has no steering: once the feet have left, the arc is set.
- A pounce can graze another spider and land in the same frame. A rebound replaces that landing.
- In flight the belly turns toward the target through the middle, then the dragline brakes the pitch and all eight legs come forward to meet the landing [H].

## `src/return-line.ts`

- A player owns one strand. Wall time keeps the countdown independent of the slow motion of a pounce and prevents background tabs from banking extra time. Hopping off and catching the strand again never winds the clock back.
- `GRACE` = 3 s: a strand still holds the spider that is on it after its time is up. Others drop a rider without a line after 5 s, see `src/net/lines.ts`.
- `near` = 0.05 m: from here on a strand lights up for a spider in the air.
- `SAY` holds the hints about silk as [with keys, with thumbs]. The game check (`tools/check.ts`) measures them against everything else on the screen.
- `SAY.ride` uses no-break spaces, so no line starts with a dot.
- `feel` is what the front legs reach for in the air.
- `expire`: during the last shiver existing riders can finish, but no one can board (`player.lineClosing`).
- `sync` is called before motion. It checks the knots and sweeps a body against our kitchen once per nearby strand, never on every network heartbeat.
- `press`: from the ground onto the strand, or the next pounce spins a new one. In the air the spider feels for the strand as long as it is held.
- The key hint on the button is hidden while riding, because the key does nothing up there.
- The hints how to ride and how to grab are shown the first two times only.

## `src/silk-gait.ts`

- A claw that holds stays on its spot of the silk, whatever the body and the strand do, until its turn comes. Then it lets go, swings out and past the others, and takes hold further on. Beyond a knot it stands on the ground instead, so the first feet stand before the last ones let go of the silk.
- Only the place of the body on the strand goes in, so the spiders of others climb the same way without extra data.
- In a real spider the legs of a pair take turns, and along one side they follow each other in a wave, with more than half of them holding on at any moment (Weihmann 2013, PLoS ONE 8:e65788). On its thread the front two pairs do the hauling and the last one trails (Hill 2006).
- Lengths of the animal are in mm, places on the strand in m.
- `REST`, `MOVE` and `TRAIL`: how far ahead of the middle each pair holds when hanging still, climbing and sliding down. `WIDE` is how far to the side.
- `TURNS`: by what part of a round each pair is ahead of the one in front of it.
- `SWING` = 0.052 s and `LAZY` = 0.13 s: how long a leg is off the silk when climbing, and when it only shifts its weight.
- `step`: `matrix` is the body in the world, `inverse` the way back, `touch` finds the ground nearest to a place.
- A jump of more than 0.03 m along the strand between two calls means the spider was somewhere else for a while, so all claws take hold anew.
- `f.drift` is how each resting place moves in the world: a body that turns or rears up takes its feet along, and a step lands where the foot will be needed.
- `aim`: the next hold is on the silk, or on the ground beyond the knot if a leg gets there. It is never further than the leg gets, also while the body is still turning round.
- `f.over`: the body may already be too far on for a claw in this very frame.
- `late`: after a turn or a stop the claws are no longer where their turn would have them. Then the one that trails most goes first, before all have to at once.
- Sliding down (`zip`), the last two pairs let the silk run through.
- Straight behind the knot every claw keeps to its side of the ground until the silk is under it. The last pair is stretched first, so its limit is tighter.
- Hanging still, whichever claw sits worst is set right, and now and then one just feels for a better hold.
- A swinging leg goes out to its own side, clear of the silk and of the legs that hold it.
- `grab`: out of the air the front legs find the silk first and the last pair closes up.
- `taken` returns how many claws took hold since it was last asked.

## `src/silk-ride.ts`

- The player drives the ride: up, down, or let go of the keys and the spider stays where it is. The body hangs below its claws and swings there, and the strand gives under it. Whatever speed it arrives with has to go somewhere: along the silk, into the swing and into the silk itself.
- `GRAB` = 0.024 m: how far a spider in the air can reach for a strand with its front legs.
- `HAUL` = 0.19 m/s up, `ZIP` = 0.42 m/s steeply down. `PACE` = 0.0244 m is what it climbs until every leg has had its turn.
- `hold` is how much of the spider's weight is on the silk.
- `place`: `out` is where the body is, `base` how it is turned, without what is left of the way it came from (`lag` and `turn`).
- `mount` takes hold from the ground or, `flying`, in the middle of a fall. It returns null if the strand is out of reach.
- `mount` reads the bend of the strand even without a rider: the last rider can be gone while the strand is still vibrating.
- `mount` checks the path to the displaced grip, but keeps the resting knot intact for the swing frame computed from the route below.
- A spider that catches the strand in flight keeps the side it came from and swings down from there.
- `wish`: up is up. Along a level strand it is the way the view looks. While the spider is still stepping onto the silk, forward is on along it, and from the upper knot so is down. What a held key means does not change under the player's hand (`r.key`).
- `climb` returns 0 while the spider stays on the silk, otherwise which end it has stepped off, 1 or 2. Half way over a knot it does not stop, it goes on to where it can stay.
- `climb` brakes before the next spider on this strand. Backing away and jumping stay responsive even when two catches nearly coincide.
- Positions on the wire are rounded to a millimetre. For a tie the two clients get opposite sides from the stable ordering of player IDs (`other.side`).
- The spider backs up a little way (9 mm) as it is. For more it turns round.
- Before a leap it creeps round the strand until its back is to the open side, and looks where it will go.
- Near a knot the body is held upright, or whichever way the wall wants it. The strand gives most in the middle.
- `settle`: the strand was laid where a spider fits, but swinging and bouncing on it the body may still touch something.
- `shove`: the legs straighten against the silk, which gives the other way. It returns true once they let go.
- `leave`: off the spider goes, by itself or not, and the strand springs back.

## `src/silk.ts`

- The dragline is a hair-thin safety thread that a jumping spider glues down before every leap. It runs straight and taut from there to the tip of the abdomen while the spider is in the air, and goes slack once it has landed (Hill 2006). It does not pull the spider anywhere. Each thread is an instanced ribbon.
- The thread writes a depth of its own (`marked` leaves depth writing on), or the lens would blur it together with whatever is far behind it.
- `follow` draws the thread the spider is on right now. Slot 0 runs from the spider to where it is glued down, or to the edge of the table if it bends there, and then slot 1 is the rest. A thread the spider hangs on is drawn thicker and stronger.
- `leave`: what was taut a moment ago eases down to `b` and lies there until it is lost from sight.
- `THIN` is in m.

## `src/size.ts`

- Asking the browser for the window size right after something has moved makes it lay out the page on the spot. With a name over every spider that was once for each of them in every frame. So the size is asked for once per frame, before anything moves.

## `src/sky.ts`

- The sky is packed as one wide panorama and drawn as a cube. Only the cube stays on the graphics card. Left to itself, three.js keeps the panorama there too, and a depth buffer for every side of the cube that nothing ever reads: together 139 MB.
- The shader warm-up and the texture uploader need this same cube.
- The same panorama, 4096 wide, is used everywhere. On phones four faces of 90 degrees span its full width, so a face is a quarter of the width.
- Bitmaps cannot be flipped on upload, a canvas can. So the bitmap is drawn to a canvas first.

## `src/spider.ts`

- The whole animal is made here: no model file, no animation clips. Units are millimetres, +Z is forward, +Y is up. The root is scaled by 0.001.
- `RIDE` = 5.2 mm is the height of the body centre above the surface.
- `PUSH`, `REACH` and `TOUCH` are positions of the feet in the air for each pair of legs, front to back, in mm.
- Body volumes are deformed spheres, so skin, fur roots and colour agree. Jumping spiders have a tall, square face and a rounded back.
- `headDistance` is how far a point is from the skin of the head, in mm, negative inside. It is good near the skin, which is where it matters. It is `headShape` turned around: `f` is 1 on the skin, less inside, more outside, and how fast it grows there tells the distance.
- `lined`: every shape is a net of lines of `n` corners, one line after the other. From afar every second line will do, see `src/net/fused.ts`.
- `EYES` holds [x, y, z, radius, and three numbers for the way it faces]. `RIMMED` = 1.05: the socket stands out this far past the lens.
- `bodyFur` has three coats: short cover, longer hairs between, and a few fine guard hairs. The lie of the coat wanders over half a millimetre and again over a millimetre and a half.
- `jawPoint`: a jaw is fullest a third of the way down, tapers to the tip and is flat where the two touch. The fang is a hook, hinged at the outer corner of the tip and folded in towards the middle.
- A limb segment runs along +Y from its joint. `capHair` is the hair over the end of a segment, where two of them meet.
- `limbFur`: `leg` is the pair and the piece, for a leg that can be bionic.
- `piece` marks the part in `userData`, for whoever dyes it differently.
- The legs hang from the lower edge of the head, below the eyes, and every knee is carried out to the side. `out` in `LEGS` is how far a knee leans outward from straight up, in radians. `bone` is femur, tibia and foot.
- The abdomen turns about the waist, so `tail` sits at z = -1 and its meshes are moved back by 1.
- Each eye is a lens in a socket, not a ball. The lens is flatter than a sphere and turns with the head, so a highlight slides across it as the head turns, and the retina behind it slides the other way.
- The jaws are two metallic green barrels side by side under the eyes, dark where they meet the face and at the tip. Pale hair hangs over them from the face.
- Segment meshes share one geometry per pair of legs.
- `ROOM` = 0.55 mm is how close the skin of a leg may come to an eye, because a coat needs room too.
- `solve`: the legs belong to the head. A foot close to the body is set down with the shin leaning outward, so the leg never folds into the head.
- `solve`: on a strand both feet can reach the centreline. The last joint is hooked in from its own side, so the two shins never have to cross. For a far hold the leg straightens.
- `solve`: the knee can swing around the line from hip to ankle. If the leg would crowd an eye, it swings away. Each knee also keeps clear of the leg in front of it.
- `solve`: the last rounds are for the eyes alone. Brushing a neighbour is allowed on a sharp edge, an eye never is.
- `passes`: is this leg, bent the way it is now, free of whatever is around? `open` tests a straight line in world space.
- `update`: `surface(point, out)` returns the closest walkable point in world space, or false when a foot cannot stand near a point.
- `sparing`: feeling for the ground and for what is in the way is half the work of a spider. In a full kitchen the others feel what is in the way with four legs at a time, once they stand still with one, and then they do not look for the ground again under a foot that has it.
- `state.risen`: turning from the results to the notebook, the spider gets up again rather than being whole from one frame to the next.
- `update` computes the matrix of the root only. Whoever calls it moves the parts afterwards.
- On a strand the claws belong to `src/silk-gait.ts`. `riding` is `{line, at, hang, zip, charge, shoved}`, see `src/silk-ride.ts`.
- The local velocity `v` is in mm/s. The body lags behind its own acceleration.
- Below the strand the body lies in its legs like in a hammock. The abdomen is the heavy end: it hangs, swings after every pull and every stop, and comes to rest late.
- On its back the spider has no ground for its feet. They stay with the body, wherever it is carried.
- Walking: four feet at a time. Once all are down, the set that has fallen further behind steps next, together.
- A foot that already stands at the place `surface` returns has no reason to move, so once the body rests every foot takes at most one last step and then stays put.
- A foot wants to land ahead of its resting place by half of what the body covers while it stands.
- `backStep`: on another spider's back the feet are pulled in to grip the narrow, rounded back. A planted foot travels with its support, even halfway through a stride.
- While a foot is up its goal follows the moving body. A jump to another surface waits for the next step.
- Leaping off a strand, the front legs let go first and the back ones push.
- In flight legs I and II reach forward, III and IV trail straight back from the push. Before contact they all swing forward into a "catching basket" (Hill 2006, figs. 7 and 10).
- Up the thread, hand over hand: legs I and II haul in turn, III and IV are held out behind (Hill 2006, fig. 19).
- When the body flips over an edge the old foothold can end up anywhere, so a leg reaches only 7.5 mm from its rest.
- Threat display: the front pair high and wide, the others stay where they stand. `ready` raises the front legs to measure the gap.
- Over a sharp edge the nearest foothold can lie under the face. No foot is ever put there, except on silk, which lies in the middle.
- `l.stuck`, `l.tuck`: a leg that would go through a plate, or has nothing under it, is drawn in and set down again where there is room.
- `state.clean`: wiping its face, the feelers stroke down over the big eyes, one after the other.
- `fight` eases everything itself, so whoever plays or sends it may switch it on and off at once.
- `fight`: one blow plays once, however long `hurt` is held. It counts again after it was let go, or when it rises anew.
- `fight`: raised legs come down past the eyes first, then they curl.
- `throes` are two last twitches, the second one weaker. Then the spider lies still.
- `collapse`: the blow presses the spider flat from whatever pose it was in. Then the pressure is gone and the legs draw in. `since` is how long ago it was struck: back from the notebook, it lies down again as it was.
- `drain(l, k, ...)` is a living leg with the pressure let out of it by `k`: the same fold as in death, and it fills again.
- `freeze` keeps the pose where it was in the world, because the body may be set down on the nearest surface in the same moment.
- `ground` is the height of the ground under a place beside the body: legs also come to lie over a crack or the rim of a board.
- `roll`: a leg turns about its own length no more than it has to. The way it faced a moment ago is carried along.
- `whole`: a new round starts with an unharmed spider, at once.
- `solid` is the animal as a few rounded rods, coat included, for whoever needs to know which part is where, such as `src/steady.ts`.
- `gear` says how far shell and legs are out and how bright they shine. The metal writes it, the coat reads it.

## `src/stage.ts`

- The spider is made of code, so it is there long before the kitchen has come down the wire. Until then it stands alone in the dark on a bit of wood. Day breaks as the room arrives, and then the room fades in around it. Nothing of the stage is seen again after that.
- `GLOW` = 3 is a layer only reflections see. The window and the lamp on it are there for the eyes above all.
- `levelGround` is a level floor to stand on until there is a table.
- `createDawn`: `load` is what has arrived, 0 to 1. `open` starts the kitchen fading in. The reflections go out for a moment in between, because they are swapped for those of the kitchen.
- `close`: the 280 ms loading fade runs in real time, even when a slow frame hits the cap on `dt` in the simulation.

## `src/steady.ts`

- Hairs, silk and far edges are finer than a pixel, so any single frame can only guess at them and guesses differently each time. The lens is nudged by a fraction of a pixel every frame, and each new frame is blended into the ones before it, each point carried from where it was.
- `squeeze`: colours are squeezed below one before they are averaged, so one glint cannot outweigh its neighbours.
- `SOFT`: up to the first blur the picture is all sharp, from the second on it is all blurred.
- `earlier` is a sharp look-up between pixels: Catmull-Rom in five taps.
- Silk stays sharp, see `src/thread.ts`. A point it covers in part is sharp in part, against the blur of what is behind it.
- A point partly covered by silk also holds some of the sharp picture behind it, and that would stand beside the strand as loose dots. So where the background is blurred, the sharp part takes its colour from the silk alone.
- How blurred it is behind the silk is the average of the points around that are not silk. A single one may be a hair of the leg that holds on.
- On the animal, the part a point belongs to is found through the rods in `solid`, and that part's own movement is undone.
- What was not in the picture before has no past. Far outside there is not even a colour to be had, and a weight of zero does not help: NaN times zero is still NaN. So the look-up itself is moved back inside.
- What was there before may only differ from what is there now as far as the neighbours differ.
- A leg that moves across the picture leaves bits of table in the past, and those would stand around it as loose dots. There the past counts for less, and the neighbours stand in for the missing frames.
- Beside a strand that sweeps by, the past still shows the strand where it was: a dotted second line. So the past only counts there while next to nothing moves, and where it agrees with what is there now: the same light and, against a blurred background, as much silk.
- `broken`: one NaN pixel would stay black for good and grow every frame, like an ink stain, until all is black. So none ever gets into the past. The test looks at the bits, since a compiler may assume that x always equals x.

## `src/stride.ts`

- The gait of everybody who walks below the table (`roam` in `Pose`): the player, Pip and visitors. Lengths are millimetres of the body, times are seconds. The table keeps the gait in `src/spider.ts`.
- Why it exists: at full speed the table's gait swings a foot in 0.036 s, about twelve steps a second for each leg. The way down draws several million triangles a frame. At 30 frames a second such a swing shows 0.6 mm of its lift, and below 28 it begins and ends within one frame, so the legs stand still and the spider glides.
- One clock drives both sets of four feet, half a turn apart. Where a foot stands follows from that clock, so the legs move alike at every frame rate.
- `QUICKEST` = 0.11 s is the shortest turn of the clock. `MOST` = 0.27 is the largest part of a turn that one frame may cover, so every swing is drawn at least once with the foot in the air.
- `LONGEST` = 7.4 mm is as far as a foot travels while it stands. Neighbouring feet are 7 mm apart. `SHIFT` and `WIDE` move the resting places at a run, leg II forward most of all, so that this length fits without legs crossing. Sideways and backwards it is `ASIDE`.
- `FLOAT` lengthens the swing at a run, which shortens the time a foot stands. What the legs still cannot cover, the standing feet give way: 14 % of the speed at 0.2 m/s and 60 frames a second, nothing up to about 0.1 m/s.
- `grown`: the first steps after a start are shorter. `off` is how far a foot stood from where the clock wants it, and fades.
- `glide`: a raised foot sets off a little late, which keeps it clear of the neighbour in front.
- `stretch` straightens a leg that reaches far, so that the hind feet touch the ground at the end of a step.
- Below 8 mm/s the clock stops. Swings under way finish, and feet out of place take one last step, as on the table.
- `beat` and `lean` lift and rock the body with each step. `taken` counts the feet set down since it was last asked.

## `src/sun.ts`

- One shadow map covers the whole table, and a close one follows the animal so that every hair shows.
- `reach`: in a portrait the close map covers only the animal. In play it covers its surroundings.
- `rise`: `towards` points at the sun, `look` has the size of both maps.
- `turn` aims the close map along the sun of the street while the player is outside, so that the fine shadow of the legs falls the same way as the coarse one. `null` aims it back at the kitchen window.
- The depth of the first map goes from over the ceiling to the far corner of the floor. Whatever lies before or behind that counts as sunlit for three.js.
- `follow`: the close map moves by whole texels, so the edges of shadows stand still while it does.

## `src/swatter.ts`

- To the spider the flyswatter is roughly the size of a tennis court. It follows its own shadow and stops, and then you should be somewhere else.
- The net is flat and stiff. It comes to rest on the highest thing under it, so whoever is lower than that, beside a board or under the rim of a plate, is safe.
- `HIT` is half of what it hits, in m. `outline` is the signed distance to that outline in m. The painted mark and the blow both use it.
- `TALL` = 0.0045 m: from the middle of the spider up to its back. `HIGH` = 0.06 m: how far above the blow it can still be caught in mid air. `LUMP` = 0.0052 m: how much a crushed spider holds the net up.
- `blow(p, at, yaw, top)`: does a net coming down at `at` and stopped at the height `top` hit something at `p` (`hit`), or is it held up above it (`saved`)?
- `mark` is a warning under the head, since the low sun throws the real shadow aside. Only what lies flat takes the mark, and only what the net will touch glows red. Lower down there is just its shade, which sharpens as the net comes down.
- `lands` lays the mark over whatever is down there and finds the highest point under the net on the way.
- `from` = 0.41 m: the rays start over the tallest candle and under the strings of lights, or the net would stop on those, half a metre up.
- `blind`: whoever strikes blind does not follow anybody, the net comes down right there. One blow after another goes over from where the net is.
- `sight` is what they see of the spider: `{covered, roof, at}`, where `at` is where they saw it last. Under a roof it is safe, and one that is out of sight is not followed.

## `src/sway.ts`

- Whoever draws a strand, hangs from it or holds it with a claw asks here where it is, so the silk, the body and the feet always agree.
- A rider bends the strand into a soft corner under its weight. Once it lets go, that corner breaks up into the standing waves of a plucked string, which soon die down.
- `DRAWN` = 80 is the most points a strand is ever drawn with. `SOFT` = 0.009 m either side of the load bends round. `CLOSE` = 24 points are spent near the loads, and `REST` = 56 are spread over the whole strand.
- The slopes (`lean`) give a smooth curve through the knots, however unevenly they are spaced.
- `tone` is the slowest wave, in rad/s.
- `corner` is how far the strand is bent at `a`, as a part of what it gives under the load itself.
- `give`: each rider reports the whole deflection at its grip. The nearest bends are blended, and remote samples are softened over half a claw span as spiders pass. The grip of the local body is exact.
- `pin` cancels the waves at each grip, so a departing rider cannot dislodge another.
- `bear`: the load without a key belongs to the local player. A remote seat keeps its own key across frames.
- `free`: `kick` is how fast the rider shoved the strand away, in m/s. Only the bend lost with this grip goes into the departing wave.
- `pluck`: something tugs at the strand, such as a claw that takes hold or somebody landing on it.
- `step`: each wave is solved exactly, so the strand behaves the same at 30 frames a second and at 144.
- `drawn`: points crowd together where a claw may hold the strand, so the corner is round there too.
- `near` returns the place on the resting strand nearest to the way from `a` to `b`: how far off it is (`d`), how far along the strand (`a`), and how far along that way (`k`).
- `reach` differs from `near`: motion projects along the resting strand, but a catch follows the actual bow in the visible strand, even under a second spider's weight.

## `src/thread.ts`

- Silk right in front of the lens would swell into a rope, and the lens would blur it into a band twice as wide again. So it stops growing at `most`, its widest in frame heights, and it stays in focus.
- `marked`: silk lifts the alpha of the frame above one, and nothing else does. `src/steady.ts` finds it by that and keeps it sharp, and `src/lens.ts` leaves it out of the blurred picture behind it.
- `added` is for light that is added on top. It leaves the alpha as it is, so it is not taken for silk.

## `src/view.ts`

- The hand turns the camera one to one. Everything the camera does by itself is a slow spring with a speed limit, because a picture that swings on its own makes people sick.
- The camera stays on the animal's side of things. It looks a moment ahead and starts over an edge before the animal does. When something solid still comes between them it slides in, along the line it is looking down.
- Only what is thin, like the side of a cup, is ever made see-through. A loaf or a board has nothing inside, so the lens never goes in there.
- `TURN` = 1.1 and `TILT` = 0.9 rad/s are the fastest the view ever turns by itself. `HURRY` = 1.35 is how many times faster if it has lost sight of the animal.
- `TIGHT` = 0.03 m: never closer than this. `HEAD` = 0.012 m: air behind the lens. `AHEAD` = 0.32 s: how far ahead it looks. `THIN` = 0.0065 m: half of what it sees past.
- `KEEP` = 0.19 rad: how far off its place in the picture the animal may slide. `GLIDE` = 0.26 m/s: the fastest the lens slides. `BEND` = 0.5 rad/s: the fastest it bends toward the animal.
- `WALL` = 0.008 m: the thickest thing it sees through. `NEAREST` = 0.016 m: the closest it is ever pushed. `RUSH` = 0.22 m/s: how fast it is pushed at most. `SKIN` = 0.0035 m: the air it keeps before a solid thing. `CLEAR` = 0.0038 m: the air it keeps all around itself.
- `FRAME` = 0.3 rad: how far from the middle of the picture the animal should ever get. `EASE` = 0.4 rad/s: how fast it is brought back. `SLIDE` = 0.3 m/s: how fast the lens slides around what it bumps into.
- `dip`: how far down the view points. From outside that is the pitch itself. Through the spider's eyes (`first` = 1) it looks more level.
- `PLACES` are other places to look from, as turns away from the wanted one, nearest first.
- `spring` is a critically damped spring that cannot go faster than `most`.
- `past`: if there is free space on both sides, or above and below, the thing in the way is only a stick.
- `thick` finds where something too thick to see through begins. Thin walls are passed over.
- `inside`: in the middle of something, a look around meets the back of its skin. Then the nearest way out is taken.
- `free`: `closestPointToPoint` may also hand back something further off than the limit it was given, so the distance is compared again.
- The side the animal is on changes at once at an edge. The view takes its time over it.
- `lift`: the closer the lens, the lower it aims above the animal, so the animal stays in the picture.
- `centre`: a tower is framed through the same spring and wall checks. The player stays the anchor of the sight line, and the usual upward look is subtracted.
- On a wall or an underside the open side is where the surface faces. Going down the far side of something, the view looks over the top in good time.
- Peeking round something solid: the lens slides toward the side the animal is on, and in, while it goes on looking nearly the same way. It never slides further than the picture reaches.
- Pulling in (`pull`) and moving in (`arm`) share one speed limit.
- `s.stuck`: where the way out changes sides the lens slides around the corner instead of hopping across, for 0.3 s at most.
- `s.hidden`: losing sight for 0.05 s or less does not open a see-through hole.

## `src/walkover.ts`

- The kitchen remains the reference surface. A step over another spider adds a rounded rise along its normal, so the regular walker still guards each tiny step against walls and edges. Positions in the game and on the wire include the rise.
- `SHOULDER` = 0.002 m is the fur over the abdomen plus a rider's clearance. The rise eases in from the knees.
- `frame`: a remote pose is sampled once per frame. Its displacement is divided among the walker's substeps. Never integrate a stale network velocity.
- `s.stackClaim`: the rider settles at once, but advertises the lower seat only when the rider below has vacated it. Otherwise old snapshots can swap the two.
- `carry`: a tall climb takes longer than a stride across the footprint. The feet are guided to the crown and the player gets a moment (up to 0.75 s) to stop there.
- `carry`: the rider travels with the back while the feet grip it. The player's own velocity still drives the gait, the steering and the step off the far side.
- `pass` returns true when the pair can pass instead of pushing shoulder to shoulder. It does not brake for a newer, still invisible pose several steps ahead.
- `pass`: a paused playback sample has zero velocity, even in the middle of a stride. Never displace a resting spider or one already moving out from underneath.
- `pass`: when both walk into the contact only the lower seat steps up.
- `raise`: the body pitches into the ascent, is level at the crown and reaches down on the way out.

## `src/warmup.ts`

- `batches` keeps the loading animation responsive while nearby draws share one scene traversal. No temporary render state may survive a yield: the visible scene uses this same renderer.
- `most` says how many ms of a frame it may take: more when somebody already waits for it.
- `batches` probes each frame with one draw. It groups more only when the previous submission was cheap, and returns to single draws near the budget.
- `slices` is for long work in small steps while somebody plays: await it often. It gives way once its slice of the frame is used up.
- `compileView`: `compile(object, camera, targetScene)` of three.js collects lights from `targetScene`. It gets a flat view of just the drawables, including hidden ones, without reparenting.
- `drawables` keeps every mesh, because shared materials can still need distinct programs for different mesh types.
- `drawBatch`: each mesh needs its first real draw both with and without MSAA. The shadow camera is the same for both, so the close shadow is updated once per casting group.
- `drawBatch`: a single triangle binds the complete buffers, attributes and shader, without transforming an entire kitchen mesh for a target four pixels across. Meshes with groups or custom render or shadow callbacks are left alone.
- `caster`: the shadow pass draws with materials of its own, which three.js picks at the first draw and builds on the spot. This makes the same choice ahead of time: the drawable once more, with the material that will cast its shadow.

## `src/world.ts`

- `breathe`: long jobs are cut into pieces, so the spider keeps moving while they are done.
- `loadWorld` returns the kitchen in parts, each as a promise. `shape` is everything but the pictures, so it can be made ready while those are still on their way. It is not in the scene yet: the caller decides when. `looks` is the pictures and the light. `sky` comes by itself, a little earlier.
- `laid` gives the corners of what else lies in the kitchen and can be walked on.
- The texture decoder is initialised at the start, not when it is needed. If that fails the error is swallowed there, because reading the textures reports it.
- `downloads(6)`: geometry and the three lighting files get the first six slots. The texture batches go into the same queue, in the file order that `dress` expects.
- `HOVER`: three props were packed a little above what carries them, by this many metres (1.15 mm for two cups, 1.65 mm for the carrot cake). At this scale it shows.
- All geometry goes into one collision mesh for everything the spider can touch.
- After `build`, nothing may hold on to `gltf`: it carries the whole file with it. Static descendants of `gltf.scene` freeze `matrixAutoUpdate = false` and `matrixWorldAutoUpdate = false` after `HOVER` and `updateMatrixWorld(true)`, while `gltf.scene` stays dynamic for `cook.group`.
- `withMeshopt` reference-counts `MeshoptDecoder.useWorkers(2)` around GLB parses in `world.ts`, `cook/index.ts`, and `adventure/`, calling `useWorkers(0)` as soon as all active parses finish so idle WASM workers are not kept for the whole session.
- `steps` in `dress` is what there is of each picture: the small one, and the larger sizes that have arrived since.
- `all` disposes the worker pool of the decoder after each run. The decoder starts new workers when it is needed again.
- `send` sends every picture to the graphics card, the first time and after a reset.
- `sharpen` fetches the larger sizes while the game already runs. If they do not come, the pictures stay as they are.
