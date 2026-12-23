import { readFileSync, writeFileSync } from 'node:fs';
import cv from './cv/cv.json' with { type: 'json' };

function escapeHTML(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

const roles = cv.experience.map(({ title, company, brief, period, location }, index) => `
  <li class="role">
    <span class="number" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
    <div>
      <h3>${escapeHTML(title)}</h3>
      ${company ? `<p class="company">${escapeHTML(company)}</p>` : ''}
      <p class="brief">${escapeHTML(brief)}</p>
    </div>
    <div class="meta">
      <p>${escapeHTML(period)}</p>
      <p class="location">${escapeHTML(location)}</p>
    </div>
  </li>`).join('\n');

const template = readFileSync(new URL('./site.html', import.meta.url), 'utf8');
const html = template
  .replace('<!-- CV headline -->', () => escapeHTML(cv.headline))
  .replace('<!-- CV experience -->', () => roles);

writeFileSync(new URL('./public/index.html', import.meta.url), html);
