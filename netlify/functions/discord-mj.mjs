import { createPublicKey, verify } from 'node:crypto';
import discord from './_shared/mj-discord.js';

const signaturePrefix = Buffer.from('302a300506032b6570032100', 'hex');
const ephemeral = 64;

function reply(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

function ephemeralMessage(content) {
  return reply({ type: 4, data: { flags: ephemeral, content, allowed_mentions: { parse: [] } } });
}

function signed(headers, body, key) {
  const timestamp = headers.get('x-signature-timestamp') || '';
  const signature = headers.get('x-signature-ed25519') || '';
  if (!/^\d{10,11}$/.test(timestamp) || !/^[\da-f]{128}$/i.test(signature)) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const publicKey = createPublicKey({
    key: Buffer.concat([signaturePrefix, Buffer.from(key, 'hex')]), format: 'der', type: 'spki'
  });
  return verify(null, Buffer.concat([Buffer.from(timestamp), body]), publicKey, Buffer.from(signature, 'hex'));
}

function panelLink(id) {
  const link = new URL('/', process.env.NP_SITE_URL || 'https://nuages-polaires.netlify.app/');
  link.searchParams.set('brouillon', id);
  link.hash = 'panel-mj';
  return '<' + link.href + '>';
}

async function updatePrivateResponse(interaction, content) {
  const endpoint = 'https://discord.com/api/v10/webhooks/' + interaction.application_id +
    '/' + encodeURIComponent(interaction.token) + '/messages/@original';
  // The initial ACK can still be in flight if queueing finished immediately.
  for (const delay of [0, 400, 1000]) {
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    try {
      const response = await fetch(endpoint, {
        method: 'PATCH', redirect: 'error', signal: AbortSignal.timeout(6000),
        headers: { 'Content-Type': 'application/json', 'User-Agent': discord.USER_AGENT },
        body: JSON.stringify({ content, allowed_mentions: { parse: [] } })
      });
      if (response.ok) return;
      if (response.status !== 404 && response.status < 500) break;
    } catch { /* PATCH repeats the same private confirmation. */ }
  }
  console.warn('Panel MJ : accusé de réception privé Discord indisponible.');
}

async function queueAndNotify(job, interaction, enqueue) {
  let content;
  try {
    const mode = await enqueue(job);
    if (mode?.autonomous) {
      return updatePrivateResponse(interaction, 'NP arbitre déjà les actions déclarées dans les salons RP suivis. Aucun brouillon créé.');
    }
    content = 'Demande enregistrée. Le MJ pourra relire et valider sa réponse sur le site. ';
  } catch (error) {
    if (error?.panelStatus === 400 && job.group) {
      return updatePrivateResponse(interaction,
        'Vérifie le groupe. Indique les noms complets de personnages liés ou des mentions Discord, séparés par des virgules.');
    }
    content = 'Le site n’a pas confirmé la demande. Vérifie le panel avant de relancer /mj. ';
  }
  await updatePrivateResponse(interaction, content + panelLink(job.id));
}

export async function handleDiscordRequest(request, context, enqueue) {
  if (request.method !== 'POST') return reply({ error: 'Méthode refusée.' }, 405);
  const key = process.env.DISCORD_PUBLIC_KEY || '';
  if (!/^[\da-f]{64}$/i.test(key)) return reply({ error: 'Discord est à configurer.' }, 503);
  if (Number(request.headers.get('content-length')) > 131072) return reply({}, 413);
  const bytes = Buffer.from(await request.arrayBuffer());
  if (bytes.length > 131072) return reply({}, 413);
  if (!signed(request.headers, bytes, key)) return reply({ error: 'Signature refusée.' }, 401);
  let interaction;
  try { interaction = JSON.parse(bytes.toString('utf8')); } catch { return reply({}, 400); }
  if (interaction?.type === 1) return reply({ type: 1 });
  if (interaction?.type !== 2 || interaction.data?.type !== 1 || interaction.data.name !== 'mj') {
    return ephemeralMessage('Commande inconnue.');
  }
  const { isSnowflake } = discord;
  if (!isSnowflake(process.env.DISCORD_GUILD_ID) || !isSnowflake(process.env.DISCORD_APPLICATION_ID) ||
      !process.env.DISCORD_BOT_TOKEN) {
    return ephemeralMessage('Le bot du panel MJ reste à configurer sur le site.');
  }
  if (interaction.guild_id !== process.env.DISCORD_GUILD_ID ||
      interaction.application_id !== process.env.DISCORD_APPLICATION_ID) {
    return ephemeralMessage('Cette commande est réservée au serveur de Nuages Polaires.');
  }
  const permissions = interaction.member?.permissions;
  const user = interaction.member?.user;
  if (typeof permissions !== 'string' || !/^\d{1,20}$/.test(permissions) ||
      (BigInt(permissions) & 8n) === 0n || !isSnowflake(user?.id) || user.bot) {
    return ephemeralMessage('Seul un administrateur Discord peut lancer cette commande.');
  }
  const channelId = interaction.channel_id ?? interaction.channel?.id;
  if (!isSnowflake(interaction.id) || !isSnowflake(channelId) ||
      (interaction.channel?.id != null && interaction.channel.id !== channelId) ||
      typeof interaction.token !== 'string' || !/^[A-Za-z0-9._~+/=-]{12,512}$/.test(interaction.token)) {
    return reply({}, 400);
  }
  const options = interaction.data.options || [];
  if (!Array.isArray(options)) return reply({}, 400);
  const instruction = options.find(option => option?.name === 'consigne')?.value ?? '';
  if (typeof instruction !== 'string' || instruction.length > 500) return reply({}, 400);
  const groups = options.filter(option => option?.name === 'groupe');
  const group = groups[0]?.value;
  // An invalid selection must never silently broaden the request to the channel.
  if (groups.length && (groups.length !== 1 || groups[0].type !== 3 ||
      typeof group !== 'string' || group.length > 500 || /[\u0000-\u001f\u007f]/u.test(group) ||
      group.split(',').some(name => !name.trim()))) {
    return ephemeralMessage('Vérifie le groupe. Sépare les noms ou les mentions par des virgules, en 500 caractères maximum.');
  }
  const job = {
    id: interaction.id, guildId: interaction.guild_id, channelId,
    channelName: String(interaction.channel?.name || '').slice(0, 100),
    requestedBy: user.id, instruction: instruction.trim(),
    ...(groups.length ? { group: group.trim() } : {})
  };
  context.waitUntil(queueAndNotify(job, interaction, enqueue));
  return reply({ type: 5, data: { flags: ephemeral } });
}

export default function handle(request, context) {
  return handleDiscordRequest(request, context, async job => {
    const { default: store } = await import('./_shared/mj-store.js');
    if (await store.autonomous()) return {autonomous:true};
    return store.enqueue(job);
  });
}
