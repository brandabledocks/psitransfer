// SPDX-License-Identifier: MIT
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const schema = require('../branding.schema.json');

/** @param {string} dir */
function readBrand(dir) {
  /** @param {string} file */
  function regular(file) {
    const source = path.join(dir, file);
    assert(fs.lstatSync(source).isFile(), `Expected a regular file: ${file}`);
    return fs.readFileSync(source);
  }
  const config = JSON.parse(regular('branding.json').toString());
  assert(config && typeof config === 'object' && !Array.isArray(config), 'Expected an object');
  for (const key of schema.required) assert(Object.hasOwn(config, key), `Missing ${key}`);
  for (const key of Object.keys(config)) {
    assert(Object.hasOwn(schema.properties, key), `Unknown field: ${key}`);
  }
  const {version, name, tagline, homepage, primaryColor, logo, favicon = logo} = config;
  assert.equal(version, schema.properties.version.const, 'Unsupported branding version');
  for (const key of ['name', 'tagline']) {
    if (key === 'tagline' && !Object.hasOwn(config, key)) continue;
    const label = key === 'name' ? schema.properties.name : schema.properties.tagline;
    const value = config[key];
    assert(typeof value === 'string' && value.trim() && [...value].length <= label.maxLength &&
      new RegExp(label.pattern).test(value), `Invalid ${key}`);
  }
  if (homepage !== undefined) {
    const rule = schema.properties.homepage;
    assert(typeof homepage === 'string' && homepage.length <= rule.maxLength &&
      new RegExp(rule.pattern).test(homepage), 'Expected an HTTPS homepage without credentials or path');
    const host = new URL(homepage).hostname;
    assert(host.includes('.') && host.split('.').every(part =>
      /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part)), 'Invalid homepage domain');
  }
  assert(typeof primaryColor === 'string' &&
    new RegExp(schema.properties.primaryColor.pattern).test(primaryColor), 'Invalid primaryColor');
  assert(fs.lstatSync(path.join(dir, 'assets')).isDirectory(), 'Expected an assets directory');

  /** @param {string} file */
  function image(file) {
    assert(typeof file === 'string' && new RegExp(schema.$defs.image.pattern).test(file),
      'Expected a local SVG or PNG filename');
    const data = regular(path.join('assets', file));
    const valid = file.endsWith('.png')
      ? data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
      : /<svg[\s>]/.test(data.toString());
    assert(valid, `Invalid image: ${file}`);
    return data;
  }
  const images = new Map([[logo, image(logo)]]);
  if (favicon !== logo) images.set(favicon, image(favicon));
  return {name, tagline, homepage, primaryColor, logo, favicon, images};
}

/** Convert plain text to an escaped Pug expression. @param {string} value */
function literal(value) {
  return '"' + value.replace(/./gs, c =>
    '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')) + '"';
}

/** WCAG relative luminance for an sRGB hex color. @param {string} color */
function luminance(color) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const channel = parseInt(color.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** @param {string} dir @param {string} root */
function inject(dir, root) {
  const {name, tagline, homepage, primaryColor, logo, favicon, images} = readBrand(dir);
  const brightness = luminance(primaryColor);
  const foreground = (brightness + 0.05) ** 2 > 0.0525 ? '#000' : '#fff';
  const heading = brightness <= 0.30 ? primaryColor : '#222';
  const base = 'assets/brand';
  const changes = new Map();
  /** @param {string} file @param {RegExp} pattern @param {(match: string, suffix?: string) => string} replacement */
  function patch(file, pattern, replacement) {
    const target = path.join(root, 'pug', file + '.pug');
    const source = fs.readFileSync(target, 'utf8');
    assert(pattern.test(source), `Unexpected upstream template: ${file}`);
    changes.set(target, source.replace(pattern, replacement));
  }
  patch('partials/head', /^title PsiTransfer\nlink\(href='assets\/favicon\.ico'.*\)$/m,
    () => `title= ${literal(name)}\nlink(href='${base}/${favicon}' rel='icon')\nlink(href='${base}/theme.css' rel='stylesheet')`);
  const logoTag = `img.brand-logo(src='${base}/${logo}' alt='')`;
  const logoMarkup = homepage
    ? `a.brand-home(href=${literal(homepage)} aria-label=${literal(name + ' homepage')} rel='noreferrer')\n          ${logoTag}`
    : logoTag;
  for (const page of ['upload', 'download', 'admin', 'error']) {
    patch(page, /^ {8}svg\.fa-icon.*\n {10}path.*\n {8}\| +PsiTransfer( Admin)?$/m,
      (_, suffix) => `        ${logoMarkup}\n        span= ${literal(name)}` +
        (suffix ? ' + " Admin"' : '') +
        (tagline && ['upload', 'download'].includes(page) ? `\n      p.brand-tagline= ${literal(tagline)}` : ''));
  }
  const out = path.join(root, base);
  fs.mkdirSync(out);
  for (const [file, data] of images) fs.writeFileSync(path.join(out, file), data);
  fs.writeFileSync(path.join(out, 'theme.css'), `
body .container h1 { color: ${heading}; overflow-wrap: anywhere; font-size: clamp(1.6rem, 5vw, 2.5rem); }
.brand-tagline { color: #454545; overflow-wrap: anywhere; }
.brand-logo { width: 1.15em; height: 1.15em; object-fit: contain; margin-right: .35em; vertical-align: middle; }
body .btn.btn-primary, #uploadBtn, #uploadRetryBtn { background-color: ${primaryColor}; border-color: ${primaryColor}; color: ${foreground}; }
body .btn.btn-primary:focus-visible, #uploadBtn:focus-visible, #uploadRetryBtn:focus-visible, .brand-home:focus-visible { outline: 3px solid #222; outline-offset: 3px; }
`);
  for (const [target, content] of changes) fs.writeFileSync(target, content);
}

if (require.main === module) {
  const [, , dir, root] = process.argv;
  if (root) inject(dir, root);
  else readBrand(dir);
}
module.exports = {readBrand, inject, luminance};
