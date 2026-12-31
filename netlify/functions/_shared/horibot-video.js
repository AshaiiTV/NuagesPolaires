'use strict';

const { createHash } = require('node:crypto');
const { StudioError } = require('./horibot');

const PART = 3 * 1024 * 1024;
const MAX_VIDEO = 10 * 1024 * 1024;
const VALID_FOR = 15 * 60 * 1000;
const digest = value => createHash('sha256').update(value).digest('hex');

// Quatre emplacements au plus par administrateur, même si le navigateur
// interrompt l'envoi. Deux onglets ne peuvent pas mélanger leurs fichiers.
function slots(subject, video) {
  if (!subject || !Number.isSafeInteger(video?.size) || video.size < 24 ||
      typeof video.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(video.sha256)) {
    throw new StudioError(400, 'Informations de vidéo invalides.');
  }
  if (video.size > MAX_VIDEO) throw new StudioError(413, 'La vidéo dépasse 10 Mio.');
  const prefix = digest(String(subject)) + '/';
  return Array.from({ length: Math.ceil(video.size / PART) }, (_, i) => prefix + i);
}

function isMp4(bytes) {
  const size = bytes.readUInt32BE(0);
  return size >= 16 && size <= bytes.length && bytes.toString('ascii', 4, 8) === 'ftyp' &&
    /^(isom|iso[2-9]|mp4[12]|avc1|M4V |dash)$/.test(bytes.toString('ascii', 8, 12));
}

async function stagePart(store, subject, { video, index, data }) {
  const keys = slots(subject, video);
  if (!Number.isInteger(index) || index < 0 || index >= keys.length || typeof data !== 'string') {
    throw new StudioError(400, 'Fragment vidéo invalide.');
  }
  const size = Math.min(PART, video.size - index * PART);
  const bytes = Buffer.from(data, 'base64');
  if (bytes.length !== size || bytes.toString('base64') !== data || (index === 0 && !isMp4(bytes))) {
    throw new StudioError(400, 'Le fichier ne correspond pas au MP4 annoncé.');
  }
  await store.set(keys[index], new Blob([bytes]), {
    metadata: { sha256: video.sha256, expires: Date.now() + VALID_FOR }
  });
}

async function takeVideo(store, subject, video) {
  const keys = slots(subject, video);
  const parts = await Promise.all(keys.map(key => store.getWithMetadata(key, { type: 'arrayBuffer' })));
  if (parts.some(part => part?.metadata?.sha256 !== video.sha256 || !(part.metadata.expires > Date.now()))) {
    throw new StudioError(409, 'Transfert vidéo incomplet ou expiré. Sélectionne à nouveau le MP4.');
  }
  const bytes = Buffer.concat(parts.map(part => Buffer.from(part.data)));
  if (bytes.length !== video.size || digest(bytes) !== video.sha256 || !isMp4(bytes)) {
    throw new StudioError(400, 'La vidéo reçue est incomplète ou corrompue.');
  }
  // On ne risque pas de signaler un échec de nettoyage après une publication réussie.
  await Promise.all(keys.map(key => store.delete(key)));
  return bytes;
}

module.exports = { stagePart, takeVideo };
