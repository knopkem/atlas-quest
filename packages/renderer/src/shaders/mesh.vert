#version 300 es
precision highp float;
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec2 aUv;
layout(location=3) in vec4 aColorKind;
layout(location=4) in vec4 iPositionYaw;
layout(location=5) in vec4 iScaleTilt;
layout(location=6) in vec4 iTint;

uniform mat4 uViewProj;
uniform mat4 uModel;
uniform int uInstanced;

out vec3 vWorld;
out vec3 vLocal;
out vec3 vNormal;
out vec2 vUv;
out vec4 vColorKind;

mat3 rotateY(float angle) {
  float c = cos(angle), s = sin(angle);
  return mat3(c, 0, -s, 0, 1, 0, s, 0, c);
}
vec3 rotateFall(vec3 value, float angle, float direction) {
  float c = cos(angle), s = sin(angle);
  vec3 axis = vec3(sin(direction), 0.0, cos(direction));
  return value * c + cross(axis, value) * s + axis * dot(axis, value) * (1.0 - c);
}

void main() {
  vec3 position = aPosition;
  vec3 normal = aNormal;
  vec3 color = aColorKind.rgb;
  if (uInstanced == 1) {
    position *= iScaleTilt.xyz;
    normal /= max(iScaleTilt.xyz, vec3(0.001));
    position = rotateFall(position, iScaleTilt.w, iTint.w);
    normal = rotateFall(normal, iScaleTilt.w, iTint.w);
    mat3 turn = rotateY(iPositionYaw.w);
    position = turn * position + iPositionYaw.xyz;
    normal = turn * normal;
    if (aColorKind.w >= 101.0) color *= iTint.rgb;
  } else {
    position = (uModel * vec4(position, 1.0)).xyz;
    normal = mat3(uModel) * normal;
  }
  vWorld = position;
  vLocal = aPosition;
  vNormal = normal;
  vUv = aUv;
  vColorKind = vec4(color, aColorKind.w);
  gl_Position = uViewProj * vec4(position, 1.0);
}
