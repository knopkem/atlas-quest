#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uImage;
void main() { outColor = vec4(texture(uImage, vUv).rgb, 1.0); }
