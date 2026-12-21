// The offline cache name: the version plus a fingerprint of every file the service worker keeps. An installed game only
// fetches new files when sw.js itself changes, so the name must change whenever any of them does.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

/** sw: the text of sw.js. Windows line endings make no difference. */
function cacheName(sw) {
  const hash = crypto.createHash('sha256');
  const list = /var FILES = \[([\s\S]*?)\];/.exec(sw)[1].match(/'\.\/[^']+'/g).map((f) => f.slice(3, -1));
  list.forEach((f) => {
    const bytes = fs.readFileSync(path.join(ROOT, f));
    hash.update(f + '\0').update(/\.png$/.test(f) ? bytes : bytes.toString('utf8').replace(/\r\n/g, '\n')).update('\0');
  });
  return 'theory-lab-' + require(path.join(ROOT, 'package.json')).version + '-' + hash.digest('hex').slice(0, 12);
}
module.exports = { cacheName };
