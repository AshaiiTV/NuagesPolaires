'use strict';

const { createDecipheriv } = require('node:crypto');
const scenes = require('./atlas-scenes.json');
const sites = require('./atlas-sites.json');

// Associer chaque contenu à son identifiant empêche de substituer une région à une autre.
function readScene(id) {
  const site = Object.hasOwn(sites, id);
  const packed = Buffer.from((site ? sites : scenes)[id], 'base64');
  const key = Buffer.from((site ? process.env.NP_ATLAS_SITES_V1 : process.env.NP_ATLAS_SCENES_V1_C7A2) || '', 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key, packed.subarray(0,12));
  decipher.setAuthTag(packed.subarray(12,28));
  decipher.setAAD(Buffer.from(id));
  return Buffer.concat([decipher.update(packed.subarray(28)), decipher.final()]).toString('utf8');
}

module.exports = { readScene };
