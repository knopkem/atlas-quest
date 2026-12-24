#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uImage;
uniform float uFactor;
uniform vec2 uShift;
void main() {
  ivec2 size = textureSize(uImage, 0);
  ivec2 pixel = clamp(ivec2(floor((gl_FragCoord.xy + uShift) / uFactor)), ivec2(0), size - 1);
  outColor = vec4(texelFetch(uImage, pixel, 0).rgb, 1.0);
}
