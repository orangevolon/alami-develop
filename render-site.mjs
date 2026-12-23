import { readFileSync, writeFileSync } from 'node:fs';
import cv from './cv/cv.json' with { type: 'json' };

function escapeHTML(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

const profileNames = new Map([['linkedin.com', 'LinkedIn'], ['github.com', 'GitHub']]);
const profiles = cv.links.flatMap(({ url }) => {
  const hostname = new URL(url).hostname.replace(/^www\./, '');
  const name = profileNames.get(hostname);
  if (!name) return [];
  return [`<a href="${escapeHTML(url)}" aria-label="${name}">
    <img src="logos/${name.toLowerCase()}.svg" alt="" width="16" height="16">
    <span>${name}</span>
  </a>`];
}).join('\n');

const companyLogos = new Map([
  ['Amazon Web Services', 'aws.svg'],
  ['Delivery Hero', 'delivery-hero.svg'],
  ['Shopify', 'shopify.svg'],
  ['TrainEffective', 'train-effective.png'],
]);

function renderLogo(company) {
  const file = companyLogos.get(company);
  return file ? `<span class="company-logo" style="--logo: url('logos/${file}')" aria-hidden="true"></span>` : '';
}

const roles = cv.experience.map(({ title, company, brief, period, location }, index) => `
  <li class="role" data-approach>
    <div class="role-markers" aria-hidden="true">
      <span class="number">${String(index + 1).padStart(2, '0')}</span>
      ${renderLogo(company)}
    </div>
    <div class="role-content">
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
const email = escapeHTML(cv.email);
const html = template
  .replace('<!-- CV profiles -->', () => profiles)
  .replace('<!-- CV headline -->', () => escapeHTML(cv.headline))
  .replace('<!-- CV experience -->', () => roles)
  .replace('<!-- CV email -->', () => `<a class="email" href="mailto:${email}">${email}</a>`);

writeFileSync(new URL('./public/index.html', import.meta.url), html);
