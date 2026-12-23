export interface GpuMesh {
  vao: WebGLVertexArrayObject;
  vbo: WebGLBuffer;
  ebo: WebGLBuffer;
  count: number;
  instanceBuffer: WebGLBuffer | null;
  instanceCount: number;
}

export interface ProgramInfo {
  program: WebGLProgram;
  uniforms: Map<string, WebGLUniformLocation | null>;
}

export function createProgram(
  gl: WebGL2RenderingContext,
  vertexSource: string,
  fragmentSource: string,
  label: string,
): ProgramInfo {
  const compile = (type: number, source: string): WebGLShader => {
    const shader = gl.createShader(type);
    if (!shader) throw new Error(`Unable to allocate shader (${label})`);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader) ?? 'unknown shader error';
      gl.deleteShader(shader);
      throw new Error(`${label} ${type === gl.VERTEX_SHADER ? 'vertex' : 'fragment'} shader error:\n${log}`);
    }
    return shader;
  };
  const vertex = compile(gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  if (!program) throw new Error('Unable to allocate WebGL program');
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) ?? 'unknown link error';
    gl.deleteProgram(program);
    throw new Error(`${label} program link error: ${log}`);
  }
  const uniforms = new Map<string, WebGLUniformLocation | null>();
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < count; i++) {
    const active = gl.getActiveUniform(program, i);
    if (!active) continue;
    const name = active.name.replace(/\[0\]$/, '');
    uniforms.set(name, gl.getUniformLocation(program, name));
    if (active.name.endsWith('[0]')) {
      for (let index = 1; index < active.size; index++)
        uniforms.set(`${name}[${index}]`, gl.getUniformLocation(program, `${name}[${index}]`));
    }
  }
  return { program, uniforms };
}

export function uploadMesh(
  gl: WebGL2RenderingContext,
  vertices: Float32Array,
  indices: Uint32Array,
  withInstances: boolean,
): GpuMesh {
  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  const ebo = gl.createBuffer();
  if (!vao || !vbo || !ebo) throw new Error('Unable to allocate GPU buffers');
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  const stride = 12 * 4;
  const attributes: Array<[number, number, number]> = [
    [0, 3, 0],
    [1, 3, 12],
    [2, 2, 24],
    [3, 4, 32],
  ];
  for (const [location, size, offset] of attributes) {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset);
  }
  let instanceBuffer: WebGLBuffer | null = null;
  if (withInstances) {
    instanceBuffer = gl.createBuffer();
    if (!instanceBuffer) throw new Error('Unable to allocate instance buffer');
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, 12 * 4 * 1024, gl.DYNAMIC_DRAW);
    const instanceAttributes: Array<[number, number]> = [
      [4, 0],
      [5, 16],
      [6, 32],
    ];
    for (const [location, offset] of instanceAttributes) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 4, gl.FLOAT, false, 12 * 4, offset);
      gl.vertexAttribDivisor(location, 1);
    }
  }
  gl.bindVertexArray(null);
  return { vao, vbo, ebo, count: indices.length, instanceBuffer, instanceCount: 0 };
}

export function updateGpuMesh(
  gl: WebGL2RenderingContext,
  target: GpuMesh,
  vertices: Float32Array,
  indices: Uint32Array,
): void {
  gl.bindBuffer(gl.ARRAY_BUFFER, target.vbo);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, target.ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.DYNAMIC_DRAW);
  target.count = indices.length;
}

export function destroyGpuMesh(gl: WebGL2RenderingContext, mesh: GpuMesh): void {
  gl.deleteVertexArray(mesh.vao);
  gl.deleteBuffer(mesh.vbo);
  gl.deleteBuffer(mesh.ebo);
  if (mesh.instanceBuffer) gl.deleteBuffer(mesh.instanceBuffer);
}
