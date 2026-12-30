import sync from './_shared/mj-sync.js';

export default async function collect(request) {
  await sync.handle(request);
}
