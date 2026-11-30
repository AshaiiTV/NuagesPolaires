import store from './_shared/mj-store.js';

export default async function generate(request) {
  if (request.method !== 'POST') return;
  const job = await request.json().catch(() => null);
  if (job && store.validJob(job)) await store.generate(job.id);
}
