'use strict';
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');

/** @param {string} url */
function client(url) {
  /** @param {string} path @param {number} status @param {RequestInit} [options] */
  async function request(path, status, options) {
    const target = new URL(path, url);
    assert.equal(target.origin, new URL(url).origin);
    const response = await fetch(target, {...options, redirect: 'error', signal: AbortSignal.timeout(5000)});
    assert.equal(response.status, status, path);
    return response;
  }

  return request;
}

/** @param {string} url */
async function upload(url) {
  const request = client(url);
  const sid = randomUUID().replaceAll('-', '');
  const data = Buffer.from([0, 1, 2, 255, 13, 10, 128, 0]);
  const fields = {sid, name: 'roundtrip.bin', retention: '3600'};
  const metadata = Object.entries(fields).map(([key, value]) =>
    key + ' ' + Buffer.from(value).toString('base64')).join(',');
  const tus = {'Tus-Resumable': '1.0.0'};

  const created = await request('files', 201, {
    method: 'POST',
    headers: {...tus, 'Upload-Length': String(data.length), 'Upload-Metadata': metadata}
  });
  const location = created.headers.get('location');
  assert(location);
  for (const offset of [0, 4]) {
    const chunk = data.subarray(offset, offset + 4);
    const result = await request(location, 204, {
      method: 'PATCH', body: chunk,
      headers: {...tus, 'Upload-Offset': String(offset), 'Content-Type': 'application/offset+octet-stream'}
    });
    assert.equal(result.headers.get('upload-offset'), String(offset + chunk.length));
  }

  return {sid, data, name: fields.name};
}

/** @param {string} url @param {Awaited<ReturnType<typeof upload>>} fixture */
async function verify(url, {sid, data, name}) {
  const request = client(url);
  const {items} = await (await request(sid + '.json', 200)).json();
  assert.equal(items.length, 1);
  assert.equal(items[0].metadata.name, name);
  const download = await request(items[0].url, 200);
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), data);
}

/** @param {string} url @param {string} label @param {string} tagline */
async function transfer(url, label, tagline) {
  const fixture = await upload(url);
  const {sid} = fixture;
  const request = client(url);
  const page = await (await request(sid, 200)).text();
  assert(page.includes(`<title>${label}</title>`) && page.includes('id="download"'));
  if (tagline) assert(page.includes(`class="brand-tagline">${tagline}</p>`));
  await verify(url, fixture);
  const missing = await request('missing-' + sid, 404);
  assert((await missing.text()).includes(`<title>${label}</title>`));
}

module.exports = {transfer, upload, verify};
