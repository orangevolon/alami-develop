const masthead = document.querySelector('.masthead');
const sectionLink = masthead.querySelector('.section-link');
const experience = document.querySelector('#experience');
const groups = [...document.querySelectorAll('[data-approach]')];
const footer = document.querySelector('.download-footer');
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
let queued = false;
let inExperience = false;

function ease(value) {
  const progress = Math.min(1, Math.max(0, value));
  return progress * progress * (3 - 2 * progress);
}

function update() {
  queued = false;
  const header = masthead.getBoundingClientRect().bottom;
  const sectionReached = experience.getBoundingClientRect().top <= header + 24;
  if (sectionReached !== inExperience) {
    inExperience = sectionReached;
    if (inExperience) {
      sectionLink.setAttribute('aria-current', 'location');
    } else {
      sectionLink.removeAttribute('aria-current');
    }
  }
  if (motion.matches) return;

  const feather = -parseFloat(getComputedStyle(masthead, '::before').bottom);
  const distance = feather + 32;
  const scrollIn = Math.min(1, Math.max(0, window.scrollY / 72));
  const departures = groups.map(group => {
    const { top, height } = group.getBoundingClientRect();
    return (scrollIn * ease((header + distance - top) / (distance + height))).toFixed(3);
  });
  const { top, height } = footer.getBoundingClientRect();
  const arrival = ease((window.innerHeight - top) / (height + 32)).toFixed(3);

  groups.forEach((group, index) => {
    const departure = departures[index];
    if (group.style.getPropertyValue('--departure') !== departure) {
      group.style.setProperty('--departure', departure);
    }
  });
  if (footer.style.getPropertyValue('--arrival') !== arrival) {
    footer.style.setProperty('--arrival', arrival);
  }
}

function queueUpdate() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(update);
}

window.addEventListener('scroll', queueUpdate, { passive: true });
window.addEventListener('resize', queueUpdate);
motion.addEventListener('change', queueUpdate);
queueUpdate();
