import { getDeployStore } from '@netlify/blobs';
import studio from './_shared/horibot-handler.js';

// Le contexte des fonctions Netlify modernes fournit l'accès aux fichiers
// temporaires du seul déploiement actif, sans jeton dans le navigateur.
export default async function horibot(request) {
  const event = {
    httpMethod: request.method,
    headers: Object.fromEntries(request.headers),
    body: request.method === 'POST' ? await request.text() : ''
  };
  const result = await studio.handler(event, () =>
    getDeployStore({ name: 'horibot-video', consistency: 'strong' }));
  return new Response(result.body, { status: result.statusCode, headers: result.headers });
}
