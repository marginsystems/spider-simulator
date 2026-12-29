// Silk right in front of the lens. Left alone it would swell into a rope there, and the lens would blur it into a band
// twice as wide again. So it stops growing at `most`, its widest in frame heights, and it stays in focus.
import * as T from 'three'
import {screen} from './hair.js'

export const threadUniforms = {silkScreen: screen}
export const threadGLSL = `
uniform vec2 silkScreen;
float pixelAt(float z) { return 2. * z / (projectionMatrix[1][1] * silkScreen.y); }
float thinned(float width, float z, float most) { return min(width, most * 2. * z / projectionMatrix[1][1]); }`
// Silk lifts the alpha of the frame above one, and nothing else does. steady.js finds it by that and keeps it sharp,
// and lens.js leaves it out of the blurred picture behind it.
export const marked = {transparent: true, blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneFactor}
// Light that is added on top leaves it as it is.
export const added = {transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor}
