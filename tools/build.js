// Builds dist/theory-lab.html: one self-contained file (CSS and JS inlined) that runs
// offline by double-clicking it. Run: node tools/build.js
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const OUT_DIR = path.join(ROOT, 'dist');
const OUT = path.join(OUT_DIR, 'theory-lab.html');

let html = fs.readFileSync(SRC, 'utf8');
// The offline/install package only works when hosted; single-file builds leave it out.
html = html.replace(/\s*<!-- pwa:start -->[\s\S]*?<!-- pwa:end -->/g, '');
// The hosted page allows only its own files (Content-Security-Policy 'self'). In one file everything is inline, so that
// rule would block the whole game; this one allows what is inside the file and nothing from anywhere else.
const CSP = /<meta http-equiv="Content-Security-Policy" content="[^"]*">/;
if (!CSP.test(html)) throw new Error('index.html has no Content-Security-Policy');
html = html.replace(CSP, '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; object-src \'none\'; base-uri \'none\'">');
let css = 0; let js = 0;

html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (m, href) => {
  css++;
  const text = fs.readFileSync(path.join(ROOT, href), 'utf8');
  return '<style>\n' + text + '\n</style>';
});
html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => {
  js++;
  const text = fs.readFileSync(path.join(ROOT, src), 'utf8');
  if (/<\/script/i.test(text)) throw new Error(src + ' contains a closing script tag');
  return '<script>\n/* ' + src + ' */\n' + text + '\n</script>';
});
if (/<script src=|<link rel="stylesheet"/.test(html)) throw new Error('Unresolved external reference left in build');
if (/https?:\/\//.test(html.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, ''))) throw new Error('Build references a network URL');

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT, html);
console.log('Built ' + path.relative(ROOT, OUT) + ' (' + css + ' stylesheet, ' + js + ' scripts inlined, ' + Math.round(html.length / 1024) + ' KB)');

// Artifact variant: the claude.ai viewer supplies the doctype, <html>, <head>, <body>,
// charset and viewport tags itself, so publish only the page content.
const head = /<head>([\s\S]*?)<\/head>/.exec(html)[1]
  .replace(/\s*<meta charset="utf-8">/, '')
  .replace(/\s*<meta name="viewport"[^>]*>/, '')
  .replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]*>/, '') // the viewer sets its own
  .replace(/\s*<link rel="icon"[^>]*>/, '')
  .replace('<title>Theory Lab</title>', '<title>Theory Lab</title>\n  <meta name="claude:viewport-fit-sides" content="cover">');
const body = /<body>([\s\S]*?)<\/body>/.exec(html)[1];
const artifact = head.trim() + '\n' + body.trim() + '\n';
if (/<!doctype|<html|<head>|<body>/i.test(artifact)) throw new Error('Artifact variant still has page wrapper tags');
if (artifact.indexOf('<title>') > 8000) throw new Error('Title must sit in the first 8 KB');
const ART = path.join(OUT_DIR, 'theory-lab-artifact.html');
fs.writeFileSync(ART, artifact);
console.log('Built ' + path.relative(ROOT, ART) + ' (' + Math.round(artifact.length / 1024) + ' KB)');

// Installed copies fetch new files only when sw.js changes, so stamp it with these exact files.
const { cacheName } = require('./cache-name.js');
const SW = path.join(ROOT, 'sw.js');
const sw = fs.readFileSync(SW, 'utf8');
const name = cacheName(sw);
const inputs = /var FILES = \[([\s\S]*?)\];/.exec(sw)[1].match(/'\.\/[^']*'/g);
const hashes = inputs.map(token => {
  const file = token.slice(3, -1) || 'index.html';
  return 'sha256-' + require('crypto').createHash('sha256').update(fs.readFileSync(path.join(ROOT, file))).digest('base64');
});
const stamped = sw.replace(/var CACHE = '[^':]+:'/, "var CACHE = '" + name + ":'")
  .replace(/var INTEGRITY = \[[^;]*\];/, 'var INTEGRITY = ' + JSON.stringify(hashes) + ';');
if (!stamped.includes("'" + name + ":'")) throw new Error('sw.js has no cache name to stamp');
if (stamped !== sw) fs.writeFileSync(SW, stamped);
console.log('Offline cache name: ' + name);
