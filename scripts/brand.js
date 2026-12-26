// SPDX-License-Identifier: MIT
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const schema = require('../branding.schema.json');

function readBrand(dir) {
  function regular(file) {
    const source = path.join(dir, file);
    assert(fs.lstatSync(source).isFile(), `Expected a regular file: ${file}`);
    return fs.readFileSync(source);
  }
  const config = JSON.parse(regular('branding.json'));
  assert(config && typeof config === 'object' && !Array.isArray(config), 'Expected an object');
  for (const key of schema.required) assert(Object.hasOwn(config, key), `Missing ${key}`);
  for (const key of Object.keys(config)) {
    assert(Object.hasOwn(schema.properties, key), `Unknown field: ${key}`);
  }
  const {version, name, primaryColor, logo, favicon = logo} = config;
  assert.equal(version, schema.properties.version.const, 'Unsupported branding version');
  const label = schema.properties.name;
  assert(typeof name === 'string' && name.trim() && [...name].length <= label.maxLength &&
    new RegExp(label.pattern).test(name), 'Invalid name');
  assert(typeof primaryColor === 'string' &&
    new RegExp(schema.properties.primaryColor.pattern).test(primaryColor), 'Invalid primaryColor');
  assert(fs.lstatSync(path.join(dir, 'assets')).isDirectory(), 'Expected an assets directory');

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
  return {name, primaryColor, logo, favicon, images};
}

function inject(dir, root) {
  const {name, primaryColor, logo, favicon, images} = readBrand(dir);
  // Only ASCII escapes enter Pug source. Pug escapes the resulting string as HTML.
  const literal = '"' + name.replace(/./gs, c =>
    '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')) + '"';
  const base = 'assets/brand';
  const changes = new Map();
  function patch(file, pattern, replacement) {
    const target = path.join(root, 'pug', file + '.pug');
    const source = fs.readFileSync(target, 'utf8');
    assert(pattern.test(source), `Unexpected upstream template: ${file}`);
    changes.set(target, source.replace(pattern, replacement));
  }
  patch('partials/head', /^title PsiTransfer\nlink\(href='assets\/favicon\.ico'.*\)$/m,
    `title= ${literal}\nlink(href='${base}/${favicon}' rel='icon')\nlink(href='${base}/theme.css' rel='stylesheet')`);
  for (const page of ['upload', 'download', 'admin', 'error']) {
    patch(page, /^        svg\.fa-icon.*\n          path.*\n        \| +PsiTransfer( Admin)?$/m,
      (_, suffix) => `        img.brand-logo(src='${base}/${logo}' alt='')\n        span= ${literal}` +
        (suffix ? ' + " Admin"' : ''));
  }
  const out = path.join(root, base);
  fs.mkdirSync(out);
  for (const [file, data] of images) fs.writeFileSync(path.join(out, file), data);
  fs.writeFileSync(path.join(out, 'theme.css'), `
body .container h1 { color: ${primaryColor}; }
.brand-logo { width: 1.15em; height: 1.15em; object-fit: contain; margin-right: .35em; vertical-align: middle; }
body .btn.btn-primary { background-color: ${primaryColor}; border-color: ${primaryColor}; }
`);
  for (const [target, content] of changes) fs.writeFileSync(target, content);
}

if (require.main === module) {
  const [, , dir, root] = process.argv;
  if (root) inject(dir, root);
  else readBrand(dir);
}
module.exports = {readBrand, inject};
