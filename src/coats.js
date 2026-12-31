// Twelve real jumping spiders painted from photographs, followed by three fantasy coats. Every hair is dyed by
// where it stands on the body, in millimetres (+Z forward, +Y up; the head ends at z 8.5, the abdomen runs from -1 to -12.7).
import * as T from 'three'

const {smoothstep: ramp, lerp} = T.MathUtils, {abs, hypot, sin, max} = Math, C = hex => new T.Color(hex)
const BLACK = C(0x120e0d), SOOT = C(0x2a2522), WHITE = C(0xf3ede2), CREAM = C(0xe6d4b4)
const spot = (x, z, cx, cz, rx, rz) => 1 - ramp(hypot((x - cx) / rx, (z - cz) / rz), .75, 1.15) // 1 inside, 0 outside
const band = (v, from, to, soft = .3) => ramp(v, from - soft, from + soft) * (1 - ramp(v, to - soft, to + soft))
const ragged = p => sin(p.z * 5.1 + p.x * 2.3) * .18 + sin(p.z * 11.7 - p.x * 7.9) * .1 // no edge on an animal is a straight line
// Rings around a leg: `on` where a ring sits along each piece, thigh, shin and foot.
const ringed = (base, ring, on) => (o, p, n, r, {bone, t}) => { o.copy(base); for (const [a, b] of on[bone]) o.lerp(ring, band(t, a, b, .06)) }

// `ring` is the colour of the name and the dot in the list. `skin` shows between the hairs: colour, roughness, how much like metal.
// The jaws are green metal underneath, `jaws` is laid over that.
export const COATS = [
  {id: 'fighter', latin: 'Thiania bhamoensis', name: 'Fighting spider', ring: 0x2f8fff, skin: [0x0c1a24, .34, .6], jaws: 0x5fb4ff,
    dye: ((blue, sea) => ({
      head(o, p, n, r) { const s = abs(p.x); o.copy(BLACK).lerp(shine(blue, sea, p, r), max(band(p.z + s * .35, 5.6, 7.1), band(p.z - s * .2, 1.7, 3.3), ramp(s, 3.1, 3.7)) * ramp(p.y, -1.2, .2)) },
      tail(o, p, n, r) { const s = abs(p.x) + ragged(p) * .6; o.copy(BLACK).lerp(shine(blue, sea, p, r), max(band(s, 1.15, 2.9, .22) * (1 - .85 * band((p.z % 2.6 + 2.6) % 2.6, .1, .55, .12)), band(p.z, -3, -1.9)) * ramp(n.y, -.3, .15)) },
      leg(o, p, n, r, part) { o.copy(BLACK).lerp(shine(blue, sea, p, r), part.bone === 0 ? .85 * band(part.t, .35, .85, .1) : part.bone === 1 ? .7 * band(part.t, .2, .5, .1) : 0) },
      palp(o, p, n, r) { o.copy(SOOT).lerp(sea, r * .5) }
    }))(C(0x2484d8), C(0x32c4c8))},
  {id: 'redback', latin: 'Phidippus johnsoni', name: 'Red-backed jumper', ring: 0xf0322b, skin: [0x100b0a, .6, 0], jaws: 0x9fe8ff,
    dye: ((red, ember) => ({
      head(o, p, n, r) { o.copy(BLACK).lerp(SOOT, r) },
      tail(o, p, n, r) {
        const s = abs(p.x) + ragged(p), top = ramp(n.y, -.45, -.05) * ramp(-p.z, 1.6, 2.6) * (1 - ramp(-p.z, 11.4, 12.4))
        o.copy(red).lerp(ember, r * .7).lerp(BLACK, 1 - top * ramp(s, .95, 1.35)).lerp(WHITE, .85 * max(spot(abs(p.x), p.z, 1.05, -6.6, .3, .3), spot(abs(p.x), p.z, .95, -8.6, .26, .26)) * top)
      },
      leg(o, p, n, r, {bone, t}) { o.copy(BLACK).lerp(SOOT, r).lerp(CREAM, bone ? .35 * band(t, -.1, .16, .05) + (r > .9 ? .4 : 0) : 0) },
      palp(o, p, n, r) { o.copy(SOOT).lerp(CREAM, r * .35) }
    }))(C(0xc8210f), C(0xe5491c))},
  {id: 'zebra', latin: 'Salticus scenicus', name: 'Zebra spider', ring: 0xf4f1ea, skin: [0x14100e, .55, 0], jaws: 0x4a4038,
    dye: (rings => ({
      head(o, p, n, r) { const s = abs(p.x); o.copy(BLACK).lerp(SOOT, r).lerp(WHITE, max(band(p.z + s * .2, 6.6, 9, .25) * (1 - .4 * r), spot(s, p.z, 2, 2.4, 1.1, .75) * ramp(n.y, .1, .5), ramp(-p.y, .5, 1.2) * .8)) },
      // Four pale bars that lean back towards the sides. Only the first goes all the way across.
      tail(o, p, n, r) {
        const s = abs(p.x), z = p.z + s * .42 + ragged(p) * .8, bars = max(band(z, -2.6, -1, .2), band(z, -5.3, -4.15, .2) * ramp(s, .25, .6), band(z, -7.7, -6.6, .2) * ramp(s, .45, .8), band(z, -10, -9.1, .2) * ramp(s, .2, .5))
        o.copy(BLACK).lerp(SOOT, r * .6).lerp(WHITE, max(bars * ramp(n.y, -.5, -.1), ramp(-n.y, .4, .8) * .6))
      },
      leg(o, p, n, r, part) { rings(o, p, n, r, part); o.lerp(r > .5 ? WHITE : BLACK, .25) },
      palp(o, p, n, r) { o.copy(WHITE).lerp(SOOT, r * .4) }
    }))(ringed(BLACK, WHITE, [[[.18, .34], [.66, .82]], [[-.1, .12], [.46, .66]], [[-.1, .14], [.5, .7]]]))},
  {id: 'green', latin: 'Mopsus mormon', name: 'Green jumper', ring: 0xa8e03a, skin: [0x4c6c1a, .5, 0], jaws: 0xb8d060,
    dye: ((leaf, lime, mask) => ({
      // The red and white mask of the female, like lace over the eyes.
      head(o, p, n, r) { const s = abs(p.x), up = ramp(p.z, 3, 4) * ramp(n.y, -.1, .35), lace = ramp(sin(p.z * 4.4 + s * 1.1) + sin(s * 5.2 - p.z * 1.3), .1, .5); o.copy(leaf).lerp(lime, r).lerp(mask, up * .9).lerp(WHITE, up * lace) },
      tail(o, p, n, r) { o.copy(leaf).lerp(lime, .1 + r * .35 + .45 * ramp(n.y + ragged(p), .2, .9)).lerp(WHITE, .45 * band(abs(p.x), 1.5, 1.95, .2) * ramp(n.y, .1, .4)).lerp(leaf, .6 * band(abs(p.x), 0, .5, .2)) },
      leg(o, p, n, r, {bone, t}) { o.copy(lime).lerp(leaf, .2 + r * .7).lerp(SOOT, bone === 2 ? .8 * ramp(t, .45, .8) : bone === 1 ? .35 * ramp(t, .6, 1) : 0) },
      palp(o, p, n, r) { o.copy(lime).lerp(WHITE, .5 + r * .5) }
    }))(C(0x46700f), C(0x8fae2c), C(0x9c3a1a))},
  {id: 'velvet', latin: 'Phidippus apacheanus', name: 'Apache jumper', ring: 0xff8a1c, skin: [0x100b09, .6, 0], jaws: 0x8fe0ff,
    dye: ((orange, flame) => ({
      head(o, p, n, r) { o.copy(BLACK).lerp(SOOT, r * .6).lerp(r > .5 ? orange : flame, ramp(n.y + ragged(p) * .4, .1, .45) * (1 - ramp(p.z, 7, 7.8))) },
      tail(o, p, n, r) { o.copy(BLACK).lerp(r > .5 ? orange : flame, ramp(n.y + ragged(p) * .4, -.25, .1) * (1 - ramp(-p.z, 11.6, 12.5))) },
      leg(o, p, n, r) { o.copy(BLACK).lerp(SOOT, r) },
      palp(o, p, n, r) { o.copy(BLACK).lerp(SOOT, r) }
    }))(C(0xe8720f), C(0xd2510c))},
  {id: 'peacock', latin: 'Maratus volans', name: 'Peacock spider', ring: 0xff4f9a, skin: [0x2a201c, .5, 0], jaws: 0x6a5a4c,
    dye: ((red, blue, sky, grey) => ({
      head(o, p, n, r) { const s = abs(p.x) + ragged(p) * .5; o.copy(red).lerp(BLACK, max(band(s, .55, 1.05, .15), 1 - ramp(p.z, .4, 1.4))).lerp(CREAM, max(ramp(s, 2.6, 3.1), ramp(-p.y, -.2, .8))).lerp(grey, r * .25) },
      // The fan is folded away, so what shows is the back: red stripes and crossbars on blue green.
      tail(o, p, n, r) {
        const s = abs(p.x) + ragged(p) * .5, stripes = max(band(s, .55, 1.25, .14), band(s, 2.05, 2.75, .14), band(p.z, -8.1, -7.4, .15) * (1 - ramp(s, 2.6, 3)), band(p.z, -4.6, -4, .15) * (1 - ramp(s, 1.2, 1.5)))
        o.copy(blue).lerp(shine(blue, sky, p, r), .6).lerp(red, stripes).lerp(CREAM, max(ramp(s, 3.2, 3.6), band(p.z, -2.2, -.8), ramp(-n.y, 0, .4)))
      },
      leg(o, p, n, r, {row, bone, t}) { o.copy(grey).lerp(r > .55 ? WHITE : SOOT, .45); if (row === 2) o.lerp(BLACK, bone ? 1 : .5).lerp(WHITE, bone === 2 ? ramp(t, .4, .6) : 0) }, // the third pair is the one it waves
      palp(o, p, n, r) { o.copy(WHITE).lerp(grey, r * .4) }
    }))(C(0xc02a1a), C(0x1f9a9c), C(0x3fb0e0), C(0x8d7f70))},
  {id: 'striped', latin: 'Telamonia dimidiata', name: 'Two-striped jumper', ring: 0xffe03a, skin: [0xb9824e, .55, 0], jaws: 0xd8b070,
    dye: ((red, straw, tan) => ({
      head(o, p, n, r) { const s = abs(p.x), top = ramp(p.z, 2.6, 3.4) * ramp(n.y, .1, .5); o.copy(tan).lerp(straw, r * .5).lerp(WHITE, top).lerp(red, .85 * ramp(p.z, 6.2, 7) * band(p.y, 0, 2.6)) },
      tail(o, p, n, r) { const s = abs(p.x) + ragged(p) * .35; o.copy(straw).lerp(WHITE, r * .6).lerp(red, band(s, 1.15, 1.85, .14) * ramp(n.y, -.1, .3) * (1 - ramp(-p.z, 11.2, 12))).lerp(tan, .7 * (1 - ramp(n.y + ragged(p) * .5, -.35, .35))) },
      leg(o, p, n, r) { o.copy(tan).lerp(straw, r * .7) },
      palp(o, p, n, r) { o.copy(straw).lerp(WHITE, r) }
    }))(C(0xd23c12), C(0xf0dfae), C(0xd99a58))},
  {id: 'ant', latin: 'Siler collingwoodi', name: 'Ant-walking jumper', ring: 0x3fd6c6, skin: [0x16282a, .36, .5], jaws: 0x6fd0d0,
    dye: ((red, teal, sky, tan) => ({
      head(o, p, n, r) { const s = abs(p.x); o.copy(teal).lerp(shine(teal, sky, p, r), .7).lerp(red, max(band(p.z + s * .25, 3.9, 4.8, .2), band(s, 2.6, 3.3, .2) * ramp(n.y, -.2, .1), .8 * band(p.z, .2, .9, .2))) },
      // Orange red with blue patches in front, black behind, and one pale line where they meet.
      tail(o, p, n, r) { const s = abs(p.x), z = p.z + ragged(p); o.copy(red).lerp(shine(teal, sky, p, r), max(spot(s, p.z, 1.5, -3.6, .8, .9), spot(s, p.z, 1.7, -6.3, .85, .7), spot(s, p.z, 0, -5, .6, .6))).lerp(BLACK, 1 - ramp(z, -8.1, -7.7)).lerp(WHITE, band(z, -10.3, -9.8, .15)) },
      leg(o, p, n, r, {row, bone, t}) { if (row === 0) o.copy(BLACK).lerp(sky, bone === 0 ? .3 * r : 0).lerp(WHITE, bone === 2 ? ramp(t, .3, .5) : 0); else o.copy(tan).lerp(SOOT, r * .5 + .3 * band(t, .4, .7, .1)) },
      palp(o, p, n, r) { o.copy(SOOT).lerp(WHITE, r * .7) }
    }))(C(0xd8481a), C(0x2f8f8a), C(0x57b4d8), C(0x9c7a52))},
  {id: 'copper', latin: 'Heliophanus cupreus', name: 'Copper sun jumper', ring: 0xa777ff, skin: [0x1c1026, .32, .65], jaws: 0x3a2c40,
    dye: ((violet, copper, lemon) => ({
      head(o, p, n, r) { o.copy(BLACK).lerp(shine(violet, copper, p, r), .25 + r * .5).lerp(WHITE, .7 * band(p.y, -1.2, -.6, .15) * ramp(p.z, 2, 4)) },
      tail(o, p, n, r) { const s = abs(p.x); o.copy(BLACK).lerp(shine(violet, copper, p, r), .25 + r * .55).lerp(WHITE, max(band(p.z, -2.2, -1.2, .2), spot(s, p.z, 1.5, -6.4, .42, .6), spot(s, p.z, 1.25, -8.9, .4, .55)) * ramp(n.y, -.4, 0)) },
      leg(o, p, n, r, {bone, t}) { o.copy(lemon).lerp(BLACK, bone === 0 ? .8 : .5 * band(t, .3, .8, .12)).lerp(SOOT, r * .3) },
      palp(o, p, n, r) { o.copy(lemon).lerp(WHITE, r * .3) } // the bright yellow feelers are how one knows it
    }))(C(0x3c2458), C(0x8a5230), C(0xb8a23a))},
  {id: 'emerald', latin: 'Paraphidippus aurantius', name: 'Emerald jumper', ring: 0x25b865, skin: [0x1c2e10, .34, .55], jaws: 0xffffff,
    dye: ((green, gold, orange, tan, rings = ringed(tan, SOOT, [[[.55, .8]], [[.3, .6], [.85, 1.1]], [[.35, .6]]])) => ({
      head(o, p, n, r) { o.copy(tan).lerp(SOOT, r * .3).lerp(shine(green, gold, p, r), ramp(n.y, .15, .5)).lerp(orange, .9 * band(n.y, .05, .3, .1)).lerp(CREAM, ramp(-p.y, .2, 1.2)) },
      tail(o, p, n, r) {
        const s = abs(p.x), side = n.y + ragged(p) * .3, edge = max(band(side, .02, .3, .08), band(p.z, -2.3, -1.2, .2))
        o.copy(shine(green, gold, p, r)).lerp(BLACK, .85 * ramp(-p.z, 9.6, 11)).lerp(WHITE, max(spot(s, p.z, 1.15, -4.6, .3, .34), spot(s, p.z, 1.3, -6.5, .34, .4), spot(s, p.z, 1.35, -8.3, .5, .5), spot(s, p.z, 1.1, -10, .4, .45))).lerp(tan, 1 - ramp(side, -.1, .05)).lerp(SOOT, (1 - ramp(side, -.1, .05)) * r * .6).lerp(orange, edge * (1 - ramp(-p.z, 9.5, 11)))
      },
      leg(o, p, n, r, part) { rings(o, p, n, r, part); o.lerp(r > .6 ? CREAM : SOOT, .3) },
      palp(o, p, n, r) { o.copy(CREAM).lerp(tan, r) }
    }))(C(0x23520f), C(0x7d8420), C(0xd86a1c), C(0x8a6238))},
  {id: 'waver', latin: 'Saitis barbipes', name: 'Hairy-legged jumper', ring: 0xffb9a0, skin: [0x2a1f1a, .55, 0], jaws: 0x5a4a40,
    dye: ((rust, grey, brown, rings = ringed(grey, SOOT, [[[.3, .5], [.8, 1.1]], [[.35, .55], [.85, 1.1]], [[.3, .5]]])) => ({
      head(o, p, n, r) { o.copy(brown).lerp(grey, r * .5).lerp(rust, ramp(p.z, 4.2, 5.4) * ramp(p.y, -.4, .5)).lerp(WHITE, max(ramp(-p.y, .4, 1.4) * .8, .8 * spot(p.x, p.z, 0, 1, .7, 1.6) * ramp(n.y, .3, .7))) },
      tail(o, p, n, r) { const s = abs(p.x) + ragged(p); o.copy(SOOT).lerp(brown, r * .5).lerp(CREAM, max(1 - ramp(s, .75, 1.15), ramp(s, 2.7, 3.2)) * (.65 + .35 * r)) },
      // The third pair is orange and black with a white tip, and it is held up like a flag.
      leg(o, p, n, r, part) { if (part.row !== 2) { rings(o, p, n, r, part); o.lerp(WHITE, r * .4) } else o.copy(rust).lerp(BLACK, part.bone === 1 ? ramp(part.t, .25, .5) : part.bone === 2 ? 1 : .2 * r).lerp(WHITE, part.bone === 2 ? ramp(part.t, .5, .7) : 0) },
      palp(o, p, n, r) { o.copy(WHITE).lerp(grey, r * .5) }
    }))(C(0xd4541c), C(0xa89c8c), C(0x5a4334))},
  {id: 'leaf', latin: 'Portia fimbriata', name: 'Fringed jumper', ring: 0xa9a2b5, skin: [0x2a1f18, .7, 0], jaws: 0x4a3a2c,
    dye: ((bark, dust, moss, rings = ringed(bark, dust, [[[.2, .36], [.7, .86]], [[.1, .24], [.55, .7]], [[.2, .4]]])) => ({
      head(o, p, n, r) { o.copy(bark).lerp(dust, mottle(p, r)).lerp(WHITE, .95 * max(band(p.y, -1.5, -.7, .2) * ramp(abs(p.x), 2.6, 3.2), spot(p.x, p.z, 0, .4, .55, 1.5) * ramp(n.y, .2, .6))) },
      tail(o, p, n, r) { const s = abs(p.x); o.copy(bark).lerp(dust, mottle(p, r)).lerp(moss, .4 * band(s, 1.4, 2.6)).lerp(WHITE, .9 * max(spot(s, p.z, 1.5, -4.3, .4, .5), spot(s, p.z, 1.1, -9, .35, .4), band(p.z, -1.9, -1.2, .2) * ramp(n.y, .2, .5))) },
      leg(o, p, n, r, part) { rings(o, p, n, r, part); o.lerp(SOOT, r * .45) },
      palp(o, p, n, r) { o.copy(dust).lerp(WHITE, r * .6) }
    }))(C(0x4a3424), C(0x9c8468), C(0x3a2a20))},
  // The three special coats are rewards, never used for a species in the field notes.
  {id: 'wildfire', name: 'Wildfire', ring: 0xff5736, skin: [0x341124, .42, .28], jaws: 0xff9236,
    dye: ((coal, red, fire) => ({
      head(o, p, n, r) {
        const brow = p.z - abs(p.x) * .5 + ragged(p)
        o.copy(coal).lerp(red, ramp(brow, 1.2, 4.2)).lerp(fire, band(brow, 4.8, 6.1) * (.65 + r * .35))
      },
      tail(o, p, n, r) {
        // Three curling chevrons with hot tips, like flames climbing the back.
        const x = abs(p.x), z = p.z + x * .86 + ragged(p), top = ramp(n.y, -.5, .25)
        const blaze = max(band(z, -3.5, -1.4), band(z, -6.7, -4.7), band(z, -9.6, -8))
        o.copy(coal).lerp(red, top * (.12 + .88 * blaze)).lerp(fire, top * blaze * (1 - ramp(x, .45, 2.9)) * (.75 + .25 * r))
      },
      leg(o, p, n, r, {bone, t}) { o.copy(coal).lerp(red, bone === 1 ? .8 : .25).lerp(fire, band(t, .63, .88, .09)) },
      palp(o, p, n, r) { o.copy(red).lerp(fire, r) }
    }))(C(0x38142f), C(0xe02432), C(0xffb533))},
  {id: 'moonveil', name: 'Moonveil', ring: 0xbbacff, skin: [0x252451, .38, .4], jaws: 0xb2deff,
    dye: ((night, lilac, ice) => ({
      head(o, p, n, r) {
        const edge = abs(p.x) + ragged(p)
        o.copy(night).lerp(lilac, max(ramp(edge, 1.6, 3.6), .9 * ramp(p.z, 3.4, 7.3))).lerp(ice, ramp(-p.y, -.1, 1.4))
      },
      tail(o, p, n, r) {
        const x = abs(p.x), z = p.z + ragged(p) * .5
        const moon = spot(x, z, 0, -6.3, 3.1, 3.4) * (1 - spot(x, z, 0, -4.8, 2.65, 2.5))
        const stars = max(spot(x, z, 1.9, -3.1, .5, .52), spot(x, z, 1.2, -10.6, .38, .4), spot(x, z, 0, -5, .57, .62))
        o.copy(night).lerp(lilac, .7 * ramp(x, 2.4, 4.2)).lerp(ice, max(moon, stars) * ramp(n.y, 0, .36))
      },
      leg(o, p, n, r, {bone, t}) { o.copy(night).lerp(lilac, bone === 2 ? .7 : .65 * r).lerp(ice, band(t, .1, .45, .08)) },
      palp(o, p, n, r) { o.copy(ice).lerp(lilac, r * .4) }
    }))(C(0x211955), C(0x9c87eb), C(0xd6f5ff))},
  {id: 'sun-crown', name: 'Sun crown', ring: 0xffc34f, skin: [0x17413c, .31, .48], jaws: 0xffd559,
    dye: ((jade, amber, gold) => ({
      head(o, p, n, r) {
        const edge = p.z - 1.3 * abs(sin(p.x * 1.44)) + ragged(p)
        o.copy(jade).lerp(shine(amber, gold, p, r), ramp(edge, .75, 1.25)).lerp(CREAM, band(edge, 1.1, 1.65))
      },
      tail(o, p, n, r) {
        // The eight rays alternate in length so the sun reads even from across the table.
        const x = abs(p.x), z = (p.z + 6.6) * .8, radius = hypot(x, z)
        const rays = max(band(x, -1, .45, .16), band(abs(z), -1, .45, .16), band(abs(abs(z) - x), -1, .51, .18) * (1 - ramp(radius, 2.55, 3.05)))
        const sun = max(1 - ramp(radius, 1.45, 1.8), rays) * ramp(n.y, -.05, .4)
        o.copy(jade).lerp(shine(amber, gold, p, r), sun).lerp(WHITE, .87 * sun * (1 - ramp(radius, .3, 1.4)))
      },
      leg(o, p, n, r, {bone, t}) { o.copy(jade).lerp(shine(amber, gold, p, r), bone === 0 ? 1 : band(t, .42, .84, .09)) },
      palp(o, p, n, r) { o.copy(amber).lerp(gold, r) }
    }))(C(0x09504e), C(0xea8521), C(0xffdc67))}
]
export const SPECIES = COATS.filter(c => c.latin)
// Scales that shimmer: the colour wanders from one to the other along the body.
const sheen = new T.Color()
function shine(a, b, p, r) { return sheen.copy(a).lerp(b, .5 + .5 * sin(p.z * .9 + p.x * .8 + p.y * 1.3)).multiplyScalar(.75 + r * .6) }
function mottle(p, r) { return ramp(sin(p.x * 3.1 + 1.3 * sin(p.z * 1.7)) + sin(p.z * 3.7 + p.y * 2.9) + r * 1.4, .3, 1.7) }

// Coats are one-based. Before a rival has picked a colour, keep the original fallback species.
export const coat = n => n ? COATS[(n + COATS.length - 1) % COATS.length] : SPECIES.at(-1)
// Lets the player's own spider wear one of them for a while, for the notebook. The hairs change over one after the other.
// Accent individual tufts on the player's abdomen, in the same local millimetres as the coat.
const accents = [null, C(0xffc24c), C(0x49eadf), C(0xff6486)]
export function accent(mark, g, into) {
  if (!accents[mark] || g.userData.part.is !== 'tail') return
  const root = g.attributes.root.array, normal = g.attributes.normalDir.array, ink = accents[mark]
  for (let i = 0; i < into.length; i += 3) {
    const x = abs(root[i]), z = -root[i + 2] - 7
    const d = mark === 1 ? x / 1.8 + abs(z) / 2.4
      : mark === 2 ? Math.min(hypot(x - 1.24, z + .8), hypot(x, z - 1.35)) / .86
      : Math.min(hypot(x - .88, z + .7) / 1.25, (x + abs(z - .35) * .92) / 1.8)
    const coverage = (1 - ramp(d, .84, 1.14)) * ramp(normal[i + 1], .05, .55)
    if (coverage) tone.fromArray(into, i).lerp(ink, coverage * .94).toArray(into, i)
  }
}
export function createWardrobe(spider) {
  let marking = 0
  let list = null, on = 0, k = 1; const skins = [spider.hide, spider.pale, spider.jaw], own = skins.map(m => m.color.clone()), old = own.map(c => c.clone()), next = own.map(c => c.clone()), feel = [spider.hide.roughness, spider.hide.metalness], was = [...feel], will = [...feel]
  return {
    get still() { return k >= 1 }, get worn() { return on },
    get appearance() { return on + marking * 32 },
    wear(n, mark = 0) {
      if (n === on && mark === marking) return
      on = n; marking = mark; k = 0
      if (!list) { const all = new Set(); spider.root.traverse(o => { if (o.geometry?.isInstancedBufferGeometry && o.geometry.userData.part) all.add(o.geometry) }); list = [...all].map(g => { const now = g.attributes.tint.array; return {g, own: now.slice(), from: now.slice(), to: now.slice()} }) }
      const kind = n && coat(n)
      for (const p of list) {
        p.from.set(p.g.attributes.tint.array)
        if (!kind || !dye(kind, p.g, p.to)) p.to.set(p.own)
        if (mark) accent(mark, p.g, p.to)
      }
      skins.forEach((m, i) => { old[i].copy(m.color); if (!kind) next[i].copy(own[i]); else if (i < 2) next[i].set(kind.skin[0]).multiplyScalar(i ? 1.6 : 1); else next[i].set(kind.jaws) }); was[0] = spider.hide.roughness; was[1] = spider.hide.metalness; will[0] = kind ? kind.skin[1] : feel[0]; will[1] = kind ? kind.skin[2] : feel[1]
    },
    update(dt) {
      if (k >= 1) return; k = Math.min(1, k + dt / .7); const e = ramp(k, 0, 1)
      for (const {g, from, to} of list) { const {tint, shape} = g.attributes, a = tint.array; for (let i = 0; i < a.length; i += 3) { const s = ramp(k * 1.7 - shape.array[i + 2] * .7, 0, 1); a[i] = from[i] + (to[i] - from[i]) * s; a[i + 1] = from[i + 1] + (to[i + 1] - from[i + 1]) * s; a[i + 2] = from[i + 2] + (to[i + 2] - from[i + 2]) * s } tint.needsUpdate = true }
      skins.forEach((m, i) => m.color.lerpColors(old[i], next[i], e)); spider.hide.roughness = lerp(was[0], will[0], e); spider.hide.metalness = lerp(was[1], will[1], e)
    }}
}
// Dyes all hairs of one piece. `g` says in its userData which piece that is, `into` are three numbers for each hair.
const at = new T.Vector3(), up = new T.Vector3(), tone = new T.Color()
export function dye(kind, g, into) {
  const {part} = g.userData, paint = kind.dye[part.is], root = g.attributes.root.array, normal = g.attributes.normalDir.array, shape = g.attributes.shape.array
  if (!paint) return false
  for (let i = 0; i < into.length; i += 3) {
    const r = shape[i + 2] * 7.13 % 1; at.fromArray(root, i); up.fromArray(normal, i); if (part.long) part.t = at.y / part.long
    paint(tone, at, up, r, part); const k = lerp(.82, 1.12, shape[i + 2] * 3.7 % 1); into[i] = tone.r * k; into[i + 1] = tone.g * k; into[i + 2] = tone.b * k
  }
  return true
}
