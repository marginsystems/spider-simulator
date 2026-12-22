// Field notes: true things about jumping spiders. Most are earned by doing the thing they explain. The ones
// marked `quiet` turn up by themselves, in a calm moment. Every figure comes from the source named with it.
//
// `shot` is where the camera goes in the notebook, in body millimetres from the
// spider: [angle from its face in radians, height, distance, look at z, look at y].
export const NOTES = [
  {id: 'eight', figure: '8 eyes', title: 'Looking everywhere', how: 'Stand still and let it look at you.', shot: [.12, 3, 27, 7, 1],
    text: 'The two big ones see detail. The other six watch for movement. Together they see almost all the way around, so it is hard to sneak up on a jumping spider.',
    source: 'Spano et al. 2012, Biology Letters'},
  {id: 'window', figure: '5 degrees', title: 'A tiny sharp window', how: 'Look through its eyes.', shot: [-.3, 2, 20, 8, 1.2],
    text: 'The big eyes see sharply, but only through a window 2 to 5 degrees wide. They are fixed in its head, so it slides the retinas around inside to look at things.',
    source: 'Wikipedia, Jumping spider: Vision'},
  {id: 'ruler', figure: '4 layers', title: 'Blur is a ruler', how: 'Catch a fly in mid air.', shot: [.5, 4, 24, 7, 1],
    text: 'Each big eye has four layers of light cells. Green light is sharp on one and blurry on the next. How blurry it is tells the spider how far to jump.',
    source: 'Nagata et al. 2012, Science'},
  {id: 'pump', figure: '0 muscles', title: 'Legs that pump', how: 'Make your first pounce.', shot: [1.5, 5, 40, -1, -1], pose: 'ready',
    text: 'Two joints in every leg have no muscle to straighten them. The spider pumps body fluid into the leg instead, and it stiffens like a garden hose.',
    source: 'Parry and Brown 1959, J. Exp. Biology'},
  {id: 'push', figure: '21 ms', title: 'Faster than a blink', how: 'Pounce 5 centimetres or more.', shot: [2.2, 6, 40, -3, -1], pose: 'ready',
    text: 'That is how long the back legs push for a 6 centimetre jump. The push is almost 5 times as strong as gravity. The two back pairs of legs do the work.',
    source: 'Nabawy et al. 2018, Scientific Reports'},
  {id: 'arc', figure: '1 metre a second', title: 'Gravity draws the path', how: 'Pounce 8 centimetres or more.', shot: [1.57, 3, 46, 0, 0], pose: 'ready',
    text: 'Once the feet leave the ground, the path is set. Short hops fly low to arrive sooner. Long jumps start steeper, because that takes less energy.',
    source: 'Nabawy et al. 2018, Scientific Reports'},
  {id: 'line', figure: '1 thread', title: 'The safety line', how: 'Fall off the table.', shot: [2.75, 9, 38, -8, 0],
    text: 'Before each jump the spider glues down a silk thread. If it misses, it climbs back up. Swinging from thread to thread is only for comics.',
    source: 'Hill 2006, Targeted jumps by salticid spiders'},
  {id: 'brake', figure: '45 ms', title: 'Silk brakes', how: 'Pounce down from something high.', shot: [2.4, 14, 42, -4, 0],
    text: 'In the air it tips backward, belly toward the target. Near the end of a long jump it brakes on its own thread, tips level and throws all eight legs forward.',
    source: 'Hill 2006, Targeted jumps by salticid spiders'},
  {id: 'grip', figure: '173 times', title: 'Feet that hold on', how: 'Walk upside down.', shot: [.8, 1, 30, 4, -4],
    text: 'The feet end in hairs that split into about 624,000 tiny tips. A small cousin of this spider could hold 173 times its own weight. No glue, no suction.',
    source: 'Kesel et al. 2004, Smart Materials and Structures'},
  {id: 'gait', figure: '4 and 4', title: 'Four feet at a time', how: 'Crawl 4 metres in one round.', shot: [1.2, 22, 34, 0, -2],
    text: 'Four feet hold the ground while the other four step. Left 1 and 3 go with right 2 and 4, then they swap. Watch the feet: this one does it too.',
    source: 'Foelix 1996, Biology of Spiders'},
  {id: 'hear', figure: '3 metres', title: 'Hearing with hair', how: 'Dodge the swatter.', shot: [.9, 5, 30, 6, 0],
    text: 'It has no ears. Hairs on its legs feel sound moving the air, even from 3 metres away. A low hum makes it freeze, maybe because hunting wasps hum.',
    source: 'Shamble et al. 2016, Current Biology'},
  {id: 'sleep', figure: 'Dreams?', title: 'Twitching at night', how: 'Last until the alarm.', shot: [-.7, 7, 34, 3, 0],
    text: 'While young jumping spiders rest at night, their eyes flicker and their legs twitch, a lot like our dreaming sleep. Nobody knows yet if spiders dream.',
    source: 'Roessler et al. 2022, PNAS'},
  {id: 'fly', figure: '14 ms', title: 'Why flies get away', how: 'Scare a fly off.', shot: [.25, 3, 30, 8, 0],
    text: 'Houseflies and their relatives are off the ground within 14 thousandths of a second. Running at one is no use. Creep up slowly, then jump.',
    source: 'Yarger et al. 2021, Proc. Royal Society B'},
  {id: 'nest', figure: '570 eggs', title: 'A good place to hide', how: 'Take cover from the swatter.', shot: [2.4, 12, 36, -5, 0],
    text: 'Hiding is what the real ones do. A mother regal jumping spider spins a thick silk nest under tree bark. One big female laid 570 eggs in a single sac.',
    source: 'University of Florida, Featured Creatures EENY-152'},
  {id: 'hang', figure: 'All night', title: 'Asleep on a string', how: 'Fall off the table a second time.', shot: [1.9, 8, 40, -3, 0],
    text: 'Some jumping spiders spend the night hanging in the air from one thread. A hunter on foot, like an ant, may never find them up there.',
    source: 'Roessler et al. 2021, Frontiers in Zoology'},
  {id: 'high', figure: '6,700 metres', title: 'The spider on Everest', how: 'Climb to the top of something tall.', shot: [-1.1, 1, 36, 2, 1],
    text: 'In 1924 climbers on Mount Everest found small jumping spiders at 6,700 metres. The name they got, omnisuperstes, means standing above everything.',
    source: 'Wanless 1975, and Wikipedia, Euophrys omnisuperstes'},
  {id: 'many', figure: '1 in 8', title: 'A huge family', how: 'Catch 8 flies in one round.', shot: [-.5, 6, 32, 4, 0],
    text: 'About one in every eight known kinds of spider is a jumping spider. That is more than 6,700 kinds, and new ones are still being found.',
    source: 'World Spider Catalog'},
  {id: 'blue', figure: 'Blue blood', title: 'Copper, not iron', how: 'Get swatted.', shot: [1.3, 14, 34, -4, 0],
    text: 'Your blood carries oxygen with iron, which makes it red. Spider blood uses copper instead, and turns blue when it is full of oxygen.',
    source: 'Wikipedia, Hemocyanin'},
  {id: 'plan', quiet: true, figure: '2 paths', title: 'It thinks ahead', how: 'Keep playing. This one turns up by itself.', shot: [.4, 3, 26, 7, 1],
    text: 'A cousin called Portia looks at two paths, works out which one leads to food, and then walks it, even while the food is out of sight.',
    source: 'Tarsitano and Jackson 1997, Animal Behaviour'},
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
    text: 'Nefertiti, a jumping spider, lived on the space station in 2012. Leaping at flies no longer worked, so she sidled up to them. Back on Earth she got used to weight again.',
    source: 'Smithsonian, 2012'}
]
// One line per jump, on the panel with the numbers: what is happening right then.
export const JUMPS = [
  'Only the two back pairs of legs push.', // Nabawy et al. 2018
  'A silk thread is already glued down behind you.', // Hill 2006
  'How blurry the fly looks tells you how far it is.', // Nagata et al. 2012
  'In the air you tip back, belly to the target.', // Hill 2006
  'Near the end you brake on your own thread.', // Hill 2006
  'All eight legs reach out for the catch.', // Hill 2006
  'Body fluid helps to push the legs straight.', // Parry and Brown 1959
  'Once your feet let go, only gravity steers.', // Nabawy et al. 2018
  'Longer jumps start steeper.' // Nabawy et al. 2018
]
const KEY = 'spider-notes'
let have = null
export const found = () => { if (!have) try { have = new Set(JSON.parse(localStorage.getItem(KEY)) || []) } catch { have = new Set() } return have }
export function find(id) {
  if (found().has(id)) return null
  have.add(id); try { localStorage.setItem(KEY, JSON.stringify([...have])) } catch {}
  return NOTES.find(n => n.id === id)
}
