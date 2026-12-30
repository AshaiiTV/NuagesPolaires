import sync from './_shared/mj-sync.js';

export const config = { schedule: '* * * * *' };

export default async function schedule(request, context) {
  if (context.deploy?.published === true) await sync.dispatch();
}
