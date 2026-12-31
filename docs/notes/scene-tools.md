# Notes: scene scripts and the workflow

What the comments knew in the Blender scripts, the Python and shell tools for the cook, and the build workflow.

## `.github/workflows/build.yml`

- A release (a `v*` tag) only builds and packages. Its commit is on `main`, and `main` only takes what passed `tests`.
- `check` sets `fail-fast: false`: every part runs to its end, so one run shows everything that is wrong.
- `tests` is the one check that `main` asks for. It uses `always()` so that it also runs when something above failed, since a skipped check counts as passed.

## `blender/bake.py`

- Every probe is baked as six hemispheres. In three.js axes their order is +x, -x, +y, -y, +z, -z.
- Probes buried inside a cake see nothing. They are filled from their neighbours.

## `blender/world.py`

- `SUN_AZIMUTH` (24 degrees) is measured to the left of straight out the window. `SUN_ELEVATION` is 27 degrees.
- `put`: the glass of the wall clock is a blended pane. It is taken out so that the dial can be read.
- Room, in metres: `W` 1.75 is half the width, `B` 1.02 the window wall, `F` -2.3 the far wall, `L` -.76 the floor, `H` 1.7 the ceiling.
- `wx0`, `wx1`, `wz0`, `wz1` (-1.02, .92, -.02, 1.22) are the window opening.
- The things on the walls (tag `back`) are always out of focus.
- The area light `house` is daylight from the rest of the house, behind the camera.

## `tools/cook/audition.sh`

- Usage: `audition.sh "clip mirror pictures" ...`, one quoted group per clip.

## `tools/cook/build.py`

- `part_of` tells what the figure wears apart by its place in the picture (its UV position).
- `rounder` rounds a part off without making it thinner: the net is moved until the smooth surface passes through the old corners again.
- The house trousers are raised to stop short of the shoe, so that the sock and the fleece show.
- The arms get a picture of their own, twice as large, with left and right side by side.
- Slipper felt: worn felt is never quite even, and it creases where the toes bend.
- The felt UVs are divided by .3148 and .3901, the size in metres of the scanned cloth laid on it.
- The sole is a slab with round edges plus the inside of the shoe. The sock goes from inside the shoe up into the trouser leg.
- `SIP` (118 to 292) is the first sip of the drinking take, in frames: the cup leaves the belt, is drunk from, and comes back.
- The end of the long take is brought round to its beginning over the last `B` (24) samples, so that it can go on for ever.
- Looking for the grip round the swatter takes minutes, so the result is kept in `grip.json`. `--grip <slant> <seed>` looks for it again.
- The cup stands upright in the left hand. Its handle is on the side away from the palm.
- The mug is skinned like everything else, so `rest` moves it back to where the hand rests.
- `closed_in` measures how closed in every point is: less light comes in under the arms, the collar, the chin and the hair. It looks in the pose the figure stands in most of the time, and only close by (.22 m), because the arms move. It gives one number per corner, and 1 is open air.
- The performances go into a file of their own, as turns against the rest pose. `tools/cook/pack.ts` puts them back in.
- `size` is how many metres one step of the picture covers, along and across, so that cloth can be laid on in its real size.

## `tools/cook/build.sh`

- Remote machines only. Usage: `build.sh grip | look <view>... | make`.

## `tools/cook/fetch.sh`

- Fetches the originals from one fixed commit of Microsoft Rocketbox (MIT). Remote machines only. Usage: `fetch.sh <folder>`.

## `tools/cook/grasp.py`

- `lo`, `hi` and `joints` use this order: for each finger the knuckle, the middle joint and sideways. The last joint follows the middle one. Then the thumb: three ways at its root, then two joints.
- `middle`: a rod lies across the roots of the fingers.
- The cost allows the rod to sit about a millimetre (.0012) inside the skin, because flesh gives that much.
- `deep` adds up where the hand goes into itself: fingers in the palm, the thumb in the fingers, and neighbours in each other.

## `tools/cook/light.sh`

- Makes the bounce light where the cook stands and writes `public/data/cook/probes.bin`. Remote machines only.
- The kitchen is built from its originals by `blender/world.py`, in a folder of its own. It is baked by the method of `blender/bake.py`, only for another grid.

## `tools/cook/textures.py`

- `read` returns a picture with its first row on top.
- In the normal map check, rows run down while green in three.js runs up, hence the signs.
- Hands and forearms are laid out with both sides next to each other, as `build.py` lays them out.
- The `_weave` pictures hold the way the threads of a cloth lie in red and green, and its roughness in blue.
- The skin tile is 24 mm across: creases that cross each other into small plates, and pores where they meet. It is made here and tiles without a seam.

## `tools/cook/textures.sh`

- Writes all pictures as `.ktx2`, full size into `<out>` and half size into `<out>/phone`. Remote machines only.

## `tools/sky.py`

- Its `# /// script` header is inline script metadata, not a remark: `uv run` reads it for Python 3.10 or newer, `numpy` and `opencv-python-headless`.
