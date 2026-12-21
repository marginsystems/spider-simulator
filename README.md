# Spider Simulator

[![Build](https://github.com/marginsystems/spider-simulator/actions/workflows/build.yml/badge.svg)](https://github.com/marginsystems/spider-simulator/actions/workflows/build.yml)
[![Release](https://img.shields.io/github/v/release/marginsystems/spider-simulator)](https://github.com/marginsystems/spider-simulator/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Eight legs. One breakfast. Catch every fly you can before the alarm wakes the giants.

Spider Simulator is an open-source, third-person browser game built with **Three.js** and WebGL 2. You are a jumping spider on a breakfast table in the morning sun. An apple is a hill, a stack of books is a cliff, and the fairy lights are the best way across.

<p align="center"><img src="docs/swing.gif" alt="A furry jumping spider crosses a breakfast table and swings on silk from fairy lights"></p>

## Download and play

1. Get [`spider-simulator.zip`](https://github.com/marginsystems/spider-simulator/releases/latest/download/spider-simulator.zip) from the latest release and unzip it.
2. In that folder, run `node play.mjs`. The game opens in your browser.

There is nothing to install or build. Without Node.js, `python3 -m http.server 5188` works too: open `http://localhost:5188`. It needs a browser with WebGL 2.

## How to hunt

Crawl on anything: tabletops, fruit, the underside of a plate. Leap, then hold the button in the air to throw silk at the ringed bulb. Let go on the upswing to fly. Catches in quick succession build a combo, catches in the air score double, and each one wins back two seconds.

Stay on the table too long and a red outline closes around you. Be somewhere else when the swatter lands. It cannot reach under a plate.

<p align="center"><img src="docs/splat.gif" alt="The spider waves at the camera, a red outline closes in, and a flyswatter flattens it"></p>

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Crawl | WASD or arrow keys | Left stick |
| Look | Mouse | Drag |
| Jump | Space | Jump |
| Swing | Hold Space in the air | Hold Jump in the air |
| Pause | Escape | Pause button |
| Sound | M | Speaker button |

The game starts muted.

## Build from source

Use Node.js 22.12 or newer. Baked light and packed assets are included, so Blender is only needed to change the scene.

```sh
git clone https://github.com/marginsystems/spider-simulator.git
cd spider-simulator
npm ci
npm run dev
```

Then open `http://localhost:5199`.

`npm test` checks the movement code. `npm run build` writes a static site to `dist/`. Serve it over HTTP.

## Inside the game

| What you see | How it works |
| --- | --- |
| Fur that catches the light | [Instanced strands](src/hair.js) with Kajiya-Kay highlights, grown over a [procedural body](src/spider.js). |
| Feet that stay where they land | Two-bone leg IK with an alternating gait, planted on the real collision mesh. |
| Crawling on any surface | [A small ball](src/player.js) held at ride height by the closest point of a bounding volume hierarchy. |
| Sunlight that bounces | [Cycles](blender/bake.py) bakes indirect light and six-way probes. The sun and its shadows stay live. |
| Tiny scale | [Bokeh, sunbeams and bloom](src/lens.js) driven by the spider's distance from the lens. |
| Sound | [Synthesised in the browser](src/audio.js). There are no audio files. |

The scene can be rebuilt from its Poly Haven sources. Each `scan.json` in `assets-src/` lists the original file URLs. Download them beside it, run `tools/sky.py`, then `blender -b --factory-startup -P blender/bake.py -- 4096 224` and `node tools/pack.mjs`.

## License

The code is [MIT](LICENSE). The scanned props, textures and sky are CC0 from [Poly Haven](https://polyhaven.com). Fonts have their own terms. See the [credits](public/credits.txt).
