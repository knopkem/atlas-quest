#version 300 es
precision highp float;
precision highp sampler2DShadow;

in vec3 vWorld;
in vec3 vLocal;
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
uniform float uTime;
uniform int uStyle;
uniform float uBuildingHeight;
uniform vec3 uTint;
uniform float uTintStrength;
uniform float uCharred;
uniform float uHighlight;
uniform vec4 uHeadPosition[2];
uniform vec4 uHeadDirection[2];
uniform vec4 uBubbles[2];
uniform vec3 uCameraForward;
uniform int uBubbleOccluder;

float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hash31(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
}
float bayer4() {
  const int values[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  ivec2 p = ivec2(gl_FragCoord.xy) & ivec2(3);
  return (float(values[p.y * 4 + p.x]) + 0.5) / 16.0;
}

vec3 nightLights(vec3 position, vec3 normal) {
  vec2 lamp = texture(uLampMap, position.xz / 1024.0 + 0.5).rg;
  float lampHeight = lamp.g * 63.75 - 10.0;
  vec3 result = vec3(1.0, 0.7, 0.34) * lamp.r * 1.9 * (1.0 - smoothstep(3.0, 8.5, position.y - lampHeight));
  for (int i = 0; i < 2; i++) {
    vec3 offset = position - uHeadPosition[i].xyz;
    float distance = length(offset.xz);
    vec2 direction = uHeadDirection[i].xy;
    float angle = atan(direction.x * offset.z - direction.y * offset.x, dot(offset.xz, direction));
    if (distance < 52.0 && abs(angle) < 0.55 && uHeadDirection[i].z > 0.5) {
      float falloff = (1.0 - smoothstep(0.22, 0.52, abs(angle))) * (1.0 - smoothstep(6.0, 52.0, distance));
      result += vec3(1.0, 0.88, 0.62) * 1.5 * falloff * (1.0 - smoothstep(2.0, 5.0, position.y - uHeadPosition[i].y));
    }
  }
  return result * uNight * (1.0 - 0.52 * uWet);
}

vec3 applyLight(vec3 base, vec3 position, vec3 normal, float highlight) {
  float diffuse = max(0.0, dot(normal, uSunDirection));
  float visibility = 1.0;
  if (diffuse > 0.0) {
    vec3 projected = (uLightSpace * vec4(position + normal * 0.1, 1.0)).xyz * 0.5 + 0.5;
    if (all(greaterThan(projected, vec3(0.0))) && all(lessThan(projected, vec3(1.0)))) visibility = texture(uShadowMap, vec3(projected.xy, projected.z - 0.0006));
  }
  return base * (uSunLight * diffuse * visibility + uAmbient + highlight + nightLights(position, normal));
}

void main() {
  float kind = floor(vColorKind.w + 0.5);
  float outlineMark = 1.0;
  if (uBubbleOccluder != 0) {
    float dither = bayer4();
    bool tree = uBubbleOccluder == 2;
    for (int i = 0; i < 2; i++) {
      if (uBubbles[i].w <= 0.0) continue;
      vec3 offset = vWorld - uBubbles[i].xyz;
      float inFront = -dot(offset, uCameraForward);
      if (inFront < (tree ? 0.5 : 1.0) || offset.y < (tree ? 0.8 : 0.4)) continue;
      float edge = length(offset + uCameraForward * inFront) / (uBubbles[i].w * (tree ? 0.7 : 1.0));
      if (edge < 1.0) {
        if (dither > smoothstep(tree ? 0.35 : 0.55, 1.0, edge)) discard;
        outlineMark = 0.0;
      }
    }
  }

  vec3 color = vColorKind.rgb;
  vec3 normal = normalize(vNormal);
  vec3 emission = vec3(0.0);
  bool snowHold = true;

  if (kind < 16.0 || kind == 30.0) {
    int groundKind = int(kind);
    float coarse = noise2(vWorld.xz * 0.16), medium = noise2(vWorld.xz * 0.65);
    float fine = hash31(floor(vWorld * 8.0));
    vec3 grass[5] = vec3[5](vec3(0.046, 0.084, 0.02), vec3(0.084, 0.14, 0.028), vec3(0.146, 0.222, 0.038), vec3(0.235, 0.315, 0.06), vec3(0.345, 0.41, 0.098));
    vec3 soil[4] = vec3[4](vec3(0.112, 0.05, 0.024), vec3(0.19, 0.098, 0.04), vec3(0.3, 0.178, 0.072), vec3(0.4, 0.262, 0.112));
    vec3 grau[5] = vec3[5](vec3(0.04, 0.04, 0.047), vec3(0.078, 0.077, 0.086), vec3(0.13, 0.127, 0.134), vec3(0.235, 0.225, 0.215), vec3(0.4, 0.385, 0.35));

    if (groundKind == 30 || groundKind == 15) {
      float m = fine * 0.6 + noise2(vWorld.xz * 3.0) * 0.4;
      color = m < 0.2 ? vec3(0.085, 0.08, 0.078) : m < 0.38 ? vec3(0.29, 0.115, 0.07) : m < 0.62 ? vec3(0.245, 0.225, 0.195) : m < 0.82 ? vec3(0.37, 0.345, 0.3) : vec3(0.52, 0.48, 0.41);
      color *= 0.8 + 0.3 * coarse;
      outlineMark = groundKind == 15 ? 0.0 : 1.0;
    } else if (groundKind == 1 || groundKind == 7) {
      color = mix(grau[1], grau[2], clamp(coarse * 0.9 + (medium - 0.5) * 0.7, 0.0, 1.0));
      if (medium > 0.68) color = grau[1] * 0.8;
      if (fine > 0.95) color *= 1.35;
      if (groundKind == 7 && fine > 0.1) color = vec3(0.56, 0.545, 0.48);
      if (uWet > 0.3) {
        float puddle = noise2(vWorld.xz * 0.18) * 0.75 + medium * 0.25;
        if (puddle > 0.75 - 0.13 * uWet) {
          color = vec3(0.105, 0.15, 0.2);
          vec2 grid = fract(vWorld.xz * 0.9), id = floor(vWorld.xz * 0.9);
          float age = fract(uTime * 1.3 + hash21(id));
          if (abs(length(grid - 0.5) - age * 0.45) < 0.07 && age < 0.85) color = vec3(0.33, 0.43, 0.5);
        }
      }
    } else if (groundKind == 2 || groundKind == 4) {
      vec2 grid = floor(vWorld.xz * (groundKind == 2 ? 1.0 : 0.5));
      vec2 local = fract(vWorld.xz * (groundKind == 2 ? 1.0 : 0.5));
      color = (groundKind == 2 ? vec3(0.335, 0.32, 0.29) : vec3(0.222, 0.216, 0.208)) * (0.86 + 0.22 * hash21(grid));
      if (min(local.x, local.y) < 0.085) color *= 0.52;
      if (groundKind == 4 && medium > 0.725) color = grass[1];
    } else if (groundKind == 3) {
      vec2 local = fract(vWorld.xz);
      color = vec3(0.335, 0.31, 0.275) * (0.86 + 0.2 * hash21(floor(vWorld.xz * vec2(1, 2))));
      if (min(local.x, local.y) < 0.055) color *= 0.42;
      if (min(local.x, local.y) > 0.92) color *= 1.06;
    } else if (groundKind == 5) {
      color = vec3(0.60, 0.59, 0.54) * (0.92 + 0.12 * fine);
    } else if (groundKind == 11) {
      float sleepers = step(0.72, fract(vWorld.x * 1.25)) + step(0.72, fract(vWorld.z * 1.25));
      color = mix(vec3(0.09, 0.08, 0.075), vec3(0.16, 0.13, 0.095), clamp(sleepers, 0.0, 1.0));
      if (fract(vWorld.x * 0.16) < 0.05 || fract(vWorld.z * 0.16) < 0.05) color = vec3(0.22, 0.23, 0.24);
    } else if (groundKind == 12) {
      color = vec3(0.25, 0.235, 0.215) * (0.72 + 0.52 * fine);
    } else if (groundKind == 6) {
      float a = noise2(vWorld.xz * vec2(0.21, 0.29) + uTime * vec2(0.05, 0.03));
      float b = noise2(vWorld.xz * vec2(0.31, 0.23) - uTime * vec2(0.04, 0.05));
      float veins = 1.0 - abs(a - b) * 9.0;
      color = veins > 0.62 ? vec3(0.2, 0.5, 0.52) : veins > 0.1 ? vec3(0.055, 0.24, 0.33) : vec3(0.03, 0.13, 0.225);
      snowHold = false;
    } else if (groundKind == 8 || groundKind == 14) {
      int shade = clamp(int((coarse - 0.27) * 5.0 + (medium - 0.5) + 1.2), 0, 4);
      color = grass[shade] * 0.85;
    } else {
      int shade = clamp(int((coarse - 0.27) * 5.0 + (medium - 0.5) * 0.8 + 1.4), 0, 4);
      color = grass[shade];
      if (fine > 0.985 && coarse > 0.5) color = medium > 0.5 ? vec3(0.7, 0.66, 0.45) : vec3(0.62, 0.45, 0.06);
    }
    if (kind != 30.0 && vColorKind.rgb.r < 0.06 && vColorKind.rgb.g < 0.04) color *= 0.65; // baked scorch darkening
    outlineMark = 0.0;
  } else if (kind < 100.0) {
    int style = uStyle;
    int type = kind == 17.0 ? 1 : kind == 18.0 || kind == 19.0 ? 2 : kind == 21.0 ? 3 : 0;
    if (kind == 20.0) { style = 10; type = 0; }
    float u = vUv.x, v = vUv.y;
    float fine = hash21(floor(vUv * 8.0));
    float surfaceNoise = noise2(vUv * 0.5);

    if (type == 0) {
      color *= 0.88 + 0.24 * surfaceNoise;
      vec3 glass = vec3(0.028, 0.05, 0.08), bright = color * 1.35;
      if (style == 0 || style == 6) {
        if (style == 6 && fine > 0.75) color *= 0.75;
        if (v < 0.45) color *= 0.55;
        if (uBuildingHeight > 9.0 && v < 3.8) {
          color = mix(color, vec3(0.2, 0.18, 0.155), 0.55);
          float x = mod(u, 3.4);
          if (x > 0.7 && x < 2.8 && v > 0.4 && v < 3.0) color = hash21(vec2(floor(u / 3.4), float(uStyle))) > 0.75 ? vec3(0.42, 0.3, 0.13) : glass * 1.3;
          else if (v > 3.0 && v < 3.5 && x > 0.5 && x < 3.0 && hash21(vec2(floor(u / 6.8), 2.0)) > 0.5) color = mix(vec3(0.35, 0.06, 0.05), vec3(0.06, 0.13, 0.2), step(0.5, hash21(vec2(floor(u / 6.8), 7.0))));
          if (v > 3.6) color = bright;
        } else {
          float floorHeight = uBuildingHeight > 9.0 ? 3.3 : 3.0, y = mod(v - 3.8, floorHeight), x = mod(u, 2.6);
          vec2 id = vec2(floor(u / 2.6), floor((v - 3.8) / floorHeight));
          if (v < uBuildingHeight - 1.0 || uBuildingHeight < 8.0) {
            if (x > 0.75 && x < 1.85 && y > 0.9 && y < 2.5) {
              color = hash21(id + 9.0) > 0.8 ? vec3(0.3, 0.28, 0.23) : glass;
              if (abs(x - 1.3) < 0.08 || abs(y - 1.9) < 0.08) color = bright * 0.8;
            } else if (x > 0.6 && x < 2.0 && ((y > 0.65 && y < 0.9) || (y > 2.5 && y < 2.72))) color = bright;
          }
          if (uBuildingHeight > 9.0 && mod(v - 3.8, floorHeight) < 0.09) color = bright;
          if (v > uBuildingHeight - 0.55) color = bright;
          else if (v > uBuildingHeight - 0.8) color *= 0.55;
        }
        float windowBand = hash21(floor(vec2(u / 2.6, v / 3.3)) + 7.0);
        if (uNight > 0.02 && windowBand < 0.25 * uNight) emission = vec3(0.85, 0.5, 0.14) * 0.65;
      } else if (style == 1) {
        float x = mod(u, 3.0), y = mod(v, 3.0);
        float column = mod(floor(u / 3.0), 4.0);
        if (x < 0.13 || y < 0.13) color *= 0.62;
        if (column == 2.0 && v > 3.0) {
          color = y < 1.1 ? color * vec3(0.8, 0.86, 0.95) : vec3(0.075);
          if (y > 1.1 && x > 0.9 && x < 1.9) color = glass * 1.6;
        } else if (x > 0.7 && x < 2.4 && y > 0.95 && y < 2.45) {
          color = hash21(floor(vUv) + 3.0) > 0.72 ? vec3(0.34, 0.31, 0.25) : glass;
          if (abs(x - 1.9) < 0.08) color = vec3(0.45);
        }
      } else if (style == 2) {
        float y = mod(v, 3.6), x = mod(u, 1.5);
        if (v < uBuildingHeight - 0.8 && y > 0.9 && y < 3.0) {
          color = mix(glass, vec3(0.065, 0.12, 0.165), step(0.6, hash21(floor(vec2(u / 1.5, v / 3.6)) + 3.0)));
          if (fract((u + v) * 0.11) < 0.16) color = vec3(0.16, 0.26, 0.31);
          if (x < 0.15) color *= 0.75;
        }
        if (y > 3.0 && y < 3.13) color *= 0.7;
        float lit = hash21(floor(vec2(u / 6.0, v / 3.6)) + 11.0);
        if (uNight > 0.02 && lit < 0.2 * uNight) emission = vec3(0.65, 0.55, 0.32) * 0.5;
      } else if (style == 3) {
        float x = mod(u + 0.6, 3.6), y = mod(v, 3.0);
        if (v < 6.0 && x > 1.1 && x < 2.5 && y > 1.0 && y < 2.3) { color = glass; if (abs(x - 1.8) < 0.08) color = vec3(0.42); }
      } else if (style == 4) {
        if (fract(u) < 0.5) color *= 0.88;
        float x = mod(u, 5.0);
        if (x > 1.0 && x < 4.0 && v < 2.6) color = vec3(0.085, 0.095, 0.095) * (fract(v * 2.0) < 0.5 ? 1.0 : 1.35);
      } else if (style == 7) {
        float x = mod(u, 3.0), y = mod(v, 4.2), r = length(vec2(x - 1.5, max(0.0, y - 2.3)));
        color *= 0.86 + 0.24 * hash21(floor(vUv * 1.4));
        if (v < 4.6) { color *= 0.8; if (fract(v * 1.4) < 0.18) color *= 0.72; }
        if (y > 0.8 && r < 0.95) color = glass;
        else if (y > 0.55 && r < 1.2) color = bright;
        if (y < 0.28) color = mod(v, 8.4) < 4.2 ? bright : color * 0.72;
      } else if (style == 5) {
        float x = mod(u, 5.0) - 2.5;
        if (abs(x) > 2.0) color = bright * 0.92;
        if (v > 3.0 && v < 14.0 - abs(x) * 1.6 && abs(x) < 0.95) { color = glass; if (abs(x) < 0.08) color = bright; }
      } else if (style == 9) {
        float x = mod(u, 2.0), y = mod(v, 3.8);
        if (v > 5.0 && x > 0.55) color = hash21(floor(vec2(u / 2.0, v / 3.8))) > 0.82 ? vec3(0.17, 0.25, 0.3) : vec3(0.045, 0.075, 0.105);
        if (x > 0.55) color *= 0.75;
      } else if (style == 10) {
        float x = mod(u, 1.5);
        float cloud = noise2(vec2(floor(u) + floor(v) * 0.6, floor(v)) * 0.3);
        color = mix(vec3(0.05, 0.11, 0.135), vec3(0.15, 0.275, 0.3), clamp(v * 0.05, 0.0, 0.6) + 0.4 * step(0.5, cloud));
        if (hash21(floor(vec2(u / 1.5, v / 2.0))) > 0.86) color = vec3(0.26, 0.4, 0.42);
        if (x < 0.13 || mod(v, 2.0) < 0.13) color = vec3(0.33, 0.36, 0.36);
        if (mod(v, 4.0) < 0.45) color = vec3(0.42, 0.43, 0.41);
      } else {
        float x = mod(u + 0.6, 3.6), y = mod(v, 3.0);
        if (x > 1.1 && x < 2.5 && y > 1.0 && y < 2.3) color = glass;
      }
      // Height-specific cornice using distance to ground from base level is handled by roof edge in geometry.
    } else if (type == 1) {
      if (normal.y > 0.96) {
        color *= 0.84 + 0.3 * surfaceNoise;
        vec2 cell = floor(vUv / 7.0), local = mod(vUv, 7.0);
        if (hash21(cell) > 0.62 && local.x > 2.0 && local.x < 4.2 && local.y > 2.0 && local.y < 3.6) color = color * 1.5;
      } else {
        float along = abs(normal.x) > abs(normal.z) ? u : v;
        color *= mod(floor(along * 2.0), 2.0) < 0.5 ? 0.86 : 1.1;
        color *= 0.88 + 0.22 * surfaceNoise;
      }
    } else {
      color *= 0.62 + 0.45 * fine * surfaceNoise + 0.25 * step(0.5, hash21(floor(vUv * vec2(2, 4))));
      color = mix(color, vec3(0.02), 0.35 * step(0.6, surfaceNoise));
    }
  } else {
    if (kind == 101.0) {
      color *= uTint;
      float camouflage = noise2(vLocal.xz * 2.5 + vLocal.yy * 0.5);
      color = mix(color, mix(color, vec3(0.095, 0.06, 0.015), step(0.56, camouflage)), 0.55);
    }
    if (uCharred > 0.01) color = mix(color, vec3(0.022, 0.018, 0.02), uCharred * 0.95);
  }

  if (uSnow > 0.01 && normal.y > 0.25 && snowHold) {
    float amount = uSnow * smoothstep(0.25, 0.75, normal.y) - hash21(floor(vWorld.xz * 3.0)) * 0.45;
    if (amount > 0.2) color = mix(color, vec3(0.83, 0.87, 0.93), clamp(amount, 0.0, 0.9));
  }
  color *= 1.0 - 0.26 * uWet;
  vec3 lit = applyLight(color, vWorld, normal, kind >= 100.0 ? uHighlight : 0.0) + emission;
  outColor = vec4(clamp(lit, 0.0, 1.0), outlineMark);
}
