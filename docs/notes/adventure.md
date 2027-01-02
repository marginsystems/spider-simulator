# Notes: the way down and the street

What the comments in `adventure/` knew about the towel, the passage under the cupboard, the street and everybody on it, with lengths in metres and times in seconds unless a line says otherwise.

## `adventure/aside.ts`

- `aside` does long sums beside the game, in a worker that exists only while there is work. Where no worker can be had, the same job runs in place, all in one go.

## `adventure/cloth.test.ts`

- The stub `document` exists only while `src/flies.ts` is imported and is deleted right after, because the climb builds its pictures only where there is a `document`.
- `frame` is one frame in the order the game takes it: player, view, then `trail.update`. It returns where the spider stepped to (`table`, `floor` or `wait`).
- The first 0.1 s of each run is not judged: the spider first turns the way it is sent.
- Flies may land on the wood right beside the hem. That is a place like any other, and `lift` must leave them there.
- An older host seats flies on bare wood. The test protects that `lift` brings them up by exactly `rise`, and moves nobody who stands beside the cloth or on something else.

## `adventure/contact.ts`

- `contactPatches` is ambient occlusion at street level. The moving sun shadow is separate.
- A toe leaves a tight dark mark that widens and fades as the foot lifts.
- The patches use the final bone matrices, so waving, take-off and landing poses are included.
- Patches and `groundY` are local to the group that owns the street, not world coordinates.

## `adventure/contact.test.ts`

- This CPU test leaves out only the image bindings. The shipped skin, animation and Meshopt geometry of `roach.glb` are decoded with exactly the loader used in play.
- The connected mesh components that hold vertices 129, 3654 and 4152 are the solid head and the pair of wing cases. Only they are measured for body length, because antennae, rear appendages, palps and legs end much further out.

## `adventure/contacts.test.ts`

- The shoes stand as somebody at breakfast stands between two strikes (`home` from `src/cook/plan.ts`).
- The bobbin is tilted and deflects a glancing spider around its end, so the test takes the nearest distance over the whole approach.
- Slippers are met at the toes, where the leg above them is not in the way.

## `adventure/details.ts`

- `spillEdge` is the one wet footprint for both the floor and the water film above it, so they agree. The soft rim goes a little further into the end grain than the standing water does.
- `wetEdge`: the wall mesh also contains the foundation below the channel. In the mirror only the submerged fragments are hidden, so the masonry stays.
- `wetEdge` (shader): splits interrupt single fibres along the grain. The shortest ones are filtered out beyond the depth of field.
- The water uses Caldera Run's wet margin and moving caustic treatment, scaled down to a few millimetres.
- Water shader spaces: reflection rays stay in kitchen space. All waves, the spill and the porous surfaces are in route metres.
- Water vertex shader: the beam sits 2 mm lower than the main floor, so its contact points are projected into the same reflected camera as the street.
- `wake` (shader) returns two signed slopes and the height of the passing crest. The crest focuses light on the bed even where the reflected rafters are dark.
- The water shader projects displacement in world space, so turning the camera cannot turn the ripple. The mirror also stays registered on supersampled views.
- The light opening in the water shader is the slatted grille, not a second sun.
- `contactShadows` draws all soft occlusion in one pass: the paper-thin base of each piece of food, the two rolled edges of the spool, and the small shaded rings where rocks break the water.
- `pastry` samples the Poly Haven croissant that already lies on the table. It uses complete patches inside the biggest UV triangles, so broken edges never pick up the padding between UV islands. The same UVs drive colour, normals and ARM.
- `scatter`: a few large flakes, each shedding a fan of progressively smaller grit. Every fragment gets a real lower face at the wood, even when the deformation curled up its edge.
- `bobbin`: a bored, turned wooden core. The main thread fills it, and a much finer continuous strand winds around it with one turn coming loose.
- `gutters` cuts through the asphalt right up to the house. The UVs stay in the original 60 m plane, so road markings and puddles stay in place.
- `gutters`: the second and fourth quads of the pavement's second row are left out of the index. They are open to the drain shafts.
- The slot grille has six bars per removable 225 mm section. Its 29 mm opening is wide enough to fall through. Each panel seats on two long rails.

## `adventure/follow.ts`

- The view below the table. It circles the spider as `src/view.ts` does up there, with the same range of tilt (`LOWEST`, `HIGHEST`), the same distance and the same lens. Before, the tilt stopped at 39 degrees down and the lens stayed at a fixed distance along the ground.
- `seat`: the lens circles a point a little above the spider, so the animal sits in the lower half of the picture. Below that point the ground holds the lens up (`CLEAR` = 6 mm, the near plane is at 3.5 mm) and the view tips upward. `FRAME` keeps the spider in the picture.
- Over the crossing the lens stands 30 % further off, to show the shoes that come.
- In the maze the walls are 84 mm high and the ways between them 87 mm wide. There the same range of the hand tilts the view between 49 and 77 degrees.
- `open` sweeps from the spider to the lens through the colliders and the ground. The arm retracts at once and eases out.
- `RAISES`: where less than about half of the arm is free for 0.1 s, the view rises over what is in the way. It never turns by itself, because the yaw says where forward is. It comes back down once the way has been free for 0.6 s.
- Beside the pipes the tilt stops short of straight overhead, where `pipeView` would take the lens aside.
- `arrival`: whoever comes down the towel looking upward starts at the resting tilt of the table.
- `reset(true)` takes over from where the lens is and makes up the difference on the way.

## `adventure/follow.test.ts`

- The places lie beside walls, pipes, the crack, the grille, a tree, the nest and inside the maze. At each the view is turned once round at four tilts.

## `adventure/garden.ts`

- Placements in `beds` are in metres, in the order `[x, z, scale, yaw, ground height, vertical growth]`.
- The fern scan holds four separate plants laid out in a grid for preview. Each geometry has its own local root.
- The upright fronds in `fern_02_b` frame the view through the vent's central grille.
- `plant` never puts the opposite curb or both sides of the tunnel into one instanced batch, because they would then share one bound.
- `treeCells` keeps every triangle and all original vertex attributes. It bins the packed signed-normalized positions once, before upload. Both trees then share one index buffer and one set of attributes per material, across all draw ranges.
- `treeCells` returns an unpacked source as it is, because its units can be arbitrary.
- Tree poses are multiplied by the source node's matrix, because that matrix holds the Meshopt dequantization transform.
- `surface` builds one continuous surface. The leaf samples one photographed blade from the tree's atlas, with the midrib on the crest of the curl.
- `keepsake`: three plies twist around a continuous cord. Its ends wrap over the entrance rims, with a heart loop and an over-under crossing in the middle. Its fine raised loops catch grazing light without an extra render pass.
- The nest is two open-ended hammocks, big enough for a 21 mm jumping spider. Arching strands follow the silk wall and the uneven lip around each entrance.
- The lower margins of the hammocks are threaded together so that the sides grip the asphalt.
- Leaves use `alphaTest` and `alphaToCoverage` instead of transparency. That avoids sorting overlapping fronds, and MSAA softens the edge.
- The clusters along the damp wall are the same scanned stone as the other rocks.
- Ferns grow in small groups on top of the far kerb and in the beds beyond both trees, where the walls stood bare. None of them stands where the way leads.

## `adventure/garden.test.ts`

- The test uses the production loader and node transforms. Only image decoding is skipped.
- It repeats the renderer's sphere test for each view. No camera may set global visibility flags, since the very next render can be the opposite view.
- Two more rocks frame the visible turn into the maze. They have their own budget, their actual scan triangles (2 x 14844). The old cap of 60000 triangles still holds for the rest of the nest view.

## `adventure/heavy.ts`

- Holds the long sums behind the way down: the ground out there as one shape, and the tree crowns sorted into boxes. Nothing in it knows the scene, so a worker can do them while somebody plays.
- `lay` joins the top surface of the spoon, the scanned rocks and the pastry into one floor. It keeps the bowl hollow and bridges undercuts too narrow for the body to enter.
- The two sweeps in `region` (forward and backward) limit the slope without spreading each vertex over a large disc.
- Every part handed to `lay` is `[corners, matrix]`, both as plain numbers.
- `crown` bins the triangles of a crown by position, so every view draws only the boxes it sees. All boxes share one index and one set of corners.
- `crown`: a triangle may cross a cell edge. Each box bounds all corners of its triangles, so no view, including the mirror and shadow cameras, loses the overlapping part.

## `adventure/journey.ts`

- `NEAR` (.4) is how near to the towel somebody has to come for the way down to be fetched.
- The towel hangs there from the start. What lies at its foot (the gap below the cupboard, the street and everybody on it) is three times as much to load as the kitchen, and most visitors never go there. So nobody waits for it at the menu: it is fetched when somebody comes near, or once the main program has nothing left to do.
- `release`: back on the table, the kitchen's own view takes over from where the lens is.
- The hint about the towel is shown once, and only to somebody who has never been down there.
- `leap`: a leap from the cloth on the table is a leap like any other. `level` is true while the spider is still over the table, where the swatter can reach it.
- `exposure` is 1.48 until the way down is there, so the cupboard's shade at the foot of the cloth looks the same before and after.

## `adventure/lamps.ts`

- three.js builds every material for the number of lights in the scene. So `createLamps` hangs the lights of the way down from the first picture on. Otherwise the whole kitchen would be built a second time when the street arrives.
- `windowLight` and `gapLight` are the direct spill from the same window and crack that the Cycles bake uses. Their bounce is already in the probe grid. Local attenuation confines the highlights to the wet boards, the spoon and the splintered edge.

## `adventure/leaks.ts`

- `filmY` (-.0018) is 0.2 mm above the recessed pipe beam.
- `capillary` (.053) is the bottom of the pipe collar, at z = joint + 23 mm.
- `stainEdge` is the contour for both the shaded wood and the reflected film. The longer tongue follows the grain away from the pipe clamp.
- `waterMotion` keeps small queues of waves per body of water. The age of a wave is worked out on the CPU and passed to the shader, because subtracting two large room timestamps on the GPU is imprecise.
- Waves are emitted from the two rows of feet every 18 mm of travel. Skipped footfalls are interpolated, so low refresh rates give the same wake.
- `bead`: one timeline drives release, impact, the crown, the spray and the outgoing ring. The flight is analytic, so the splash is right even when the impact fell between two frames.
- `pipeLeaks` draws both beads, the rising jets and the spray in one instanced batch. The environment map gives the curved highlights without a transmission pass.

## `adventure/live.ts`

- A walk through the regular Play flow, for developers only. Captured frames are meant to use the real draw calls, including reflections and shadows.
- On CPU runners (anything but Windows) the WebGL draw calls are skipped, to skip the prewarming frames. Nothing in this file sets `window.paint`, so draws stay off for the whole run there and `SHOTS` needs the Windows path with a real graphics card.
- `DESKTOP=1` uses a 1728 x 862 desktop view instead of the phone mode at 960 x 540. `SHOTS=1` writes pictures to `captures/`.

## `adventure/nest.ts`

- `rounded` rounds the lip and the curled leaf separately, so that a spider gets close enough to greet Pip. The camera sweep samples the same outline.
- `resolveNest` works in route coordinates and is called for each player step and each camera sample.
- The leaf's tapered ends sit on the stones. Its curled front edge overhangs the two mouths, above a walking spider's head.
- Near the opening the player is pushed sideways, so as not to be squeezed between Pip's abdomen and the opening.

## `adventure/optics.ts`

- `smoothing`: colour and depth must agree on the sample count. On phones never supersize both HDR targets, filter the full-size composite (FXAA) there instead.
- `reflectCamera` reflects the rolled camera about the street. The water shader flips Y when it reads the picture.
- `waterView`: only the water needs a second viewpoint. It draws the same world into a texture with the dimensions of the main lens and never resizes the canvas. The target starts at 1x1, grows on `fit()` only while the spider is low enough to see water (`p.y < 0.24`), and shrinks back to 1x1 via `shrink()` when returning above `p.y > 0.32` or leaving the way down.
- The road shader samples its mirror only in the wet patches. Their boxes are 1.21 times the puddle size, to include the largest displacement of the noisy shoreline on both axes.
- `sheets` are the boxes around the water of `adventure/details.ts`. The bounding ball of the long channel reached far out onto the street.
- `walled`: water behind the far curb, or behind the house wall or the cupboard beside their openings, needs no mirror. The walls are taken a little smaller and the openings a little larger than `route.py` builds them. The lines of sight to the four corners bound all others where they cross a wall.
- `crop`: only the part of the mirror under visible water is drawn, with room for the largest shift a wave can cause (0.1 of the picture for the water indoors). The mirror is upside down. A box that reaches behind the lens is cut off at the near plane first.
- `cull`: what lies outside that part of the mirror is not drawn into it. The lens of the mirror stays as it is, because the hairs take their width from it.
- The mirror is the first picture of a frame, and nothing moves between it and the main one. So `reflect` works out all world matrices once for both. It tells whether it drew anything, and `src/lens.ts` goes by that (`settled`).

## `adventure/outside.ts`

- All meshes out there use one survey transform (`ORIGIN`). The player never inherits it.
- `buildExtension`: when one part fails, what the others had finished by then is disposed as well.
- `giveBack`: the crumbs down there are drawn with the croissant's own pictures. Those stay with the croissant and must not be disposed with the way down.
- `loadPath`: when something fails, what is only half there is taken away again. Otherwise the next try would put a second one beside it.
- `build` runs in small steps while somebody plays. `hurried` says whether they already hang there waiting for it, `closed` whether the game is gone, `calm` waits for a better moment, and `onPart` hears how much of it is there, 0 to 1.
- The downloads count for the first 0.7 of `onPart`. Building takes the rest.
- `underfoot`: whoever is at breakfast stands on this floor too, wherever the last strike left them.
- `damage`: a boot stays planted for part of the stride. So the spider is pulled clear on its silk, and not landed inside a second collider.
- three.js specializes standard materials for the size of the filtered cube. The street's environment therefore matches the kitchen's reflection atlas (`LOOK.film`). Turning toward the vent then only updates uniforms and never recompiles every visible material. `film()` uses `{depthBuffer: false}` on its temporary cube target and disposes `scene.environment` (`sky.hdr`) right after baking `streetMap` so the GPU copy is not held alongside the PMREM; `restored()` marks `needsUpdate` and re-bakes cleanly.
- `street/light.webp` is bound only inside `road.ts`'s `onBeforeCompile` uniforms, so `outside.ts` seeds `ready` with `street.road.light` for `send()`/`sendAgain()` and `street.dispose()` frees it on teardown.
- Static meshes below the table freeze `matrixAutoUpdate = false` on creation, and `standStill` freezes `matrixWorldAutoUpdate = false` on those static nodes only after `scene.position.copy(ORIGIN)` and `path.decorate()`, keeping `scene`, `street.stage`, `beam`, earrings, silk, and visitors dynamic. The posed bodies of walkers and roaches set their own world matrix.
- `surroundings`: the cabinet hides the trees from the table. Once the vent is in sight, the garden and the road are culled separately for each view.
- `glide`: the body moves in steps of 1/120 s and is drawn between the last two, so that it runs evenly at any frame rate. `pace` is how far it really got, so the legs rest while the spider pushes against a wall.
- `floorAt`: feet are requested in world coordinates, also when their rig is parented to the offset passage. It probes the same triangles as the player's spider.
- `follow` is the view, see `adventure/follow.ts`.
- The pictures are uploaded and the main lens is prepared before anybody can get there, one picture at a time and out of sight.
- The warm-up is the kitchen's own offscreen one. It includes the animated shoes, the insect rigs and both the shadow and the reflection material variants.
- Whatever the graphics card has to build waits its turn, also what the game needs this very moment. So it never gets more than a few materials at a time (3, or 10 when `hurried`).
- three.js walks through hidden objects every frame as well. `street.stage` and `garden` are hundreds of objects that nobody sees from the table, so their `updateMatrixWorld` does nothing while they are hidden.
- The gap below the cupboard opens while nobody looks that way.
- `pip.arrive`: Pip climbs up over the edge of the table, or waits further down for whoever is already on the way.

## `adventure/pack-tree.ts`

- Run it once after fetching `tree_small_02` with `fetch_scan.py --size 1k`.
- It keeps all source triangles and the original photographic maps.

## `adventure/passage.ts`

- `corners` gives the corners of a mesh as plain numbers, for `heavy.ts`.
- `walkway` makes the one floor of the spoon, the scanned rocks and the pastry in place. `walkwayAside` makes the same floor beside the game.
- The spoon is read in the route's survey frame, before the model is given a parent.
- The cutaway opens only materials that can block the camera's path (`blocks`). Cutting a floor between the lens and the spider exposed the underside of the boards.
- The cutaway ignores surfaces behind the player and the mirrored camera. The opening is for near obstructions only, never for objects up ahead.
- The scan for `sill` and `sage` contains old black paint. The shader changes the pigment and leaves the places where the wood grain shows through.

## `adventure/picture.ts`

- `picture` lets the browser unpack a picture beside the game. A picture that is only unpacked on its way to the graphics card holds everything up for as long as that takes.
- A phone gets the picture at half the size, a quarter of the memory, and never wider than `most`. `whole` keeps it at full size.
- iOS ends a page at about 1.5 to 2 GB. The way down took the page from 0.7 GB to 2.1 GB in Safari's engine at 440x796: 600 MB of unpacked pictures were never closed, and the 68 pictures inside the models came in at full size. With both put right it stays near 1.4 GB, and it is there after 18 s instead of 29 s.
- On a phone every picture is unpacked in a worker of its own that ends right after (`shrinker.ts`). Safari frees the large bitmap only when the worker ends: with `close()` alone, 21 scans left 800 MB behind for minutes, with a worker each 120 MB.
- `small` makes a model loader unpack the pictures inside a model the same way, at most 1024 wide.
- `send` puts the pictures on the graphics card and closes them on a phone. `sendAgain` unpacks them once more after a graphics reset. A picture that fails twice stays away alone, and every picture that is back gives the restore another 6 seconds (`goesOn`). The way down is thrown away at a reset when nobody is in it, and loads again on the next visit.
- `flip` turns it upside down like any three.js texture. `size` is the size it has to have.
- `old` lists the browsers three.js leaves out too, because their `ImageBitmap` ignores the options: Safari before 17 and Firefox before 98.
- `adventure/shrink.ts`: when `most` is `Infinity` (`share === 1`), `full` is returned directly without creating a second full-size `ImageBitmap` copy.
- `userData.sent`: once the picture is on the graphics card, a computer keeps only the file. It is unpacked again if the card ever loses it.

## `adventure/pip.ts`

- Pip's place is a single distance: first along the cotton, then along the boards and the pavement.
- `approach` and `progress`: visitors on the way down have route-local poses. Climbers still have kitchen poses.
- `progress` is 0 outside the path, so that a spider exploring the other side of the kitchen does not send Pip running through the cupboard just because it crossed the same floorboard.
- `point`: ground and feet use the same collider as the player, including the bowl of the spoon. The towel bends in two axes, even at the hem.
- `lateral` is a quick slalom on the open floor, drawn in close through the split.
- `place`: Pip cocks the body away before a dash, glances back over both forelegs when stopping, and turns into bends instead of sliding sideways.
- `begin`: Pip comes up over the edge, or from the floor when somebody hangs there already.
- `settle`: once greeted, Pip belongs at the retreat. Pip backs through the opening facing the visitor and stands on the same pavement as the player.
- `step`: if the group turns back, Pip comes looking for them and retraces the actual bends and hems. Pip does not respawn on the table between visits.
- A dash is a short crouch, a fast burst, then all eight feet planted.
- `make` in `createPip` gives another spider like the player's.
- `update` reads the shared positions without draining the event queue a second time and without moving anybody's collider. A companion can start the chase.

## `adventure/pipes.ts`

- `pipes`, `brackets`, `start` and `end` are in route metres and must match the lathed copper, flanges and post centres in `route.py`.
- `profile` smooths the narrow crimp seams into the socket, for the feet.
- `avoidPipes`: the orbit arm can touch any side of a pipe, including the crown.
- Raising a retracted lens can put it on the opposite side of the tube. So the line from the spider is checked again (`obstructed`), and then the view goes along the free side of the support. The player's forward or backward choice of orbit is kept.
- A change of shoulder is continuous, except when the old side has closed off behind the spider. The lens is never interpolated through the pipe.

## `adventure/raiders.ts`

- The room owns the two cockroaches. World distances are metres and time is seconds.
- Each patrol has its own strip of road. Even a missed charge leaves a passage on the left and cannot run through the other cockroach.
- The 36 x 13 mm shell is a capsule, with 6.5 mm allowed around a walking spider's centre. The mandibles reach another 2 mm past that contact (`bite`).
- `resolveRoaches` resolves the displayed shell locally on every 120 Hz movement step, even during invulnerability. Only the room host can award damage.
- Pounces are swept separately, so the shell does not push a landing out of hit range.
- Prowl: the direction is locked at the start of the warning, so a sidestep is enough.
- Windup: the cockroach squares up, then draws back on planted legs. That leaves room to strike even when it faces a spider at the edge of its strip.
- Charge: a short burst on the ground that holds its heading once committed.
- Dazed: a hit knocks it back and gives the spider a beat to spring again.
- `contact` sweeps the spider relative to the shell. It clips vertically first, so high jumps clear it, then tests the two round ends and the span between them.
- A pounce can land on any part of the shell. Only the jaws can bite.
- `interact`: pounces take priority over a bump, including on the last frame of a charge.
- Flee: it breaks away from the attacker. When pinned against the edge it turns along the strip instead of racing into the boundary.
- `sample` copies incoming poses. It never sweeps across a reconnect, a teleport or a long stall. It keeps spent leap numbers briefly (2 s), in case an active player drops a packet.
- The last descent of a leap can arrive in the first grounded snapshot, so that snapshot still counts as an attack.
- `save` holds a complete patrol, including where the next charge was aimed, in a fraction of a room event. Every peer can pick up the clock after a handoff.
- `saveBug` order, all integers: x and z (1e5), yaw (1e4), speed (1e4), index in `phases`, hp, flash (100), progress (1000), duration (1000), next, aim (1e4), recoil dx and dz (1000).

## `adventure/roach-art.ts`

- It uses the same CK rig and gait as Cockroach Simulator. Distances are metres.
- The model has a 60 s timeout, because it shares the line with everything else out there and on a slow one that takes a while.
- `borrow`: room joins that overlap share the download and the textures. Each live insect has its own skeleton, mixer and material. The source is disposed only once.
- `anisotropy` is set to 16. The renderer clamps it to what the hardware can do.
- The roaches are bent on the graphics card like the walkers (`ownSkin`). The original skeleton still drives the gait and the jaws. Bending both on the processor took 4 ms of every frame and sent 1.3 MB of corners.
- IK reads the skinned vertices in world space. The contact patches share the actor's translated parent, so their offsets must stay local.
- `reach`: the corners in the file are not where the roach is drawn. So the bounds are taken from the actual first pose, times 1.35 for the stride and the moving antennae.

## `adventure/roach-art.test.ts`

- The bounds must be there before any patrol is active, because the warm-up draws the roaches first.
- The jaw checks run with zero time and zero speed. That freezes the authored gait and the world transform and isolates the reaction.
- Turning back to the spawn heading while hidden is not a footstep: the six feet must be planted the same on respawn.

## `adventure/roach-gait.ts`

- CK's Take 001 uses two alternating tripods. One model unit is 16.5 mm (`SCALE`).
- The solid head and wing tips span 2.184 units, without legs and cerci.
- `feet` rows are: last leg joint, stance phase, nominal foot x, nominal foot z, support vertices on the actual skinned tarsus. The end bone alone sits above the curved toe.
- `react` shifts the carapace inside the stance before the feet are solved. The rig carries both feelers on the head, with its pitch axis along hip-local Z.
- The room's impact clock (`flash`) drives a quick lateral recoil and a settling shake.
- During stance, the foot counters both the advance and the pivot about the shell centre.
- In the source clip a hind knee sometimes dips below all six toes. Only that hip is rotated up, which keeps the segment length.
- `update` restores the authored pose before mixing, even when the mixer skips a stationary track. Otherwise the IK corrections add up.
- Aiming in place still needs footsteps. Sudden network corrections are limited to the normal turning rate.
- `reset`: a reused actor starts a new patrol with all six feet at rest.

## `adventure/sling.ts`

- The channel runs alongside the boards. The sling loops a bridge over the fourth low point ahead of the spool (`crossThread(3)`), and the spider walks the same silk that its claws grip.
- `bridge`: the crown is pinned exactly to the existing cross-thread. A shallow catenary on either side gives the feet the same rest curve as the drawn cord.
- The strand, its knots and the kitchen gait all use world metres, so `rig` is moved back by `ORIGIN`.
- `begin` steps around the solid bobbin, also when the spider came from behind.
- `track`: one body length on either side of a knot belongs to the floor. A short chord is sampled across it, so the body pitches gradually while the toes change over.
- `climb`: a small surge with each alternating pull. Both endpoints stay exact.
- `draw` unrolls the thread from the moving spinnerets, over the high thread, then down to the wood. The near end is set down before the spider turns back to step on.
- `visitor`: a visiting rider sends the distance from the approach, in the regular weave pose. Another spider must not get control of the local crossing.

## `adventure/sound.ts`

- `acoustics`: street sound enters through the grille. Turning away shadows the high frequencies, while the opening keeps following the listener in stereo.
- The first crossing gets a line about spiders, then a full deck without repeats. The place in the deck is stored in `localStorage` as `spider-voice`, so the first line is not replayed on every reload.
- `scuttle` is a short dry scrape and uneven footfalls from the nearby shell.
- A download that failed is not a spoken line. It keeps its place across a retry.
- The drops of condensation sound at exactly the same room times as the splashes in `leaks.ts`.

## `adventure/standstill.ts`

- three.js works out the world matrix of every object in every pass. What never moves is left out of that (`matrixWorldAutoUpdate`), and a switched off `matrixAutoUpdate` is the sign for it.
- Whatever writes its own `matrix` each frame carries the same sign. It has to write `matrixWorld` as well, or it stays where it was when the way down was built. `walkerSkin`, `ownSkin` and `poseShoes` do. All walkers and both roaches once stood on one spot for that reason, so their tests run `standStill` before they look.

## `adventure/still-shade.ts`

- Below the table the sun's large shadow map follows the player and is drawn every frame. Trees, rocks and walls are up to 4 million of its triangles and never move. Their depth is kept in a picture of the same size, and each frame only that picture and whatever moves are drawn.
- `DRIFT` = 0.2 m is how far the player gets before the map moves along. The map is 2.6 by 2 m.
- While the direction of the light changes, on the way through the vent, everything is drawn as before.
- `back` writes the kept depth into the map, colour and depth alike, so that what moves is hidden behind what stands as before.
- `AGAIN`: after 300 frames the kept picture is renewed anyway. It is also drawn again when the browser gives the graphics context back.
- `fixtures` in `adventure/outside.ts` is everything that stood there before anybody arrived. Roaches, walkers, earrings, spiders and the silk bridge move.

## `adventure/threshold.ts`

- The light on the way from the kitchen to the street and back. The same material variants stay in play as it changes.
- `p` is the spider in the coordinates of the way down. `amount` goes from 0 behind the vent to 1 in the garden. The films, the skies and their turns change over at once, at .01.
- `kitchenMap` is read again on the way out, because the room may have been filmed again since.
- `indoors`: a graphics reset wipes the film of the kitchen too, and it is taken again wherever the spider is. In the street the kitchen is hidden and its sun stands outside. So for this one film everything goes back to how it looks from the table, and out again afterwards. Without that the film showed nothing but sky and lit the street until the spider went home. There the old film came back, which was gone by then, and the kitchen had no reflections left.
- `dispose`: on a phone a reset throws the way down away while the spider may still hang on the towel, with the sun following it. The next way down takes the sun where it finds it for the kitchen's own. So it goes home first.

## `adventure/towel.ts`

- `cloth(u, s)` has one continuous material coordinate `s`, in metres, from the top fringe to the floor. The same surface guides the climbing gait through both rounded hems.
- `HALF` is half the width of the cloth. `BRINK` is how far down it the table ends.
- The red bands are worn smooth. The wider folds gather at the selvage.
- `locate` finds where on the cloth a point is: how far across and along, how high above the outer face, and which way that face looks there. What is left (`off`) lies beside the cloth, past its fringe or a selvage.
- `rise` is how high the cloth lies above the bare table. A few millimetres (4) outside its hem it comes down to the wood, so nothing hops on to it.
- `lift` is for older versions of the game, and for rounds recorded before the towel lay here. They know only the bare table, so it says how far up a foot they put here has to come to stand on the cotton. What is already on the cotton stays, and so does whatever stands on the wood right beside the hem.
- The weave of the scanned cloth is 4 MB. Until it is there each picture is a single dot of its average.
- The shader removes the blue dye of the scan and keeps luminance and single yarns. A very slight meander keeps the jacquard edge off a perfect line.
- `loose` is the red thread that has come undone and lies out on the table.
- `clothShape` is what the feet of everybody in the kitchen touch, three corners per triangle. It is a closed sheet as thick as the cotton (.0005), because the view tells a thin wall from a loaf by where it goes in and comes out again.
- The front hem slopes down to the wood, so it is walked over and not climbed.
- `ridge`: a foot steps over a thread, it does not climb a wall of half a millimetre. So the wood comes up to the thread on either side.
- `fringe` is made of loose twisted yarns, with one long unravelled end. Vertex colours and cross sections are baked into one draw call.
- `group.fetch` resolves with a function that puts the pictures on, one per frame. `softly` lets the weave show little by little.

## `adventure/trail.ts`

- On the table the cotton is ground like any other: the spider walks, hunts and leaps on it. The trail takes over where the wood ends.
- `HOLD` is how near to a selvage the body gets on the way down. `LEAVE` is where it is back on the table.
- `WAIT` (.76) is as far as it gets while there is no floor yet. The view still hangs beside it there.
- Body and feet follow the same surface as the woven stripes. The frame is averaged over a body length, so one raised thread cannot turn the camera.
- `on` tells whether the spider is on the outer face of the cloth.
- `begin` carries on at the speed, in the direction and with the view the spider has. Where the view had swung round the jug (`cam.hold`), forward is where it really looks.
- `begin(true)` starts from the floor. Up on the table the view will be behind the spider again.
- What is left between the old view and the view of the climb is made good on the way (`drift`).
- `aim` orbits outside the wood according to the actual contact point. The same angle is passed in reverse when climbing. There is no track over elapsed time.
- `aim`: the hand still looks around while the spider hangs there. Above the lower bend the lens stays in front of the hanging fabric. The view always comes round on the side it began on.
- `steer`: on the table and on the floor the view says where forward is. While the spider hangs, the lens looks back at it from outside, whatever the hand does. So a held key goes on as it was, and the next one means down or up, and left or right as they are in the picture.
- `update`: `open` says whether there is somewhere to go at the bottom.
- Past the brink nothing else holds the spider, so the trail always takes over there. Before that it goes over only where it is sent.
- On the tabletop the cloth has no end: past its selvage lies the wood.
- `far` is how far along the cloth it is. `level` means it is still over the table, where it can leap. `target` is what the lens looks at, for whoever takes over from here.

## `adventure/trail.test.ts`

- The edge is part of the kitchen model, so a layout change moves the permitted exit. The test probes the width and length of the actual landing.
- The spider stops as softly as on the table. Then it and the view hold still.

## `adventure/travel.ts`

- `roundBox` resolves against the solid footprint of each piece. At 120 Hz even a full-strength leap moves less than the width of a contact in one step. Rounded corners let a glancing spider slide around the obstacle.
- The arch narrows as the body rises. Its cheek and rear face are separate from the recessed window wall and the cabinet side returns.
- The towel's collider follows the bottom of the hanging fold. There is open floor behind it.
- A spider standing on the pipe can keep pressing into the grille. It keeps its perch when the last step already touched the face.
- The lens may pass over the far curb, which is 73 mm high.
- `letter`: progress is recorded in the save and exposed to the test harness. It does not write navigation instructions into the player's view.

## `adventure/visual.ts`

- A walk through the regular Play flow, for developers only. Captured frames always use the real draw calls, including reflections and shadows. They go to `captures/`.
- On CPU runners the WebGL draw calls are skipped unless a frame is being captured, to skip the prewarming frames.
- `DESKTOP=1` uses the desktop view, `FRAMES=name,name` captures only those frames, and `SIDES=1` adds the extra viewpoints.

## `adventure/world.ts`

- `ORIGIN` is the kitchen point that the local survey coordinates of the whole extension (the route) are relative to.

## `adventure/street/crowd.ts`

- `wardrobe` is picked by lane and arrival order, so a straight run sees different silhouettes.
- Body parts are culled separately, each with a sphere that has room for both gaits and the head turn.
- `present` recycles a walker only after the whole body has cleared the lens. The reflection has the same footprint, mirrored across the pavement, so the box reaches as far down as up.
- `present` tests the original lane bounds in stage space, including the reflected feet.
- `present` culls with the camera's actual frustum, for portrait and landscape. Euler Y cannot be used: orbiting can face back toward the curb while it is near zero. The camera projection matrix is already updated when FOV or viewport changes, so `present` does not call `camera.updateProjectionMatrix()` every frame.
- `settle` works out the matrices of a walker once it is posed. Anywhere else `updateMatrixWorld` stops at the walker, or three.js would do the same work again for every picture.
- Both contact patches stay with their copy of a walker, even on the far side of the crossing or at the wrap seam between repeated walkers.
- A step has two impacts: the heel strike, then the pressure wave when the forefoot comes down (`roll`).
- The landing forecast inverts the same distance curve (`travel`), to account for a changing pace.
- `warning` uses the most urgent predicted foot centre and time.
- The mark stays for as long as the sole can hurt, and fades when the heel lifts.

## `adventure/street/dressing.ts`

- An object is grounded by the actual surface of the tilted model, not by the upright one.
- `spare`: grit and litter are 180,000 triangles spread over the whole street, and the close shadow map around the spider covers a quarter of a metre. That map alone draws a second set that holds only the pieces within `NEARBY` = 0.6 m of the spider, gathered again every 10 cm. The map reaches less than 0.3 m from the spider along the ground. Every other view draws the whole set as before.
- `waterFX`: `drops.instanceMatrix.needsUpdate` is skipped while no splash particles are active (`drops.count === 0`).

## `adventure/street/footfalls.ts`

- `sampleWalker` samples the same fitted scan that the shoe, its contact shadow and the damage test use. One cycle has 100 pairs of measured heel and toe extents.
- The lowest tread alone misses the spider-sized gap under the arch. So the whole measured footprint is used while the ankle is flat (.11 to .36 in `groundedWalk`), blending into the loaded heel or toe as the foot rolls.
- `footfalls` limits elapsed time and travel separately. A stalled frame can straddle both heel strike and toe-off. A respawn must never sweep across a lane.
- The coarse x test allows half a stride plus a generous bound on forward motion during the frame.
- The hit radius of .023 is the rounded sole (.016) plus the spider's 7 mm collision radius.

## `adventure/street/index.ts`

- Adapted from Margin Systems' Cockroach Simulator, commit 07021e1. See `street/credits.txt` (in `adventure/static/`).
- `hemi` is the light from above. Whoever shows the street with something else hands in one that is in the scene from the start.
- The route can be a translated group. The environment settings are kept here, so that the scene that owns it can blend them as it comes near.
- The reference `sun` stays detached. The kitchen's sun casts shadows across both.
- three.js uses the hemisphere light's world position as the sky direction, so the stage offset is subtracted from it.
- `road.update` gets the size of the main canvas, because `gl_FragCoord` belongs to the main framebuffer, even if the mirror is supersampled.
- `skyCube`: `london.webp` is converted once into a `{depthBuffer: false}` `WebGLCubeRenderTarget` of face size `image.height` and the temporary 2D panorama and its `ImageBitmap` are immediately disposed/closed. `restoreSky()` rebuilds it on `webglcontextrestored` and `outside.ts` re-points `world.background` when it matched the previous cube texture.

## `adventure/street/probes.ts`

- `clearView` opens a small, feathered window between the lens and the player, like the foreground cutaway of Midnight Snack. Impacts, shadows and reflections stay whole.

## `adventure/street/remix.config.ts`

- Origin and metre scale match the source bake.
- Only the first two rows of `lanes` cross the playable route. Every row uses three staggered walker slots.
- `puddles` keep the whole approach, the central walking line and the rest strip dry.

## `adventure/street/road.ts`

- `spread` is how far, as a share of the picture, a wave can shift what a puddle reads from the mirror. It uses the largest signed slope that can occur at once per puddle, including both harmonics.
- Road shader: the atlas, paint and ripple origins all belong to the street. Fresnel uses the unshifted vector from camera to fragment in world space.
- Road shader: a pair of worn paint dashes marks the protected centre between the two streams of walkers.
- Road shader: the two footfalls in each impulse share a phase. The signed surface gradients are summed before lighting, so crests can reinforce or cancel.

## `adventure/street/shoes.ts`

- `collars` are heights that guide the trouser cuff above the collar of each imported shoe.
- `soleShadow` is a close rubber contact and a softer penumbra. The moving daylight shadow gives the direction, while this short-range occlusion stays under the sole.
- `poseShoes`: each side of a scanned pair is rigidly weighted to one foot. The original attributes are shared, and each draw range moves with the matrix of its ankle.
- `pair` makes one real scan into two feet in one skinned draw and keeps the source UVs and normals. Mirroring one axis also reverses the winding of every face, so the index is swapped back.
- `finishes`: material overrides are in the millimetre frame of the unmirrored scan. The tread and the wear in the photographed rubber are kept.

## `adventure/street/tarmac.ts`

- Adds to the road shader what the surfaces of the kitchen already have. One texel of the asphalt scan is a quarter of a millimetre, so small stones and sand are drawn on top near the lens. Each size fades before it can shimmer, and water covers both.
- A broad, faint variation breaks up the repeat of the scan, which comes back every metre.
- `blockers` are the body and feet of the spider, as on the table. They take ambient light off the road under it. Only fragments within 4 cm look at them.
- Dust gathers at the foot of the far kerb (z = -2.1155), and the corner between road and kerb is darker.

## `adventure/street/traffic.ts`

- `travel` gives metres along a repeating street of 15.42 m. The same time function drives the skin, the collisions and the future landing markers.
- The variation is a limited deviation in distance, so cadence, foot contacts and forecasts stay in sync.

## `adventure/street/walk.ts`

- `groundedWalk` fits the captured gait to each rig's own neutral ankle. It does not assume that the two bind poses have the same angle between foot and shin.
- One step is heel strike, planted midstance, toe roll and relaxed swing. The midsole is locked to the road while weight is on that leg.

## `adventure/street/walker-skin.ts`

- Each garment uses only a subset of the 65 joints, even the hands only 39. Those mesh-local matrices go straight to both shader passes.
- The same animated walker can appear twice across the street's wrap seam.
- The palette has room for 16 joints or for 39, so that all garments share two shader programs. Each number of its own would be one more program for the graphics card to build.
- Hair and eyes follow a single bone and need no palette.
- `walkerSkin` clones the material. `ownSkin` is for a body that has its own one already, like the shell of a roach with its colours and its light, and can be disposed.
- Nothing is drawn on the bones of such a body, so they are hidden. Their matrices are still worked out, but three.js no longer visits them in every pass to see what to draw. They were 520 of the 1,315 objects at the curb.

## `adventure/art.py`

- Its `# /// script` header is inline script metadata, not a remark: `uv run` reads it and installs `Pillow>=10`.
- Arguments are `asset:resolution`, for example `rough_wood:2` for the 2k maps.

## `adventure/check_glb.py`

- Its `# /// script` header is inline script metadata for `uv run`: Python 3.10 or newer, `Pillow>=10`.

## `adventure/fetch_scan.py`

- Its `# /// script` header is inline script metadata for `uv run`: Python 3.10 or newer, `Pillow>=10`.
- `local_name` accepts only relative, literal asset paths. The glTF URI layout stays as it is.

## `adventure/route.py`

- `pal` rows are: physical material, approximate average albedo for diffuse transport, metres per UV repeat.
- `mesh`: every object has texture coordinates in metres and its own lightmap unwrap.
- `lathe`: the grain runs on around the turned chair legs, with one wrap seam. On pipes the texel density matches through every radial seam, and the jacket and couplers line up with the distance along the run.
- There is no invisible wall at the opening of the chipped arch.
- The boards cover the whole original kitchen, from the window wall to the rear wall. The joints in each staggered course show a dark subfloor.
- A continuous return at the recessed cupboard connects to the skirting.
- The breakfast chair (`chair_x`) is tucked left of the cloth. The entire .204 m wide hanging towel and the follow camera's orbit must stay clear of the seat, even at the selvage.
- The spoon is stamped: rolled, dished cross sections, an underside and a burnished rim.
- The stones at the base of the house leave a clear garden route all the way back through the grille.
- The garden path is one slab. The scan on it has joints of its own. It used to be five slabs, and every joint was a black bar across the picture: a slot 0.4 mm wide with a notch of 0.48 mm on both sides. The notch comes from `mesh`, which calls `bmesh.ops.bevel` with `segments=3` and leaves `profile` out. Left out, it is 0 there and not the round 0.5 of Blender's menu, and 0 cuts an edge inwards. In `route.glb` the four joints were closed by hand, without a new bake, so its light atlas still has five tops. `path.test.ts` walks over the whole path in steps of 0.05 mm.
- The dividers in the far gutter come from `maze.json`. The physics reads the same layout.
- The canopy boxes are stable occluders for the bake. The detailed scanned leaves are instanced at runtime.
- `proxy` boxes stand for surfaces of the original kitchen GLB, which supplies them at runtime. The floor bake gets their occlusion and bounced light without drawing a second copy.
- Lathed objects keep one continuous lightmap island around each turned profile.
- Only the UV receivers are duplicated for the bake. The kitchen proxies stay visible in Cycles as shadow casters for both passes, but outside the atlas and the export.
- Every probe is baked as six hemispheres. Probes buried inside something see nothing and are filled from their neighbours.
- `trees=objs[-4:]`: the occlusion proxies for the trees are the last four objects that take part in the bake. They are left out of the exported scene.
