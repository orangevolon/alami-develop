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
  uniform float phase;
  uniform vec2 pointer;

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
    float ripple = 0.65 + 0.35 * sin(pixel.x * 0.014 - pixel.y * 0.010 + scroll * 0.002 + phase);

    // Give the two layers different amounts of drift and parallax.
    vec2 breeze = vec2(sin(phase) * 7.0, (cos(phase) - 1.0) * 5.0);
    vec2 pull = (pointer - 0.5) * vec2(34.0, 26.0);
    vec2 fineOffset = vec2(scroll * 0.04, scroll * 0.16) + breeze - pull * 0.4;
    vec2 coarseOffset = vec2(8.0 - scroll * 0.02, 5.0 + scroll * 0.30) + breeze.yx * 0.8 - pull;
    float fine = dots(pixel + fineOffset, 16.0, 1.05);
    float coarse = dots(pixel + coarseOffset, 29.0, 1.45);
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
  const phase = gl.getUniformLocation(program, 'phase');
  const pointer = gl.getUniformLocation(program, 'pointer');

  return (offset, drift, pointerX, pointerY) => {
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
    gl.uniform1f(phase, drift);
    gl.uniform2f(pointer, pointerX, pointerY);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

const canvas = document.querySelector('.background');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let render;
let frame = null;
let lastDraw = null;
let phase = 0;
let pointerX = 0.5;
let pointerY = 0.5;
let targetX = 0.5;
let targetY = 0.5;

function queueRender() {
  if (!render || document.hidden || frame !== null) return;
  frame = requestAnimationFrame(draw);
}

function draw(now) {
  frame = null;
  if (!render || document.hidden) return;
  if (reducedMotion.matches) {
    render(0, 0, 0.5, 0.5);
    return;
  }

  // Draw at most about 30 fps, even on high-refresh displays.
  const elapsed = lastDraw === null ? 0 : now - lastDraw;
  if (lastDraw === null || elapsed >= 32) {
    const easing = 1 - Math.exp(-elapsed / 120);
    pointerX += (targetX - pointerX) * easing;
    pointerY += (targetY - pointerY) * easing;
    const turn = 2 * Math.PI;
    phase = (phase + elapsed * turn / 32_000) % turn;
    render(window.scrollY, phase, pointerX, pointerY);
    lastDraw = now;
  }

  queueRender();
}

function resetFrame() {
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
  lastDraw = null;
  queueRender();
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
  resetFrame();
});
canvas.addEventListener('webglcontextrestored', setup);
window.addEventListener('resize', queueRender);
window.addEventListener('pointermove', event => {
  if (event.pointerType === 'touch' || reducedMotion.matches) return;
  targetX = event.clientX / window.innerWidth;
  targetY = event.clientY / window.innerHeight;
}, { passive: true });
window.addEventListener('pointerout', event => {
  if (event.relatedTarget !== null) return;
  targetX = 0.5;
  targetY = 0.5;
}, { passive: true });
document.addEventListener('visibilitychange', resetFrame);
reducedMotion.addEventListener('change', resetFrame);
setup();
