import {createHash} from 'node:crypto'
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
const RB = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/0943055db6ec570bcef9f2c8b41c9e5467c808f9/',
  A = 'Assets/Avatars/Adults/Male_Adult_08/',
  M = 'Assets/Animations/all_animations_max_motextr_static/'
const file = (path: string, url: string, role: string) => {
  const b = readFileSync(path)
  return {role, url, bytes: b.length, sha256: createHash('sha256').update(b).digest('hex')}
}
const pictures = [
  'body_color',
  'body_normal',
  'body_specular',
  'head_color',
  'head_normal',
  'head_specular',
  'opacity_color',
].map(n => file(`/tmp/src/${n}.tga`, `${RB}${A}Textures/m014_${n}.tga`, 'picture'))
const clips = [
  ['m_drink_idle', 'standing with a cup, mirrored'],
  ['m_drink_drinking', 'a sip, mirrored'],
  ['m_umbrella_idle_01', 'thumb and closed hand, mirrored'],
].map(([n, use]) => ({...file(`/tmp/src/${n}.fbx`, `${RB}${M}${n}.max.fbx`, 'motion'), use}))
const cloth = Object.entries({
  rough_linen: ['nor_gl', 'rough'],
  denim_fabric_05: ['nor_gl', 'rough'],
  wool_boucle: ['nor_gl', 'rough', 'diff'],
  polar_fleece: ['nor_gl', 'rough'],
}).map(([asset, maps]) => ({
  asset,
  source: 'https://polyhaven.com/a/' + asset,
  provider: 'Poly Haven',
  authors: {colormass: 'Photography', 'Rico Cilliers': 'Processing'},
  license: 'CC0',
  kind: 'texture',
  variant: '1k',
  files: maps.map(m =>
    file(
      `/tmp/cloth/${asset}_${m}_1k.jpg`,
      `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/${asset}/${asset}_${m}_1k.jpg`,
      m,
    ),
  ),
}))
mkdirSync('assets-src/cook', {recursive: true})
writeFileSync(
  'assets-src/cook/sources.json',
  JSON.stringify(
    {
      name: 'The cook',
      sources: [
        {
          asset: 'Male_Adult_08',
          source: 'https://github.com/microsoft/Microsoft-Rocketbox',
          commit: RB.split('/').at(-2),
          provider: 'Microsoft Rocketbox',
          authors: {'Microsoft Corporation': 'Avatar, skeleton, pictures and motion'},
          license: 'MIT',
          kind: 'rigged person',
          files: [
            file('/tmp/src/LICENSE.md', RB + 'LICENSE.md', 'licence'),
            file('/tmp/src/body.fbx', RB + A + 'Export/Male_Adult_08.fbx', 'entry'),
            ...pictures,
            ...clips,
          ],
        },
        ...cloth,
      ],
      made_here: [
        'slippers, socks, cup and coffee, swatter wire and handle: tools/cook/build.py, src/cook/prop.ts',
        'skin_weave (pores): tools/cook/textures.py',
        'the grip of the right hand: tools/cook/grasp.py, kept in tools/cook/grip.json',
        'probes.bin, the light where the cook stands: tools/cook/light.sh, tools/cook/light.py',
      ],
    },
    null,
    2,
  ) + '\n',
)
writeFileSync(
  'public/data/cook/LICENSE-rocketbox.txt',
  'The person in this folder (shape, skeleton, skin, clothes and motion) is adapted from Microsoft Rocketbox, Male_Adult_08:\ngithub.com/microsoft/Microsoft-Rocketbox\n\n' +
    readFileSync('/tmp/src/LICENSE.md', 'utf8').replace(/\r/g, ''),
)
