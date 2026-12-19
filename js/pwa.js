/* Theory Lab — registers the offline service worker when the game is served from a website. */
(function (root) {
  'use strict';
  if (!root.navigator || !('serviceWorker' in root.navigator)) return;
  if (!/^https?:$/.test(root.location.protocol)) return;
  root.addEventListener('load', function () {
    root.navigator.serviceWorker.register('sw.js').catch(function () { /* offline play is optional */ });
  });
})(typeof self !== 'undefined' ? self : this);
