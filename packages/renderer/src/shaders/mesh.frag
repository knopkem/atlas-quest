#version 300 es
precision highp float;
precision highp sampler2DShadow;

in vec3 vWorld;
in vec3 vNormal;
in vec2 vUv;
in vec4 vColorKind;
out vec4 outColor;

uniform sampler2DShadow uShadowMap;
uniform sampler2D uLampMap;
uniform mat4 uLightSpace;
uniform vec3 uSunDirection;
uniform vec3 uSunLight;
uniform vec3 uAmbient;
uniform float uNight;
uniform float uWet;
uniform float uSnow;
uniform int uStyle;
uniform vec3 uTint;
uniform float uTintStrength;
uniform float uCharred;
uniform float uHighlight;
uniform vec4 uHeadPosition[2];
uniform vec4 uHeadDirection[2];
uniform vec4 uBubbles[2];
uniform int uBubbleOccluder;

float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hash31(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }

vec3 nightLights(vec3 position, vec3 normal) {
  vec2 samplePos = position.xz / 1024.0 + 0.5;
  vec2 lamp = texture(uLampMap, samplePos).rg;
  float lampHeight = lamp.g * 63.75 - 10.0;
  vec3 result = vec3(1.0, 0.66, 0.28) * lamp.r * 1.5 * (1.0 - smoothstep(3.0, 8.0, position.y - lampHeight));
  for (int i = 0; i < 2; i++) {
    vec3 offset = position - uHeadPosition[i].xyz;
    float distance = length(offset);
    vec2 direction = uHeadDirection[i].xy;
    float along = dot(normalize(offset.xz + vec2(1e-5)), direction);
    if (distance < 48.0 && along > 0.90 && uHeadDirection[i].z > 0.5) {
      result += vec3(1.0, 0.88, 0.62) * 1.25 * (1.0 - distance / 48.0) * (along - 0.9) * 10.0 * max(0.2, normal.y);
    }
  }
  return result * uNight;
}

void main() {
  const int bayer[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  ivec2 ditherCell = ivec2(gl_FragCoord.xy) & ivec2(3);
  float dither = (float(bayer[ditherCell.y * 4 + ditherCell.x]) + 0.5) / 16.0;
  if (uBubbleOccluder == 1) {
    for (int i = 0; i < 2; i++) {
      if (uBubbles[i].w > 0.0 && length(vWorld - uBubbles[i].xyz) < uBubbles[i].w && dither < 0.78) discard;
    }
  }
  float kind = floor(vColorKind.w + 0.5);
  if (kind == 103.0) {
    outColor = vec4(clamp(vColorKind.rgb * 1.8, 0.0, 1.0), 0.0);
    return;
  }
  vec3 color = vColorKind.rgb;
  vec3 normal = normalize(vNormal);
  float outlineMark = 0.0;

  if (kind < 16.0) {
    int groundKind = int(kind);
    float variation = hash21(floor(vWorld.xz * 1.7));
    float coarse = hash21(floor(vWorld.xz * 0.18));
    color *= 0.86 + variation * 0.24;
    if (groundKind == 1 || groundKind == 7) {
      color *= 0.9 + coarse * 0.2;
      if (variation > 0.96) color *= 1.3;
    } else if (groundKind == 2 || groundKind == 3 || groundKind == 12) {
      vec2 grid = abs(fract(vWorld.xz * (groundKind == 12 ? 2.0 : 1.0)) - 0.5);
      if (min(grid.x, grid.y) > 0.44) color *= 0.8;
    } else if (groundKind == 6) {
      float ripple = sin(vWorld.x * 1.7 + uNight * 0.0) * sin(vWorld.z * 1.4 + variation * 4.0);
      color += vec3(0.01, 0.04, 0.05) * ripple;
    } else if (groundKind == 15) {
      float m = hash21(floor(vWorld.xz * 2.5));
      color = mix(vec3(0.12, 0.1, 0.085), vec3(0.28, 0.24, 0.2), m);
    }
    outlineMark = 0.0;
  } else if (kind == 16.0) {
    float u = vUv.x, v = vUv.y;
    float fleck = hash21(floor(vUv * 2.0));
    color *= 0.92 + fleck * 0.14;
    vec3 glass = vec3(0.012, 0.025, 0.045);
    float lit = 0.0;
    if (uStyle == 0 || uStyle == 6) {
      if (uStyle == 6 && hash21(floor(vec2(u, v) * 0.2)) > 0.7) color *= 0.86;
      float windowX = mod(u, 2.6), windowY = mod(v, 3.2);
      bool groundFloor = uStyle == 0 && v < 3.6;
      float w = groundFloor ? 1.6 : 0.95;
      if (windowX > 0.75 && windowX < 0.75 + w && windowY > 0.85 && windowY < (groundFloor ? 2.9 : 2.35)) {
        color = glass * 1.2;
        lit = hash21(floor(vec2(u / 2.6, v / 3.2)) + 4.0) > 0.72 ? 1.0 : 0.0;
      }
      if (abs(mod(u, 2.6) - 1.25) < 0.05 && windowY > 0.85 && windowY < 2.35) color = color * 1.7;
    } else if (uStyle == 1) {
      float x = mod(u, 3.0), y = mod(v, 3.0);
      if (x < 0.12 || y < 0.12) color *= 0.72;
      if (x > 0.7 && x < 2.4 && y > 0.9 && y < 2.4) { color = glass; lit = 0.45; }
    } else if (uStyle == 2) {
      float y = mod(v, 3.7), x = mod(u, 1.5);
      if (y > 0.8 && y < 3.0) { color = mix(glass, vec3(0.03, 0.08, 0.11), x); }
    } else if (uStyle == 3) {
      float x = mod(u, 3.5), y = mod(v, 3.0);
      if (x > 1.1 && x < 2.4 && y > 0.9 && y < 2.3) color = glass;
    } else if (uStyle == 4) {
      if (fract(u) < 0.08) color *= 0.85;
      if (mod(u, 5.0) > 1.0 && mod(u, 5.0) < 4.0 && v < 2.7) color *= 0.35;
    } else if (uStyle == 5) {
      float x = abs(mod(u, 5.0) - 2.5);
      if (x < 0.85 && v > 3.0 && v < 12.0 - x * 3.0) color = glass;
    } else if (uStyle == 10) {
      float x = mod(u, 1.5), y = mod(v, 2.0);
      color = mix(vec3(0.02, 0.06, 0.08), vec3(0.07, 0.15, 0.17), y / 2.0);
      if (x < 0.12 || mod(v, 2.0) < 0.12) color = vec3(0.24, 0.27, 0.27);
      lit = hash21(floor(vec2(u / 1.5, v / 4.0))) > 0.8 ? 0.6 : 0.0;
    }
    if (uNight > 0.01 && lit > 0.0) color += vec3(0.55, 0.36, 0.13) * lit * uNight * 0.85;
    outlineMark = 1.0;
  } else if (kind == 17.0) {
    color *= 0.88 + 0.2 * hash21(floor(vUv * 0.5));
    if (normal.y > 0.99 && hash21(floor(vUv / 6.0)) > 0.75) {
      vec2 local = mod(vUv, 6.0);
      if (local.x > 2.0 && local.x < 3.5 && local.y > 2.0 && local.y < 3.0) color = vec3(0.03, 0.06, 0.08);
    }
    outlineMark = 1.0;
  } else if (kind >= 18.0 && kind < 100.0) {
    float noise = hash31(floor(vWorld * 2.0));
    color *= 0.7 + noise * 0.45;
    outlineMark = 1.0;
  } else {
    if (kind >= 101.0 && kind < 102.0) {
      color *= mix(vec3(1.0), uTint, step(0.01, uTintStrength));
      float camo = step(0.66, hash31(floor(vWorld * 1.4)));
      color = mix(color, color * 0.62, camo * 0.35);
      color = mix(color, vec3(0.025, 0.022, 0.02), uCharred * 0.92);
    }
    outlineMark = 1.0;
  }

  if (uSnow > 0.01 && normal.y > 0.35 && kind != 6.0) {
    float amount = uSnow * smoothstep(0.35, 0.85, normal.y) - hash21(floor(vWorld.xz * 2.0)) * 0.25;
    if (amount > 0.2) color = mix(color, vec3(0.75, 0.8, 0.86), clamp(amount, 0.0, 0.85));
  }
  color *= 1.0 - uWet * 0.2;

  float diffuse = max(0.0, dot(normal, uSunDirection));
  float visibility = 1.0;
  if (diffuse > 0.0) {
    vec3 projected = (uLightSpace * vec4(vWorld + normal * 0.08, 1.0)).xyz * 0.5 + 0.5;
    if (all(greaterThan(projected, vec3(0.0))) && all(lessThan(projected, vec3(1.0)))) {
      visibility = texture(uShadowMap, vec3(projected.xy, projected.z - 0.0007));
    }
  }
  vec3 lit = color * (uSunLight * diffuse * visibility + uAmbient + uHighlight + nightLights(vWorld, normal));
  outColor = vec4(clamp(lit, 0.0, 1.0), outlineMark);
}
