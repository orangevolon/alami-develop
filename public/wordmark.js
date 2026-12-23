import { sampleParallax } from './parallax.js';
import { createSurface } from './webgl.js';

const loop = 128;
const fragmentSource = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif
  varying vec2 uv;
  uniform sampler2D glyphs;
  uniform vec2 size;
  uniform float travel;
  uniform float scroll;
  uniform vec2 pointer;

  vec3 seed(vec2 cell) {
    vec3 p = fract(vec3(cell.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
  }

  void main() {
    vec4 ink = texture2D(glyphs, uv);
    float spacing = clamp(size.y * 0.16, 14.0, 34.0);
    vec2 pull = (pointer - 0.5) * vec2(23.0, 18.0);
    vec2 offset = vec2(scroll * 0.04, scroll * 0.16) - pull;
    vec2 field = (uv * size + offset) / spacing - vec2(travel, 0.0);
    vec2 cell = floor(field);
    vec3 random = seed(vec2(mod(cell.x, ${loop}.0), cell.y));
    if (ink.a == 0.0 || random.z < 0.45) {
      gl_FragColor = ink;
      return;
    }

    float life = fract(travel * 0.5 + random.x);
    float presence = smoothstep(0.05, 0.23, life) * (1.0 - smoothstep(0.61, 0.85, life));
    vec2 center = mix(vec2(0.23), vec2(0.77), random.xy);
    center.y += 0.06 * sin(travel * 3.14159265 + random.y * 6.2831853);
    float distanceToCenter = length(fract(field) - center) * spacing;
    float radius = clamp(size.y * 0.018, 1.4, 3.1) * mix(0.55, 1.0, random.y) * presence;
    float hole = presence * (1.0 - smoothstep(radius - 0.5, radius + 0.5, distanceToCenter));

    // The texture is premultiplied: remove both color and coverage to reveal the backdrop.
    gl_FragColor = ink * (1.0 - hole);
  }
`;

const heading = document.querySelector('#site-title');
const baseline = heading.querySelector('.wordmark-baseline');
const canvas = heading.querySelector('.wordmark-cutouts');
const plainText = window.matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');

function rasterizeGlyphs(bitmap, context, width, height) {
  const bounds = heading.getBoundingClientRect();
  if (!width || !height || !bounds.width || !bounds.height) return false;

  const style = getComputedStyle(heading);
  const toLocalX = width / bounds.width;
  const toLocalY = height / bounds.height;
  const y = (baseline.getBoundingClientRect().top - bounds.top) * toLocalY;
  const range = document.createRange();
  const text = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);

  context.setTransform(bitmap.width / width, 0, 0, bitmap.height / height, 0, 0);
  context.clearRect(0, 0, width, height);
  context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  for (let node = text.nextNode(); node; node = text.nextNode()) {
    context.fillStyle = style.getPropertyValue(node.parentElement.matches('.wordmark-accent') ? '--accent' : '--ink');
    let start = 0;
    for (const letter of node.data) {
      range.setStart(node, start);
      start += letter.length;
      range.setEnd(node, start);
      const x = (range.getBoundingClientRect().left - bounds.left) * toLocalX;
      context.fillText(letter, x, y);
    }
  }
  return true;
}

function createRenderer() {
  const surface = createSurface(canvas, fragmentSource);
  if (!surface) return null;
  const { gl, program } = surface;
  const bitmap = document.createElement('canvas');
  const context = bitmap.getContext('2d');
  if (!context) return null;

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const size = gl.getUniformLocation(program, 'size');
  const travel = gl.getUniformLocation(program, 'travel');
  const scroll = gl.getUniformLocation(program, 'scroll');
  const pointer = gl.getUniformLocation(program, 'pointer');

  return (distance, refresh, input) => {
    if (refresh) {
      const { width, height } = getComputedStyle(heading);
      const wide = parseFloat(width);
      const high = parseFloat(height);
      if (!wide || !high) return false;

      const scale = Math.min(window.devicePixelRatio, 2, Math.sqrt(1_200_000 / (wide * high)));
      bitmap.width = Math.max(1, Math.round(wide * scale));
      bitmap.height = Math.max(1, Math.round(high * scale));
      if (!rasterizeGlyphs(bitmap, context, wide, high)) return false;

      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
      gl.uniform2f(size, wide, high);
      if (gl.getError() !== gl.NO_ERROR) return false;
    }

    if (gl.isContextLost()) return false;
    gl.uniform1f(travel, distance);
    gl.uniform1f(scroll, input.scroll);
    gl.uniform2f(pointer, input.x, input.y);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  };
}

let renderer;
let visible = false;
let refresh = true;
let frame = null;
let lastDraw = null;
let distance = 0;

function showText() {
  canvas.hidden = true;
  heading.removeAttribute('data-cutouts');
}

function queue() {
  if (!renderer || !visible || document.hidden || plainText.matches || frame !== null) return;
  frame = requestAnimationFrame(draw);
}

function draw(now) {
  frame = null;
  if (!renderer || !visible || document.hidden || plainText.matches) return;

  const elapsed = lastDraw === null ? 0 : now - lastDraw;
  if (refresh || lastDraw === null || elapsed >= 32) {
    distance = (distance + elapsed * 0.00032) % loop;
    if (!renderer(distance, refresh, sampleParallax(now))) {
      showText();
      return;
    }
    if (refresh) {
      canvas.hidden = false;
      heading.setAttribute('data-cutouts', '');
      refresh = false;
    }
    lastDraw = now;
  }
  queue();
}

function resume() {
  lastDraw = null;
  queue();
}

function resize() {
  refresh = true;
  queue();
}

async function setup() {
  if (plainText.matches) {
    showText();
    return;
  }
  await document.fonts.ready;
  if (plainText.matches) return;
  try {
    renderer ??= createRenderer();
  } catch {
    showText();
    return;
  }
  refresh = true;
  resume();
}

new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  resume();
}).observe(heading);
new ResizeObserver(resize).observe(heading);
window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', resume);
plainText.addEventListener('change', setup);
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  renderer = null;
  showText();
});
canvas.addEventListener('webglcontextrestored', setup);
setup();
