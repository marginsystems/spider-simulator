# Notes: the cook

How the person who holds the swatter is posed, lit and drawn, beyond what `tools/cook/README.md` already says.

## `src/cook/actor.ts`

- The actor is the cook without any pictures: it reads the swatter, decides and moves the bones. `src/cook/index.ts` dresses and draws them. The tests watch the actor alone.
- `SIPS` = 7 to 13 s between two sips.
- `begun` and `jumped`: when the phases come out of order, the room moved the strike on, started it late or called it off. Then the cook does not walk, they are simply there.
- They look at the spider, then at what became of it, and now and then at the window (`glance`). One eyebrow goes up while they hesitate (`doubt`).
- Between the side of the cook and the game's own place the swatter goes in an arc (.06 m high), so that it stays clear of the head.
- While the swatter is still on its way it stays in the hand, even if the hand comes late (`held`, `late`).

## `src/cook/body.ts`

- Order of work: the recorded performance comes first. Then the back leans until the hand can reach, arm and legs are solved for where hand and feet have to be, and the head turns to whatever has their attention.
- The recordings wander. Only the sway round their middle is kept (`middle`), the feet decide where the cook stands.
- `stand` sets how a bone stands in the room. The world matrix of its parent has to be fresh.
- `grip` is measured once from the model: where the rod runs through the closed hand.
- `limb` solves two bones whose x runs along the bone and whose z is the hinge. The joint lies towards `pole`. `hinge` is the way each joint turns, read from a pose in which elbows and knees are bent.
- `nudge` moves parts of the face by millimetres: right, up and forward as seen by the cook, whichever way their bones happen to point.
- `roll` is how the hand lies on the handle, as a turn round the rod: at 0 the back of the hand is to the right, a quarter turn has it up.
- `carriedAt` and `carriedTurn`: the swatter is carried upright beside the shoulder, its back towards the cook, and sways with the chest. After `pose`, `carried` is where it would be if it were only carried.
- `bow`: about half of the lean comes from the hips, the rest is shared by the back. Whoever bends far lets their knees go a little.
- The shoulders hang from the neck bone in this skeleton, so `bow` refreshes neck and clavicle, and `face` puts the clavicles back after the neck has turned.
- `solve`: `prop` is where the swatter is and how it is turned, the hand goes to its handle. It returns by how much the arm fell short.
- `solve` leans the back a little more each time until the shoulder is near enough. The last bow is the one that is measured and kept, so the loop stops before it leans again. The shoulder itself comes forward for the last bit.
- With `s` and `k` as sine and cosine of the heading, the cook's right is (k, 0, -s) and their back is (s, 0, k).
- The cup stays upright whatever the back does.
- `strain` and `elbow`: the elbow can be anywhere on a circle. It goes where the wrist bends least in the ways wrists hate to bend, below the shoulder, outside the ribs and over the table. From one frame to the next it only slides along (`swing`). After a jump it is searched all round.
- `share`: skin at the wrist cannot take a whole turn, so the forearm takes its part (`TWIST` = .55), as in life.
- `face` turns the head only as far as a neck can go, seen from the chest (1.25 radians).
- The face has a contented look over breakfast (`smile`), a round mouth at the sight of eight legs (`startle`), and lips pressed together for the blow (`effort`).
- `leg`: if the leg is too short the cook goes on tiptoe instead of off the floor. `toe` gives the place of the ankle when the foot rolls over its ball, 13.5 cm in front of it (`BALL`).

## `src/cook/bones.ts`

- Trap: once others are in the kitchen, `src/net/fused.ts` replaces the skinning chunks of three.js for the whole page with a shorter form: one bone for each corner, and no bind matrix. A person drawn with that stands in the middle of the table with their back to the room. So every material of the cook that bends must go through `fourBones`, which brings the full form with four bones along.

## `src/cook/index.ts`

- `swatter` may also be the open kitchen's wrapper round the tool from `createSwatter`.
- `TO_SUN` is a copy of `sun` in `public/data/level.json`. The option `toSun` overrides it.
- `REACH` gives for each piece the joint its bounding sphere follows, and the radius in metres.
- All clothes share one skeleton, so that it is worked out once and not a dozen times.
- The shaders are compiled for the kind of picture the game draws into (half float) and with the kitchen's lights, before anybody is to be seen.
- A phone, and a computer that hardly keeps up, takes the cook's sun picture every other frame, but every frame during the blow (`slam`).
- `dispose` while the shaders are being built must not clean up at once, because three.js still asks for them. Then `ready` clears up right after.
- `shoes` is empty while nobody is there or the kitchen is out of sight. `view` is for the preview and the tests.

## `src/cook/looks.ts`

- One shader does skin, cloth, felt and glaze: the avatar's own photographs, a scanned weave or pores on top for what a spider sees from close by, the kitchen's own bounce light, and the sun only where the window lets it in.
- `weave` is a tile with the slope of the threads in red and green and their roughness in blue. `tile` is how often it repeats over the picture, from `tools/cook/build.py`.
- `sun` in `LOOKS`: the low sun comes through between the table and the window rail and hits a cook just at the belt. Only that share of it is let through (shirt .08, trousers .16).
- `window` in the shader is the window as the sun sees it: the opening between the curtains, its two posts and its rail. The kitchen's own sun picture ends at chest height and leaves out whatever moves, so without this a standing cook would be in full sun up to the hair.
- `shaded` is the game's plastic and wire again for the swatter that is drawn, because beside the cook it is out of the sun too.
- Skin: light goes a few millimetres round the edge in flesh and comes out red.
- Nothing under a table mirrors the window, so reflections are scaled by the bounce light. The loose hairs of cloth catch light along the edge (`fuzz`).
- A bright surface lights its own corners a little: the curve that softens the baked `_shade` is from Jimenez 2016. The inside of a shirt is dark (`inner`).
- `loadLooks` loads with low priority, behind everything the game itself still wants, and hands the pictures to the graphics card one after the other, immediately detaching CPU mipmap buffers (`dropMipmaps`) after `renderer.initTexture(t)`. Every picture uses `RepeatWrapping`, because it tiles or fills its square.
- `restoreLooks` (exposed via `cook.restore()` and called from `survive()` in `src/main.ts`) re-decodes and re-uploads cook KTX2 textures from HTTP cache after `webglcontextrestored`, detaching their CPU mipmap buffers again right after upload.

## `src/cook/plan.ts`

- Nothing here has a clock of its own for the attack. The same phase, time, place and turn always give the same answer, so a strike can begin in the middle, be moved by the room or be called off, and the cook is where that asks them to be.
- Metres along the rod: `GRIP` = .585 is the fist, `FROM` = .085 and `FULL` = .42 are where the bend begins and ends. `RISE` = .068 is how far it rises, `ROOM` = .062 what a fist needs below the handle.
- `clearance` says how much the handle has to rise so that fist and rod clear the breakfast when the net lies at `at`, `top` up.
- `hold` is how far the hand has the real swatter: 0 at the cook's side, 1 exactly on the game's. `heed` is how closely they watch the spot.
- `stance`: the right shoulder comes behind the hand, the hips stay clear of the table.
- `SOLID` is what each slipper and the leg above it take up on the floor, in the frame of the ankle: how far ahead and how far outwards the middle is, how far it turns out, half the width, half the length, how high. In metres (the turn in radians), with ends as round as `halfWidth`.
- `solid` leaves out a foot on its way through the air (`LIFTED` = .012 m): it is in nobody's way.
- `createFeet`: two feet stay where they are until the body has gone too far from them, and then take turns. With `still` both feet stay down, but a step already begun is finished.

## `src/cook/probes.ts`

- The game's own grid of bounce light ends at the edge of the table. This one goes on from there, down to the floor and up to the ceiling, in the same form. It is baked in Blender by `tools/cook/light.py`.

## `src/cook/prop.ts`

- The drawn swatter uses the game's own meshes for net and neck, in the game's own place. Only the wire is bent so that a fist fits round its end, and a handle is added.

## `src/cook/shade.ts`

- `createShade` is the shadow the cook throws on themselves: a small sun picture with nothing else in it. The kitchen's own is taken once, without anybody in it.
- `createSoles` is the soft dark under each slipper, which no lamp in the game would draw.
- `createCast` is the shadow of arm, sleeve and swatter as it travels over the table. The sun is low and behind the spider, so it runs ahead of the blow.
- `createCast` takes from the table exactly what the sun gave it there: nothing where a cup already stands in the light, and nothing close to the spider, where the game's own fine shadow map has all of it.

## `src/cook/table.ts`

- Generated by `tools/cook/heights.ts`: how high things stand on the table, in whole centimetres. One base 36 digit for every 2 cm (`CELL`), 87 wide and 49 deep.
