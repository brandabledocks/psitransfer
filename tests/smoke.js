'use strict';
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {setTimeout: delay} = require('node:timers/promises');
const {readBrand} = require('../scripts/brand');
const {transfer} = require('./transfer');

/** @param {...string} args */
const docker = (...args) => execFileSync('docker', args, {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit']
}).trim();

/** @param {string} [dir] */
async function smoke(dir) {
  const brand = readBrand(dir || 'branding');
  const args = dir ? ['--build-context', 'brand=' + dir] : [];
  const tag = 'psitransfer-smoke:' + process.pid;
  let id;
  docker('build', ...args, '-t', tag, '.');
  try {
    assert.equal(docker('inspect', '-f', '{{.Config.User}}', tag), 'node');
    id = docker('run', '-d', '-p', '127.0.0.1::3000', tag);
    const url = 'http://' + docker('port', id, '3000') + '/';
    /** @param {string} file */
    async function get(file) {
      const response = await fetch(url + file, {signal: AbortSignal.timeout(3000)});
      assert.equal(response.status, 200, file);
      return Buffer.from(await response.arrayBuffer());
    }
    let html;
    for (let attempt = 0; ; attempt++) {
      try {
        html = (await get('')).toString();
        break;
      } catch (error) {
        if (attempt >= 30 || error instanceof assert.AssertionError) throw error;
        await delay(500);
      }
    }
    /** @param {string} text */
    const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
    const label = escape(brand.name);
    const tagline = escape(brand.taglineTranslations.en ?? brand.tagline ?? '');
    assert.equal(html.includes('class="brand-tagline"'), Boolean(tagline));
    if (tagline) assert(html.includes(`class="brand-tagline">${tagline}</p>`));
    for (const fragment of [`<title>${label}</title>`, `<span>${label}</span>`,
      `src="assets/brand/${brand.logo}"`, `href="assets/brand/${brand.favicon}" rel="icon"`,
      'href="assets/brand/theme.css"', 'id="upload"', 'Powered by PsiTransfer']) {
      assert(html.includes(fragment), `Missing ${fragment}`);
    }
    for (const page of ['admin', 'download', 'error']) {
      const rendered = docker('exec', id, 'node', '-e',
        "console.log(require('pug').renderFile(process.argv[1]))", 'public/pug/' + page + '.pug');
      const heading = label + (page === 'admin' ? ' Admin' : '');
      assert(rendered.includes(`<span>${heading}</span>`), page);
    }
    for (const [file, bytes] of brand.images) {
      assert.deepEqual(await get('assets/brand/' + file), bytes);
    }
    assert((await get('assets/brand/theme.css')).includes('color: ' + brand.primaryColor));
    await transfer(url, label, tagline);
    await require('./browser')(url, brand);
    console.log('Passed:', brand.name);
  } catch (error) {
    if (id) console.error(docker('logs', id));
    throw error;
  } finally {
    if (id) docker('rm', '-fv', id);
    docker('image', 'rm', tag);
  }
}

(async () => {
  await smoke();
  for (const dir of process.argv.slice(2)) await smoke(dir);
})();
