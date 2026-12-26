// SPDX-License-Identifier: MIT
'use strict';
const {execFileSync} = require('node:child_process');
const assert = require('node:assert/strict');

/** @param {...string} args */
function docker(...args) {
  return execFileSync('docker', args, {encoding: 'utf8'}).trim();
}

/** Copy a stopped local volume into a fresh anonymous volume. @param {string} source */
function cloneVolume(source) {
  assert(source && /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(source), 'Provide one Docker volume name');
  const volume = JSON.parse(docker('volume', 'inspect', source))[0];
  assert(volume.Driver === 'local' && !Object.keys(volume.Options || {}).length,
    'Only plain local Docker volumes are supported');
  assert(!docker('ps', '-q', '--filter', 'volume=' + source), 'Stop the source container before copying');
  const target = docker('volume', 'create');
  try {
    docker('run', '--rm', '--network=none', '--user=0', '--read-only',
      '--mount', `type=volume,source=${source},target=/source,readonly,volume-nocopy`,
      '--mount', `type=volume,source=${target},target=/data,volume-nocopy`,
      '--entrypoint', 'cp',
      'psitrax/psitransfer:v2.4.8@sha256:36efbaa5b41154e2212a7035cd3f656ff2a74a15195fef0f2b0d1a8cdaa1a07c',
      '-a', '/source/.', '/data/');
    return target;
  } catch (error) {
    docker('volume', 'rm', target);
    throw error;
  }
}

if (require.main === module) console.log(cloneVolume(process.argv[2]));
module.exports = {cloneVolume, docker};
