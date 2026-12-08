// @ts-check
// G-buffer shaders: procedural sky and baked-layer quads. Both write the MRT pair
//   location 0  gAlbedo  rgb = sRGB colour, a = occluder
//   location 1  gAux     r = z byte, g = emissive, b/a = normal (128 = 0)
//   location 2  gMat     r = material id (gfx/material.js; 0 = plain shading), g = ao (baked occlusion). The play
//                        target has it; a target without it (the GI's wide one) drops the output
// with gl_FragDepth = z so later draws depth-test against them.

import { HEADER, SRGB, HOME_VIEW } from './common.glsl.js';

/**
 * Sky: vertical gradient top → bottom plus a soft glow blob, written at z byte 255 (depth 1.0).
 * Both are evaluated at the pixel's HOME VIEW position in the sky's scroll class (the far background
 * layer's, gbuffer.js; common.glsl.js HOME_VIEW), so the sky is a rigid picture that scrolls with the
 * far layer; with env.well the glow centre scrolls with the well's parallax (u_glowPar) between home views.
 * Colours are linear; stored sRGB-encoded so every later pass decodes gAlbedo the same way.
 * Composite outputs sky pixels unlit (see composite.glsl.js).
 */
export const SKY_FS = /* glsl */`${HEADER}
${SRGB}
uniform vec2 u_view;        // view size (px)
uniform vec3 u_top;
uniform vec3 u_bottom;
uniform vec3 u_glowColor;
uniform vec3 u_glow;        // centre x, y (home view px; x = far-layer px with u_glowFar), radius (px)
uniform ivec2 u_scroll;     // layer px = buffer px + u_scroll (the sky's scroll class)
uniform vec2 u_par;         // parallax of that class
uniform vec2 u_camRange;    // camera travel of the scene
uniform vec2 u_glowPar;     // parallax the glow centre scrolls with per axis (env.well; 0 = fixed in the view)
${HOME_VIEW}
layout(location = 0) out vec4 o_albedo;
layout(location = 1) out vec4 o_aux;
layout(location = 2) out vec4 o_mat;
void main() {
  o_mat = vec4(0.0);
  vec2 lp = vec2(ivec2(gl_FragCoord.xy) + u_scroll), hc;
  vec2 v = homeView(lp, u_par, u_camRange, hc) + 0.5;     // home view px (pixel centre)
  float t = clamp(v.y / u_view.y, 0.0, 1.0);
  vec3 c = mix(u_top, u_bottom, t);
  // the glow where it is in the pixel's home view (a well on the far layer: a fixed place on that layer)
  vec2 gc = u_glow.xy - floor(hc * u_glowPar);
  float g = clamp(1.0 - length(v - gc) / max(u_glow.z, 1.0), 0.0, 1.0);
  c += u_glowColor * (g * g * (3.0 - 2.0 * g));
  o_albedo = vec4(linearToSrgb(clamp(c, 0.0, 1.0)), 0.0);
  o_aux = vec4(1.0, 0.0, 128.0 / 255.0, 128.0 / 255.0);
  gl_FragDepth = 1.0;
}
`;

export const LAYER_VS = /* glsl */`#version 300 es
precision highp float;
uniform vec4 u_rect;        // x0, y0, x1, y1 in buffer px
uniform vec2 u_bufSize;
void main() {
  vec2 c = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1));
  vec2 pos = mix(u_rect.xy, u_rect.zw, c);
  gl_Position = vec4(pos / u_bufSize * 2.0 - 1.0, 0.0, 1.0);
}
`;

/** One baked-layer chunk: exact texel copy (texelFetch), alpha-tested on the z byte. */
export const LAYER_FS = /* glsl */`${HEADER}
uniform sampler2D u_albedo;
uniform sampler2D u_aux;
uniform sampler2D u_mat;    // RG8: material id, ao (bound only when u_hasMat = 1)
uniform int u_hasMat;
uniform ivec2 u_off;        // buffer px of the chunk's texel (0,0)
layout(location = 0) out vec4 o_albedo;
layout(location = 1) out vec4 o_aux;
layout(location = 2) out vec4 o_mat;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy) - u_off;
  vec4 aux = texelFetch(u_aux, t, 0);
  float zb = floor(aux.r * 255.0 + 0.5);
  if (zb < 0.5) discard;
  o_albedo = texelFetch(u_albedo, t, 0);
  o_aux = aux;
  o_mat = u_hasMat != 0 ? vec4(texelFetch(u_mat, t, 0).rg, 0.0, 0.0) : vec4(0.0);
  gl_FragDepth = zb / 255.0;
}
`;

/**
 * 2D GPU Mesh Wind Deformation Vertex Shader (4-octave scrolling fBm + 4-layer hierarchical foliage motion).
 * Subdivided 32x24 grid mesh keeps static trunks/buildings/ground locked via u_windMask and clamps displacement
 * around each vertex's anchor so painted/pixel textures remain crisp without stretching or smearing.
 */
export const WIND_LAYER_VS = /* glsl */`#version 300 es
precision highp float;
layout(location = 0) in vec2 a_uv;
uniform vec4 u_rect;        // x0, y0, x1, y1 in buffer px
uniform vec2 u_bufSize;
uniform vec2 u_worldOff;    // world-space px of chunk top-left
uniform vec4 u_wind;        // x = strength [0..1], y = dir.x, z = dir.y, w = time
uniform vec2 u_maxDisp;     // bounded max displacement in px
uniform sampler2D u_windMask;
uniform int u_hasWindMask;
out vec2 v_uv;

float windHash2(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float windNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = windHash2(i);
  float b = windHash2(i + vec2(1.0, 0.0));
  float c = windHash2(i + vec2(0.0, 1.0));
  float d = windHash2(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

// 4-Octave Fractal Brownian Motion Wind Field
float fbmWind(vec2 p) {
  float sum = 0.0, amp = 0.5, freq = 1.0;
  for (int i = 0; i < 4; i++) {
    sum += windNoise(p * freq) * amp;
    freq *= 2.02;
    amp *= 0.5;
  }
  return sum;
}

void main() {
  vec2 pos = mix(u_rect.xy, u_rect.zw, a_uv);
  vec2 wp = u_worldOff + a_uv * (u_rect.zw - u_rect.xy);
  float rootAnchor = clamp(1.0 - a_uv.y, 0.0, 1.0);
  float mask = u_hasWindMask != 0 ? textureLod(u_windMask, a_uv, 0.0).r : (rootAnchor * rootAnchor);

  float strength = clamp(u_wind.x, 0.0, 1.0);
  vec2 dir = normalize(length(u_wind.yz) > 1e-4 ? u_wind.yz : vec2(1.0, 0.0));
  float t = u_wind.w;

  // Scrolling 4-octave fBm gust field
  float gust = fbmWind(wp * 0.014 - dir * (t * 0.55));

  // 1. Trunk / Macro Sway (slow, large-wavelength bend anchored at base)
  float macroSway = sin(t * 1.15 + wp.x * 0.012 + gust * 1.8) * (0.4 + 0.6 * rootAnchor) * 2.6;
  // 2. Branch Oscillation (medium-frequency push-and-rebound)
  float branchOsc = sin(t * 2.75 + wp.x * 0.045 - wp.y * 0.030 + gust * 3.0) * (0.5 + 0.5 * rootAnchor) * 1.35;
  // 3. Leaf Cluster Wobble (localized phase-offset circular clump motion)
  float ph = windHash2(floor(wp * 0.075)) * 6.2831853;
  vec2 clusterWobble = vec2(cos(t * 3.8 + ph), sin(t * 4.6 + ph)) * 0.80;
  // 4. High-Frequency Leaf Flutter (rapid vibration scaled by local gust intensity)
  vec2 leafFlutter = vec2(
    sin(t * 11.8 + wp.x * 0.26 + wp.y * 0.18),
    cos(t * 13.2 + wp.x * 0.21)
  ) * (0.35 + gust * gust * 1.15) * 0.65;

  vec2 disp = (dir * (macroSway + branchOsc) + vec2(0.0, -abs(macroSway) * 0.12) + clusterWobble + leafFlutter) * (mask * strength);
  disp = clamp(disp, -u_maxDisp, u_maxDisp);

  v_uv = a_uv;
  gl_Position = vec4((pos + disp) / u_bufSize * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const WIND_LAYER_FS = /* glsl */`${HEADER}
uniform sampler2D u_albedo;
uniform sampler2D u_aux;
uniform sampler2D u_mat;
uniform int u_hasMat;
uniform vec2 u_chunkSize;
in vec2 v_uv;
layout(location = 0) out vec4 o_albedo;
layout(location = 1) out vec4 o_aux;
layout(location = 2) out vec4 o_mat;
void main() {
  ivec2 hi = max(ivec2(u_chunkSize) - 1, ivec2(0));
  ivec2 t = clamp(ivec2(floor(v_uv * u_chunkSize)), ivec2(0), hi);
  vec4 aux = texelFetch(u_aux, t, 0);
  float zb = floor(aux.r * 255.0 + 0.5);
  if (zb < 0.5) discard;
  o_albedo = texelFetch(u_albedo, t, 0);
  o_aux = aux;
  o_mat = u_hasMat != 0 ? vec4(texelFetch(u_mat, t, 0).rg, 0.0, 0.0) : vec4(0.0);
  gl_FragDepth = zb / 255.0;
}
`;
