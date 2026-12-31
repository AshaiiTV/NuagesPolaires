import { getDeployStore, getStore } from '@netlify/blobs';
import studio from './_shared/horibot-handler.js';

// Les vidéos sont temporaires. Seule la production peut réserver un envoi
// dans le stockage du site, qui persiste d'un déploiement à l'autre.
export default async function horibot(request, context) {
  const event = {
    httpMethod: request.method,
    headers: Object.fromEntries(request.headers),
    body: request.method === 'POST' ? await request.text() : ''
  };
  const result = await studio.handler(event,
    () => getDeployStore({ name: 'horibot-video', consistency: 'strong' }),
    context?.deploy?.published === true ? getStore : undefined);
  return new Response(result.body, { status: result.statusCode, headers: result.headers });
}
