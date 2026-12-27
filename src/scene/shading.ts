import { Vector3 } from "three";

export const KEY_LIGHT = new Vector3(-4, 8, 7);
export const RIM_LIGHT = new Vector3(5, 3, -5);

export const lightUniforms = () => ({
  uKey: { value: KEY_LIGHT.clone().normalize() },
  uRim: { value: RIM_LIGHT.clone().normalize() },
});

// strandShine is the Kajiya-Kay highlight: a thin strand reflects light in a ring around its direction.
export const SHADING_HEAD = /* glsl */ `
uniform vec3 uKey, uRim;
varying vec3 vWorld;

float strandShine(vec3 strand, vec3 light, vec3 view, float power) {
  float along = dot(strand, normalize(light + view));
  return smoothstep(-1., 0., along) * pow(max(1. - along * along, 0.), power * .5);
}
`;

export const SHADING_END = /* glsl */ `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;
