// Whoever holds the swatter. A grown-up in shirt sleeves and slippers, at breakfast, who notices the spider.
//   const cook = createCook({scene, renderer, swatter, room})   // the tool from createSwatter, or the open kitchen's wrapper round it; `room` is what they stand in and vanish with
//   cook.update(dt)                                        // every frame, after swatter.update
//   cook.dispose()                                         // any time, also while it still loads
// The cook only reads the swatter. Phase, time, place and turn stay the game's, and so do the blow and the warning.
// Until everything is there, and if anything is missing, the game looks exactly as it does without a cook.
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {get} from '../fetch.js'
import {PHONE} from '../phone.js'
import {createActor} from './actor.js'
import {fourBones} from './bones.js'
import {solid} from './plan.js'
import {createLooks, loadLooks} from './looks.js'
import {loadProbes} from './probes.js'
import {createProp} from './prop.js'
import {createCast, createShade, createSoles} from './shade.js'
export const TO_SUN = [-.362405, .453990, -.813975] // public/data/level.json; `toSun` overrides it
const breathe = () => new Promise(r => setTimeout(r)), CASTS = new Set(['arms', 'shirt']), REACH = {arms: ['Spine2', .95], shirt: ['Spine1', .8], tee: ['Spine2', .4], head: ['Head', .3], hair: ['Head', .3], trousers: ['Pelvis', 1.05], felt: ['Pelvis', 1.3], sole: ['Pelvis', 1.3], cuff: ['Pelvis', 1.3], sock: ['Pelvis', 1.3], mug: ['L_Hand', .2], coffee: ['L_Hand', .2]} // around which joint, m

export function createCook({scene, renderer, swatter, room = scene, phone = PHONE, toSun = TO_SUN, random, lean = () => phone}) {
  let gone = false, cook = null; const undo = []; let swept = false, building = false; const alive = () => !gone, from = 'data/cook/' + (phone ? 'phone/' : ''), at = p => new URL(p, document.baseURI).href
  const sweep = () => { swept = true; while (undo.length) try { undo.pop()() } catch (e) { console.warn(e) } }
  async function load() {
    const [file, probes] = await Promise.all([get(at(from + 'cook.glb'), {priority: 'low'}), loadProbes(at('data/cook/probes.bin')).then(p => { if (swept) p.dispose(); else undo.push(p.dispose); return p })]); if (gone) return false
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(file, ''); if (gone) return false
    await breathe(); const pictures = await loadLooks({renderer, from, alive, breathe}); if (gone) { for (const t of Object.values(pictures)) t.dispose(); return false }
    const sun = new T.Vector3(...toSun).normalize(), shade = createShade(renderer, sun, phone ? 512 : 1024), looks = createLooks(pictures, {toSun: sun, self: shade.uniforms, probes: probes.uniforms}); undo.push(shade.dispose, looks.dispose)
    const actor = createActor(gltf, swatter, {random}), prop = createProp(swatter, looks.tool), soles = createSoles(), cast = createCast(scene, shade, phone ? 5 : 9), group = new T.Group(); group.name = 'cook'; undo.push(cast.dispose, soles.dispose, prop.dispose)
    group.add(actor.body.root, prop.group, soles.group, cast.group); const skins = []
    const depth = fourBones(new T.MeshDepthMaterial({depthPacking: T.RGBADepthPacking}), 'cook depth'); undo.push(() => depth.dispose())
    let bones = null; const same = (a, b) => a.bones.length === b.bones.length && a.bones.every((x, i) => x === b.bones[i]) && a.boneInverses.every((x, i) => x.equals(b.boneInverses[i]))
    actor.body.root.traverse(o => {
      if (!o.isMesh) return
      // One skeleton for all of the clothes, so that it is worked out once and not a dozen times.
      if (o.isSkinnedMesh) { bones ??= o.skeleton; if (o.skeleton !== bones && same(o.skeleton, bones)) { o.skeleton.dispose(); o.skeleton = bones } }
      const name = LOOK(o.name); o.material.dispose?.(); o.material = looks.materials[name]; o.receiveShadow = true; o.castShadow = CASTS.has(name); if (o.castShadow && o.isSkinnedMesh) o.customDepthMaterial = depth; o.boundingSphere = new T.Sphere(new T.Vector3(), REACH[name][1]); skins.push([o, REACH[name][0]]); if (name !== 'coffee' && name !== 'hair') shade.add(o); undo.push(() => { o.geometry.dispose(); o.skeleton?.dispose() })
    })
    for (const o of prop.group.children) shade.add(o)
    cook = {actor, prop, soles, cast, group, looks, shade, skins, shown: 0}; actor.update(0); place()
    // The shaders are built for the kind of picture the game draws into, with the kitchen's lights, before anybody is to be seen.
    const eye = new T.PerspectiveCamera(), like = new T.WebGLRenderTarget(4, 4, {type: T.HalfFloatType}), was = renderer.getRenderTarget(); renderer.setRenderTarget(like); let built; building = true; try { built = renderer.compileAsync(group, eye, scene) } finally { renderer.setRenderTarget(was) }
    await built.finally(() => { building = false; like.dispose() }); if (gone) return false
    room.add(group); undo.push(() => group.removeFromParent()); prop.take(); cook.on = true; return true
  }
  const LOOK = name => Object.keys(REACH).find(k => name === k || name.startsWith(k + '_')) ?? 'shirt', middle = new T.Vector3(), v = new T.Vector3()
  function place() {
    const {actor, prop, soles, cast, looks, skins} = cook; cast.follow(cook.shown); prop.follow(actor.prop, actor.rise); soles.follow(actor.ground.feet, cook.shown); looks.shown.value = cook.shown
    for (const [o, joint] of skins) o.worldToLocal(actor.body.at(joint, o.boundingSphere.center))
  }
  let turn = false; const shoes = []
  const ready = load().then(ok => { if (!ok) sweep(); return ok }, e => { sweep(); cook = null; if (gone) return false; throw e }); ready.catch(() => {})
  return {
    ready,
    update(dt) {
      if (gone || !cook?.on) return
      cook.actor.update(dt); cook.shown = Math.min(1, cook.shown + Math.min(dt, .1) * 1.6); place(); cook.group.updateMatrixWorld(true)
      // A phone, and a computer that hardly keeps up, takes the cook's sun picture every other frame, and every frame in the blow.
      if (!lean() || (turn = !turn) || swatter.phase === 'slam') cook.shade.shoot(cook.actor.body.at('Spine1', middle).lerp(cook.actor.body.at('Pelvis', v), .5))
    },
    // While the shaders are being built, three.js still asks for them: then `ready` clears up right after.
    dispose() { if (gone) return; gone = true; if (!building) sweep(); cook = null },
    // Where the slippers stand, for whoever walks on the floor. Nothing while nobody is there or the kitchen is out of sight.
    get shoes() { return solid(cook?.on && room.visible ? cook.actor.ground.feet : [], shoes) },
    get view() { return cook } // for the preview and the tests
  }
}
