// Four bones in every corner, the way three.js does it. Once others are in the kitchen, net/fused.js puts a shorter form in three's
// place for the whole page: one bone, and nothing between the body and its bones. A person drawn with that stands in the middle of
// the table with their back to the room, so everything of the cook that bends brings the full form along.
export const FOUR = {
  skinbase_vertex: `#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,
  skinnormal_vertex: `#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`,
  skinning_vertex: `#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`
}
export function fourBones(material, name) {
  const before = material.onBeforeCompile, key = name ? () => name : material.customProgramCacheKey
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer)
    for (const [part, text] of Object.entries(FOUR)) { const at = `#include <${part}>`; if (!shader.vertexShader.includes(at)) throw new Error('Three.js changed: ' + part); shader.vertexShader = shader.vertexShader.replace(at, text) }
  }
  material.customProgramCacheKey = key; return material
}
