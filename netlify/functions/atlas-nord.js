'use strict';

const { companion } = require('./db');
const { readScene } = require('./_shared/atlas-content');

// Le décor reste dans la fonction. Aucun fichier de la distribution statique
// ne permet de contourner la brume en appelant directement le script.
exports.handler = async event => {
  const headers = {
    'Cache-Control': 'private, no-store',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff'
  };
  const deny = statusCode => ({ statusCode, headers, body: '' });
  if (event.httpMethod !== 'GET') return deny(405);
  const query = event.queryStringParameters || {};
  const multi = event.multiValueQueryStringParameters || {};
  const zone = query.zone;
  if (Object.keys(query).some(key => key !== 'zone') ||
      Object.keys(multi).some(key => key !== 'zone') ||
      (multi.zone && (multi.zone.length !== 1 || multi.zone[0] !== zone))) return deny(404);
  try {
    // atlasDiscovered n'accepte que l'absence de zone ou une clé de la liste fermée.
    if (!await companion.atlasDiscovered(zone)) return deny(404);
    const body = readScene(zone ?? 'nord');
    return { statusCode: 200, headers: { ...headers, 'Content-Type': 'text/javascript; charset=utf-8' }, body };
  } catch {
    return deny(503);
  }
};
