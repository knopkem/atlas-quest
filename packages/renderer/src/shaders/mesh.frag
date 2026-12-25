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
uniform sampler2D uGroundMap;
uniform sampler2D uNoiseMap;
uniform vec4 uGroundGrid;
uniform vec2 uGroundSize;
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
uniform float uBuildingSeed;
uniform vec3 uTint;
uniform float uTintStrength;
uniform float uCharred;
uniform float uHighlight;
uniform vec4 uHeadPosition[2];
uniform vec4 uHeadDirection[2];
uniform vec4 uBubbles[2];
uniform vec3 uCameraForward;
uniform int uBubbleOccluder;
uniform int uPropKind;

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

float referenceHeight(ivec2 cell) {
  cell = clamp(cell, ivec2(0), ivec2(uGroundSize) - 1);
  return texelFetch(uGroundMap, cell, 0).b * 63.75 - 10.0;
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
    if (all(greaterThan(projected, vec3(0.0))) && all(lessThan(projected, vec3(1.0)))) visibility = texture(uShadowMap, vec3(projected.xy, projected.z - 0.00025));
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

  bool referenceGround = kind >= 128.0 && kind < 144.0;
  if (kind < 16.0 || kind == 30.0 || referenceGround) {
    int groundKind = referenceGround ? int(kind) - 128 : int(kind);
    float sourceBrightness = 1.0;
    if (referenceGround) {
      ivec2 cell = ivec2(floor((vWorld.xz - uGroundGrid.xy) / uGroundGrid.z));
      cell = clamp(cell, ivec2(0), ivec2(uGroundSize) - 1);
      sourceBrightness = 0.6 + floor(texelFetch(uGroundMap, cell, 0).g * 255.0 + 0.5) * 0.05;
    }
    vec2 sourceCell = floor((vWorld.xz - normal.xz * 0.02) / 0.5) + 1024.0;
    vec2 noiseUv = (sourceCell + 0.5) / 512.0;
    float coarse = texture(uNoiseMap, noiseUv * 0.45).r;
    float medium = texture(uNoiseMap, noiseUv * 2.2 + 0.3).r;
    float cellRandom = hash31(vec3(sourceCell, floor((vWorld.y - 0.25) / 0.5)));
    float fine = hash31(floor(vWorld * 8.0 + 0.01));
    vec3 grass[5] = vec3[5](vec3(0.046, 0.084, 0.02), vec3(0.084, 0.14, 0.028), vec3(0.146, 0.222, 0.038), vec3(0.235, 0.315, 0.06), vec3(0.345, 0.41, 0.098));
    vec3 soil[4] = vec3[4](vec3(0.112, 0.05, 0.024), vec3(0.19, 0.098, 0.04), vec3(0.3, 0.178, 0.072), vec3(0.4, 0.262, 0.112));
    vec3 grau[5] = vec3[5](vec3(0.04, 0.04, 0.047), vec3(0.078, 0.077, 0.086), vec3(0.13, 0.127, 0.134), vec3(0.235, 0.225, 0.215), vec3(0.4, 0.385, 0.35));

    if (groundKind == 30 || groundKind == 15) {
      float m = fine * 0.6 + noise2(vWorld.xz * 3.0) * 0.4;
      color = m < 0.2 ? vec3(0.085, 0.08, 0.078) : m < 0.38 ? vec3(0.29, 0.115, 0.07) : m < 0.62 ? vec3(0.245, 0.225, 0.195) : m < 0.82 ? vec3(0.37, 0.345, 0.3) : vec3(0.52, 0.48, 0.41);
      color *= 0.8 + 0.3 * coarse;
      outlineMark = groundKind == 15 ? 0.0 : 1.0;
    } else if (referenceGround && (groundKind == 13 || groundKind == 14)) {
      float tone = coarse * 0.55 + medium * 0.45;
      int shade = clamp(int(tone * 5.0 + (cellRandom - 0.5) * 1.6 - 0.6), 0, 3);
      color = groundKind == 13 ? mix(soil[clamp(shade, 0, 2)], grass[1], 0.45) : soil[0] * 1.2;
      if (fine > 0.86) {
        color = groundKind == 13
          ? (cellRandom > 0.5 ? vec3(0.23, 0.13, 0.05) : grass[2])
          : (cellRandom > 0.66 ? vec3(0.56, 0.07, 0.05) : cellRandom > 0.33 ? vec3(0.64, 0.42, 0.06) : vec3(0.5, 0.2, 0.38));
      }
      color *= sourceBrightness;
    } else if (referenceGround && groundKind == 8) {
      color = vec3(0.33, 0.32, 0.315) * (0.8 + 0.3 * fine);
    } else if (referenceGround && (groundKind == 9 || groundKind == 10)) {
      color = (groundKind == 9 ? vec3(0.2, 0.175, 0.15) : vec3(0.42, 0.3, 0.17)) * (0.7 + 0.55 * fine) * sourceBrightness;
    } else if (groundKind == 1 || groundKind == 7) {
      color = mix(grau[1], grau[2], clamp(coarse * 0.9 + (medium - 0.5) * 0.7, 0.0, 1.0));
      if (referenceGround && medium > 0.68) color = grau[1] * 0.8;
      else if (!referenceGround) color *= 1.0 - smoothstep(0.63, 0.78, medium) * 0.16;
      if (fine > 0.95) color *= 1.35;
      if (!referenceGround && groundKind == 7) color *= 1.06;
      if (referenceGround) color *= sourceBrightness;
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
      float variation = referenceGround ? 0.22 * hash31(vec3(grid, 4.0)) + 0.16 * (medium - 0.5) : 0.22 * hash21(grid);
      color = (groundKind == 2 ? vec3(0.335, 0.32, 0.29) : vec3(0.222, 0.216, 0.208)) * (0.86 + variation);
      if (referenceGround && min(local.x, local.y) < 0.13) color *= 0.8;
      else if (!referenceGround && min(local.x, local.y) < 0.085) color *= 0.52;
      if (referenceGround) color *= sourceBrightness;
      else color *= 0.88 + coarse * 0.22;
      if (groundKind == 4 && medium > 0.725) color = grass[1];
    } else if (groundKind == 3) {
      vec2 local = fract(vWorld.xz);
      float variation = referenceGround ? hash31(vec3(floor(vWorld.xz * vec2(1, 2)), 6.0)) : hash21(floor(vWorld.xz * vec2(1, 2)));
      color = vec3(0.335, 0.31, 0.275) * (0.86 + 0.2 * variation);
      if (referenceGround) color *= sourceBrightness * sourceBrightness;
      else {
        float inferredTone = clamp(0.78 + coarse * 0.38 + (medium - 0.5) * 0.16, 0.55, 1.25);
        color *= inferredTone * inferredTone;
      }
      if (!referenceGround && min(local.x, local.y) < 0.055) color *= 0.42;
      if (!referenceGround && min(local.x, local.y) > 0.92) color *= 1.06;
    } else if (groundKind == 5 && !referenceGround) {
      color = vec3(0.42, 0.41, 0.37) * (0.94 + 0.10 * fine);
    } else if (groundKind == 11 && !referenceGround) {
      float sleepers = step(0.72, fract(vWorld.x * 1.25)) + step(0.72, fract(vWorld.z * 1.25));
      color = mix(vec3(0.09, 0.08, 0.075), vec3(0.16, 0.13, 0.095), clamp(sleepers, 0.0, 1.0));
      if (fract(vWorld.x * 0.16) < 0.05 || fract(vWorld.z * 0.16) < 0.05) color = vec3(0.22, 0.23, 0.24);
    } else if (groundKind == 12) {
      float variation = referenceGround ? hash31(vec3(floor(vWorld.xz * 4.0), 7.0)) : fine;
      color = vec3(0.25, 0.235, 0.215) * (0.72 + 0.52 * variation);
      if (referenceGround) color *= sourceBrightness;
      else color *= 0.88 + coarse * 0.2;
    } else if (groundKind == 6) {
      float a = noise2(vWorld.xz * vec2(0.21, 0.29) + uTime * vec2(0.05, 0.03));
      float b = noise2(vWorld.xz * vec2(0.31, 0.23) - uTime * vec2(0.04, 0.05));
      float veins = 1.0 - abs(a - b) * 9.0;
      color = veins > 0.62 ? vec3(0.2, 0.5, 0.52) : veins > 0.1 ? vec3(0.055, 0.24, 0.33) : vec3(0.03, 0.13, 0.225);
      snowHold = false;
    } else if (groundKind == 8 || groundKind == 14) {
      int shade = clamp(int((coarse - 0.27) * 5.0 + (medium - 0.5) + 1.2), 0, 4);
      color = grass[shade] * 0.85;
    } else if (referenceGround) {
      float tone = coarse * 0.55 + medium * 0.45;
      int shade = clamp(int((tone - 0.27) * 5.0 + (cellRandom - 0.5) * 0.8 + 0.7 + (sourceBrightness - 1.0) * 3.0), 0, 3);
      color = grass[shade];
      if (fine > 0.985 && tone > 0.5) color = cellRandom > 0.5 ? vec3(0.7, 0.66, 0.45) : vec3(0.62, 0.45, 0.06);
      else if (fine > 0.955) color = grass[min(shade + 1, 4)];
      if (groundKind == 0 && medium > 0.7) color = soil[2];
    } else {
      int shade = clamp(int((coarse - 0.27) * 5.0 + (medium - 0.5) * 0.8 + 1.4), 0, 4);
      color = grass[shade];
      if (fine > 0.985 && coarse > 0.5) color = medium > 0.5 ? vec3(0.7, 0.66, 0.45) : vec3(0.62, 0.45, 0.06);
    }
    if (!referenceGround && kind != 30.0 && vColorKind.rgb.r < 0.06 && vColorKind.rgb.g < 0.04) color *= 0.65; // baked scorch darkening
    outlineMark = 0.0;
  } else if (kind < 100.0) {
    int style = uStyle;
    int type = kind == 17.0 ? 1 : kind == 18.0 || kind == 19.0 ? 2 : kind == 21.0 ? 3 : 0;
    if (kind == 20.0) { style = 10; type = 0; }
    vec2 quantizedUv = (floor(vUv * 8.0 + 0.01) + 0.5) / 8.0;
    float u = quantizedUv.x, v = quantizedUv.y;
    float fine = hash21(floor(vUv * 8.0 + 0.01) + uBuildingSeed * 31.0);
    float surfaceNoise = texture(uNoiseMap, floor(vUv * 2.0) / 90.0 + uBuildingSeed).r;

    if (type == 0) {
      color *= 0.88 + 0.24 * surfaceNoise;
      vec3 glass = vec3(0.028, 0.05, 0.08), bright = color * 1.35;
      if (style == 0 || style == 6) {
        if (style == 6 && fine > 0.75) color *= 0.75;
        if (v < 0.0) color *= 0.45;
        if (uBuildingHeight > 9.0 && v < 3.8) {
          color = mix(color, vec3(0.2, 0.18, 0.155), 0.55);
          float x = mod(u, 3.4);
          if (x > 0.7 && x < 2.8 && v > 0.4 && v < 3.0) color = hash21(vec2(floor(u / 3.4), uBuildingSeed)) > 0.75 ? vec3(0.42, 0.3, 0.13) : glass * 1.3;
          else if (v > 3.0 && v < 3.5 && x > 0.5 && x < 3.0 && hash21(vec2(floor(u / 6.8), 2.0)) > 0.5) color = mix(vec3(0.35, 0.06, 0.05), vec3(0.06, 0.13, 0.2), step(0.5, hash21(vec2(floor(u / 6.8), 7.0))));
          if (v > 3.6) color = bright;
        } else {
          float floorHeight = uBuildingHeight > 9.0 ? 3.3 : 3.0, y = mod(v - 3.8, floorHeight), x = mod(u, 2.6);
          vec2 id = vec2(floor(u / 2.6), floor((v - 3.8) / floorHeight));
          if (v < uBuildingHeight - 1.0 || uBuildingHeight < 8.0) {
            if (x > 0.75 && x < 1.85 && y > 0.9 && y < 2.5) {
              color = hash21(id + uBuildingSeed * 9.0) > 0.8 ? vec3(0.3, 0.28, 0.23) : glass;
              if (abs(x - 1.3) < 0.08 || abs(y - 1.9) < 0.08) color = bright * 0.8;
            } else if (x > 0.6 && x < 2.0 && ((y > 0.65 && y < 0.9) || (y > 2.5 && y < 2.72))) color = bright;
          }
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
          color = hash21(floor(vUv) + uBuildingSeed * 9.0) > 0.72 ? vec3(0.34, 0.31, 0.25) : glass;
          if (abs(x - 1.9) < 0.08) color = vec3(0.45);
        }
        if (v > uBuildingHeight - 0.4) color *= 0.7;
      } else if (style == 2) {
        float y = mod(v, 3.6), x = mod(u, 1.5);
        if (v < uBuildingHeight - 0.8 && y > 0.9 && y < 3.0) {
          color = mix(glass, vec3(0.065, 0.12, 0.165), step(0.6, hash21(floor(vec2(u / 1.5, v / 3.6)) + uBuildingSeed * 9.0)));
          if (fract((u + v) * 0.11) < 0.16) color = vec3(0.16, 0.26, 0.31);
          if (x < 0.15) color *= 0.75;
        }
        if (y > 3.0 && y < 3.13) color *= 0.7;
        float lit = hash21(floor(vec2(u / 6.0, v / 3.6)) + 11.0);
        if (uNight > 0.02 && lit < 0.2 * uNight) emission = vec3(0.65, 0.55, 0.32) * 0.5;
      } else if (style == 3) {
        float x = mod(u + 0.6, 3.6), y = mod(v, 3.0);
        vec2 id = floor(vec2(u + 0.6, v) / vec2(3.6, 3.0));
        if (v < 0.5) color *= 0.6;
        if (v < 6.0 && x > 1.1 && x < 2.5 && y > 1.0 && y < 2.3 && v < uBuildingHeight - 0.3) {
          color = hash21(id + uBuildingSeed * 9.0) > 0.75 ? vec3(0.32, 0.29, 0.22) : glass;
          if (abs(x - 1.8) < 0.08) color = vec3(0.42);
        } else if (x > 0.95 && x < 2.65 && y > 0.8 && y < 2.5 && v < 6.0 && v < uBuildingHeight - 0.3) color = bright;
      } else if (style == 4) {
        if (fract(u) < 0.5) color *= 0.88;
        float x = mod(u, 5.0);
        if (x > 1.0 && x < 4.0 && v < 2.6) color = vec3(0.085, 0.095, 0.095) * (fract(v * 2.0) < 0.5 ? 1.0 : 1.35);
        else if (v > uBuildingHeight - 1.8 && v < uBuildingHeight - 0.8) color = glass * 1.4;
      } else if (style == 7) {
        float x = mod(u, 3.0), floorHeight = 4.2, y = mod(v, floorHeight);
        vec2 id = floor(vec2(u / 3.0, v / floorHeight));
        vec2 stone = vec2(floor(u + 0.5 * mod(floor(v * 1.4), 2.0)), floor(v * 1.4));
        color *= 0.86 + 0.24 * hash21(stone + uBuildingSeed);
        if (v < 4.6) { color *= 0.8; if (fract(v * 1.4) < 0.18) color *= 0.72; }
        float radius = length(vec2(x - 1.5, max(0.0, y - 2.3)));
        bool tower = uBuildingHeight > 60.0;
        if (tower ? (v > 72.0 && v < uBuildingHeight - 2.0 && mod(u, 4.0) > 1.0 && mod(u, 4.0) < 3.0 && mod(v, 9.0) > 3.0 && mod(v, 9.0) < 6.5) : (v < uBuildingHeight - 1.2 && y > 0.8 && radius < 0.95 && (v < 9.0 || y < 2.9))) {
          color = hash21(id + uBuildingSeed * 9.0) > 0.85 ? vec3(0.32, 0.27, 0.16) : glass;
          if (abs(x - 1.5) < 0.08 || abs(y - 1.9) < 0.07) color = bright * 0.75;
        } else if (!tower && y > 0.55 && radius < 1.2 && v < uBuildingHeight - 1.2) color = bright;
        if (y < 0.28) color = mod(v, floorHeight * 2.0) < floorHeight ? bright : color * 0.72;
        if (tower && mod(v, 14.0) < 0.5) color = bright;
        if (v > uBuildingHeight - 0.6) color = bright;
        else if (v > uBuildingHeight - 1.0) color *= 0.55;
      } else if (style == 8) {
        vec3 red = vec3(0.3, 0.105, 0.065);
        if (uBuildingHeight < 6.0 || v < 4.6) {
          float x = mod(u, 3.0) - 1.5;
          float radius = length(vec2(x, max(0.0, v - 2.4)));
          color = vec3(0.42, 0.26, 0.165) * (0.85 + 0.25 * surfaceNoise);
          if (radius < 1.15) color = radius > 0.98 ? vec3(0.56, 0.4, 0.27) : v > 1.2 && v < 3.0 ? vec3(0.55, 0.36, 0.13) : vec3(0.085, 0.06, 0.045);
          if (v > 4.2) color = bright;
        } else if (uBuildingHeight > 28.0) {
          float x = mod(u, 3.5) - 1.75;
          if (length(vec2(x, v - 25.5)) < 1.45) {
            color = length(vec2(x, v - 25.5)) > 1.2 ? vec3(0.62, 0.43, 0.11) : (abs(x) < 0.12 && v > 25.4 || abs(v - 25.4) < 0.12) ? vec3(0.7) : vec3(0.05, 0.11, 0.26);
          } else if (abs(x) < 0.45 && mod(v, 5.0) > 1.5 && mod(v, 5.0) < 2.5) color = glass;
          if (v > uBuildingHeight - 0.7) color = red;
        } else {
          float x = mod(u, 2.4), y = mod(v - 5.4, 3.6);
          if (v < uBuildingHeight - 2.2 || uBuildingHeight < 13.0) {
            if (x > 0.45 && x < 1.95 && y > 0.7 && y < 2.4) color = abs(x - 1.2) < 0.1 ? red : abs(y - 1.75) < 0.07 ? red : glass;
            else if (x > 0.28 && x < 2.12 && y > 0.5 && y < 2.6) color = red;
          }
          if (y > 3.2) color = red * 1.3;
          if (v > uBuildingHeight - 0.5) color = red;
        }
      } else if (style == 5) {
        float x = mod(u, 5.0) - 2.5;
        float top = min(uBuildingHeight - 3.0, 14.0);
        if (abs(x) > 2.0) color = bright * 0.92;
        if (v > 3.0 && v < top - abs(x) * 1.6 && abs(x) < 0.95) {
          color = hash21(floor(quantizedUv * 2.0)) > 0.7 ? vec3(0.1, 0.09, 0.13) : glass;
          if (abs(x) < 0.08) color = bright;
        }
        if (uBuildingHeight > 40.0 && mod(v, 9.0) < 0.5) color = bright;
      } else if (style == 9) {
        float x = mod(u, 2.0), y = mod(v, 3.8);
        vec2 id = floor(vec2(u / 2.0, v / 3.8));
        if (v > 5.0 && v < uBuildingHeight - 2.5) {
          if (x > 0.55) {
            color = hash21(id + uBuildingSeed * 9.0) > 0.82 ? vec3(0.17, 0.25, 0.3) : vec3(0.045, 0.075, 0.105);
            if (y < 0.7) color = vColorKind.rgb * 0.55;
          } else color = bright * 0.95;
        }
        if (v < 4.6 && v > 0.3 && mod(u, 4.0) > 0.7) color = vec3(0.09, 0.13, 0.16) * (0.9 + 0.5 * surfaceNoise);
        if (v > uBuildingHeight - 0.6) color = bright;
      } else if (style == 10) {
        float x = mod(u, 1.5), y = mod(v, 4.0);
        vec2 id = floor(vec2(u / 1.5, v / 2.0));
        float cloud = texture(uNoiseMap, vec2(floor(u) + floor(v) * 0.6, floor(v)) / 70.0 + uBuildingSeed).r;
        color = mix(vec3(0.05, 0.11, 0.135), vec3(0.15, 0.275, 0.3), clamp(v / uBuildingHeight, 0.0, 1.0) * 0.6 + 0.4 * step(0.5, cloud));
        if (hash21(id + uBuildingSeed * 9.0) > 0.86) color = vec3(0.26, 0.4, 0.42);
        if (x < 0.13 || mod(v, 4.0) < 0.13) color = vec3(0.33, 0.36, 0.36);
        if (y < 0.45) color = vec3(0.42, 0.43, 0.41);
        if (v > uBuildingHeight - 0.6) color = vec3(0.46, 0.46, 0.44);
      } else {
        float x = mod(u + 0.6, 3.6), y = mod(v, 3.0);
        if (x > 1.1 && x < 2.5 && y > 1.0 && y < 2.3) color = glass;
      }
      // Height-specific cornice using distance to ground from base level is handled by roof edge in geometry.
    } else if (type == 1) {
      if (normal.y > 0.995) {
        color *= 0.84 + 0.3 * surfaceNoise;
        vec2 cell = floor(quantizedUv / 7.0), local = mod(quantizedUv, 7.0);
        float selector = hash21(cell + uBuildingSeed * 17.0);
        if (selector > 0.62 && local.x > 2.0 && local.x < 4.2 && local.y > 2.0 && local.y < 3.6) {
          color = selector > 0.84 ? vec3(0.075, 0.12, 0.16) : vColorKind.rgb * 1.7 + 0.05;
          if (local.x < 2.25 || local.y > 3.35) color = vColorKind.rgb * 0.45;
        }
        if (fine > 0.94) color *= 1.2;
      } else {
        float along = abs(normal.x) > abs(normal.z) ? quantizedUv.x : quantizedUv.y;
        float across = abs(normal.x) > abs(normal.z) ? quantizedUv.y : quantizedUv.x;
        color *= mod(floor(along * 2.0), 2.0) < 0.5 ? 0.86 : 1.1;
        color *= 0.88 + 0.22 * surfaceNoise;
        vec2 cell = vec2(floor(along / 4.5), floor(across / 3.2));
        vec2 local = vec2(mod(along, 4.5), mod(across, 3.2));
        if (uStyle == 0 && hash21(cell + uBuildingSeed * 13.0) > 0.6 && local.x > 1.4 && local.x < 2.6 && local.y > 1.0 && local.y < 2.0) color = vec3(0.06, 0.085, 0.11);
      }
    } else {
      color *= 0.62 + 0.45 * fine * surfaceNoise + 0.25 * step(0.5, hash21(floor(vUv * vec2(2, 4))));
      color = mix(color, vec3(0.02), 0.35 * step(0.6, surfaceNoise));
    }
  } else {
    if (uPropKind == 1) {
      if (kind == 105.0) {
        float broad = hash31(floor(vWorld * 1.9));
        float detail = hash31(floor(vWorld * 5.0));
        color *= broad < 0.25 ? 0.62 : broad > 0.78 ? 1.35 : 1.0;
        if (detail > 0.9) color *= 1.45;
        else if (detail < 0.1) color *= 0.55;
      } else if (kind == 100.0) {
        color *= 0.8 + 0.4 * hash31(floor(vWorld * 4.0));
      }
    }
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
  if (referenceGround) {
    ivec2 cell = ivec2(floor((vWorld.xz - normal.xz * 0.02) / 0.5) + 1024.0);
    vec2 gradient = vec2(
      referenceHeight(cell + ivec2(3, 0)) - referenceHeight(cell - ivec2(3, 0)),
      referenceHeight(cell + ivec2(0, 3)) - referenceHeight(cell - ivec2(0, 3))
    ) / 3.0;
    normal = normalize(vec3(-gradient.x, 1.0, -gradient.y));
  }
  vec3 lit = applyLight(color, vWorld, normal, kind >= 100.0 ? uHighlight : 0.0) + emission;
  outColor = vec4(clamp(lit, 0.0, 1.0), outlineMark);
}
