import {
  basis4,
  clamp,
  cross3,
  dot3,
  identity4,
  lerp,
  lookAt4,
  multiply4,
  normalize3,
  ortho4,
  scale3,
  SeededRandom,
  sub3,
  type Mat4,
  type Vec3,
} from '@atlas/core';
import type { LmrMesh, PropRecord } from '@atlas/map-format';
import type { CityWorld } from '@atlas/world';
import { PropKind } from '@atlas/map-format';
import {
  createProgram,
  destroyGpuMesh,
  updateGpuMesh,
  uploadMesh,
  type GpuMesh,
  type ProgramInfo,
} from './gl';
import { createModels } from './models';

import meshVertex from './shaders/mesh.vert?raw';
import depthFragment from './shaders/depth.frag?raw';
import meshFragment from './shaders/mesh.frag?raw';
import fullscreenVertex from './shaders/fullscreen.vert?raw';
import postFragment from './shaders/post.frag?raw';
import upscaleFragment from './shaders/upscale.frag?raw';
import particleVertex from './shaders/particle.vert?raw';
import particleFragment from './shaders/particle.frag?raw';

const PALETTE_HEX = [
  '0d0c12',
  '19171f',
  '2c2a30',
  '43414a',
  '5d5b62',
  '7c7a7c',
  '9c9a96',
  'bcb9b0',
  'dcd9cc',
  'f7f4ea',
  '17201a',
  '24321c',
  '344722',
  '485f28',
  '5f782f',
  '7b913a',
  '9aa94c',
  'bcc06a',
  '2e2823',
  '4a4138',
  '6b5f50',
  '8d7f6a',
  'ae9f86',
  'd0c2a5',
  '2b1d18',
  '432c20',
  '5e3f2a',
  '7c5636',
  '9b7146',
  'b98f5c',
  'd6b27c',
  'eed6a4',
  '14243a',
  '1d3a57',
  '2a5777',
  '3b7d95',
  '5fa8b0',
  '9ad4cb',
  '2b3550',
  '45567a',
  '6c86a8',
  'a4bccb',
  '3d1216',
  '6b1c1c',
  '9c2c22',
  'c94a2c',
  'e8762e',
  'f7a83b',
  'ffd35a',
  'fff3b0',
  '4a2624',
  '6f3a2e',
  '944f3a',
  'b86a4e',
  '2c1c0e',
  '7a4312',
  'b0661a',
  'dd9527',
  '1f7a34',
  '4ec25a',
  '9df58a',
  '3a2a48',
  '6a4a6c',
  'ffffff',
];

const ZOOM_LEVELS = [4, 6, 8, 10, 12, 16];
const PITCH = (42 * Math.PI) / 180;
// Orthographic eye distance and clip span. Orthographic projection is invariant to eye offset along the
// view direction, so a generous 2 km standoff with a 4 km clip span eliminates near/far plane slicing
// across low-pitch and zoomed-out views while keeping 24-bit depth precision below 0.25 mm.
const CAMERA_DISTANCE = 2000;
const DEPTH_NEAR = 1;
const DEPTH_SPAN = 4000;
const DEPTH_FAR = CAMERA_DISTANCE * 2 + DEPTH_NEAR;
const SHADOW_DISTANCE = 1200;
const SHADOW_NEAR = 10;
const SHADOW_FAR = 2600;
const SUN_DIRECTION = (() => {
  const elevation = (42 * Math.PI) / 180;
  const azimuth = (48 * Math.PI) / 180;
  return normalize3([
    -Math.cos(elevation) * Math.sin(azimuth),
    Math.sin(elevation),
    Math.cos(elevation) * Math.cos(azimuth),
  ]);
})();
const CAR_COLORS: Vec3[] = [
  [0.42, 0.42, 0.44],
  [0.1, 0.1, 0.12],
  [0.62, 0.61, 0.58],
  [0.3, 0.05, 0.04],
  [0.07, 0.13, 0.27],
  [0.25, 0.26, 0.27],
  [0.1, 0.17, 0.11],
  [0.44, 0.36, 0.24],
];

interface RenderTarget {
  fbo: WebGLFramebuffer;
  texture: WebGLTexture;
  depth: WebGLTexture | null;
  width: number;
  height: number;
}

export interface ModelDraw {
  model: string;
  matrix: Mat4;
  tint: Vec3;
  tintStrength?: number;
  charred?: boolean;
  highlight?: number;
}

export interface ParticleDraw {
  position: Vec3;
  size: number;
  color: Vec3;
  alpha: number;
  seed: number;
  brightness: number;
  kind: number;
}

export interface InstanceDraw {
  model: string;
  position: Vec3;
  scale: Vec3;
  yaw?: number;
  tilt?: number;
  color: Vec3;
}

export interface VisibilityBubble {
  position: Vec3;
  radius: number;
}

export interface HeadlightInput {
  position: Vec3;
  direction: Vec3;
  active: boolean;
}

export interface RenderFrame {
  cameraTarget: Vec3;
  cameraYaw: number;
  /** Optional camera elevation in degrees (default 42°, matching the classic diorama view). */
  cameraPitch?: number;
  zoomIndex: number;
  /** Normalized screen position (0..1) for the camera target; defaults to the viewport centre. */
  focusScreenX?: number;
  focusScreenY?: number;
  time: number;
  weather: {
    rain: number;
    snow: number;
    wet: number;
    night: number;
  };
  models?: ModelDraw[];
  instances?: InstanceDraw[];
  headlights?: HeadlightInput[];
  bubbles?: VisibilityBubble[];
  particles?: ParticleDraw[];
}

export interface RendererStats {
  drawCalls: number;
  visibleChunks: number;
  triangleEstimate: number;
  frameMilliseconds: number;
}

function createTarget(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  withDepth: boolean,
): RenderTarget {
  const fbo = gl.createFramebuffer();
  const texture = gl.createTexture();
  if (!fbo || !texture) throw new Error('Unable to allocate render target');
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);

  let depth: WebGLTexture | null = null;
  if (withDepth) {
    depth = gl.createTexture();
    if (!depth) throw new Error('Unable to allocate depth texture');
    gl.bindTexture(gl.TEXTURE_2D, depth);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.DEPTH_COMPONENT24,
      width,
      height,
      0,
      gl.DEPTH_COMPONENT,
      gl.UNSIGNED_INT,
      null,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  }
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (status !== gl.FRAMEBUFFER_COMPLETE) throw new Error(`Incomplete framebuffer (status ${status})`);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, texture, depth, width, height };
}

function destroyTarget(gl: WebGL2RenderingContext, target: RenderTarget | undefined): void {
  if (!target) return;
  gl.deleteFramebuffer(target.fbo);
  gl.deleteTexture(target.texture);
  if (target.depth) gl.deleteTexture(target.depth);
}

function lightColors(weather: RenderFrame['weather']): {
  sun: Vec3;
  ambient: Vec3;
  paletteSwap: Map<string, string>;
} {
  const overcast = Math.max(weather.rain, weather.snow);
  const mixVec = (a: Vec3, b: Vec3, t: number): Vec3 => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
  const scaleValue = 1.05 * (1 - 0.46 * weather.rain - 0.36 * weather.snow);
  const nightScale = 0.4 * (1 - 0.25 * weather.rain) * (1 - 0.5 * weather.snow);
  const energy = scaleValue + (nightScale - scaleValue) * weather.night;
  const ambientDay = 0.42 * (1 + 0.28 * overcast);
  const ambientNight = 0.28 * (1 - 0.42 * weather.snow);
  const ambientEnergy = ambientDay + (ambientNight - ambientDay) * weather.night;
  const sunDay = mixVec([1, 0.95, 0.86], [0.86, 0.92, 1], overcast);
  const sun = mixVec(sunDay, [0.5, 0.66, 1], weather.night).map((value) => value * energy) as Vec3;
  const skyDay = mixVec([0.8, 0.81, 0.88], [0.8, 0.86, 0.95], overcast);
  const sky = mixVec(skyDay, [0.42, 0.56, 1], weather.night).map((value) => value * ambientEnergy) as Vec3;
  const paletteSwap = new Map<string, string>();
  if (weather.snow > 0.05) {
    paletteSwap.set('3a2a48', 'c6d3dd');
    paletteSwap.set('6a4a6c', 'e3eaee');
    paletteSwap.set('9c9a96', '9db0c4');
    if (weather.night > 0.5) paletteSwap.set('7c7a7c', '71809b');
  } else if (weather.night > 0.3) {
    paletteSwap.set('3a2a48', '3b3431');
    paletteSwap.set('6a4a6c', '584c43');
  }
  return { sun, ambient: sky, paletteSwap };
}

export class AtlasRenderer {
  readonly gl: WebGL2RenderingContext;
  readonly canvas: HTMLCanvasElement;
  readonly stats: RendererStats = {
    drawCalls: 0,
    visibleChunks: 0,
    triangleEstimate: 0,
    frameMilliseconds: 0,
  };
  contextLost = false;
  private readonly programs: Record<'mesh' | 'depth' | 'post' | 'upscale', ProgramInfo>;
  private readonly particleProgram: ProgramInfo;
  private readonly particleVao: WebGLVertexArrayObject;
  private readonly particleQuadBuffer: WebGLBuffer;
  private readonly particleInstanceBuffer: WebGLBuffer;
  private readonly models = new Map<string, GpuMesh>();
  private readonly buildingMeshes = new Map<number, { gpu: GpuMesh; version: number }>();
  private readonly terrainMeshes = new Map<string, GpuMesh>();
  private apronMesh: GpuMesh | null = null;
  /** Diagnostic view filter used by model audit tooling; default is full city rendering. */
  debugViewMode: 'normal' | 'terrain-and-landmarks' | 'single-landmark' = 'normal';
  debugLandmarkId: string | null = null;
  private readonly landmarkMeshes = new Map<
    string,
    { gpu: GpuMesh; position: Vec3; yaw: number; radius: number }
  >();
  private readonly shadowTexture: WebGLTexture;
  private readonly shadowFbo: WebGLFramebuffer;
  private readonly lampTexture: WebGLTexture;
  private readonly groundTexture: WebGLTexture;
  private readonly noiseTexture: WebGLTexture;
  private readonly emptyVao: WebGLVertexArrayObject;
  private sceneTarget: RenderTarget | undefined;
  private paletteTarget: RenderTarget | undefined;
  private viewProj: Mat4 = identity4();
  private focusScreenX = 0.5;
  private focusScreenY = 0.5;
  private renderViewProj: Mat4 = identity4();
  private renderFocus: Vec3 = [0, 0, 0];
  private pixelFactor = 1;
  private pixelShift: [number, number] = [0, 0];
  private lightSpace: Mat4 = identity4();
  private viewHeight = 50;
  private aspect = 1;
  private focus: Vec3 = [0, 0, 0];
  private zoomIndex = 2;
  private cameraForward: Vec3 = [0, -0.6, -0.8];
  private cameraRight: Vec3 = [1, 0, 0];
  private cameraUp: Vec3 = [0, 0.8, -0.6];
  private pitchRadians = PITCH;

  constructor(
    private readonly world: CityWorld,
    canvas: HTMLCanvasElement,
    private readonly onContextLost: () => void,
  ) {
    this.canvas = canvas;
    this.world = world;
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('WebGL 2 is required. Enable hardware acceleration or use a current browser.');
    this.gl = gl;
    this.programs = {
      mesh: createProgram(gl, meshVertex, meshFragment, 'world'),
      depth: createProgram(gl, meshVertex, depthFragment, 'shadow'),
      post: createProgram(gl, fullscreenVertex, postFragment, 'palette post-process'),
      upscale: createProgram(gl, fullscreenVertex, upscaleFragment, 'upscale'),
    };
    this.particleProgram = createProgram(gl, particleVertex, particleFragment, 'pixel particles');
    const particleVao = gl.createVertexArray();
    const quadBuffer = gl.createBuffer();
    const instanceBuffer = gl.createBuffer();
    if (!particleVao || !quadBuffer || !instanceBuffer)
      throw new Error('Unable to allocate particle buffers');
    this.particleVao = particleVao;
    this.particleQuadBuffer = quadBuffer;
    this.particleInstanceBuffer = instanceBuffer;
    gl.bindVertexArray(particleVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]),
      gl.STATIC_DRAW,
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
    for (const [location, offset] of [
      [4, 0],
      [5, 16],
      [6, 32],
    ] as const) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 4, gl.FLOAT, false, 48, offset);
      gl.vertexAttribDivisor(location, 1);
    }
    gl.bindVertexArray(null);

    for (const [name, geometry] of createModels())
      this.models.set(name, uploadMesh(gl, geometry.vertices, geometry.indices, true));

    this.apronMesh = this.createApronMesh();

    this.shadowTexture = this.createShadowTexture();
    this.shadowFbo = this.createShadowFramebuffer(this.shadowTexture);
    this.lampTexture = this.createLampTexture();
    this.groundTexture = this.createGroundTexture();
    this.noiseTexture = this.createNoiseTexture();
    const emptyVao = gl.createVertexArray();
    if (!emptyVao) throw new Error('Unable to allocate fullscreen VAO');
    this.emptyVao = emptyVao;

    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.contextLost = true;
      this.onContextLost();
    });
    this.resizeTargets(true);
  }

  private createShadowTexture(): WebGLTexture {
    const gl = this.gl;
    const texture = gl.createTexture();
    if (!texture) throw new Error('Unable to allocate shadow map');
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.DEPTH_COMPONENT24,
      2048,
      2048,
      0,
      gl.DEPTH_COMPONENT,
      gl.UNSIGNED_INT,
      null,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  private createShadowFramebuffer(texture: WebGLTexture): WebGLFramebuffer {
    const gl = this.gl;
    const fbo = gl.createFramebuffer();
    if (!fbo) throw new Error('Unable to allocate shadow framebuffer');
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw new Error('Shadow framebuffer incomplete');
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return fbo;
  }

  private createLampTexture(): WebGLTexture {
    const gl = this.gl;
    const size = 1024;
    const data = new Uint8Array(size * size * 2);
    const groundHeight = (y: number): number => clamp(Math.round((y + 10) * 4), 0, 255);
    for (const prop of this.world.props) {
      if (prop.kind !== PropKind.Lamp) continue;
      const ex = prop.x + 512;
      const ez = prop.z + 512;
      const radius = 11;
      for (
        let z = Math.max(0, Math.floor(ez - radius));
        z <= Math.min(size - 1, Math.ceil(ez + radius));
        z++
      ) {
        for (
          let x = Math.max(0, Math.floor(ex - radius));
          x <= Math.min(size - 1, Math.ceil(ex + radius));
          x++
        ) {
          const distance = Math.hypot(x + 0.5 - ex, z + 0.5 - ez) / radius;
          if (distance >= 1) continue;
          const index = (z * size + x) * 2;
          const value = (1 - distance) * (1 - distance * 0.35) * 255;
          data[index + 1] = groundHeight(prop.baseHeight);
          data[index] = Math.min(255, data[index]! + Math.round(value));
        }
      }
    }
    const texture = gl.createTexture();
    if (!texture) throw new Error('Unable to allocate lamp texture');
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, size, size, 0, gl.RG, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  private createGroundTexture(): WebGLTexture {
    const gl = this.gl;
    const terrain = this.world.terrain;
    const data = new Uint8Array(terrain.width * terrain.rows * 4);
    for (let index = 0; index < terrain.kinds.length; index++) {
      data[index * 4] = terrain.kinds[index]!;
      data[index * 4 + 1] = Math.round((terrain.sourceBrightness[index]! - 0.6) * 20);
      data[index * 4 + 2] = clamp(Math.round((terrain.heights[index]! + 10) * 4), 0, 255);
      data[index * 4 + 3] = 255;
    }
    const texture = gl.createTexture();
    if (!texture) throw new Error('Unable to allocate ground texture');
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      terrain.width,
      terrain.rows,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      data,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  private createNoiseTexture(): WebGLTexture {
    const gl = this.gl;
    const size = 512;
    const values = new Float32Array(size * size);
    const random = new SeededRandom(5);
    let strength = 1;
    for (let cells = 10; cells <= 160; cells *= 2, strength *= 0.5) {
      const gradients = Array.from({ length: cells * cells }, () => {
        const angle = random.next() * Math.PI * 2;
        return [Math.cos(angle), Math.sin(angle)] as const;
      });
      const smooth = (value: number): number => value ** 3 * (value * (value * 6 - 15) + 10);
      for (let y = 0; y < size; y++) {
        const v = (y / size) * cells;
        const row = Math.floor(v);
        const fractionY = smooth(v - row);
        const row0 = (row % cells) * cells;
        const row1 = ((row + 1) % cells) * cells;
        for (let x = 0; x < size; x++) {
          const u = (x / size) * cells;
          const column = Math.floor(u);
          const fractionX = smooth(u - column);
          const column0 = column % cells;
          const column1 = (column + 1) % cells;
          const topLeft = gradients[row0 + column0]!;
          const topRight = gradients[row0 + column1]!;
          const bottomLeft = gradients[row1 + column0]!;
          const bottomRight = gradients[row1 + column1]!;
          const top = lerp(
            topLeft[0] * fractionX + topLeft[1] * fractionY,
            topRight[0] * (fractionX - 1) + topRight[1] * fractionY,
            fractionX,
          );
          const bottom = lerp(
            bottomLeft[0] * fractionX + bottomLeft[1] * (fractionY - 1),
            bottomRight[0] * (fractionX - 1) + bottomRight[1] * (fractionY - 1),
            fractionX,
          );
          values[y * size + x]! += lerp(top, bottom, fractionY) * strength;
        }
      }
    }
    let minimum = Infinity;
    let maximum = -Infinity;
    for (const value of values) {
      minimum = Math.min(minimum, value);
      maximum = Math.max(maximum, value);
    }
    const bytes = Uint8Array.from(values, (value) => ((value - minimum) / (maximum - minimum)) * 255);
    const texture = gl.createTexture();
    if (!texture) throw new Error('Unable to allocate noise texture');
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, size, size, 0, gl.RED, gl.UNSIGNED_BYTE, bytes);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    return texture;
  }

  /** Flat ground apron outside the baked map rectangle so wide views never show an empty void. */
  private createApronMesh(): GpuMesh {
    const t = this.world.terrain;
    const minX = t.minX,
      maxX = t.minX + t.width * t.cellSize,
      minZ = t.minZ,
      maxZ = t.minZ + t.rows * t.cellSize;
    const outer = 8000;
    const sample = (x: number, z: number): number => t.rawHeight(x, z);
    let minEdge = Infinity;
    for (let x = minX; x <= maxX; x += t.cellSize) {
      minEdge = Math.min(minEdge, sample(x, minZ), sample(x, maxZ - 0.01));
    }
    for (let z = minZ; z <= maxZ; z += t.cellSize) {
      minEdge = Math.min(minEdge, sample(minX, z), sample(maxX - 0.01, z));
    }
    const y = minEdge - 0.3;
    // Four non-overlapping strips at one shared elevation cover the entire outer plane including corners.
    const quads: Array<[number[], number[], number[], number[]]> = [
      [
        [-outer, y, minZ],
        [outer, y, minZ],
        [outer, y, -outer],
        [-outer, y, -outer],
      ],
      [
        [-outer, y, maxZ],
        [outer, y, maxZ],
        [outer, y, outer],
        [-outer, y, outer],
      ],
      [
        [minX, y, minZ],
        [minX, y, maxZ],
        [-outer, y, maxZ],
        [-outer, y, minZ],
      ],
      [
        [maxX, y, minZ],
        [maxX, y, maxZ],
        [outer, y, maxZ],
        [outer, y, minZ],
      ],
    ];
    const vertices: number[] = [];
    const indices: number[] = [];
    quads.forEach((q, qi) => {
      const base = qi * 4;
      for (const p of q) {
        vertices.push(p[0]!, p[1]!, p[2]!, 0, 1, 0, 0, 0, 0.2, 0.32, 0.12, 8);
      }
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });
    return uploadMesh(this.gl, new Float32Array(vertices), new Uint32Array(indices), false);
  }

  private resizeTargets(force = false): void {
    const gl = this.gl;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(64, Math.round(this.canvas.clientWidth * ratio));
    const height = Math.max(64, Math.round(this.canvas.clientHeight * ratio));
    if (!force && this.canvas.width === width && this.canvas.height === height && this.sceneTarget) return;
    this.canvas.width = width;
    this.canvas.height = height;
    const factor = clamp(Math.round(height / 470), 1, 5);
    this.pixelFactor = factor;
    const lowWidth = Math.ceil(width / factor) + 2;
    const lowHeight = Math.ceil(height / factor) + 2;
    destroyTarget(gl, this.sceneTarget);
    destroyTarget(gl, this.paletteTarget);
    this.sceneTarget = createTarget(gl, lowWidth, lowHeight, true);
    this.paletteTarget = createTarget(gl, lowWidth, lowHeight, false);
  }

  private uniform(info: ProgramInfo, name: string): WebGLUniformLocation | null {
    return info.uniforms.get(name) ?? null;
  }

  private setMatrices(info: ProgramInfo, viewProj: Mat4, model: Mat4, lightSpace: Mat4): void {
    const gl = this.gl;
    gl.uniformMatrix4fv(this.uniform(info, 'uViewProj'), false, viewProj);
    gl.uniformMatrix4fv(this.uniform(info, 'uModel'), false, model);
    gl.uniformMatrix4fv(this.uniform(info, 'uLightSpace'), false, lightSpace);
  }

  private isVisible(x: number, z: number, radius: number, extra = 0): boolean {
    const halfHeight = this.viewHeight * 0.5;
    const halfWidth = halfHeight * this.aspect;
    return (
      Math.hypot(x - this.focus[0], (z - this.focus[2]) * 0.8) <
      Math.hypot(halfWidth, halfHeight / Math.sin(this.pitchRadians)) + radius + extra
    );
  }

  private syncWorldMeshes(): void {
    const gl = this.gl;
    const start = performance.now();

    // Dirty damaged buildings are rebuilt first so collision and visuals never disagree for long.
    for (const id of [...this.world.dirtyBuildings]) {
      this.world.dirtyBuildings.delete(id);
      const building = this.world.byId.get(id);
      if (!building) continue;
      const data = building.mesh();
      const existing = this.buildingMeshes.get(id);
      if (existing) {
        updateGpuMesh(gl, existing.gpu, data.vertices, data.indices);
        existing.version = building.voxelVersion;
      } else {
        this.buildingMeshes.set(id, {
          gpu: uploadMesh(gl, data.vertices, data.indices, false),
          version: building.voxelVersion,
        });
      }
      building.meshDirty = false;
      if (performance.now() - start > 5) break;
    }

    const pending: Array<(typeof this.world.buildings)[number]> = [];
    for (const building of this.world.buildings) {
      if (this.buildingMeshes.has(building.id)) continue;
      if (!this.isVisible(building.originX, building.originZ, building.boundingRadius)) continue;
      pending.push(building);
    }
    // Mesh nearby buildings around the current focus first so the question landmark's context appears promptly.
    pending.sort(
      (a, b) =>
        Math.hypot(a.originX - this.focus[0], a.originZ - this.focus[2]) -
        Math.hypot(b.originX - this.focus[0], b.originZ - this.focus[2]),
    );
    for (const building of pending.slice(0, 12)) {
      const data = building.mesh();
      this.buildingMeshes.set(building.id, {
        gpu: uploadMesh(gl, data.vertices, data.indices, false),
        version: building.voxelVersion,
      });
    }

    for (const key of [...this.world.terrain.dirtyChunks]) {
      const [cxText, czText] = key.split(',');
      const cx = Number(cxText),
        cz = Number(czText);
      const chunkX = cx * this.world.terrain.chunkCells;
      const chunkZ = cz * this.world.terrain.chunkCells;
      const worldX =
        this.world.terrain.minX +
        (chunkX + this.world.terrain.chunkCells * 0.5) * this.world.terrain.cellSize;
      const worldZ =
        this.world.terrain.minZ +
        (chunkZ + this.world.terrain.chunkCells * 0.5) * this.world.terrain.cellSize;
      if (!this.isVisible(worldX, worldZ, 32, 40) && this.terrainMeshes.has(key)) continue;
      if (this.terrainMeshes.has(key) && performance.now() - start > 4) continue;
      const data = this.world.terrain.chunkMesh(cx, cz);
      const existing = this.terrainMeshes.get(key);
      if (existing) updateGpuMesh(gl, existing, data.vertices, data.indices);
      else this.terrainMeshes.set(key, uploadMesh(gl, data.vertices, data.indices, false));
      this.world.terrain.dirtyChunks.delete(key);
      if (performance.now() - start > 6) break;
    }
  }

  private drawMesh(mesh: GpuMesh): void {
    const gl = this.gl;
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
    this.stats.drawCalls++;
    this.stats.triangleEstimate += mesh.count / 3;
  }

  private drawInstanced(mesh: GpuMesh, values: number[]): void {
    const gl = this.gl;
    if (!mesh.instanceBuffer || values.length === 0) return;
    const count = Math.floor(values.length / 12);
    gl.bindVertexArray(mesh.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.instanceBuffer);
    const typed = new Float32Array(values);
    gl.bufferData(gl.ARRAY_BUFFER, typed, gl.DYNAMIC_DRAW);
    gl.drawElementsInstanced(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0, count);
    mesh.instanceCount = count;
    this.stats.drawCalls++;
    this.stats.triangleEstimate += (mesh.count / 3) * count;
  }

  private collectPropInstances(extra: InstanceDraw[]): Map<string, number[]> {
    const groups = new Map<string, number[]>();
    const push = (model: string, values: number[]): void => {
      const list = groups.get(model);
      if (list) list.push(...values);
      else groups.set(model, [...values]);
    };
    for (const prop of this.world.props) {
      if (!this.isVisible(prop.x, prop.z, 8, 10)) continue;
      const model = this.propModel(prop);
      const y = prop.baseHeight;
      if (prop.kind === PropKind.Tree) {
        const size = prop.scale;
        const width = prop.colorIndex > 0 ? prop.colorIndex / 4 : size * 0.58;
        const depth = prop.colorIndex > 0 && prop.flags > 0 ? width * (prop.flags / 16) : width;
        push(model, [prop.x, y, prop.z, prop.yaw, width, size, depth, 0, 1, 1, 1, 0]);
      } else if (prop.kind === PropKind.Car) {
        const color = CAR_COLORS[prop.colorIndex % CAR_COLORS.length]!;
        push(model, [
          prop.x,
          y,
          prop.z,
          prop.yaw,
          prop.scale,
          prop.scale,
          prop.scale,
          0,
          color[0],
          color[1],
          color[2],
          0,
        ]);
      } else if (prop.kind === PropKind.Lamp) {
        push(model, [prop.x, y, prop.z, prop.yaw, 1, 1, 1, 0, 1, 1, 1, 0]);
      } else {
        push(model, [prop.x, y, prop.z, prop.yaw, 1, 1, 1, 0, 1, 1, 1, 0]);
      }
    }
    for (const instance of extra) {
      push(instance.model, [
        instance.position[0],
        instance.position[1],
        instance.position[2],
        instance.yaw ?? 0,
        instance.scale[0],
        instance.scale[1],
        instance.scale[2],
        instance.tilt ?? 0,
        instance.color[0],
        instance.color[1],
        instance.color[2],
        0,
      ]);
    }
    return groups;
  }

  private propModel(prop: PropRecord): string {
    if (prop.kind === PropKind.Tree) return `tree${prop.variant % 16}${prop.variant >= 16 ? 1 : 0}`;
    if (prop.kind === PropKind.Car) return `car${prop.variant % 5}`;
    if (prop.kind === PropKind.Lamp) return 'lamp';
    return 'bench';
  }

  private drawWorldPass(shadow: boolean, frame: RenderFrame, propGroups: Map<string, number[]>): void {
    const gl = this.gl;
    const info = shadow ? this.programs.depth : this.programs.mesh;
    gl.useProgram(info.program);
    this.setMatrices(info, shadow ? this.lightSpace : this.renderViewProj, identity4(), this.lightSpace);
    gl.uniform1i(this.uniform(info, 'uInstanced'), 0);
    gl.uniform3fv(this.uniform(info, 'uTint'), new Float32Array([1, 1, 1]));
    gl.uniform1f(this.uniform(info, 'uTintStrength'), 0);
    gl.uniform1f(this.uniform(info, 'uHighlight'), 0);
    gl.uniform1f(this.uniform(info, 'uCharred'), 0);
    gl.uniform1i(this.uniform(info, 'uBubbleOccluder'), 0);
    gl.uniform1i(this.uniform(info, 'uPropKind'), 0);

    if (!shadow) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.shadowTexture);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.lampTexture);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.groundTexture);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, this.noiseTexture);
      const lighting = lightColors(frame.weather);
      gl.uniform1i(this.uniform(info, 'uShadowMap'), 0);
      gl.uniform1i(this.uniform(info, 'uLampMap'), 1);
      gl.uniform1i(this.uniform(info, 'uGroundMap'), 2);
      gl.uniform1i(this.uniform(info, 'uNoiseMap'), 3);
      gl.uniform4f(
        this.uniform(info, 'uGroundGrid'),
        this.world.terrain.minX,
        this.world.terrain.minZ,
        this.world.terrain.cellSize,
        0,
      );
      gl.uniform2f(this.uniform(info, 'uGroundSize'), this.world.terrain.width, this.world.terrain.rows);
      gl.uniform3fv(this.uniform(info, 'uSunDirection'), new Float32Array(SUN_DIRECTION));
      gl.uniform3fv(this.uniform(info, 'uSunLight'), new Float32Array(lighting.sun));
      gl.uniform3fv(this.uniform(info, 'uAmbient'), new Float32Array(lighting.ambient));
      gl.uniform1f(this.uniform(info, 'uTime'), frame.time);
      gl.uniform1f(this.uniform(info, 'uNight'), frame.weather.night);
      gl.uniform1f(this.uniform(info, 'uWet'), frame.weather.wet);
      gl.uniform1f(this.uniform(info, 'uSnow'), frame.weather.snow);

      const headPosition = new Float32Array(8);
      const headDirection = new Float32Array(8);
      for (let index = 0; index < 2; index++) {
        const headlight = frame.headlights?.[index];
        if (!headlight) continue;
        headPosition.set([...headlight.position, 1], index * 4);
        headDirection.set(
          [headlight.direction[0], headlight.direction[2], headlight.active ? 1 : 0, 0],
          index * 4,
        );
      }
      gl.uniform4fv(this.uniform(info, 'uHeadPosition'), headPosition);
      gl.uniform4fv(this.uniform(info, 'uHeadDirection'), headDirection);
      const bubbles = new Float32Array(8);
      for (let index = 0; index < 2; index++) {
        const bubble = frame.bubbles?.[index];
        if (bubble) bubbles.set([...bubble.position, bubble.radius], index * 4);
      }
      gl.uniform4fv(this.uniform(info, 'uBubbles'), bubbles);
      gl.uniform3fv(this.uniform(info, 'uCameraForward'), new Float32Array(this.cameraForward));
    }

    // Terrain chunks and outer ground apron.
    const chunkCells = this.world.terrain.chunkCells;
    for (const [key, mesh] of this.terrainMeshes) {
      const [cxText, czText] = key.split(',');
      const wx =
        this.world.terrain.minX +
        (Number(cxText) * chunkCells + chunkCells * 0.5) * this.world.terrain.cellSize;
      const wz =
        this.world.terrain.minZ +
        (Number(czText) * chunkCells + chunkCells * 0.5) * this.world.terrain.cellSize;
      if (this.isVisible(wx, wz, chunkCells * this.world.terrain.cellSize, shadow ? 100 : 20))
        this.drawMesh(mesh);
    }
    if (this.apronMesh) this.drawMesh(this.apronMesh);

    if (this.debugViewMode !== 'normal') {
      for (const [id, item] of this.landmarkMeshes) {
        if (this.debugViewMode === 'single-landmark' && id !== this.debugLandmarkId) continue;
        if (!this.isVisible(item.position[0], item.position[2], item.radius, shadow ? 40 : 0)) continue;
        const matrix = modelMatrix(item.position[0], item.position[1], item.position[2], item.yaw);
        this.setMatrices(info, shadow ? this.lightSpace : this.renderViewProj, matrix, this.lightSpace);
        gl.uniform1i(this.uniform(info, 'uInstanced'), 0);
        gl.uniform1i(this.uniform(info, 'uStyle'), 0);
        gl.uniform1f(this.uniform(info, 'uBuildingHeight'), 20);
        gl.uniform1i(this.uniform(info, 'uPropKind'), 0);
        gl.uniform1i(this.uniform(info, 'uBubbleOccluder'), 0);
        gl.uniform3fv(this.uniform(info, 'uTint'), new Float32Array([1, 1, 1]));
        gl.uniform1f(this.uniform(info, 'uTintStrength'), 0);
        gl.uniform1f(this.uniform(info, 'uCharred'), 0);
        gl.uniform1f(this.uniform(info, 'uHighlight'), 0);
        this.drawMesh(item.gpu);
      }
      return;
    }

    for (const building of this.world.buildings) {
      const entry = this.buildingMeshes.get(building.id);
      if (
        !entry ||
        !this.isVisible(building.originX, building.originZ, building.boundingRadius, shadow ? 80 : 0)
      )
        continue;
      gl.uniform1i(this.uniform(info, 'uStyle'), building.style);
      gl.uniform1f(this.uniform(info, 'uBuildingHeight'), building.maxHeight);
      gl.uniform1f(this.uniform(info, 'uBuildingSeed'), building.seed % 256);
      gl.uniform1i(this.uniform(info, 'uBubbleOccluder'), 1);
      this.drawMesh(entry.gpu);
    }
    gl.uniform1i(this.uniform(info, 'uBubbleOccluder'), 0);

    // Explicit landmark models share the same shadow and colour pipeline as city geometry.
    for (const item of this.landmarkMeshes.values()) {
      if (!this.isVisible(item.position[0], item.position[2], item.radius, shadow ? 40 : 0)) continue;
      const matrix = modelMatrix(item.position[0], item.position[1], item.position[2], item.yaw);
      this.setMatrices(info, shadow ? this.lightSpace : this.renderViewProj, matrix, this.lightSpace);
      gl.uniform1i(this.uniform(info, 'uInstanced'), 0);
      gl.uniform1i(this.uniform(info, 'uStyle'), 0);
      gl.uniform1f(this.uniform(info, 'uBuildingHeight'), 20);
      gl.uniform1i(this.uniform(info, 'uPropKind'), 0);
      gl.uniform1i(this.uniform(info, 'uBubbleOccluder'), 0);
      gl.uniform3fv(this.uniform(info, 'uTint'), new Float32Array([1, 1, 1]));
      gl.uniform1f(this.uniform(info, 'uTintStrength'), 0);
      gl.uniform1f(this.uniform(info, 'uCharred'), 0);
      gl.uniform1f(this.uniform(info, 'uHighlight'), 0);
      this.drawMesh(item.gpu);
    }

    // Individual instanced-model matrices (props or UI highlights).
    for (const item of frame.models ?? []) {
      const mesh = this.models.get(item.model);
      if (!mesh) continue;
      this.setMatrices(info, shadow ? this.lightSpace : this.renderViewProj, item.matrix, this.lightSpace);
      gl.uniform1i(this.uniform(info, 'uInstanced'), 0);
      gl.uniform3fv(this.uniform(info, 'uTint'), new Float32Array(item.tint));
      gl.uniform1f(this.uniform(info, 'uTintStrength'), item.tintStrength ?? 1);
      gl.uniform1f(this.uniform(info, 'uCharred'), item.charred ? 1 : 0);
      gl.uniform1f(this.uniform(info, 'uHighlight'), shadow ? 0 : (item.highlight ?? 0));
      this.drawMesh(mesh);
      gl.uniform1f(this.uniform(info, 'uHighlight'), 0);
    }

    // Props and particles. Reset tint strength so instance tint owns kind 101.
    this.setMatrices(info, shadow ? this.lightSpace : this.renderViewProj, identity4(), this.lightSpace);
    gl.uniform1i(this.uniform(info, 'uInstanced'), 1);
    gl.uniform3fv(this.uniform(info, 'uTint'), new Float32Array([1, 1, 1]));
    gl.uniform1f(this.uniform(info, 'uTintStrength'), 0);
    gl.uniform1f(this.uniform(info, 'uHighlight'), 0);
    gl.uniform1f(this.uniform(info, 'uCharred'), 0);
    gl.uniform1i(this.uniform(info, 'uBubbleOccluder'), 0);
    for (const [modelName, values] of propGroups) {
      const mesh = this.models.get(modelName);
      if (!mesh) continue;
      gl.uniform1i(this.uniform(info, 'uBubbleOccluder'), modelName.startsWith('tree') ? 2 : 0);
      gl.uniform1i(
        this.uniform(info, 'uPropKind'),
        modelName.startsWith('tree')
          ? 1
          : modelName.startsWith('car')
            ? 2
            : modelName === 'lamp'
              ? 3
              : modelName === 'bench'
                ? 4
                : 0,
      );
      this.drawInstanced(mesh, values);
    }
    gl.uniform1i(this.uniform(info, 'uBubbleOccluder'), 0);
  }

  render(frame: RenderFrame): void {
    if (this.contextLost) return;
    const start = performance.now();
    this.stats.drawCalls = 0;
    this.stats.triangleEstimate = 0;
    this.resizeTargets();
    const scene = this.sceneTarget!;
    const zFloat = clamp(frame.zoomIndex, -4, ZOOM_LEVELS.length - 1);
    // Negative zoom indices extend the diorama zoom range outwards for Explorer overviews while keeping
    // non-negative preset zoom indices identical to the classic ZOOM_LEVELS table.
    this.zoomIndex =
      zFloat >= 0
        ? (() => {
            const zBase = Math.floor(zFloat);
            const zFrac = zFloat - zBase;
            const z0 = ZOOM_LEVELS[zBase]!;
            const z1 = ZOOM_LEVELS[Math.min(ZOOM_LEVELS.length - 1, zBase + 1)]!;
            return z0 * (1 - zFrac) + z1 * zFrac;
          })()
        : ZOOM_LEVELS[0]! * Math.pow(0.72, -zFloat);
    this.viewHeight = (scene.height * Math.SQRT2) / this.zoomIndex;
    this.aspect = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight);
    this.focus = frame.cameraTarget;
    this.pitchRadians = ((frame.cameraPitch ?? 42) * Math.PI) / 180;

    const cp = Math.cos(this.pitchRadians),
      sp = Math.sin(this.pitchRadians);
    const eye: Vec3 = [
      this.focus[0] + Math.sin(frame.cameraYaw) * cp * CAMERA_DISTANCE,
      this.focus[1] + sp * CAMERA_DISTANCE,
      this.focus[2] + Math.cos(frame.cameraYaw) * cp * CAMERA_DISTANCE,
    ];
    this.cameraForward = normalize3(sub3(this.focus, eye));
    this.cameraRight = normalize3(cross3([0, 1, 0], scale3(this.cameraForward, -1)));
    this.cameraUp = cross3(scale3(this.cameraForward, -1), this.cameraRight);
    const halfHeight = this.viewHeight * 0.5;
    const halfWidth = halfHeight * this.aspect;
    this.focusScreenX = clamp(frame.focusScreenX ?? 0.5, 0.05, 0.95);
    this.focusScreenY = clamp(frame.focusScreenY ?? 0.5, 0.05, 0.95);
    const focusOffsetX = this.focusScreenX * 2 - 1;
    const focusOffsetY = 1 - this.focusScreenY * 2;
    this.viewProj = multiply4(
      ortho4(-halfWidth, halfWidth, -halfHeight, halfHeight, DEPTH_NEAR, DEPTH_FAR),
      lookAt4(eye, this.focus),
    );
    this.viewProj[12] = this.viewProj[12]! + focusOffsetX;
    this.viewProj[13] = this.viewProj[13]! + focusOffsetY;
    const worldPixel = Math.SQRT2 / this.zoomIndex;
    const pixelX = dot3(this.focus, this.cameraRight) / worldPixel;
    const pixelY = dot3(this.focus, this.cameraUp) / worldPixel;
    const roundedX = Math.round(pixelX);
    const roundedY = Math.round(pixelY);
    const forwardOffset = dot3(this.focus, this.cameraForward);
    this.renderFocus = [
      this.cameraRight[0] * roundedX * worldPixel +
        this.cameraUp[0] * roundedY * worldPixel +
        this.cameraForward[0] * forwardOffset,
      this.cameraRight[1] * roundedX * worldPixel +
        this.cameraUp[1] * roundedY * worldPixel +
        this.cameraForward[1] * forwardOffset,
      this.cameraRight[2] * roundedX * worldPixel +
        this.cameraUp[2] * roundedY * worldPixel +
        this.cameraForward[2] * forwardOffset,
    ];
    const renderEye: Vec3 = [
      this.renderFocus[0] + Math.sin(frame.cameraYaw) * cp * CAMERA_DISTANCE,
      this.renderFocus[1] + sp * CAMERA_DISTANCE,
      this.renderFocus[2] + Math.cos(frame.cameraYaw) * cp * CAMERA_DISTANCE,
    ];
    this.renderViewProj = multiply4(
      ortho4(-halfWidth, halfWidth, -halfHeight, halfHeight, DEPTH_NEAR, DEPTH_FAR),
      lookAt4(renderEye, this.renderFocus),
    );
    this.renderViewProj[12] = this.renderViewProj[12]! + focusOffsetX;
    this.renderViewProj[13] = this.renderViewProj[13]! + focusOffsetY;
    this.pixelShift = [
      (scene.width * this.pixelFactor - this.canvas.width) * 0.5 + (pixelX - roundedX) * this.pixelFactor,
      (scene.height * this.pixelFactor - this.canvas.height) * 0.5 + (pixelY - roundedY) * this.pixelFactor,
    ];

    const lightRadius = Math.hypot(halfWidth, halfHeight / sp) + 4;
    const lightOrigin = this.lightSpaceOrigin(lightRadius);
    this.lightSpace = multiply4(
      ortho4(-lightRadius, lightRadius, -lightRadius, lightRadius, SHADOW_NEAR, SHADOW_FAR),
      lookAt4(lightOrigin, this.focus, [0, 1, 0]),
    );

    this.syncWorldMeshes();
    const propGroups = this.collectPropInstances(frame.instances ?? []);
    const gl = this.gl;

    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.viewport(0, 0, 2048, 2048);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 2);
    this.drawWorldPass(true, frame, propGroups);
    gl.disable(gl.POLYGON_OFFSET_FILL);

    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fbo);
    gl.viewport(0, 0, scene.width, scene.height);
    gl.clearColor(0.16, 0.17, 0.19, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.drawWorldPass(false, frame, propGroups);
    this.drawParticles(frame.particles ?? []);

    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.emptyVao);

    const paletteTarget = this.paletteTarget!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, paletteTarget.fbo);
    gl.viewport(0, 0, paletteTarget.width, paletteTarget.height);
    const post = this.programs.post;
    gl.useProgram(post.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, scene.texture);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, scene.depth);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.noiseTexture);
    gl.uniform1i(this.uniform(post, 'uScene'), 0);
    gl.uniform1i(this.uniform(post, 'uDepth'), 1);
    gl.uniform1i(this.uniform(post, 'uNoiseMap'), 2);
    const lighting = lightColors(frame.weather);
    const paletteValues: number[] = [];
    for (const hex of PALETTE_HEX) {
      const mapped = lighting.paletteSwap.get(hex) ?? hex;
      const red = parseInt(mapped.slice(0, 2), 16) / 255;
      const green = parseInt(mapped.slice(2, 4), 16) / 255;
      const blue = parseInt(mapped.slice(4, 6), 16) / 255;
      paletteValues.push(red, green, blue);
    }
    gl.uniform3fv(this.uniform(post, 'uPalette'), new Float32Array(paletteValues));
    gl.uniform2f(this.uniform(post, 'uTexel'), 1 / paletteTarget.width, 1 / paletteTarget.height);
    gl.uniform1f(this.uniform(post, 'uTime'), frame.time);
    gl.uniform1f(this.uniform(post, 'uRain'), frame.weather.rain);
    gl.uniform1f(this.uniform(post, 'uSnow'), frame.weather.snow);
    gl.uniform1f(this.uniform(post, 'uNight'), frame.weather.night);
    gl.uniform1f(
      this.uniform(post, 'uClouds'),
      (1 - Math.max(frame.weather.rain, frame.weather.snow)) * (1 - frame.weather.night),
    );
    gl.uniform3fv(this.uniform(post, 'uCameraTarget'), new Float32Array(this.renderFocus));
    gl.uniform3fv(this.uniform(post, 'uCameraRight'), new Float32Array(this.cameraRight));
    gl.uniform3fv(this.uniform(post, 'uCameraUp'), new Float32Array(this.cameraUp));
    gl.uniform3fv(this.uniform(post, 'uCameraForward'), new Float32Array(this.cameraForward));
    gl.uniform3fv(this.uniform(post, 'uSunDirection'), new Float32Array(SUN_DIRECTION));
    gl.uniform2f(this.uniform(post, 'uViewSize'), halfWidth, halfHeight);
    gl.uniform1f(this.uniform(post, 'uDepthSpan'), DEPTH_SPAN);
    gl.uniform1f(this.uniform(post, 'uDepthOffset'), DEPTH_NEAR - CAMERA_DISTANCE);
    // Counter-translate the screen-space Bayer grid in whole low-resolution pixel steps.
    const wrapPixel = (value: number): number => ((value % 4) + 4) % 4;
    gl.uniform2i(
      this.uniform(post, 'uDitherOffset'),
      wrapPixel(roundedX - (scene.width >> 1)),
      wrapPixel(roundedY - (scene.height >> 1)),
    );
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.stats.drawCalls++;

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    const upscale = this.programs.upscale;
    gl.useProgram(upscale.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, paletteTarget.texture);
    gl.uniform1i(this.uniform(upscale, 'uImage'), 0);
    gl.uniform1f(this.uniform(upscale, 'uFactor'), this.pixelFactor);
    gl.uniform2f(this.uniform(upscale, 'uShift'), this.pixelShift[0], this.pixelShift[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.stats.drawCalls++;

    this.stats.frameMilliseconds = performance.now() - start;
  }

  private drawParticles(particles: ParticleDraw[]): void {
    if (particles.length === 0) return;
    const gl = this.gl;
    const values = new Float32Array(particles.length * 12);
    for (let index = 0; index < particles.length; index++) {
      const particle = particles[index]!;
      values.set(
        [
          particle.position[0],
          particle.position[1],
          particle.position[2],
          particle.size,
          particle.color[0],
          particle.color[1],
          particle.color[2],
          particle.alpha,
          particle.seed,
          particle.brightness,
          particle.kind,
          0,
        ],
        index * 12,
      );
    }
    const info = this.particleProgram;
    gl.useProgram(info.program);
    gl.uniformMatrix4fv(this.uniform(info, 'uViewProj'), false, this.renderViewProj);
    gl.uniform3fv(this.uniform(info, 'uCameraRight'), new Float32Array(this.cameraRight));
    gl.uniform3fv(this.uniform(info, 'uCameraUp'), new Float32Array(this.cameraUp));
    gl.bindVertexArray(this.particleVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.particleInstanceBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, values, gl.DYNAMIC_DRAW);
    gl.depthMask(true);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, particles.length);
    this.stats.drawCalls++;
  }

  private lightSpaceOrigin(radius: number): Vec3 {
    const spacing = (2 * radius) / 2048;
    const lx = normalize3(cross3(SUN_DIRECTION, [0, 1, 0]));
    const ly = cross3(lx, SUN_DIRECTION);
    const alongX = (this.focus[0] * lx[0] + this.focus[1] * lx[1] + this.focus[2] * lx[2]) / spacing;
    const alongY = (this.focus[0] * ly[0] + this.focus[1] * ly[1] + this.focus[2] * ly[2]) / spacing;
    const snappedX = Math.round(alongX) * spacing;
    const snappedY = Math.round(alongY) * spacing;
    const base: Vec3 = [
      lx[0] * snappedX +
        ly[0] * snappedY +
        SUN_DIRECTION[0] *
          (this.focus[0] * SUN_DIRECTION[0] +
            this.focus[1] * SUN_DIRECTION[1] +
            this.focus[2] * SUN_DIRECTION[2]),
      lx[1] * snappedX +
        ly[1] * snappedY +
        SUN_DIRECTION[1] *
          (this.focus[0] * SUN_DIRECTION[0] +
            this.focus[1] * SUN_DIRECTION[1] +
            this.focus[2] * SUN_DIRECTION[2]),
      lx[2] * snappedX +
        ly[2] * snappedY +
        SUN_DIRECTION[2] *
          (this.focus[0] * SUN_DIRECTION[0] +
            this.focus[1] * SUN_DIRECTION[1] +
            this.focus[2] * SUN_DIRECTION[2]),
    ];
    return [
      base[0] + SUN_DIRECTION[0] * SHADOW_DISTANCE,
      base[1] + SUN_DIRECTION[1] * SHADOW_DISTANCE,
      base[2] + SUN_DIRECTION[2] * SHADOW_DISTANCE,
    ];
  }

  project(point: Vec3): [number, number] {
    const m = this.viewProj;
    const x = m[0]! * point[0] + m[4]! * point[1] + m[8]! * point[2] + m[12]!;
    const y = m[1]! * point[0] + m[5]! * point[1] + m[9]! * point[2] + m[13]!;
    const w = m[3]! * point[0] + m[7]! * point[1] + m[11]! * point[2] + m[15]!;
    return [
      ((x / (w || 1)) * 0.5 + 0.5) * this.canvas.clientWidth,
      (0.5 - (y / (w || 1)) * 0.5) * this.canvas.clientHeight,
    ];
  }

  rayFromScreen(x: number, y: number): { origin: Vec3; direction: Vec3 } {
    const focusX = this.canvas.clientWidth * this.focusScreenX;
    const focusY = this.canvas.clientHeight * this.focusScreenY;
    const u = (x - focusX) * ((this.viewHeight * this.aspect) / this.canvas.clientWidth);
    const v = (focusY - y) * (this.viewHeight / this.canvas.clientHeight);
    return {
      origin: [
        this.focus[0] +
          this.cameraRight[0] * u +
          this.cameraUp[0] * v -
          this.cameraForward[0] * (CAMERA_DISTANCE - 2),
        this.focus[1] + this.cameraUp[1] * v - this.cameraForward[1] * (CAMERA_DISTANCE - 2),
        this.focus[2] +
          this.cameraRight[2] * u +
          this.cameraUp[2] * v -
          this.cameraForward[2] * (CAMERA_DISTANCE - 2),
      ],
      direction: this.cameraForward,
    };
  }

  /** Registers or replaces an explicit landmark mesh in local metre coordinates. */
  registerLandmarkMesh(id: string, mesh: LmrMesh, position: Vec3, yaw = 0): void {
    const existing = this.landmarkMeshes.get(id);
    if (existing) destroyGpuMesh(this.gl, existing.gpu);
    const gpu = uploadMesh(this.gl, mesh.vertices, mesh.indices, false);
    const radius =
      Math.hypot(
        mesh.bounds.max[0] - mesh.bounds.min[0],
        (mesh.bounds.max[1] - mesh.bounds.min[1]) * 1.2,
        mesh.bounds.max[2] - mesh.bounds.min[2],
      ) *
        0.65 +
      12;
    this.landmarkMeshes.set(id, { gpu, position: [...position] as Vec3, yaw, radius });
  }

  /** Deterministically deletes all registered landmark GPU meshes. */
  clearLandmarkMeshes(): void {
    for (const item of this.landmarkMeshes.values()) destroyGpuMesh(this.gl, item.gpu);
    this.landmarkMeshes.clear();
  }

  get gpuMeshCount(): number {
    return this.models.size + this.buildingMeshes.size + this.terrainMeshes.size + this.landmarkMeshes.size;
  }

  get registeredLandmarkCount(): number {
    return this.landmarkMeshes.size;
  }

  /** Current orthographic view height in metres (used to convert screen pan deltas). */
  getViewHeight(): number {
    return this.viewHeight;
  }

  /** Uploads nearby terrain and building meshes around the current camera focus without drawing frames. */
  prewarmMeshes(iterations = 70): void {
    for (let i = 0; i < iterations; i++) this.syncWorldMeshes();
  }

  dispose(): void {
    const gl = this.gl;
    this.clearLandmarkMeshes();
    for (const mesh of this.models.values()) destroyGpuMesh(gl, mesh);
    for (const entry of this.buildingMeshes.values()) destroyGpuMesh(gl, entry.gpu);
    for (const mesh of this.terrainMeshes.values()) destroyGpuMesh(gl, mesh);
    for (const program of Object.values(this.programs)) gl.deleteProgram(program.program);
    gl.deleteProgram(this.particleProgram.program);
    gl.deleteBuffer(this.particleQuadBuffer);
    gl.deleteBuffer(this.particleInstanceBuffer);
    gl.deleteVertexArray(this.particleVao);
    if (this.apronMesh) destroyGpuMesh(gl, this.apronMesh);
    destroyTarget(gl, this.sceneTarget);
    destroyTarget(gl, this.paletteTarget);
    gl.deleteTexture(this.shadowTexture);
    gl.deleteFramebuffer(this.shadowFbo);
    gl.deleteTexture(this.lampTexture);
    gl.deleteTexture(this.groundTexture);
    gl.deleteTexture(this.noiseTexture);
    gl.deleteVertexArray(this.emptyVao);
  }
}

export function modelMatrix(x: number, y: number, z: number, heading: number, scale: Vec3 = [1, 1, 1]): Mat4 {
  const sin = Math.sin(heading),
    cos = Math.cos(heading);
  const basis = basis4([cos, 0, -sin], [0, 1, 0], [sin, 0, cos], [x, y, z]);
  const out = basis.slice();
  for (let column = 0; column < 3; column++)
    for (let row = 0; row < 3; row++) out[column * 4 + row] = basis[column * 4 + row]! * scale[row]!;
  return out;
}
