'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {readBrand, inject} = require('../scripts/brand');

/** @param {import('node:test').TestContext} t */
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brand-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  fs.cpSync('tests/custom', dir, {recursive: true});
  return dir;
}

test('invalid input fails before injection', t => {
  const dir = fixture(t);
  const file = path.join(dir, 'branding.json');
  const config = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const change of [
    {name: ''}, {name: '  '}, {name: 'a\nb'}, {name: 42}, {name: 'x'.repeat(65)},
    {primaryColor: 'red;'}, {version: 2}, {logo: undefined}, {logo: '../mark.svg'},
    {logo: '/mark.svg'}, {favicon: 'absent.svg'}, {logo: 'mark.js'}, {adminPass: 'bad'}
  ]) {
    fs.writeFileSync(file, JSON.stringify({...config, ...change}));
    assert.throws(() => readBrand(dir), JSON.stringify(change));
  }
  fs.writeFileSync(file, '{');
  assert.throws(() => readBrand(dir), SyntaxError);
});

test('rejects empty or symlinked assets', t => {
  const dir = fixture(t);
  const file = path.join(dir, 'assets/icon.svg');
  fs.writeFileSync(file, '');
  assert.throws(() => readBrand(dir), /Invalid image/);
  fs.unlinkSync(file);
  fs.symlinkSync('mark.svg', file);
  assert.throws(() => readBrand(dir), /regular file/);
});

test('fails on upstream drift without changing the template', t => {
  const dir = fixture(t);
  fs.mkdirSync(path.join(dir, 'pug/partials'), {recursive: true});
  const file = path.join(dir, 'pug/partials/head.pug');
  fs.writeFileSync(file, 'title New upstream');
  assert.throws(() => inject(dir, dir), /Unexpected upstream template/);
  assert.equal(fs.readFileSync(file, 'utf8'), 'title New upstream');
});

test('schema and build agree on optional tagline boundaries', t => {
  const {Ajv2020} = require('ajv/dist/2020');
  const validate = new Ajv2020().compile(require('../branding.schema.json'));
  const dir = fixture(t);
  const file = path.join(dir, 'branding.json');
  const base = JSON.parse(fs.readFileSync(file, 'utf8'));
  delete base.taglineTranslations;
  for (const tagline of [undefined, 'Share safely', '📦'.repeat(120), '', ' ', 'x'.repeat(121), '\n', false, null]) {
    const config = {...base, tagline};
    fs.writeFileSync(file, JSON.stringify(config));
    const valid = tagline === undefined || tagline === 'Share safely' || tagline === '📦'.repeat(120);
    assert.equal(validate(config), valid, JSON.stringify(tagline));
    if (valid) assert.equal(readBrand(dir).tagline, tagline);
    else assert.throws(() => readBrand(dir), /Invalid tagline/);
  }
});

test('button and heading colors retain contrast on light and dark themes', t => {
  const {luminance} = require('../scripts/brand');
  assert.equal(luminance('#000000'), 0);
  assert.equal(luminance('#ffffff'), 1);
  for (const primaryColor of ['#FFFFFF', '#111111', '#767676', '#777777', '#F8E800']) {
    const dir = fixture(t);
    const file = path.join(dir, 'branding.json');
    const config = JSON.parse(fs.readFileSync(file, 'utf8'));
    fs.writeFileSync(file, JSON.stringify({...config, primaryColor}));
    fs.mkdirSync(path.join(dir, 'pug/partials'), {recursive: true});
    fs.writeFileSync(path.join(dir, 'pug/partials/head.pug'),
      "title PsiTransfer\nlink(href='assets/favicon.ico' rel='icon')");
    for (const page of ['upload', 'download', 'error', 'admin']) {
      fs.writeFileSync(path.join(dir, 'pug', page + '.pug'),
        "html(lang='en')\n" + '        svg.fa-icon\n          path\n        | PsiTransfer');
    }
    const root = path.join(dir, 'public');
    fs.mkdirSync(path.join(root, 'assets'), {recursive: true});
    fs.renameSync(path.join(dir, 'pug'), path.join(root, 'pug'));
    inject(dir, root);
    const css = fs.readFileSync(path.join(root, 'assets/brand/theme.css'), 'utf8');
    const button = css.match(/border-color: #[a-f\d]+; color: (#\w+);/i);
    const title = css.match(/h1 \{ color: (#\w+);/);
    assert(button && title);
    const light = luminance(primaryColor) + 0.05;
    assert(['#fff', '#000'].includes(button[1]));
    assert((button[1] === '#fff' ? 1.05 / light : light / 0.05) >= 4.5);
    assert(title[1] === '#222' || 1.05 / light >= 3);
  }
});

test('homepage accepts HTTPS domains and rejects credentials, paths and script URLs', t => {
  const dir = fixture(t);
  const file = path.join(dir, 'branding.json');
  const config = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(readBrand(dir).homepage, 'https://example.org');
  for (const homepage of ['javascript:void(0)', 'http://example.org', 'https://x@y.org',
    'https://example.org/?q=x', 'https://example.org/path', 'https://bad..org', null]) {
    fs.writeFileSync(file, JSON.stringify({...config, homepage}));
    assert.throws(() => readBrand(dir));
  }
});

test('translated taglines require a fallback, supported language and plain text', t => {
  const {Ajv2020} = require('ajv/dist/2020');
  const validate = new Ajv2020().compile(require('../branding.schema.json'));
  const dir = fixture(t);
  const file = path.join(dir, 'branding.json');
  const base = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(Boolean(validate(base)), true);
  assert.equal(readBrand(dir).taglineTranslations.da, base.taglineTranslations.da);
  for (const change of [{tagline: undefined}, ...[
    [], null, {}, {da: ' '}, {da: 42}, {en: 'x'.repeat(121)}, {bad: 'text'}, {constructor: 'x'}
  ].map(taglineTranslations => ({taglineTranslations}))]) {
    /** @type {Record<string, unknown>} */
    const config = {...base, ...change};
    fs.writeFileSync(file, JSON.stringify(config));
    assert.equal(validate(config), false);
    assert.throws(() => readBrand(dir));
  }
});
