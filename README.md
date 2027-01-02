<p align="center"><a href="https://mergestorm.ai/?utm_source=spider-simulator&amp;utm_medium=readme&amp;utm_campaign=built-by"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/mergestorm-dark.svg"><img src="docs/mergestorm.svg" width="96" alt="Mergestorm logo"></picture></a></p>

<h1 align="center">Spider Simulator</h1>

<p align="center"><b>Built by <a href="https://mergestorm.ai/?utm_source=spider-simulator&amp;utm_medium=readme&amp;utm_campaign=built-by">Mergestorm</a></b>, the software factory for AI agents.</p>

<p align="center">
  <a href="https://openwebarcade.com/games/spider-simulator"><b>Play it on Open Web Arcade</b></a> &nbsp;·&nbsp;
  <a href="https://github.com/marginsystems/spider-simulator/releases/latest"><b>Download</b></a> &nbsp;·&nbsp;
  <a href="#the-real-spider"><b>The science</b></a>
</p>

<p align="center">
  <a href="https://github.com/marginsystems/spider-simulator/actions/workflows/build.yml"><img src="https://github.com/marginsystems/spider-simulator/actions/workflows/build.yml/badge.svg" alt="Build"></a>
  <a href="https://github.com/marginsystems/spider-simulator/releases/latest"><img src="https://img.shields.io/github/v/release/marginsystems/spider-simulator" alt="Release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License: MIT"></a>
</p>

Be a real jumping spider on a very large breakfast table.

Spider Simulator is an open-source, third-person browser game built with **Three.js** and WebGL 2. Its jumps, steps, silk and eyes follow published research. Watch for Pip, the little gold spider. Follow her down the towel, through the pipework and across the street. Search the stone maze beside her silk retreat for three lost earrings. There are 36 spider facts to discover along the way.

[Play it free on Open Web Arcade](https://openwebarcade.com/games/spider-simulator). It runs in your browser, there is nothing to install, and touch controls are included. The site also lists other [open-source Three.js games](https://openwebarcade.com/engine/three-js).

An AI agent built it with three of our free [Three.js skills](https://github.com/marginsystems/threejs-game-rendering): game rendering, Poly Haven sky and photogrammetry. Read the [guide](https://mergestorm.ai/threejs-skills) or [how the game was built](https://mergestorm.ai/blog/threejs-game-built-with-agent-skills).

<p align="center"><img src="docs/pounce.gif" alt="A furry jumping spider crouches, leaps in slow motion and catches a fly, while a panel shows its take-off speed and angle"></p>

## Download and play

1. Get [`spider-simulator.zip`](https://github.com/marginsystems/spider-simulator/releases/latest/download/spider-simulator.zip) from the latest release and unzip it.
2. In that folder, run `node play.mjs`. The game opens in your browser.

The downloaded build needs Node.js 18 or newer and WebGL 2. The included server hosts the same shared world for every tab on that address.

## One open kitchen

On [Open Web Arcade](https://openwebarcade.com/games/spider-simulator), press **Play** to hunt the same flies as everyone else, with no clock. **Invite a friend** copies the link. Everyone wakes up on the breakfast table, including people who follow older invitation links.

Without a connection the same table opens for you alone, with recorded rivals and bots. [The search for the others](src/net/wire.ts) goes on behind the hunt, and you are back with them as soon as they can be reached.

**Find Pip.** The towel hangs from the table to the floor. Walk over the edge on it whenever you like, or follow Pip. Stop, turn or reverse on the hanging cloth. On the floor, look for small signs of life. Pip takes short runs and waits for you. If you turn back she comes looking for you. You can also explore the rest of the kitchen. Press F or tap Cast silk when close to the spool.

**At the curb.** When a cockroach turns and draws back, sidestep its rush or jump over it. A bite costs one heart. Pounce on its shell and it will recoil, then rush again. Two hits chase it off, whoever lands them. Walk past on the left to reach the crossing. The yellow dashes make a safe rest stop. If a foot catches you, you keep your progress. Look for a familiar wave beside a curled leaf.

**Find a friend.** The score list shows how each life is going. Turn until the arrow beside a live player points up, then crawl forward. Double arrows point directly above or below you. Wider screens also show the distance in centimetres. Walk straight into another spider to climb over its back. Stop on top to ride along, keep walking to step down, or jump off. Up to eight players can stack. Walk up to a pair to climb to the top. The bottom spider steers. Release movement to stay aboard, keep walking to step off after a short pause, or jump from any level. Walking over a spider deals no damage.

**Fights.** Aim a pounce at another spider to knock it back. Each hit takes 1 HP. Each fly you catch restores 1 HP, up to 3. If two spiders go for the same fly, only the winner heals. Three hits without healing win the fight. A hit earns 50 points. A knockout earns 300 and refills your HP. Knock somebody out from under the swatter for 250 points and they escape unharmed. Even a recorded rival [fights back](src/net/brawler.ts) once hit.

**Defence.** Duck behind the apple to break a rival’s line of sight or jump into a pounce to bounce apart. Each spider [checks incoming hits](src/net/fight.ts) against its view of the kitchen. A shield beside a rival’s name marks temporary protection. After a hit you have 1.5 seconds to get away. After losing, you get eight seconds of protection and the winner must leave you alone for 30 seconds unless you attack them first.

**Keep score.** The three bars beside your score show your HP. **K/D** counts your knockouts and deaths in this room session. Getting swatted counts as a death. A flame marks a streak of two or more wins in one life.

**Beat the swatter.** The longer you live, the less patience it has with you. On your first visit it waits up to 40 seconds for you to catch the fly in front of you. Crawl over the glowing turquoise and gold shell near the apple to arm a shield. It absorbs one swat automatically, even in peaceful mode. Nobody can sit under a book for ever: whoever holds the swatter comes back to [search blind](src/search.ts), sooner each time. Pounces still do full damage. The first spider to collect the shell takes it for the whole room. You can carry one at a time. When a life ends, the next begins a moment later.

**Bionic legs.** Look for the violet double arrow on the table. Run 25% faster and jump about 3 cm farther at full charge. You can still stalk at the same speed. The legs and shell have separate winners, so you can carry both. The legs stay on after a shield blocks a swat and come off when you die. Every 30 seconds a new pair of pickups appears. The kitchen host settles competing claims.

**Skills.** Your first fly earns a level. A catch gives 10 XP, or 15 in midair. Confirmed hits give 5 XP, wins 25 and rescues 20. Open **Skills** in the menu or press **K** to spend a point at each new level. Each rank of Pounce adds 8% to the horizontal push, Grip reduces it by 10%, and Mend takes a second off the nine seconds to recover one hit. Each has three ranks. You can reassign points for free. Existing catches in your coat collection count toward your first levels.

**Stars.** Level 10 takes 900 XP. Every 500 XP after that earns a star. Stars are for show and give no extra skill points. Your level badge shows other players up to three stars. **Skills** shows your full count and the XP left to your next level or star.

**Silk lines.** Level 3 unlocks Weave in the open kitchen. Press F or tap Weave, then charge a pounce. Jump from the alarm clock to the table and the spider spins a line over the rim. At either knot, press F or tap Climb to get on. W climbs, S slides down, and you can turn back at any point. Along a level line the keys follow your view. Let go and it stops and hangs there. Look around as you like, hold Space to aim, let go to leap off, also straight down at somebody below.

Hold F in the air, or hold the button, to grab any live player’s line anywhere along its length. Aim for the nearest strand to chase someone up their own web. It catches you out of a pounce or a fall, however fast. Once you leap off, the key has to be pressed again before it grabs.

The line lasts 45 seconds. Riding it, leaping off and catching it again never add time. In its last seconds it creaks, and a moment later it gives way under whoever still hangs there. Several spiders can climb the same line. A hit knocks you off. Riding someone else’s line leaves your own in place. If the weaver leaves, pauses or replaces it, let go and grab another. The player list shows your level and each live rival’s level. Each spider gets one line at a time. After 10 seconds you can weave a replacement away from the old one. A blocked or short jump leaves the previous line intact. A new life starts with no line.

**Peaceful mode.** Switch it on in Skills to hunt and climb over each other in the same kitchen without hitting anyone or getting hit. Other players see “Peaceful” beside your name. You can always send a wave, a heart, a duel invitation or a “Good game” with the four icons. A duel invitation is just an emote. It never changes anyone’s settings.

A hidden tab leaves the table and score list until play resumes. A silent connection drops off after five seconds. A spider that pauses with the game still visible stays on the table with a **paused** label.

Nobody else in there? Then [recorded lives](src/net/tape.ts) of other players hunt along, marked as recordings, until somebody comes in. While there are too few of those, [bots](tools/recorded.ts) fill in, marked as bots. The flies are live: eat the one a recording is after, and it leaps at nothing and gets no points. For this, Open Web Arcade keeps the newest ones under the name you play with there.

One of the players [settles who caught what](src/net/table.ts). The [server](src/net/wire.ts) only passes messages on, and when that player leaves, the next one takes over.

## Come back to your spider

When enabled on Open Web Arcade, **My spider** offers a one-time $4.99 Supporter badge. In the open kitchen other players see the heart above your name, alongside any earned title. The badge is cosmetic only. The arcade handles payment and refunds. The room verifies signed tickets and ignores any badge claims in player profiles, saves or recordings.

After a guest spider dies, **Save my spider** opens free account signup to keep your level and skins. Press **G** to save or **L** to dismiss when the game has your mouse. The prompt disappears when play resumes.

**Name your spider.** Choose a private nickname and a marking in **My spider**. Your journal records little firsts and describes your spider as you play. Your nickname stays in your save. Other players see your player name and coat. When your first catch earns stripes, tap **Wear** and then **Name**, or press **V** for each prompt.

**Silk nest.** Choose **Nest** while paused, press **N**, or visit **Silk nest** in **My spider**. You start with a dewdrop. Drag it onto the web or select it and tap a knot. Drag a hanging treasure onto another to swap them. Tap a hanging treasure with nothing selected to put it away. Tap your spider to say hello, or use the pencil to change its name and markings.

**Daily missions.** Follow Pip down the towel to explore. Three missions refresh at midnight UTC and each earns a keepsake. Choose **Nest** when the prize appears to decorate and resume the hunt, or leave it for later. The newest find will be ready to hang next time. Missing a day costs you nothing.

**Hunt on silk.** At level 3, weave at least 3.5 cm in the kitchen with open space around the middle. A spare fly can land on the strand. Climb or pounce within 12 seconds for a 75-point bonus. Catch one on another spider’s line and the weaver gets a bonus too.

Open **My spider** or press **J**. The camera moves up to your own spider, in the coat, title and name the others see. Drag, scroll or use the arrow keys to look at it from every side. The journal beside it keeps catches, hits, wins, rescues and completed daily hunts across lives. It also counts the days you played. From the second day on, your first catch of the day brings XP: 50 on day two, 25 more each day up to 175 on day seven and every day after that. A day away costs nothing. A winning hit counts once. Choose an earned title to show above your name in the kitchen. Select it again to take it off. Bots and recordings count for practice and most titles. **Duelist** takes a win against a live player.

**Photo.** The camera button in the corner of **My spider** takes a picture from the side you turned to you, with the name, title, coat and level under it. A computer downloads it. A phone can also send it on. The game draws it at 1200 by 1500 between two frames. On Open Web Arcade the page around the game saves it, because the game's own frame may not.

Each day at 00:00 UTC a new hunt opens. Complete either the hunting or jumping task, or the listed number of hits and rescues. Both routes award the same 25 bonus XP once a day, even after level 10. You can finish every day in peaceful mode. Miss a day and you keep everything you earned.

Every coat, even the original, has its own mastery. Make ten catches, hits or rescues while wearing it to master it. Master three coats for the **Shapeshifter** title. The journal credits the catches remembered by older saves.

**Saves.** You can play as a guest. Progress saves in this browser, so clearing site data can erase a guest save. Sign in on Open Web Arcade for automatic save sync across devices. The download saves locally. When the kitchen supplies a name, **My spider** shows your guest name or account handle. It cannot confirm whether a sync has finished.

## Wear a different coat

Catch your first fly to earn the zebra spider's stripes. Open **Coats** to try on twelve species and three special coats. Drag to turn the spider, then choose **Wear coat** to keep an earned one. The other players see it too.

The pause shows what is within reach: your next level, your next coat and today’s hunt. Press one to open it. Pick **Track goal** to keep one challenge in view. All fifteen count as you play. Try walking upside down, landing five jumps or making three catches in midair. A duel win earns the fighting spider, and so does a score of 1,500 in one life. You can earn the whole collection alone.

Earn **Wildfire** with three hits or twelve midair catches, **Moonveil** by playing on two days and **Sun crown** by playing on seven. The three special coats are original designs.

Your coats, best attempts and chosen goal stay with your save across lives. They never change your reach, speed or score.

## How to hunt

For a quieter hunt, turn off **Tips & notes** on the start, pause or results screen. This hides pop-up facts, hints and the jump lesson on phones and computers. The game remembers your choice in this browser. You still earn discoveries and can open **Field notes** whenever you like.

Get within about 9 cm of a fly. Walk the last stretch slowly, because running scares it. Hold Space to crouch and follow the dots that show the path of the leap. Let go to pounce. Catch another fly before the gold line under the multiplier runs out to build a combo.

Stay in one place too long and a red mark appears. Jump clear before the swatter lands, or get under something: it stops at the highest thing below it.

Under cover they lose sight of you. After a few seconds they strike blind: once on top of your cover, then twice on the open table beside it, where a red mark shows each blow. Your cover holds. Sit still until they give up and you earn 250 points. Catch a fly before you can earn them again. Run out in the middle of it and they have seen you.

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Crawl | WASD or arrow keys | Left stick |
| Stalk | Hold Shift | Tilt the stick gently |
| Look | Mouse | Drag |
| Pounce | Hold Space, let go | Hold and drag Pounce to aim, release to jump |
| See through its eyes | Hold E | Hold Eyes |
| Fight | Pounce at another spider | The same |
| Collect equipment | Crawl over the teal shell or violet double arrow | The same |
| Weave a silk line at level 3 | F, then a pounce | Tap Weave, then pounce |
| Climb on, move, hang | F at a knot, W and S, let go | Tap Climb or Ride, stick, let go |
| Leap off the silk | Hold Space, let go | Hold and drag Pounce, then release |
| Grab any player’s line in the air | Hold F | Hold the silk button |
| Emotes | 1–4, or Q to wave | Tap an emote above the table |
| Skills and peaceful mode | K | Pause, then Skills |
| My spider and daily hunt | J | Pause, then My spider |
| Silk nest and missions | N | Pause, then Nest |
| Browse coats | C, then arrow keys | Pause, then Coats |
| Close a fact | X | Tap the cross |
| Turn the spider around in the menu | Drag, scroll to come closer | Drag, pinch to come closer |
| Pause | Escape or P | Pause button |
| Sound | M | Speaker button |

Sound starts with your first press. The game remembers when you turn it off.

## The real spider

The animal is modelled on _Phidippus_, the regal jumping spider and its relatives. A pounce is over in about a tenth of a second, so the game shows it 5 times slower, like the high-speed cameras used to study it.

**The launch.** To reach a fly at distance _x_ and height _y_, there is a cheapest possible take-off speed:

$$v_{min} = \sqrt{g\left(y + \sqrt{x^2 + y^2}\right)}$$

The game's spider leaves 18% faster than that, up to 1 m/s, and takes the flatter of the two paths that hit. The path starts where the feet let go, about 5 mm into the push. After that, only gravity acts:

$$y = x\tan\theta - \frac{g x^2}{2 v^2 \cos^2\theta}$$

The 18% is our one fitted number. This is how it compares with filmed spiders:

| Level jump           | In the game    | Measured                   |
| -------------------- | -------------- | -------------------------- |
| 3 cm, take-off speed | 0.56 m/s       | 0.57 m/s [1]               |
| 6 cm, take-off speed | 0.85 m/s       | 0.83 m/s [1], 0.95 m/s [2] |
| 6 cm, take-off angle | 21.5°          | 22° [1], 26.5° [2]         |
| 6 cm, push           | 23 ms at 3.8 g | 21 ms at 4.7 g [2]         |

`npm test` holds the speeds inside the error bands published in [1], and the angle between the two papers' values, give or take 2°.

| What the spider does | Why |
| --- | --- |
| Pushes with the two back pairs of legs, front pair raised | Filmed take-offs of _P. regius_ [2] |
| Tips backward in the air, belly to the target, then levels out | Backward pitch, then dragline braking [1] |
| Throws all eight legs forward before contact | The "catching basket" [1] |
| Trails a straight, tight thread that is glued down first. It brakes and steadies the spider but never pulls it along. After a fall it hangs on the thread, turns round and climbs back, front legs first | The same, though a real one hangs for 5 to 15 seconds [1] |
| Steps with four feet at a time | Left 1 and 3 with right 2 and 4 [3] |
| Sees one small sharp spot in a wide blur | Principal eyes cover 2 to 5 degrees, the other six watch for movement [4] |

**Its prey.** The flies are green bottle flies, copied from close-up footage of living ones:

| What the fly does | Why |
| --- | --- |
| Walks on three feet at a time, front and back of one side with the middle one of the other | Fruit flies do so at every speed [8] |
| Cleans its front more often than its back: rubs its front feet, wipes eyes and face, rubs again. The wings and the abdomen are for the hind legs | Dusty fruit flies put the head first and work backwards [7] |
| Unfolds its mouth, presses the lips to the table and dabs | Footage of feeding flies |
| Reaches for the ground with all six legs before it lands, sinks in, swings back up and only then folds its wings | Footage of landings |

How long it does each of these is chosen so that you can watch it. A real fly takes its steps faster.

**Simplified for play:** walking speed, how easily flies scare, and how long the crouch takes are tuned by feel. Whether the push comes mostly from muscle or from fluid pressure is still debated [2, 5].

1. Hill, D. E. (2006). [Targeted jumps by salticid spiders](https://www.peckhamia.com/epublications/Hill%202006%20Targeted%20jumps%20by%20salticid%20spiders%20V9%20EB%20PDF.pdf).
2. Nabawy, M. R. A. et al. (2018). [Energy and time optimal trajectories in exploratory jumps of the spider _Phidippus regius_](https://doi.org/10.1038/s41598-018-25227-9). _Scientific Reports_ 8, 7142.
3. Foelix, R. F. (1996). _Biology of Spiders_.
4. [Jumping spider: Vision](https://en.wikipedia.org/wiki/Jumping_spider#Vision), Wikipedia, and Nagata, T. et al. (2012). [Depth perception from image defocus in a jumping spider](https://doi.org/10.1126/science.1211667). _Science_ 335, 469-471.
5. Parry, D. A. and Brown, R. H. J. (1959). The jumping mechanism of salticid spiders. _Journal of Experimental Biology_ 36, 654-664.
6. Yap, T. F. et al. (2022). [Necrobotics: Biotic materials as ready-to-use actuators](https://doi.org/10.1002/advs.202201174). _Advanced Science_ 9, 2201174.
7. Seeds, A. M. et al. (2014). [A suppression hierarchy among competing motor programs drives sequential grooming in _Drosophila_](https://doi.org/10.7554/eLife.02951). _eLife_ 3, e02951.
8. Chun, C., Biswas, T. and Bhandawat, V. (2021). [_Drosophila_ uses a tripod gait across all walking speeds, and the geometry of the tripod is important for speed control](https://doi.org/10.7554/eLife.65878). _eLife_ 10, e65878.

Some field notes show their fact while you read: legs that fold and fill again, back legs that snap straight, eye tubes that swing inside the head. Each one names its own source. They are all in [`src/notes.ts`](src/notes.ts).

Twelve coats are based on real species, from the zebra spider on your window sill to the peacock spider of Australia. Get close to one and its page opens. Hair by hair, the colours are painted by [`src/coats.ts`](src/coats.ts), after photographs.

<p align="center"><img src="docs/swatted.jpg" alt="A swatted spider on the table: the abdomen has sunk in and all eight legs have curled in under the body"></p>

## Build from source

Use Node.js 22.18 or newer. Baked light and packed assets are included, so Blender is only needed to change the scene.

```sh
git clone https://github.com/marginsystems/spider-simulator.git
cd spider-simulator
npm ci
npm run dev
```

Then open `http://localhost:5199`.

`npm test` checks the movement code, and runs a clash check on the spider: legs, feelers, jaws, eyes and head are measured against each other while it stands, waves, aims, walks and pounces. It also checks that legs come to rest and stay on their own side of a plate, a fruit and a basket, that it steps off a rim the right way up, and that the camera never swings on its own or loses sight of the spider. `npm run build` writes a static site to `dist/`. Serve it over HTTP. `npm run check` runs types, lint, format and tests in one go. [AGENTS.md](AGENTS.md) has the rules for changes.

### Try a room or host your own

To play with a friend for free, open the [shared kitchen](#one-open-kitchen) on Open Web Arcade and share its invite. Race for the same fly. The longest-connected player [decides who caught it](src/net/table.ts) and [shares the result](src/net/wire.ts). The GitHub download includes a local kitchen. Start it with `node play.mjs` and open the printed address in two tabs.

To run the relay yourself, use the separate Spider Simulator kit in [<img src="docs/game-dev-kits.svg" width="16" height="16" alt=""> Game Dev Kits](https://gamedevkits.com/?via=github#projects). Mergestorm’s optional bundle costs $29 once for six playable games with source, private servers and hosting guides. In the kit folder, run `node start.mjs` with Node.js 22.20 or newer and open the printed invite in two separate browser profiles. For internet play, supply your own host and HTTPS.

## Remix it

Make it your own: tell your agent "remix this game, but make the flies cats". [REMIX.md](REMIX.md) explains how the game is built and has that example ready to paste, and the fun values are all in [`src/remix.config.ts`](src/remix.config.ts). [Publish your remix](https://openwebarcade.com/games/spider-simulator/remix) on Open Web Arcade as a game of its own.

## Inside the game

| What you see | How it works |
| --- | --- |
| Fur that catches the light | [Instanced strands](src/hair.ts) in three coats with Kajiya-Kay highlights, grown over a [procedural body](src/spider.ts). |
| Metallic green jaws | Many _Phidippus_ have them. [Two ridged barrels](src/spider.ts) under the eyes, with a dark fang folded across the end of each. |
| Flies worth hunting | A [green bottle fly](src/bottle.ts) built in code from 32 moving parts: faceted eyes, veined wings, bristles, a mouth that unfolds, and six legs of four parts each. [How it moves](src/fly-moves.ts) is worked out only for flies in the picture. |
| Feet that stay where they land | Three-segment leg IK with an alternating gait, planted on the real collision mesh. A foot only goes where the leg can reach, never through a plate, and a spider that stands still [does not move its feet](test/still.test.ts). |
| Legs that never touch an eye | Hips under the edge of the head, knees carried outward, and a solver that swings a leg away from its neighbours and the eyes. [Checked in millimetres](test/anatomy.test.ts). |
| Eyes that reflect the room | [Domed lenses in sockets](src/mirror.ts). The reflection is filmed from the spider's own position, and its legs and feelers are traced into it live. |
| Crawling on any surface | [A small ball](src/player.ts) held at ride height by the closest point of a bounding volume hierarchy. Where two surfaces meet, it looks for the next place with room for the whole body and climbs there in one move. At a rim it steps or hops down instead of walking on underneath, unless it is stalking. |
| A calm camera | [One spring with a speed limit](src/view.ts). The mouse turns it one to one. It looks a moment ahead, slides round what comes between it and the spider, and only looks through what is thin. |
| A spider that is there first | [The spider is built in code](src/spider.ts) in a moment, so it turns on [a dark floor](src/stage.ts) while the kitchen downloads around it. |
| What a flyswatter leaves | [The soft abdomen sinks and keeps the print of the net, the hard head only tips over](src/crushed.ts). Then all eight legs slowly curl in: muscles pull a spider's legs in, blood pressure pushes them out [5], and the pressure is gone [6]. How long that takes has not been published, so the speed is a guess. |
| Somebody at breakfast | [They only watch the swatter](src/cook/plan.ts): where it is says where they stand, how they reach and when they hesitate, so a strike the room moves takes the hand along. The net lands exactly where the game says. [The hand stays on the handle and the feet stay down](test/cook.test.ts). |
| Sunlight that bounces | [Cycles](blender/bake.py) bakes indirect light and six-way probes. The sun and its shadows stay live. |
| Detail at a spider's scale | [Shader relief](src/light.ts) adds wood pores, crumb and glaze finer than the scanned textures hold. |
| Weight | The spider's body and feet, and the nearest flies, shade the baked light under them. |
| A kitchen full of players | [Each of the others is drawn in a few strokes](src/net/fused.ts) instead of eighty, and feels its way with half of its legs at a time. When more than five or six are in view, [they share a fixed number of hairs](src/net/rivals.ts). The small ones in the back give theirs first. |
| Fur and shadows that hold still | [Each frame is blended with the ones before it](src/steady.ts). Points on the spider are followed as its legs and head move, so nothing smears. |
| Tiny scale | [Bokeh, sunbeams and bloom](src/lens.ts). The lens holds the spider and its prey sharp together. |
| Sound | [Synthesised in the browser](src/audio.ts). The vent, pavement and maze each have a distinct mix. See [voice and field recording credits](adventure/static/sound/credits.txt). |
| Phones | [The same kitchen with smaller textures](src/phone.ts), under 20 MB of scene data. Both paths use the full 4096 × 2048 [Garden Nook](https://polyhaven.com/a/garden_nook) panorama and request 4× MSAA. Use `?phone=1` to try the phone version on a computer. |
| Loading | The [shapes come first](src/world.ts), so everything can be made ready while the small pictures are on their way. A phone opens after about 12 MB, a computer after 23. The [larger sizes](src/ktx.ts) are added while the game runs. |
| Slow computers | [The picture gives up sharpness](src/pace.ts) only where that makes the game faster, and finds the right size within seconds. A processor that hardly keeps up with the hunt gets the rest of the kitchen [in the breaks](src/breaks.ts): in a pause or after a swat. Every other computer keeps the full picture. |

The scene can be rebuilt from its Poly Haven sources. Each `scan.json` in `assets-src/` lists the original file URLs. Download them beside it, run `tools/sky.py`, then `blender -b --factory-startup -P blender/bake.py -- 4096 224`, `node tools/pack.ts` and `node tools/split.ts`.

## Built by Mergestorm

<a href="https://mergestorm.ai/?utm_source=spider-simulator&amp;utm_medium=readme&amp;utm_campaign=built-by"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/mergestorm-dark.svg"><img src="docs/mergestorm.svg" width="72" align="left" alt="Mergestorm logo"></picture></a>

Spider Simulator is made and maintained by [Mergestorm](https://mergestorm.ai/?utm_source=spider-simulator&utm_medium=readme&utm_campaign=built-by), a cloud software factory for AI agents. Every change to this game goes through it: Mergestorm reviews each pull request and lands it on `main`.

<br clear="left">

## License

The code is [MIT](LICENSE). The Mergestorm and Game Dev Kits names and logos are not covered by that license. The scanned props, textures and sky are CC0 from [Poly Haven](https://polyhaven.com). Fonts have their own terms. See the [credits](public/credits.txt).
