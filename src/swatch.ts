type Spot = [x: number, y: number, r: number]
type Pattern = [legs: string, head: string, tail: string, marks: string]

const patch = (colour: string, d: string) => `<path fill="#${colour}" d="${d}"/>`
const pair = (shape: string) => shape + `<g transform="scale(-1 1)">${shape}</g>`
const spots = (colour: string, centres: Spot[]) =>
  centres.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#${colour}"/>`).join('')
const ivory = 'fff2d4'
const patterns: Pattern[] = [
  [
    'bd8c65',
    '603e2d',
    '4f3025',
    patch('e88442', 'M0 12H9L12 22L0 19ZM10 36Q14 48 6 55Q10 45 7 37Z') +
      patch(ivory, 'M0 34L9 33L7 36L0 38ZM0 42C4 37 9 42 0 48Z') +
      spots(ivory, [
        [5, 50, 2],
        [3, 55, 1.6],
      ]),
  ],
  [
    '458dde',
    '15233d',
    '121934',
    patch('33cfff', 'M0 21L12 16L12 21L0 25ZM0 30L10 26L9 30L0 33ZM0 34H9L10 37H0Z') +
      patch('258fff', 'M3 39H10L9 44H3ZM3 46H9L8 50H3ZM3 52H7L3 57Z'),
  ],
  [
    '887a78',
    '30252a',
    'ff3925',
    patch('261920', 'M0 33H3L2 54L0 60Z') +
      spots(ivory, [
        [3, 44, 1.5],
        [3, 50, 1.4],
      ]),
  ],
  [
    'ded6ca',
    '272527',
    '201e21',
    patch('fffaf1', 'M0 21L13 18L11 24L0 26ZM0 38L10 33L11 38L0 42ZM2 45L11 41L11 45L2 49ZM2 52L10 48L8 53L2 56Z'),
  ],
  [
    'a1d844',
    '96c52d',
    '8acd30',
    patch('d83f2c', 'M0 22L13 16L11 24L0 28Z') +
      patch(ivory, 'M0 24L6 21L9 23L13 18L12 25L8 27L6 25L0 28Z') +
      patch('daef7d', 'M4 36L8 35L5 54L3 56Z'),
  ],
  ['816761', 'ff861e', 'ff7012', patch('ffb52e', 'M0 33H6L3 50L0 56Z')],
  [
    'c9ae92',
    'e63b22',
    '2bd3d3',
    patch('213562', 'M3 20L7 21L5 31L2 32Z') +
      patch('da3024', 'M2 33H5V39H11V42H5V48H10L9 51H5L3 58L2 57Z') +
      patch('2a4884', 'M7 34L10 36L10 39H7ZM7 42H11V48H7ZM7 51H9L6 55Z'),
  ],
  ['ffd586', 'f2bd67', 'ffe8a0', patch('bf361e', 'M9 15L13 20L12 27L9 23ZM4 34H8L6 54L3 57Z')],
  [
    'd89562',
    '25b9be',
    'f04d24',
    patch('eb5028', 'M0 24L12 22V26L0 28Z') +
      patch('232937', 'M0 47L10 46Q9 57 0 60Z') +
      spots('5be4f3', [
        [6, 39, 3],
        [3, 45, 2],
      ]) +
      patch(ivory, 'M0 53L7 51L6 54L0 56Z'),
  ],
  [
    'ffdf61',
    '8154ad',
    '693896',
    patch('de8a4d', 'M0 21L13 18L12 24L0 29ZM0 35L10 33L8 40L0 44Z') +
      spots(ivory, [
        [5, 45, 2.2],
        [4, 52, 1.8],
      ]),
  ],
  [
    'cc9559',
    '32a45d',
    'ff9429',
    patch('168957', 'M0 33H7Q10 50 0 59Z') +
      patch('49d481', 'M0 35H4L0 54Z') +
      spots(ivory, [
        [5, 39, 1.8],
        [5, 45, 1.8],
        [4, 51, 1.6],
      ]),
  ],
  ['c1af9d', 'a07e67', '706159', patch(ivory, 'M0 24L4 27L0 31ZM7 34Q12 44 3 57L4 47L0 39L5 41Z')],
  [
    'aa9a83',
    '786352',
    '887862',
    patch('44362e', 'M0 33L8 34L3 39L10 42L4 47L7 52L0 57Z') +
      patch('d7c8ab', 'M0 23L12 21L5 28ZM0 39L7 36L4 42L7 46L0 43ZM0 52L6 48L4 53L0 55Z'),
  ],
  [
    'e95439',
    '531228',
    '3b122c',
    patch('ff3043', 'M0 13H10L12 25L0 20ZM0 32L10 40V45L0 38ZM0 41L10 48V52L0 46ZM0 49L7 55L4 58L0 54Z') +
      patch('ffb533', 'M0 18L12 23L12 27L0 22ZM0 32L6 37L0 36ZM0 41L6 45H0ZM0 49L4 53H0Z'),
  ],
  [
    'b19aff',
    '322568',
    '251d59',
    patch('ad95ff', 'M0 12H11L13 24L10 30L4 21H0Z') +
      patch('dbfaff', 'M0 46Q7 46 8 39Q11 50 0 52Z') +
      spots('dbfaff', [
        [5, 36, 1.7],
        [3, 55, 1.4],
        [0, 40, 1.7],
      ]),
  ],
  [
    'ffca52',
    '124f4d',
    '0b514e',
    patch('ffcf47', 'M0 12H11L13 26L9 23L6 29L3 24L0 29ZM0 32L2 40L7 38L5 43L11 45L5 47L7 52L2 50L0 58Z') +
      spots(ivory, [[0, 45, 3.5]]),
  ],
]

export function swatch(n: number, wave = false) {
  const [legs, head, tail, marks] = patterns[n]
  const front = 'M10 22L18 14L15 4'
  const rest = 'M11 25L25 20L28 12M11 28L26 33L28 42M8 31L19 44L17 56'
  const draw = (limbs: string) => `<path d="${limbs}" fill="none" stroke="#190f0d" stroke-width="8"/>
    <path d="${limbs}" fill="none" stroke="#${legs}" stroke-width="5"/>
    <path d="${limbs}" fill="none" stroke="#221717" stroke-width="5" stroke-dasharray="2 9" opacity="${n === 3 ? 1 : 0.45}"/>`
  const foot = wave ? '<g class="foreleg">' + draw(front) + '</g>' + draw(rest) : draw(front + rest)
  const flag =
    n === 11
      ? '<path d="M11 28L26 33L28 42" stroke="#ff6927" stroke-width="6" fill="none"/><path d="M28 42v1" stroke="#fff" stroke-width="5"/>'
      : ''
  const eyes =
    '<circle cx="5.3" cy="15" r="5.2" fill="#100e15" stroke="#ffe7bc" stroke-width="1.3"/><circle cx="4" cy="13.5" r="1.9" fill="white"/><circle cx="12" cy="18" r="2.4" fill="#160f13"/>'
  return `<svg aria-hidden="true" viewBox="0 0 64 64" fill="none" stroke="none" stroke-linecap="round" stroke-linejoin="round">
    <g transform="translate(32 0)" stroke="none">
      ${pair(foot + flag)}
      <ellipse cy="44" rx="12" ry="16" fill="#${tail}" stroke="#251615" stroke-width="2"/>
      <rect x="-14" y="10" width="28" height="23" rx="10" fill="#${head}" stroke="#251615" stroke-width="2"/>
      ${pair(marks)}
      <path fill="#180e12" opacity=".24" d="M10 36Q11 54-5 58Q15 61 10 36M12 21Q5 31-10 28Q10 40 12 21"/>
      <path fill="white" opacity=".3" d="M-10 44Q-11 34-1 35Q-7 37-10 44M-11 27L-8 23L1 24Z"/>
      ${pair(eyes)}
    </g>
  </svg>`
}
