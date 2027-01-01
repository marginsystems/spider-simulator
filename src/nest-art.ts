const around = (count: number, path: string) =>
  Array.from({length: count}, (_, i) => '<g transform="rotate(' + (360 * i) / count + ' 24 24)">' + path + '</g>').join(
    '',
  )
const pieces = [
  '',
  '<path fill="#71deed" d="M24 3C22 14 9 20 9 30a15 15 0 0 0 30 0C39 19 28 15 24 3"/><path d="M13 33q12 10 22-3a11 11 0 0 1-22 3" fill="#168fbc"/><path stroke="white" stroke-width="4" d="M21 20q-6 6-5 10"/>',
  '<path fill="#a9c8dc" d="M6 13L25 5l17 9v20l-19 9-17-9Z"/><path fill="#e1f2fa" d="M6 13l17 9v21L6 34Z"/><path fill="#fff" d="M6 13L25 5l17 9-19 8Z"/><path stroke="#a9c8dc" stroke-width="2" d="M12 22h1m5 13h1m-8-6h1"/><path stroke="#f4fcff" stroke-width="2" d="M31 25h1m4 6h1"/>',
  around(14, '<path fill="#ffb27d" d="M19 7l2-4h6l2 4v5H19Z"/>') +
    '<circle cx="24" cy="24" r="17" fill="#bc3b28" stroke="#eb6d49" stroke-width="3"/><path fill="#ffe7bd" d="M12 23h24q-2 11-12 11T12 23M14 19h20a12 12 0 0 0-20 0"/>',
  '<circle cx="24" cy="24" r="19" fill="#ff997c"/><circle cx="24" cy="24" r="14" fill="#df503f" stroke="#ffc499" stroke-width="2"/>' +
    around(4, '<circle cx="19" cy="19" r="3.2" fill="#58182a"/>') +
    '<path stroke="#fff0bc" stroke-width="2" d="M19 19l10 10m0-10L19 29"/>',
  '<path fill="#a6304d" d="M21 20L6 41l10-2 4 6 5-20 7 20 3-8 8 3-14-20"/><path fill="#f36983" d="M24 20Q1-3 5 30q6 6 19-4 23 15 19-14-2-6-19 8"/><path stroke="#ffbcba" stroke-width="3" d="M10 15l8 5m20-5-8 5"/><circle cx="24" cy="23" r="7" fill="#f8a2a4"/>',
  '<path fill="#75d2fa" d="M11 39Q6 23 21 10l-2 7q5-10 22-13 2 19-9 21l6-1q-6 8-15 8l6 1q-7 6-18 6"/><path fill="#3287c3" d="M11 39L41 4q2 19-9 21l6-1q-6 8-15 8l6 1q-7 6-18 6"/><path stroke="#e8f9ff" stroke-width="2.6" d="M5 44l26-27"/>',
  '<path stroke="#8ec15a" stroke-width="3" d="M22 25q1 13-9 19"/>' +
    around(
      3,
      '<path fill="#86d965" d="M24 25C0 13 20-2 24 9c5-12 23 5 0 16"/><path fill="#349355" d="M24 25V9c5-12 23 5 0 16"/>',
    ),
  around(9, '<ellipse cx="24" cy="14" rx="5" ry="11" fill="#fff5d2" stroke="#e6bd91" stroke-width="1"/>') +
    '<circle cx="24" cy="24" r="8" fill="#e99726"/><circle cx="23" cy="22" r="6" fill="#ffd659"/>',
  '<path fill="#e99c4a" d="M9 19q-1 16 15 25 17-10 15-25"/><path stroke="#ffd593" stroke-width="4" d="M15 24q0 5 5 9"/><path stroke="#976838" stroke-width="4" d="M24 14q-2-7 7-11"/><path fill="#95502c" d="M6 23q0-15 18-15t18 15Z"/><path stroke="#cc8d53" stroke-width="3" d="M14 16h1m5-4h1m3 6h1m6-5h1m4 6h1"/>',
  '<path stroke="#ffc557" stroke-width="4" d="M13 21c-14-22 26-21 13 1"/><circle cx="27" cy="29" r="15" fill="#d6acbe" stroke="#f5ca82" stroke-width="2"/><circle cx="25" cy="26" r="11" fill="#fff0dc"/><circle cx="21" cy="22" r="4" fill="white"/>',
  around(5, '<path fill="#ffdb67" d="M24 24L14 11 24 2l10 9Z"/><path fill="#d67a19" d="M24 24V2l10 9Z"/>') +
    '<circle cx="24" cy="24" r="6" fill="#fff6b2"/>',
  '<path fill="#8475cb" d="M3 21L15 7h18l12 14-21 22Z"/><path fill="#c3aefa" d="M3 21L15 7h18l12 14Z"/><path fill="#f6eeff" d="M15 7h18l-9 14Z"/><path fill="#dfdaff" d="M16 21h16l-8 22Z"/><path fill="#fff" d="M7 4l2 6 6 2-6 2-2 6-2-6-5-2 5-2Z"/>',
  '<circle cx="24" cy="9" r="5" stroke="#ffdd73" stroke-width="3"/><circle cx="24" cy="37" r="7" fill="#cf7e25"/><path fill="#ffc13f" d="M6 36q7-7 6-14a12 12 0 0 1 24 0q-1 7 6 14Z"/><path stroke="#fff3ae" stroke-width="3" d="M17 23q0-5 5-8"/><path stroke="#e58632" stroke-width="4" d="M10 32h28"/><path stroke="#ffeb92" stroke-width="4" d="M6 36h36"/>',
]
export const piece = (id: number) =>
  '<svg aria-hidden="true" viewBox="0 0 48 48" fill="none" stroke-linecap="round">' + pieces[id] + '</svg>'

export const knots: [x: number, y: number][] = [
  [16, 25],
  [50, 17],
  [84, 25],
  [16, 75],
  [50, 83],
  [84, 75],
]
const silk = [1, 0.81, 0.64, 0.49, 0.36]
  .map(
    scale =>
      '<path transform="scale(' +
      scale +
      ')" d="M0-66Q75-29 122-50Q100 0 122 50Q75 29 0 66Q-75 29-122 50Q-100 0-122-50Q-75-29 0-66Z"/>',
  )
  .join('')
export const canopy = `<svg class="canopy" aria-hidden="true" viewBox="0 0 360 200" preserveAspectRatio="none">
  <defs>
    <linearGradient id="leafHue" x1=".08" x2=".75" y2="1">
      <stop stop-color="#e7e884"/><stop offset=".45" stop-color="#77ad58"/><stop offset="1" stop-color="#196051"/>
    </linearGradient>
    <radialGradient id="sunSpot">
      <stop stop-color="#ffeca7" stop-opacity=".72"/><stop offset="1" stop-color="#fff3c6" stop-opacity="0"/>
    </radialGradient>
    <g id="nestPearl">
      <circle r="3.2" cy=".6" fill="#173e3d" opacity=".6"/>
      <circle r="3" fill="#89d6c4" fill-opacity=".8" stroke="#fdf2b0" stroke-width=".5"/>
      <circle r="1.25" cx="-1" cy="-1" fill="#fffce8"/>
    </g>
    <g id="nestLeaf">
      <path d="M0 0Q18-36 86-27Q58 13 0 0Z" fill="url(#leafHue)"/>
      <path d="M0 0Q44-8 86-27Q58 13 0 0Z" fill="#155341" opacity=".32"/>
      <path stroke="#f7ec9f" opacity=".64" fill="none" d="M-9 3Q42-7 86-27M21-5l9-14m10 8 16 2m-5-6 6-8"/>
    </g>
  </defs>
  <g fill="url(#sunSpot)">
    <circle cx="119" cy="2" r="93"/><circle cx="299" cy="78" r="34" opacity=".38"/>
    <circle cx="104" cy="144" r="27" opacity=".35"/><circle cx="218" cy="48" r="19" opacity=".5"/>
  </g>
  <g opacity=".65">
    <use href="#nestLeaf" transform="translate(-55 182) scale(1.35) rotate(-33)"/>
    <use href="#nestLeaf" transform="translate(388 230) scale(-1.7 1.7) rotate(-36)"/>
    <use href="#nestLeaf" transform="translate(367 55) scale(-1.15 1.15) rotate(-17)"/>
    <use href="#nestLeaf" transform="translate(-16 190) scale(1.2) rotate(17)"/>
    <use href="#nestLeaf" transform="translate(312 -14) scale(-1 1) rotate(32)"/>
  </g>
  <use href="#nestLeaf" transform="translate(-20 44) scale(1.7) rotate(-12)"/>
  <use href="#nestLeaf" transform="translate(368 15) scale(-1.5 1.5) rotate(17)"/>
  <use href="#nestLeaf" transform="translate(326 201) scale(-1.4 1.4) rotate(-30)"/>
  <use href="#nestLeaf" transform="translate(-20 176) scale(1.35) rotate(26)"/>
  <g transform="translate(180 100)" fill="none" stroke="#fff7ce" stroke-width=".86" opacity=".65">
    <path d="M-180-79Q-60-20 0 0T180 79M180-79Q60-20 0 0T-180 79M0-102Q-3 3 0 102M-180-7Q-73 9 0 0T180-7"/>
    ${silk}
  </g>
  <use href="#nestPearl" x="86" y="58"/>
  <use href="#nestPearl" x="99" y="133"/>
  <use href="#nestPearl" x="276" y="103"/>
  <use href="#nestPearl" x="212" y="153"/>
  <use href="#nestPearl" transform="translate(241 21) scale(.72)"/>
  <use href="#nestPearl" transform="translate(36 164) scale(.7)"/>
  <path fill="#386348" stroke="#c6cf8c" stroke-width="1.5" d="M110 90Q179 34 245 95Q175 177 110 90"/>
  <path fill="url(#leafHue)" d="M107 87Q170 124 251 87Q180 191 107 87"/>
  <path fill="none" stroke="#fff1bacc" d="M106 86Q174 125 253 85M127 109Q181 144 238 104M136 121Q184 149 225 117"/>
  <g fill="#fff2be"><circle cx="279" cy="65" r="2"/><circle cx="271" cy="68" r="1"/>
    <circle cx="33" cy="97" r="1.8"/><circle cx="222" cy="46" r="2"/>
    <path d="M125 12l1.5 6 4.5 2-4.5 1-1.5 7-1.5-7-4.5-1 4.5-2zM280 157l2 8 6 2-6 1-2 8-2-8-6-1 6-2z"/>
  </g>
</svg>`
