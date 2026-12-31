// @ts-nocheck
import * as T from 'three'
import {screen} from './hair.ts'

export const threadUniforms = {silkScreen: screen}
export const threadGLSL = `
uniform vec2 silkScreen;
float pixelAt(float z) { return 2. * z / (projectionMatrix[1][1] * silkScreen.y); }
float thinned(float width, float z, float most) { return min(width, most * 2. * z / projectionMatrix[1][1]); }`
export const marked = {
  transparent: true,
  blending: T.CustomBlending,
  blendSrc: T.SrcAlphaFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
  blendSrcAlpha: T.OneFactor,
  blendDstAlpha: T.OneFactor,
}
export const added = {
  transparent: true,
  depthWrite: false,
  blending: T.CustomBlending,
  blendSrc: T.SrcAlphaFactor,
  blendDst: T.OneFactor,
  blendSrcAlpha: T.ZeroFactor,
  blendDstAlpha: T.OneFactor,
}
