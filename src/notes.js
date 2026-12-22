// Field notes: true things about jumping spiders. Most are earned by doing the thing they explain. The ones
// marked `quiet` turn up by themselves, in a calm moment. Every figure comes from the source named with it.
//
// `shot` is where the camera goes in the notebook, in body millimetres from the
// spider: [angle from its face in radians, height, distance, look at z, look at y]. Some pages show their fact
// happening: see STORIES in show.js. `now` is only said there, not on the card during a round.
export const NOTES = [
  {id: 'eight', figure: '8 eyes', title: 'Looking everywhere', how: 'Stand still and let it look at you.', shot: [.12, 3, 27, 7, 1],
    text: 'The two big eyes see sharp detail. The other six watch for anything that moves. Together they see nearly all the way around, so it is very hard to sneak up on one from behind.',
    source: 'Wikipedia, Jumping spider: Vision'},
  {id: 'window', figure: 'Hidden tubes', title: 'It looks around on the inside', how: 'Look through its eyes.', shot: [.62, 13, 25, 5, 1],
    text: 'The big eyes never turn. Behind each one hangs a long tube, and six muscles swing it about inside the head. In newly hatched babies you can see it through the skin.',
    source: 'Land 1969, and Roessler et al. 2022'},
  {id: 'ruler', figure: '4 layers', title: 'Blur is a ruler', how: 'Catch a fly in mid air.', shot: [.5, 4, 24, 7, 1],
    text: 'Each big eye has four layers of light cells. Green light is sharp on one and blurry on the next. How blurry it is tells the spider how far to jump.',
    source: 'Nagata et al. 2012, Science'},
  {id: 'pump', figure: 'No muscle', title: 'Legs that blow up', how: 'Make your first pounce.', shot: [.95, 11, 38, 2, -1],
    text: 'Two joints in every leg have no muscle to straighten them. The spider pumps fluid in instead, and the leg unrolls like a party blower. Let the pressure out and it folds.', now: 'Watch.',
    source: 'Parry and Brown 1959, J. Exp. Biology'},
  {id: 'push', figure: '21 ms', title: 'Faster than a blink', how: 'Pounce 5 centimetres or more.', shot: [1.75, 5, 42, -3, -1],
    text: 'That is how long the back legs need to snap straight for a 6 centimetre jump. The push is almost 5 times as strong as gravity.', now: 'Here it is again, much slower.',
    source: 'Nabawy et al. 2018, Scientific Reports'},
  {id: 'wave', figure: 'Stop!', title: 'Front legs in the air', how: 'Stand still until it waves.', shot: [.3, 4, 38, 6, 2],
    text: 'When two of these spiders meet, they lift their front legs and wave them. It works like a stop sign: that is close enough. This one is waving at you.',
    source: 'Wikipedia, Phidippus californicus'},
  {id: 'line', figure: '1 thread', title: 'The safety line', how: 'Fall off the table.', shot: [2.75, 9, 38, -8, 0],
    text: 'The silk does not pull it along. It glues the thread down before it jumps, in case it misses. Then it hangs there, turns around and climbs back up, winding in the thread as it goes.',
    source: 'Hill 2006, Targeted jumps by salticid spiders'},
  {id: 'brake', figure: '45 ms', title: 'Silk brakes', how: 'Pounce down from something high.', shot: [2.4, 14, 42, -4, 0],
    text: 'Near the end of a long jump it brakes on its own thread, in as little as 45 thousandths of a second. That swings the body level, with all eight legs held out to grab.',
    source: 'Hill 2006, Targeted jumps by salticid spiders'},
  {id: 'grip', figure: '173 times', title: 'Feet that hold on', how: 'Walk upside down.', shot: [.8, 1, 30, 4, -4],
    text: 'The feet end in hairs that split into about 624,000 tiny tips. A small cousin of this spider could hold 173 times its own weight. No glue, no suction.',
    source: 'Kesel et al. 2004, Smart Materials and Structures'},
  {id: 'curl', figure: 'Out of pressure', title: 'Why dead spiders curl up', how: 'Get swatted.', shot: [.95, 11, 38, 2, -1],
    text: 'Muscles pull the legs in. Blood pressure pushes them out. When it dies, only the pull is left. Engineers once turned a dead spider into a gripper that opens with a puff of air.',
    source: 'Yap et al. 2022, Advanced Science'},
  {id: 'hear', figure: '3 metres', title: 'Hearing with hair', how: 'Dodge the swatter.', shot: [.9, 5, 30, 6, 0],
    text: 'It has no ears. Hairs on its legs feel sound shake the air, even from about 3 metres away. A low hum makes it freeze on the spot.',
    source: 'Shamble et al. 2016, Current Biology'},
  {id: 'sleep', figure: 'Dreams?', title: 'Twitching at night', how: 'Last until the alarm.', shot: [.8, 12, 36, 2, -1],
    text: 'Resting at night, young jumping spiders pull in their legs. About every 17 minutes their eyes start to flicker and their legs twitch, a lot like us when we dream. Nobody knows yet if they do.',
    source: 'Roessler et al. 2022, PNAS'},
  {id: 'fly', figure: '14 ms', title: 'Why flies get away', how: 'Scare a fly off.', shot: [.25, 3, 30, 8, 0],
    text: 'Houseflies and their relatives are off the ground within 14 thousandths of a second. Running at one is no use. Creep up slowly, then jump.',
    source: 'Yarger et al. 2021, Proc. Royal Society B'},
  {id: 'nest', figure: 'Silk bed', title: 'A sleeping bag it makes itself', how: 'Take cover from the swatter.', shot: [2.4, 12, 36, -5, 0],
    text: 'Hiding is what the real ones do. A regal jumping spider spins itself a silk nest to sleep in at night, often tucked away in a palm leaf.',
    source: 'Wikipedia, Phidippus regius'},
  {id: 'hang', figure: 'All night', title: 'Asleep on a string', how: 'Fall off the table a second time.', shot: [1.9, 8, 40, -3, 0],
    text: 'Some jumping spiders spend the night hanging in the air from one thread. A hunter on foot, like an ant, may never find them up there.',
    source: 'Roessler et al. 2021, Frontiers in Zoology'},
  {id: 'high', figure: '6,700 metres', title: 'The spider on Everest', how: 'Climb to the top of something tall.', shot: [-1.1, 1, 36, 2, 1],
    text: 'In 1924 climbers on Mount Everest found small jumping spiders at 6,700 metres. The name they got, omnisuperstes, means standing above everything.',
    source: 'Wikipedia, Euophrys omnisuperstes'},
  {id: 'many', figure: '1 in 8', title: 'A huge family', how: 'Catch 8 flies in one round.', shot: [-.5, 6, 32, 4, 0],
    text: 'Pick any kind of spider in the world, and one time in eight it is a jumping spider. There are about 7,000 kinds of them.',
    source: 'Wikipedia, Jumping spider'},
  {id: 'blue', figure: 'Blue blood', title: 'Copper, not iron', how: 'Get swatted a second time.', shot: [1.3, 14, 34, -4, 0],
    text: 'Your blood carries oxygen with iron, which makes it red. Spider blood uses copper instead, and turns blue when it is full of oxygen.',
    source: 'Wikipedia, Hemocyanin'},
  {id: 'plan', quiet: true, figure: '15 kinds', title: 'It plans its route', how: 'Keep playing. This one turns up by itself.', shot: [.4, 3, 26, 7, 1],
    text: 'From the top of a tower, spiders could see a meal but not reach it. They had to climb down, lose sight of it, and pick the right one of two paths. All 15 kinds that were tested could do it.',
    source: 'Cross and Jackson 2016, J. Exp. Analysis of Behavior'},
  {id: 'milk', quiet: true, figure: '4 times', title: 'Spider milk', how: 'Keep playing. This one turns up by itself.', shot: [1.7, 6, 36, -4, -1],
    text: 'One jumping spider that looks like an ant feeds her babies milk. It has about 4 times the protein of cow milk, and they drink it for weeks.',
    source: 'Chen et al. 2018, Science'},
  {id: 'baby', quiet: true, figure: '8,000 cells', title: 'Born with grown-up eyes', how: 'Keep playing. This one turns up by itself.', shot: [-.15, 2, 22, 8, 1],
    text: 'A baby jumping spider starts life with all the light cells it will ever have, about 8,000. They are tiny and packed tight, and grow as it grows.',
    source: 'Gote et al. 2019, Vision Research'},
  {id: 'moves', quiet: true, figure: 'Just dots', title: 'It knows what is alive', how: 'Keep playing. This one turns up by itself.', shot: [.3, 4, 26, 7, 1],
    text: 'Shown nothing but moving dots, jumping spiders could tell a living walk from random motion. Then they turned to get a better look at the strange one.',
    source: 'De Agro et al. 2021, PLOS Biology'},
  {id: 'greens', quiet: true, figure: '9 bites in 10', title: 'The one that eats its greens', how: 'Keep playing. This one turns up by itself.', shot: [-.9, 5, 32, 4, 0],
    text: 'Bagheera kiplingi lives in acacia trees and mostly eats the tips of the leaves. In Mexico they are about 90 percent of its food. Ants guard them, so it dodges.',
    source: 'Meehan et al. 2009, Current Biology'},
  {id: 'space', quiet: true, figure: '100 days', title: 'A spider in space', how: 'Keep playing. This one turns up by itself.', shot: [2.8, 7, 42, -2, 0], pose: 'ready',
    text: 'Nefertiti the jumping spider spent 100 days in space in 2012. A leap that never comes down is no way to catch a fly, so she changed how she hunted, and still caught them.',
    source: 'University of Colorado Boulder, 2012'}
]
// One line per jump, on the panel with the numbers: what is happening right then.
export const JUMPS = [
  'Only the two back pairs of legs push.', // Nabawy et al. 2018
  'A silk thread is already glued down behind you.', // Hill 2006
  'How blurry the fly looks tells you how far it is.', // Nagata et al. 2012
  'In the air you tip back, belly to the target.', // Hill 2006
  'Near the end you brake on your own thread.', // Hill 2006
  'All eight legs reach out for the catch.', // Hill 2006
  'Fluid pressed into the legs helps to straighten them.', // Parry and Brown 1959
  'Once your feet let go, only gravity steers.', // Nabawy et al. 2018
  'Longer jumps start steeper.' // Nabawy et al. 2018
]
const KEY = 'spider-notes'
let have = null
// What a page of the notebook says. The card during a round has only `text`.
export const told = n => n.now ? n.text + ' ' + n.now : n.text
export const found = () => { if (!have) try { have = new Set((JSON.parse(localStorage.getItem(KEY)) || []).filter(id => NOTES.some(n => n.id === id))) } catch { have = new Set() } return have }
export function find(id) {
  if (found().has(id)) return null
  have.add(id); try { localStorage.setItem(KEY, JSON.stringify([...have])) } catch {}
  return NOTES.find(n => n.id === id)
}
