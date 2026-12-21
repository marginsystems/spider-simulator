// Field notes: twelve true things about jumping spiders. Each one is earned by doing
// the thing it explains. Every figure comes from the source named with it.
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
    source: 'Roessler et al. 2022, PNAS'}
]
const KEY = 'spider-notes'
let have = null
export const found = () => { if (!have) try { have = new Set(JSON.parse(localStorage.getItem(KEY)) || []) } catch { have = new Set() } return have }
export function find(id) {
  if (found().has(id)) return null
  have.add(id); try { localStorage.setItem(KEY, JSON.stringify([...have])) } catch {}
  return NOTES.find(n => n.id === id)
}
