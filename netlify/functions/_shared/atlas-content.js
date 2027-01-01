'use strict';

const { createDecipheriv } = require('node:crypto');
const scenes = require('./atlas-scenes.json');
const sites = require('./atlas-sites.json');

// Associer chaque contenu à son identifiant empêche de substituer une région à une autre.
function unpack(bundle, id, secret) {
  const packed = Buffer.from(bundle[id], 'base64');
  const key = Buffer.from(secret || '', 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key, packed.subarray(0,12));
  decipher.setAuthTag(packed.subarray(12,28));
  decipher.setAAD(Buffer.from(id));
  return Buffer.concat([decipher.update(packed.subarray(28)), decipher.final()]);
}

function readScene(id) {
  const site = Object.hasOwn(sites, id);
  return unpack(site ? sites : scenes, id,
    site ? process.env.NP_ATLAS_SITES_V1 : process.env.NP_ATLAS_SCENES_V1_C7A2).toString('utf8');
}

function readMusic(zone) {
  return unpack(require('./atlas-musiques.json'), 'musique:' + zone, process.env.NP_ATLAS_SITES_V1);
}

module.exports = { readScene, readMusic };
