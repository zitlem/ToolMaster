'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.dirname(__dirname);

/* A fingerprint of the code itself, so a change is noticed however the files
   arrived. Browsers compare it to know when to reload. */
function appVersion() {
  const h = crypto.createHash('sha256');
  for (const dir of ['server', 'static']) {
    for (const name of fs.readdirSync(path.join(ROOT, dir)).sort()) {
      h.update(dir + '/' + name + '\0');
      // line endings differ between checkouts; they are not a new version
      h.update(fs.readFileSync(path.join(ROOT, dir, name), 'utf8').replace(/\r\n/g, '\n'));
    }
  }
  return h.digest('hex').slice(0, 12);
}

module.exports = { ROOT, appVersion };
