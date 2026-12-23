const vertexSource = `
  attribute vec2 position;
  varying vec2 uv;

  void main() {
    uv = position * vec2(0.5, -0.5) + 0.5;
    gl_Position = vec4(position, 0.0, 1.0);
  }
`;

const fragmentSource = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif
  varying vec2 uv;
  uniform vec2 size;
  uniform float scroll;

  float dots(vec2 pixel, float spacing, float radius) {
    vec2 cell = mod(pixel, spacing) - spacing * 0.5;
    return 1.0 - smoothstep(radius - 0.5, radius + 0.5, length(cell));
  }

  void main() {
    vec2 pixel = uv * size;

    // Mask the lattices into a broad band on the right, away from the text.
    float center = 0.27 + (1.0 - uv.x) * 0.55 + 0.10 * sin(uv.x * 7.0 + scroll * 0.002);
    float band = 1.0 - smoothstep(0.02, 0.38, abs(uv.y - center));
    float edge = smoothstep(0.30, 0.95, uv.x);
    float ripple = 0.65 + 0.35 * sin(pixel.x * 0.014 - pixel.y * 0.010 + scroll * 0.002);

    // The two layers lag the page by different amounts as it scrolls.
    float fine = dots(pixel + vec2(scroll * 0.04, scroll * 0.16), 16.0, 1.05);
    float coarse = dots(pixel + vec2(8.0 - scroll * 0.02, 5.0 + scroll * 0.30), 29.0, 1.45);
    float alpha = band * edge * (0.23 * fine * ripple + 0.16 * coarse);

    gl_FragColor = vec4(vec3(0.18, 0.26, 0.81) * alpha, alpha);
  }
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    throw new Error('Could not compile the background shader.');
  }
  return shader;
}

function createRenderer(canvas) {
  const gl = canvas.getContext('webgl', {
    antialias: false,
    depth: false,
    powerPreference: 'low-power',
  });
  if (!gl) return null;

  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    throw new Error('Could not link the background shader.');
  }

  const triangle = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.useProgram(program);
  const position = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const size = gl.getUniformLocation(program, 'size');
  const scroll = gl.getUniformLocation(program, 'scroll');

  return offset => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;

    // Keep the canvas cheap to redraw on large and high-density displays.
    const scale = Math.min(window.devicePixelRatio, 1.5, Math.sqrt(2_000_000 / (width * height)));
    const pixelsWide = Math.max(1, Math.floor(width * scale));
    const pixelsHigh = Math.max(1, Math.floor(height * scale));
    if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
    if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;

    gl.viewport(0, 0, pixelsWide, pixelsHigh);
    gl.uniform2f(size, width, height);
    gl.uniform1f(scroll, offset);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

const canvas = document.querySelector('.background');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let render;
let frame = null;

function queueRender() {
  if (!render || frame !== null) return;
  frame = requestAnimationFrame(() => {
    frame = null;
    render?.(reducedMotion.matches ? 0 : window.scrollY);
  });
}

function setup() {
  try {
    render = createRenderer(canvas);
  } catch {
    render = null;
  }
  canvas.hidden = !render;
  queueRender();
}

canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  render = null;
  canvas.hidden = true;
});
canvas.addEventListener('webglcontextrestored', setup);
window.addEventListener('resize', queueRender);
window.addEventListener('scroll', () => {
  if (!reducedMotion.matches) queueRender();
}, { passive: true });
reducedMotion.addEventListener('change', queueRender);
setup();
