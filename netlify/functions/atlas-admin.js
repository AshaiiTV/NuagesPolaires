'use strict';

const { companion } = require('./db');
const { readScene } = require('./_shared/atlas-content');
const { siteGroups } = require('../../assets/js/atlas-lieux');

// Le document de prévisualisation a son propre registre de scènes. Ne jamais
// consulter ni modifier les clés de découverte ou les reçus de la campagne.
const ids = ['nord', 'z1', 'z2', 'z3', 'z4', 'z5', ...Object.values(siteGroups).flat()];

exports.handler = async event => {
  const headers = {
    'Cache-Control': 'private, no-store',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff',
    'Vary': 'Cookie, Origin'
  };
  const empty = statusCode => ({ statusCode, headers, body: '' });
  if (!['GET', 'HEAD'].includes(event.httpMethod)) return empty(405);
  if (Object.keys(event.queryStringParameters || {}).length ||
      Object.keys(event.multiValueQueryStringParameters || {}).length) return empty(404);
  const site = event.headers?.['sec-fetch-site'] || event.headers?.['Sec-Fetch-Site'];
  if ((site && site !== 'same-origin') || !companion.isTrustedOrigin(event)) return empty(403);
  try {
    // Le rôle courant est relu en base à chaque requête, même en cas de
    // changement de droits sans renouvellement du cookie de session.
    const caller = await companion.resolveCaller(event);
    if (!caller) return empty(401);
    if (caller.role !== 'admin') return empty(403);
    if (event.httpMethod === 'HEAD') return empty(204);

    // Construire la totalité de la réponse avant envoi. Un secret indisponible
    // ou un paquet incomplet ne doit transmettre aucun fragment de carte.
    const body = [
      'window.NPAtlasZones=Object.create(null);',
      ...ids.map(readScene),
      'window.NPAtlasAdminReady=true;'
    ].join('\n;\n');
    return { statusCode: 200, headers: { ...headers, 'Content-Type': 'text/javascript; charset=utf-8' }, body };
  } catch {
    return empty(503);
  }
};
