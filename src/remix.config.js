// The fun parts of the game in one place. Change a value, save, and look: `npm run dev` shows it at once.
// Plain values only, no logic. REMIX.md says what each one does and how to swap the animals themselves.
//
// Lengths are metres in a kitchen of real size: a fly is .01 long, the spider about .02, the table 1.72 by .96.
// Colours written as [red, green, blue] go from 0 to 1 and are linear, so they look brighter than the numbers
// suggest: [.05, .3, .13] is a strong green. Colours written as 0xrrggbb are the ones you know from the web.
export const REMIX = {
  // The kitchen and full journey share a single realtime session. Set false for a standalone timed table remix.
  openKitchen: true,

  texts: {
    title: ['Spider', 'Simulator'], // the two lines of the title, also the name of the page
    story: 'Eight legs. One breakfast.\nCatch flies. Find Pip.', // under the title; \n starts a new line, two lines fit
    start: 'Play', // the big button, 1 to 3 words
    prey: ['a fly', 'flies'], // what is hunted, one with its a or an, and many, in small letters: used in every hint and in the results
    swatted: ['Swatted', 'flat', 'Its blood pressure is gone, so its legs curl in. Jump clear when the red mark appears.'], // a round that ended under the swatter: two title lines and a sentence
    morning: ['Good', 'morning', 'The alarm rang and the giants are awake.'] // a round that ended with the alarm
  },

  round: {
    seconds: 75, // how long the alarm clock gives you; 30 to 180
    secondsPerCatch: 3, // what a catch wins back, never above `seconds`; 0 to 10
    points: 100, // for a catch; 10 to 1000
    airTimes: 2, // a catch in mid leap counts this many times; 1 to 5
    comboMost: 8, // each catch in a row is worth one more time `points`, up to this; 1 to 20
    comboSeconds: 8, // how long the row lasts without a catch; 2 to 20
    dodgePoints: 250, // for jumping clear of the swatter in the last moment; 0 to 1000
    nervePoints: 250, // for sitting still under cover while it is looked for; 0 to 1000
    lessonSeconds: 40 // the clock waits for a new player's first catch, this long at most; 0 to 60
  },

  spider: {
    walk: .2, // walking speed, m/s; .1 to .35, faster than that and it stumbles over rims
    stalk: .28, // part of the walking speed while Shift is held; .1 to .6, but keep walk * stalk under .06 or the flies hear it
    leap: 1, // the fastest take-off, m/s: it sets how far a pounce can reach; .7 to 1.6
    gravity: 9.81, // m/s2: less makes high, slow leaps; 4 to 15
    crouchSeconds: .6, // how long Space is held for the longest leap without a target; .2 to 1.5
    slowMotion: 5, // a pounce is shown this many times slower; 1 to 10
    fur: 1, // how many hairs, 1 is about 140,000; .2 to 1.3, more is slower to draw
    coat: 0, // 0 is its own coat, 1 to 12 are the real species in src/coats.js: 3 is a zebra spider, 6 a peacock spider
    skin: 0x0b0807, // under the hair
    ink: [.018, .014, .013], // the dark hair that covers most of it
    smoke: [.075, .058, .05], // the lighter hairs in between
    rust: [.42, .125, .03], // the sides of the abdomen and over the eyes
    cream: [.82, .71, .56], // the lower face, the feelers and the rings on the legs
    spots: [.92, .88, .82], // the heart on its back, and the spots around it
    jaws: 0x12a06a, // the metal of the jaws, upper half
    jawsLow: 0x0b7f8a // and further down
  },

  flies: {
    count: 18, // on the table at once; 4 to 30, each is up to 27,000 triangles. Only with openKitchen: false, the shared kitchen counts on 18
    size: 1, // times the real size; .6 to 2.5
    shy: 1, // how fast they startle when you run at them; 0 never, 3 at once
    shyFirst: .4, // the same until a new player's first catch
    hears: .12, // m: running closer than this scares them; .04 to .15
    staySeconds: 7, // the least time one sits before it moves on; 1 to 30
    backSeconds: .6, // the least time until a new one comes for one that was caught; 0 to 10
    reach: .026, // m: how near a leap has to come to catch one; .015 to .05
    buzz: 196, // the pitch of its hum, Hz: a small one is higher; 60 to 600
    body: [.035, .22, .09], // the metal of the body
    shine: [.34, .3, .07], // the gleam on its back
    belly: [.02, .14, .17], // and underneath
    eyes: [.032, .007, .0055]
  },

  swatter: {
    firstSeconds: 13, // it never comes before this; 0 to 60, and 9999 means never
    patience: [7, 3.4], // seconds you may stay in one place, at the start and after a minute and a half; 2 to 20
    rest: [6, 3], // seconds between two blows at least, at the start and later; 1 to 30
    speed: [.72, 1.6], // how fast it comes down, at the start and later; .4 to 2.5
    colour: 0xc8160f // the plastic
  },

  light: {
    sun: [1, .8, .56], // the colour of the sunlight; how strong it is stands in public/data/level.json
    bulbs: [1, .5, .17], // the strings of lights over the table
    exposure: .8 // how bright the whole picture is; .4 dusk, 1.4 noon
  },

  sound: {
    volume: .85, // everything, once the player turns the sound on; 0 to 1
    music: .5, // the music alone; 0 to 1
    beat: .19, // seconds from note to note, less is faster; .1 to .4
    tune: [69, 0, 72, 0, 76, 75, 76, 0, 65, 0, 69, 0, 72, 71, 72, 0, 67, 0, 71, 0, 74, 73, 74, 77, 76, 0, 75, 76, 68, 0, 71, 0], // 32 steps, piano keys as MIDI numbers: 60 is middle C, 0 is a rest
    bass: [45, 52, 45, 52, 41, 48, 41, 48, 43, 50, 43, 50, 40, 47, 44, 47] // 16 notes, one for every second step
  }
}
