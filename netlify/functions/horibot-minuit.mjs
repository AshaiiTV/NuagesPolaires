import { getStore } from '@netlify/blobs';
import planning from './_shared/horibot-planning.js';

// Heure UTC. Deux minutes de reprise en cas d'indisponibilité de Discord.
export const config = { schedule: '0-2 23 31 12 *' };

export default async function minuit(request, context) {
  if (context.deploy?.published !== true || !planning.due(Date.now())) return;
  await planning.dispatch(planning.open(getStore));
}
