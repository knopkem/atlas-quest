#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;

uniform sampler2D uScene;
uniform sampler2D uDepth;
uniform vec3 uPalette[64];
uniform vec2 uTexel;
uniform float uTime;
uniform float uRain;
uniform float uSnow;
uniform float uNight;

float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

vec3 srgb(vec3 value) {
  return mix(value * 12.92, 1.055 * pow(max(value, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), value));
}

void main() {
  vec4 raw = texture(uScene, vUv);
  float depth = texture(uDepth, vUv).r;
  vec3 color = srgb(clamp(raw.rgb, 0.0, 1.0));
  if (raw.a > 0.5) {
    float edge = 0.0;
    vec2 offsets[4] = vec2[4](vec2(1, 0), vec2(-1, 0), vec2(0, 1), vec2(0, -1));
    for (int i = 0; i < 4; i++) {
      vec4 neighbor = texture(uScene, vUv + offsets[i] * uTexel);
      float otherDepth = texture(uDepth, vUv + offsets[i] * uTexel).r;
      if ((neighbor.a < 0.5 && depth < otherDepth - 0.0002) || abs(depth - otherDepth) > 0.003) edge = 1.0;
    }
    color *= 1.0 - edge * 0.55;
  }

  vec2 cloudUv = vUv * vec2(1.4, 1.0) + vec2(uTime * 0.004, uTime * 0.002);
  float clouds = sin(cloudUv.x * 13.0) * sin(cloudUv.y * 17.0) * 0.5 + 0.5;
  color *= 1.0 - smoothstep(0.72, 0.88, clouds) * 0.12 * (1.0 - uNight);

  ivec2 pixel = ivec2(gl_FragCoord.xy);
  if (uRain > 0.01) {
    float lane = float(pixel.x) + floor(float(pixel.y) * 0.2 + uTime * 420.0);
    float column = floor(lane / 6.0);
    float phase = mod(float(pixel.y) + uTime * 530.0 + hash21(vec2(column, 3.0)) * 90.0, 67.0);
    if (mod(lane, 6.0) < 1.0 && phase < 8.0 && hash21(vec2(column, floor((float(pixel.y) + uTime * 530.0) / 67.0))) < uRain * 0.55) {
      color = mix(color, vec3(0.45, 0.55, 0.65), 0.35);
    }
  }
  if (uSnow > 0.01) {
    for (int layer = 0; layer < 3; layer++) {
      float spacing = 18.0 + float(layer) * 9.0;
      vec2 p = vec2(float(pixel.x) + uTime * (8.0 + float(layer) * 5.0), float(pixel.y) + uTime * (25.0 + float(layer) * 13.0));
      vec2 cell = floor(p / spacing);
      vec2 local = floor(mod(p, spacing));
      float h = hash21(cell + float(layer));
      vec2 center = vec2(3.0 + floor(h * 9.0), 3.0 + floor(hash21(cell + 9.0) * 9.0));
      if (h < uSnow * 0.6 && length(local - center) < 0.9 + float(layer) * 0.25) color = mix(color, vec3(0.92, 0.95, 0.98), 0.85);
    }
  }

  const int bayer[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  int bx = pixel.x % 4, by = pixel.y % 4;
  color += (float(bayer[by * 4 + bx]) / 15.0 - 0.5) * (raw.a > 0.5 ? 0.012 : 0.03);
  float best = 1e9;
  vec3 bestColor = color;
  for (int i = 0; i < 64; i++) {
    vec3 difference = uPalette[i] - color;
    float mean = (uPalette[i].r + color.r) * 0.5;
    float distance = (2.0 + mean) * difference.r * difference.r + 4.0 * difference.g * difference.g + (3.0 - mean) * difference.b * difference.b;
    if (distance < best) { best = distance; bestColor = uPalette[i]; }
  }
  outColor = vec4(bestColor, 1.0);
}
