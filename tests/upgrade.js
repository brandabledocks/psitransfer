'use strict';
const assert = require('node:assert/strict');
const {setTimeout: delay} = require('node:timers/promises');
const {cloneVolume, docker} = require('../scripts/clone-volume');
const {upload, verify} = require('./transfer');

const legacy = 'psitrax/psitransfer:v2.1.1@sha256:a32f1cc29297cdf510c76518cad3f1ac80c6a60fd7072963fa4f44bb97a81356';
const current = 'branded-psitransfer:local';

/** @template T
 * @param {string} image @param {string} volume
 * @param {(url: string) => Promise<T>} check */
async function run(image, volume, check) {
  const id = docker('run', '-d', '-p', '127.0.0.1::3000', '-v', volume + ':/data', image);
  try {
    const url = 'http://' + docker('port', id, '3000') + '/';
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await fetch(url, {signal: AbortSignal.timeout(3000)});
        if (response.ok) break;
      } catch (error) {
        if (attempt >= 30) throw error;
      }
      assert(attempt < 30, 'Server did not start');
      await delay(500);
    }
    return await check(url);
  } catch (error) {
    console.error(docker('logs', id));
    throw error;
  } finally {
    docker('stop', '-t', '5', id);
    docker('rm', id);
  }
}

(async () => {
  const source = docker('volume', 'create');
  let copy;
  try {
    const original = await run(legacy, source, async url => {
      assert.throws(() => cloneVolume(source), /Stop the source/);
      return upload(url);
    });
    copy = cloneVolume(source);
    assert.notEqual(source, copy);
    const fresh = await run(current, copy, async url => {
      await verify(url, original);
      return upload(url);
    });
    await run(current, copy, async url => {
      await verify(url, original);
      await verify(url, fresh);
    });
    await run(legacy, source, async url => {
      await verify(url, original);
      const response = await fetch(url + fresh.sid + '.json', {signal: AbortSignal.timeout(5000)});
      assert.equal(response.status, 404);
    });
    console.log('Passed: clone, upgrade, restart and rollback');
  } finally {
    if (copy) docker('volume', 'rm', copy);
    docker('volume', 'rm', source);
  }
})();
