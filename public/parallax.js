let origin = { x: 0.5, y: 0.5 };
let target = origin;
let changedAt = performance.now();

function pointerAt(now) {
  const remaining = Math.exp(-Math.max(0, now - changedAt) / 120);
  return {
    x: target.x + (origin.x - target.x) * remaining,
    y: target.y + (origin.y - target.y) * remaining,
  };
}

function aim(x, y) {
  const now = performance.now();
  origin = pointerAt(now);
  target = { x, y };
  changedAt = now;
}

window.addEventListener('pointermove', event => {
  if (event.pointerType === 'touch') return;
  aim(event.clientX / window.innerWidth, event.clientY / window.innerHeight);
}, { passive: true });

window.addEventListener('pointerout', event => {
  if (event.relatedTarget === null) aim(0.5, 0.5);
}, { passive: true });

export function sampleParallax(now) {
  return { scroll: window.scrollY, ...pointerAt(now) };
}
