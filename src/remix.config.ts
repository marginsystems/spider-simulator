// @ts-nocheck
export const REMIX = {
  openKitchen: true,

  texts: {
    title: ['Spider', 'Simulator'],
    story: 'Eight legs. One breakfast.\nCatch flies. Find Pip.',
    start: 'Play',
    prey: ['a fly', 'flies'],
    swatted: [
      'Swatted',
      'flat',
      'Its blood pressure is gone, so its legs curl in. Jump clear when the red mark appears.',
    ],
    morning: ['Good', 'morning', 'The alarm rang and the giants are awake.'],
  },

  round: {
    seconds: 75,
    secondsPerCatch: 3,
    points: 100,
    airTimes: 2,
    comboMost: 8,
    comboSeconds: 8,
    dodgePoints: 250,
    nervePoints: 250,
    lessonSeconds: 40,
  },

  spider: {
    walk: 0.2,
    stalk: 0.28,
    leap: 1,
    gravity: 9.81,
    crouchSeconds: 0.6,
    slowMotion: 5,
    fur: 1,
    coat: 0,
    skin: 0x0b0807,
    ink: [0.018, 0.014, 0.013],
    smoke: [0.075, 0.058, 0.05],
    rust: [0.42, 0.125, 0.03],
    cream: [0.82, 0.71, 0.56],
    spots: [0.92, 0.88, 0.82],
    jaws: 0x12a06a,
    jawsLow: 0x0b7f8a,
  },

  flies: {
    count: 18,
    size: 1,
    shy: 1,
    shyFirst: 0.4,
    hears: 0.12,
    staySeconds: 7,
    backSeconds: 0.6,
    reach: 0.026,
    buzz: 196,
    body: [0.035, 0.22, 0.09],
    shine: [0.34, 0.3, 0.07],
    belly: [0.02, 0.14, 0.17],
    eyes: [0.032, 0.007, 0.0055],
  },

  swatter: {
    firstSeconds: 13,
    patience: [7, 3.4],
    rest: [6, 3],
    speed: [0.72, 1.6],
    colour: 0xc8160f,
  },

  light: {
    sun: [1, 0.8, 0.56],
    bulbs: [1, 0.5, 0.17],
    exposure: 0.8,
  },

  sound: {
    volume: 0.85,
    music: 0.5,
    beat: 0.19,
    tune: [
      69, 0, 72, 0, 76, 75, 76, 0, 65, 0, 69, 0, 72, 71, 72, 0, 67, 0, 71, 0, 74, 73, 74, 77, 76, 0, 75, 76, 68, 0, 71,
      0,
    ],
    bass: [45, 52, 45, 52, 41, 48, 41, 48, 43, 50, 43, 50, 40, 47, 44, 47],
  },
}
