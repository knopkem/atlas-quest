#version 300 es
precision highp float;

in vec2 vUv;
in vec4 vColorAlpha;
in vec3 vParams;
out vec4 outColor;

float hash(vec2 value) {
  return fract(sin(dot(value, vec2(127.1, 311.7))) * 43758.5453);
}

void main() {
  float seed = vParams.x;
  float brightness = vParams.y;
  float shape = vParams.z;

  // Quantize each billboard into chunky cells before shaping and fading it.
  ivec2 cell = ivec2(floor((vUv * 0.5 + 0.5) * 7.0));
  vec2 center = (vec2(cell) + 0.5) / 7.0 * 2.0 - 1.0;
  float radial = length(center);
  float noise = (hash(vec2(cell) + seed * 13.7) - 0.5) * 0.55;
  float limit = shape > 2.5 ? 0.88 : 0.92;
  if (radial + noise > limit) discard;

  const float bayer[16] = float[16](0.0, 0.53, 0.13, 0.67, 0.8, 0.33, 0.93, 0.2, 0.47, 1.0, 0.07, 0.73, 0.6, 0.27, 0.87, 0.4);
  ivec2 p = ivec2(gl_FragCoord.xy) & ivec2(3);
  float threshold = bayer[p.y * 4 + p.x];
  float density = shape > 0.5 && shape < 1.5 ? 0.88 : 0.72;
  if (threshold > vColorAlpha.a * density) discard;

  vec3 color = vColorAlpha.rgb;
  if (brightness > 0.01) {
    float core = 1.0 - smoothstep(0.0, 0.85, radial);
    color *= 1.0 + brightness * (0.5 + core * 0.9);
  }
  outColor = vec4(color, 0.0);
}
