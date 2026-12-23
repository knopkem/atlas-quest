#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;
layout(location=4) in vec4 iPositionSize;
layout(location=5) in vec4 iColorAlpha;
layout(location=6) in vec4 iParams;

uniform mat4 uViewProj;
uniform vec3 uCameraRight;
uniform vec3 uCameraUp;

out vec2 vUv;
out vec4 vColorAlpha;
out vec3 vParams;

void main() {
  vec3 world = iPositionSize.xyz + (uCameraRight * aCorner.x + uCameraUp * aCorner.y) * iPositionSize.w;
  vUv = aCorner;
  vColorAlpha = iColorAlpha;
  vParams = iParams.xyz;
  gl_Position = uViewProj * vec4(world, 1.0);
}
