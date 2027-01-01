import {REMIX} from './remix.config.ts'

export type NoteShot = [turn: number, height: number, away: number, z: number, y: number]
export interface Note {
  id: string
  figure: string
  title: string
  how: string
  shot: NoteShot
  text: string
  now?: string
  source: string
  quiet?: boolean
  coat?: number
  pose?: 'ready'
}

export const NOTES: Note[] = (
  [
    {
      id: 'eight',
      figure: '8 eyes',
      title: 'Looking everywhere',
      how: 'Stand still and let it look at you.',
      shot: [0.12, 3, 27, 7, 1],
      text: 'The two big eyes see sharp detail. The other six watch for anything that moves. Together they see nearly all the way around, so it is very hard to sneak up on one from behind.',
      source: 'Wikipedia, Jumping spider: Vision',
    },
    {
      id: 'window',
      figure: 'Hidden tubes',
      title: 'It looks around on the inside',
      how: 'Look through its eyes.',
      shot: [0.62, 13, 25, 5, 1],
      text: 'The big eyes never turn. Behind each one hangs a long tube, and six muscles swing it about inside the head. In newly hatched babies you can see it through the skin.',
      source: 'Land 1969, and Roessler et al. 2022',
    },
    {
      id: 'ruler',
      figure: '4 layers',
      title: 'Blur is a ruler',
      how: 'Catch a fly in mid air.',
      shot: [0.5, 4, 24, 7, 1],
      text: 'Each big eye has four layers of light cells. Green light is sharp on one and blurry on the next. How blurry it is tells the spider how far to jump.',
      source: 'Nagata et al. 2012, Science',
    },
    {
      id: 'pump',
      figure: 'No muscle',
      title: 'Legs that blow up',
      how: 'Make your first pounce.',
      shot: [0.95, 11, 38, 2, -1],
      text: 'Two joints in every leg have no muscle to straighten them. The spider pumps fluid in instead, and the leg unrolls like a party blower. Let the pressure out and it folds.',
      now: 'Watch.',
      source: 'Parry and Brown 1959, J. Exp. Biology',
    },
    {
      id: 'push',
      figure: '21 ms',
      title: 'Faster than a blink',
      how: 'Pounce 5 centimetres or more.',
      shot: [1.75, 5, 42, -3, -1],
      text: 'That is how long the back legs need to snap straight for a 6 centimetre jump. The push is almost 5 times as strong as gravity.',
      now: 'Here it is again, much slower.',
      source: 'Nabawy et al. 2018, Scientific Reports',
    },
    {
      id: 'wave',
      figure: 'Stop!',
      title: 'Front legs in the air',
      how: 'Stand still until it waves.',
      shot: [0.3, 4, 38, 6, 2],
      text: 'When two of these spiders meet, they lift their front legs and wave them. It works like a stop sign: that is close enough. This one is waving at you.',
      source: 'Wikipedia, Phidippus californicus',
    },
    {
      id: 'line',
      figure: '1 thread',
      title: 'The safety line',
      how: 'Fall off the table.',
      shot: [2.75, 9, 38, -8, 0],
      text: 'The silk does not pull it along. It glues the thread down before it jumps, in case it misses. Then it hangs there, turns around and climbs back up, winding in the thread as it goes.',
      source: 'Hill 2006, Targeted jumps by salticid spiders',
    },
    {
      id: 'brake',
      figure: '45 ms',
      title: 'Silk brakes',
      how: 'Pounce down from something high.',
      shot: [2.4, 14, 42, -4, 0],
      text: 'Near the end of a long jump it brakes on its own thread, in as little as 45 thousandths of a second. That swings the body level, with all eight legs held out to grab.',
      source: 'Hill 2006, Targeted jumps by salticid spiders',
    },
    {
      id: 'grip',
      figure: '173 times',
      title: 'Feet that hold on',
      how: 'Walk upside down.',
      shot: [0.8, 1, 30, 4, -4],
      text: 'The feet end in hairs that split into about 624,000 tiny tips. A small cousin of this spider could hold 173 times its own weight. No glue, no suction.',
      source: 'Kesel et al. 2004, Smart Materials and Structures',
    },
    {
      id: 'curl',
      figure: 'Out of pressure',
      title: 'Why dead spiders curl up',
      how: 'Get swatted.',
      shot: [0.95, 11, 38, 2, -1],
      text: 'Muscles pull the legs in. Blood pressure pushes them out. When it dies, only the pull is left. Engineers once turned a dead spider into a gripper that opens with a puff of air.',
      source: 'Yap et al. 2022, Advanced Science',
    },
    {
      id: 'hear',
      figure: '3 metres',
      title: 'Hearing with hair',
      how: 'Dodge the swatter.',
      shot: [0.9, 5, 30, 6, 0],
      text: 'It has no ears. Hairs on its legs feel sound shake the air, even from about 3 metres away. A low hum makes it freeze on the spot.',
      source: 'Shamble et al. 2016, Current Biology',
    },
    {
      id: 'sleep',
      figure: 'Dreams?',
      title: 'Twitching at night',
      how: 'Last until the alarm.',
      shot: [0.8, 12, 36, 2, -1],
      text: 'At night young jumping spiders pull in their legs. About every 17 minutes their eyes flicker and their legs twitch, like ours when we dream. Nobody knows yet if they do.',
      source: 'Roessler et al. 2022, PNAS',
    },
    {
      id: 'fly',
      figure: '14 ms',
      title: 'Why flies get away',
      how: 'Scare a fly off.',
      shot: [0.25, 3, 30, 8, 0],
      text: 'Houseflies and their relatives are off the ground within 14 thousandths of a second. Running at one is no use. Creep up slowly, then jump.',
      source: 'Yarger et al. 2021, Proc. Royal Society B',
    },
    {
      id: 'nest',
      figure: 'Silk bed',
      title: 'A sleeping bag it makes itself',
      how: 'Take cover from the swatter.',
      shot: [2.4, 12, 36, -5, 0],
      text: 'Hiding is what the real ones do. A regal jumping spider spins itself a silk nest to sleep in at night, often tucked away in a palm leaf.',
      source: 'Wikipedia, Phidippus regius',
    },
    {
      id: 'hang',
      figure: 'All night',
      title: 'Asleep on a string',
      how: 'Fall off the table a second time.',
      shot: [1.9, 8, 40, -3, 0],
      text: 'Some jumping spiders spend the night hanging in the air from one thread. A hunter on foot, like an ant, may never find them up there.',
      source: 'Roessler et al. 2021, Frontiers in Zoology',
    },
    {
      id: 'high',
      figure: '6,700 metres',
      title: 'The spider on Everest',
      how: 'Climb to the top of something tall.',
      shot: [-1.1, 1, 36, 2, 1],
      text: 'In 1924 climbers on Mount Everest found small jumping spiders at 6,700 metres. The name they got, omnisuperstes, means standing above everything.',
      source: 'Wikipedia, Euophrys omnisuperstes',
    },
    {
      id: 'many',
      figure: '1 in 8',
      title: 'A huge family',
      how: 'Catch 8 flies in one round.',
      shot: [-0.5, 6, 32, 4, 0],
      text: 'Pick any kind of spider in the world, and one time in eight it is a jumping spider. There are about 7,000 kinds of them.',
      source: 'Wikipedia, Jumping spider',
    },
    {
      id: 'blue',
      figure: 'Blue blood',
      title: 'Copper, not iron',
      how: 'Get swatted a second time.',
      shot: [1.3, 14, 34, -4, 0],
      text: 'Your blood carries oxygen with iron, which makes it red. Spider blood uses copper instead, and turns blue when it is full of oxygen.',
      source: 'Wikipedia, Hemocyanin',
    },
    {
      id: 'plan',
      quiet: true,
      figure: '15 kinds',
      title: 'It plans its route',
      how: 'Keep playing. This one turns up by itself.',
      shot: [0.4, 3, 26, 7, 1],
      text: 'From the top of a tower, spiders could see a meal but not reach it. They had to climb down, lose sight of it, and pick the right one of two paths. All 15 kinds that were tested could do it.',
      source: 'Cross and Jackson 2016, J. Exp. Analysis of Behavior',
    },
    {
      id: 'milk',
      quiet: true,
      figure: '4 times',
      title: 'Spider milk',
      how: 'Keep playing. This one turns up by itself.',
      shot: [1.7, 6, 36, -4, -1],
      text: 'One jumping spider that looks like an ant feeds her babies milk. It has about 4 times the protein of cow milk, and they drink it for weeks.',
      source: 'Chen et al. 2018, Science',
    },
    {
      id: 'baby',
      quiet: true,
      figure: '8,000 cells',
      title: 'Born with grown-up eyes',
      how: 'Keep playing. This one turns up by itself.',
      shot: [-0.15, 2, 22, 8, 1],
      text: 'A baby jumping spider starts life with all the light cells it will ever have, about 8,000. They are tiny and packed tight, and grow as it grows.',
      source: 'Gote et al. 2019, Vision Research',
    },
    {
      id: 'moves',
      quiet: true,
      figure: 'Just dots',
      title: 'It knows what is alive',
      how: 'Keep playing. This one turns up by itself.',
      shot: [0.3, 4, 26, 7, 1],
      text: 'Shown nothing but moving dots, jumping spiders could tell a living walk from random motion. Then they turned to get a better look at the strange one.',
      source: 'De Agro et al. 2021, PLOS Biology',
    },
    {
      id: 'greens',
      quiet: true,
      figure: '9 bites in 10',
      title: 'The one that eats its greens',
      how: 'Keep playing. This one turns up by itself.',
      shot: [-0.9, 5, 32, 4, 0],
      text: 'Bagheera kiplingi lives in acacia trees and mostly eats the tips of the leaves. In Mexico they are about 90 percent of its food. Ants guard them, so it dodges.',
      source: 'Meehan et al. 2009, Current Biology',
    },
    {
      id: 'space',
      quiet: true,
      figure: '100 days',
      title: 'A spider in space',
      how: 'Keep playing. This one turns up by itself.',
      shot: [2.8, 7, 42, -2, 0],
      pose: 'ready',
      text: 'Nefertiti the jumping spider spent 100 days in space in 2012. A leap that never comes down is no way to catch a fly, so she changed how she hunted, and still caught them.',
      source: 'University of Colorado Boulder, 2012',
    },
    {
      id: 'fighter',
      coat: 1,
      figure: '12 moves',
      title: 'Fighting spider',
      how: 'Black with blue bands that shine like metal. Get close to it in the open kitchen.',
      shot: [2.2, 17, 38, -2, 0],
      text: 'When two males meet they shove and size each other up. Researchers counted 12 different moves in their fights. The nest is two green leaves, riveted together with silk.',
      source: 'Thiania bhamoensis. Raffles Bulletin of Zoology, 2002',
    },
    {
      id: 'redback',
      coat: 2,
      figure: 'Nefertiti',
      title: 'Red-backed jumper',
      how: 'Black, with a bright red back. Get close to it in the open kitchen.',
      shot: [2.4, 17, 38, -3, 0],
      text: 'The spider that spent 100 days in space was one of these. A female wears a black stripe down her red back. On a male it is red all over.',
      source: 'Phidippus johnsoni. Wikipedia, and Space.com 2012',
    },
    {
      id: 'zebra',
      coat: 3,
      figure: 'Next door',
      title: 'Zebra spider',
      how: 'Black and white stripes. Get close to it in the open kitchen.',
      shot: [2.1, 15, 38, -2, 0],
      text: 'You may have one at home. It hunts on garden fences, on the walls of houses and in the corners of window sills. Its Latin name means a leaper from the theatre.',
      source: 'Salticus scenicus. Wikipedia, Zebra spider',
    },
    {
      id: 'green',
      coat: 4,
      figure: '12 mm',
      title: 'Green jumper',
      how: 'Green from head to toe. Get close to it in the open kitchen.',
      shot: [0.75, 13, 36, 3, 0],
      text: 'One of the bigger jumping spiders of Australia. A female wears a red and white mask above her eyes. A male has long white whiskers and a tuft of black hair on top.',
      source: 'Mopsus mormon. Wikipedia',
    },
    {
      id: 'velvet',
      coat: 5,
      figure: 'Copycat',
      title: 'Apache jumper',
      how: 'Orange on top, black legs. Get close to it in the open kitchen.',
      shot: [1.9, 16, 38, -2, 0],
      text: 'It is thought to copy the velvet ant, which is really a wasp without wings and has a very painful sting. Whoever remembers that sting may well keep away from the spider too.',
      source: 'Phidippus apacheanus. Animal Diversity Web',
    },
    {
      id: 'peacock',
      coat: 6,
      figure: '4 mm',
      title: 'Peacock spider',
      how: 'Red and blue green stripes. Get close to it in the open kitchen.',
      shot: [2.5, 18, 36, -3, 0],
      text: 'He is tiny, 4 to 5 millimetres long, and a dancer. For a female he unfolds a bright fan from his back, waves his third pair of legs and makes the ground hum.',
      source: 'Maratus volans. Girard et al. 2011, PLOS ONE',
    },
    {
      id: 'striped',
      coat: 7,
      figure: 'Not guilty',
      title: 'Two-striped jumper',
      how: 'Pale yellow with two red stripes. Get close to it in the open kitchen.',
      shot: [2.3, 18, 37, -3, 0],
      text: 'Since 1999 an email has warned of deadly spiders under toilet seats in Florida. It blames this one, and it is a hoax. The spider lives in Asia and is harmless to people.',
      source: 'Telamonia dimidiata. Wikipedia',
    },
    {
      id: 'ant',
      coat: 8,
      figure: 'Fake ant',
      title: 'Ant-walking jumper',
      how: 'Blue green head, orange red back. Get close to it in the open kitchen.',
      shot: [1.8, 15, 38, -2, 0],
      text: 'It lifts its front legs like the feelers of an ant and bobs its back end. In tests a spider-eating spider never attacked it, only others. A praying mantis was not fooled.',
      source: 'Siler collingwoodi. Zeng et al. 2023, iScience',
    },
    {
      id: 'copper',
      coat: 9,
      figure: '5 mm',
      title: 'Copper sun jumper',
      how: 'Copper and violet, with yellow legs. Get close to it in the open kitchen.',
      shot: [1.6, 13, 36, -1, 0],
      text: 'About as long as a grain of rice, it lives in woods, on cliffs and even on pebble beaches. The yellow feelers of a female stand out against her dark body.',
      source: 'Heliophanus cupreus. Wikipedia',
    },
    {
      id: 'emerald',
      coat: 10,
      figure: 'Which green?',
      title: 'Emerald jumper',
      how: 'Shiny green with an orange edge. Get close to it in the open kitchen.',
      shot: [2.2, 17, 37, -3, 0],
      text: 'Its scales shimmer, so the colour you see depends on where you stand. It rests in a folded leaf lined with silk. How it lives is still mostly a mystery.',
      source: 'Paraphidippus aurantius. Penn State Extension',
    },
    {
      id: 'waver',
      coat: 11,
      figure: 'No red',
      title: 'Hairy-legged jumper',
      how: 'Grey, with one pair of orange legs. Get close to it in the open kitchen.',
      shot: [1.2, 13, 40, 1, -1],
      text: 'The male waves his orange red third legs at females. But the eyes of these spiders have no cells for red. To them it probably looks no different from black.',
      source: 'Saitis barbipes. The Science of Nature, 2022',
    },
    {
      id: 'leaf',
      coat: 12,
      figure: '3 days',
      title: 'Fringed jumper',
      how: 'Brown and grey like a dead leaf. Get close to it in the open kitchen.',
      shot: [0.9, 11, 38, 2, 0],
      text: 'It eats other spiders. It plucks their web with one pattern after another until the owner comes to have a look. One of them kept that up for three days.',
      source: 'Portia fimbriata. Australian Museum, and Wilcox 2002',
    },
  ] satisfies Note[]
).filter(n => REMIX.openKitchen || !n.coat)
export const JUMPS = [
  'Only the two back pairs of legs push.',
  'A silk thread is already glued down behind you.',
  'How blurry the fly looks tells you how far it is.',
  'In the air you tip back, belly to the target.',
  'Near the end you brake on your own thread.',
  'All eight legs reach out for the catch.',
  'Fluid pressed into the legs helps to straighten them.',
  'Once your feet let go, only gravity steers.',
  'Longer jumps start steeper.',
]
const KEY = 'spider-notes'
let have: Set<string> | null = null
export const told = (n: Pick<Note, 'text' | 'now'>) => (n.now ? n.text + ' ' + n.now : n.text)
export const found = (): Set<string> => {
  if (!have)
    try {
      have = new Set(
        ((JSON.parse(localStorage.getItem(KEY)!) as string[] | null) || []).filter(id => NOTES.some(n => n.id === id)),
      )
    } catch {
      have = new Set()
    }
  return have
}
export function find(id: string) {
  if (found().has(id)) return null
  have!.add(id)
  try {
    localStorage.setItem(KEY, JSON.stringify([...have!]))
  } catch {}
  return NOTES.find(n => n.id === id)
}
