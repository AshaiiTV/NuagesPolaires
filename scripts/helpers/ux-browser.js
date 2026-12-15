'use strict';

const { chromium, firefox, webkit } = require('playwright');
const engines = { chromium, firefox, webkit };
const name = process.env.NP_BROWSER || 'chromium';
if (!Object.hasOwn(engines, name)) throw new Error('Moteur de test inconnu ' + name);
const engine = engines[name];

function touchOptions(enabled = true) {
  // Firefox accepte la largeur et le tactile mais pas l’émulation isMobile.
  return engine === firefox ? { hasTouch: enabled } : { hasTouch: enabled, isMobile: enabled };
}

module.exports = { engine, chromium, touchOptions };
