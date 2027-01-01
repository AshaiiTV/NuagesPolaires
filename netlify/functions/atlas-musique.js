'use strict';

const { companion } = require('./db');
const { readMusic } = require('./_shared/atlas-content');

// Les thèmes inédits restent dans le paquet de la fonction, hors du site statique.
const zones = new Set(['nord', 'z1', 'z2', 'z3', 'z4', 'z5']);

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
  const { zone } = query;
  if (!zones.has(zone) || Object.keys(query).some(key => key !== 'zone') ||
      Object.keys(multi).some(key => key !== 'zone') ||
      (Object.hasOwn(multi, 'zone') && (!Array.isArray(multi.zone) || multi.zone.length !== 1 || multi.zone[0] !== zone))) {
    return deny(404);
  }
  try {
    // Même état RP et mêmes prérequis que le décor, y compris après remise de la brume.
    if (!await companion.atlasDiscovered(zone === 'nord' ? undefined : zone)) return deny(404);
    const body = readMusic(zone).toString('base64');
    return { statusCode: 200, headers: { ...headers, 'Content-Type': 'audio/mpeg' }, isBase64Encoded: true, body };
  } catch {
    return deny(503);
  }
};
