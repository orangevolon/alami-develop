import { sampleParallax } from './parallax.js';
import { createSurface } from './webgl.js';

const windCycle = 256;
const windSpeed = 0.36;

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
  uniform float travel;
  uniform vec2 pointer;
  const float fineSpacing = 16.0;
  const float coarseSpacing = 26.0;

  float hash(vec2 cell) {
    vec3 p = fract(vec3(cell.xyx) * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  vec3 particleSeed(vec2 cell) {
    vec3 p = fract(vec3(cell.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
  }

  float particle(vec2 pixel, float spacing, float maxRadius, vec2 seed, out vec2 cell) {
    cell = floor(pixel / spacing);
    // Wrap whole cells so the horizontal flow can loop without a visible jump.
    cell.x = mod(cell.x, ${windCycle}.0);
    vec3 random = particleSeed(cell + seed);
    if (random.z < 0.20) return 0.0;

    float radius = mix(0.6, maxRadius, fract(random.z * 7.0));
    float padding = maxRadius + 1.1;
    vec2 center = mix(vec2(padding), vec2(spacing - padding), random.xy);
    vec2 angle = vec2(phase) + random.xy * 6.283;
    center += vec2(sin(angle.x), cos(angle.y)) * 0.6;
    float distanceToCenter = length(mod(pixel, spacing) - center);
    float shape = 1.0 - smoothstep(radius - 0.5, radius + 0.5, distanceToCenter);
    return shape * mix(0.65, 1.0, fract(random.z * 19.0));
  }

  float noise(vec2 point) {
    vec2 cell = floor(point);
    vec2 blend = fract(point);
    blend = blend * blend * (3.0 - 2.0 * blend);
    float top = mix(hash(cell), hash(cell + vec2(1.0, 0.0)), blend.x);
    float bottom = mix(hash(cell + vec2(0.0, 1.0)), hash(cell + 1.0), blend.x);
    return mix(top, bottom, blend.y);
  }

  vec3 ink(float tint) {
    vec3 blue = vec3(0.18, 0.32, 0.85);
    vec3 lilac = vec3(0.57, 0.28, 0.74);
    vec3 coral = vec3(0.85, 0.27, 0.25);
    vec3 teal = vec3(0.03, 0.55, 0.44);
    float tone = fract(tint) * 4.0;
    if (tone < 1.0) return mix(blue, lilac, smoothstep(0.25, 0.75, tone));
    if (tone < 2.0) return mix(lilac, coral, smoothstep(1.25, 1.75, tone));
    if (tone < 3.0) return mix(coral, teal, smoothstep(2.25, 2.75, tone));
    return mix(teal, blue, smoothstep(3.25, 3.75, tone));
  }

  vec2 wind(vec2 pixel, float time) {
    float gust = pixel.y * 0.008 - time;
    float lift = pixel.x * 0.005 + time;
    return vec2(
      12.0 * sin(gust) + 3.0 * sin(pixel.x * 0.004 + 2.0 * time),
      5.0 * sin(lift - 0.55 * sin(gust))
    );
  }

  void main() {
    vec2 pixel = uv * size;

    // Keep the particles in a broad band on the right, away from the text.
    float center = 0.27 + (1.0 - uv.x) * 0.55 + 0.10 * sin(uv.x * 7.0 + scroll * 0.002);
    float band = 1.0 - smoothstep(0.02, 0.42, abs(uv.y - center));
    float edge = smoothstep(0.20, 0.95, uv.x);
    float ripple = 0.65 + 0.35 * sin(pixel.x * 0.014 - pixel.y * 0.010 + scroll * 0.002 + phase);

    // Advect both layers steadily, with a spatially varying sway on top.
    vec2 pull = (pointer - 0.5) * vec2(34.0, 26.0);
    vec2 fineOffset = vec2(scroll * 0.04, scroll * 0.16) - pull * 0.4;
    vec2 coarseOffset = vec2(8.0 - scroll * 0.02, 5.0 + scroll * 0.30) - pull;
    vec2 finePosition = pixel + fineOffset;
    finePosition += wind(finePosition, phase) * 0.7;
    finePosition.x -= travel * fineSpacing;
    vec2 coarsePosition = pixel + coarseOffset;
    coarsePosition += wind(coarsePosition, phase + 0.8) * 1.15;
    coarsePosition = mat2(0.96, 0.28, -0.28, 0.96) * coarsePosition;
    coarsePosition.x -= travel * coarseSpacing;
    vec2 fineCell;
    vec2 coarseCell;
    float fine = band * edge * 0.43 * ripple * particle(finePosition, fineSpacing, 1.65, vec2(4.0, 9.0), fineCell);
    float coarse = band * edge * 0.35 * particle(coarsePosition, coarseSpacing, 2.2, vec2(11.0, 3.0), coarseCell);
    float alpha = fine + coarse;
    if (alpha < 0.002) {
      gl_FragColor = vec4(0.0);
      return;
    }

    // Give each particle a stable color and group neighboring colors into patches.
    float fineTint = noise(fineCell * 0.13) + 0.18 * hash(fineCell);
    float coarseTint = noise(coarseCell * 0.23 + 7.0) + 0.18 * hash(coarseCell);
    gl_FragColor = vec4(ink(fineTint) * fine + ink(coarseTint) * coarse, alpha);
  }
`;

function createRenderer(canvas) {
  const surface = createSurface(canvas, fragmentSource);
  if (!surface) return null;
  const { gl, program } = surface;
  const size = gl.getUniformLocation(program, 'size');
  const scroll = gl.getUniformLocation(program, 'scroll');
  const phase = gl.getUniformLocation(program, 'phase');
  const travel = gl.getUniformLocation(program, 'travel');
  const pointer = gl.getUniformLocation(program, 'pointer');

  return (offset, drift, distance, pointerX, pointerY) => {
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
    gl.uniform1f(travel, distance);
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
let travel = 0;

function queueRender() {
  if (!render || document.hidden || frame !== null) return;
  frame = requestAnimationFrame(draw);
}

function draw(now) {
  frame = null;
  if (!render || document.hidden) return;
  if (reducedMotion.matches) {
    render(0, 0, 0, 0.5, 0.5);
    return;
  }

  // Draw at most about 30 fps, even on high-refresh displays.
  const elapsed = lastDraw === null ? 0 : now - lastDraw;
  if (lastDraw === null || elapsed >= 32) {
    const turn = 2 * Math.PI;
    phase = (phase + elapsed * turn / 32_000) % turn;
    travel = (travel + elapsed * windSpeed / 1000) % windCycle;
    const { scroll, x, y } = sampleParallax(now);
    render(scroll, phase, travel, x, y);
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
document.addEventListener('visibilitychange', resetFrame);
reducedMotion.addEventListener('change', resetFrame);
setup();
