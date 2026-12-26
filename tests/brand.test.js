'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {readBrand, inject} = require('../scripts/brand');

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brand-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  fs.cpSync('tests/custom', dir, {recursive: true});
  return dir;
}

test('invalid input fails before injection', t => {
  const dir = fixture(t);
  const file = path.join(dir, 'branding.json');
  const config = JSON.parse(fs.readFileSync(file));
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
