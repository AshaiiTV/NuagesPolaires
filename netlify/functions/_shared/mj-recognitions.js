'use strict';

// Recognitions are independent drafts. They never consume a /mj scene, expose
// the affinity ledger to the writer, or post anything from the collection job.
const { randomBytes } = require('node:crypto');
const { native } = require('../../../assets/js/serments');
const { catalogue } = require('./mj-resonance');
const { families } = require('./mj-resonance-catalog');
const { prose } = require('./mj-ai');

function grantFor(player, decision) {
  if (!player || !decision || !Object.hasOwn(native, player.classe)) return null;
  const from = player.classe;
  const base = native[from];
  const style = player.branch || 'Aucune';
  const displayName = prose(player.name, 80);
  const fields = { playerId: String(player.id), displayName, from, style, kind: decision.kind, name: decision.name };
  if (!displayName || player.sermentEveille?.from === from || base.hidden) return null;
  if (decision.kind === 'style') {
    if (player.level < 2 || style !== 'Aucune' || ![base.bA?.nom, base.bB?.nom].includes(decision.name)) return null;
    return { ...fields, title: decision.name.replace(/^Branche [AB] — /u, '') };
  }
  if (decision.kind !== 'evolution' || player.level < 10 || !Object.hasOwn(catalogue, decision.name)) return null;
  const evolution = catalogue[decision.name];
  const clean = value => String(value).replace(/^Branche [AB] [—-] /u, '').trim().toLowerCase();
  if (evolution.from !== from || ![base.bA, base.bB].some(b => clean(b?.nom) === clean(style))) return null;
  return { ...fields, title: decision.name };
}

const signs = {
  Duelliste: ['Un trait clair file de la garde à la pointe.', 'Deux reflets se suivent sur la lame, à un battement d’intervalle.'],
  Sauvageon: ['Un anneau de givre tourne autour du fer de la hache.', 'La hache s’allège. Un sifflement fend l’air devant elle.'],
  Croisé: ['Un coup sourd résonne au cœur du bouclier.', 'Le bord du bouclier tinte. Le son porte loin.'],
  Rôdeur: ['Le fil de la dague scintille par à-coups.', 'Un fil de lumière relie le pommeau de la dague au poignet.'],
  Traqueur: ['Une pulsation remonte de la pointe de la lance jusqu’au poing.', 'Au pied de la lance, le givre dessine une ligne droite.'],
  Flécheur: ['L’ombre de la flèche se dédouble, puis se divise encore.', 'La corde se tend. Une seule pointe brille dans le carquois.'],
  Elementaliste: ['Une étincelle danse dans une gemme givrée.', 'Une goutte perle sur le poing. Un éclair y crépite.'],
  Evocateur: ['Les anneaux du bâton s’emboîtent un instant en écailles.', 'Deux anneaux du bâton claquent comme des pinces.'],
  Conjurateur: ['Une onde parcourt les maillons et fait claquer la chaîne.', 'Une chaleur douce passe d’un maillon au suivant.'],
  Arcaniste: ['Un cercle d’étoiles se déploie autour de l’orbe.', 'Les étoiles de l’orbe s’alignent en un trait de lumière.']
};

function announcement(grant) {
  const who = grant.displayName;
  if (grant.kind === 'style') {
    const sign = signs[grant.from][native[grant.from].bA.nom === grant.name ? 0 : 1];
    return `✦ **${who}** · ${grant.from}\n\n${sign}\nLe Serment reconnaît ton style, **${grant.title}**.`;
  }
  const route = catalogue[grant.name];
  const inherited = grant.style.replace(/^Branche [AB] [—-] /u, '');
  const sign = families[grant.from].paths.find(path => path.name === grant.name).cue;
  return `✦ **${who}** · ${grant.from} → **${grant.title}**\n\n${sign} Cette fois, la marque demeure.\n\nRang aguerri · ${route.weapon}\nTechnique héritée · ${inherited}\nCapacité éveillée · ${route.skills[0].name}`;
}

function patchFor(grant) {
  if (grant.kind === 'style') return { branch: grant.name };
  const { weapon, skills } = catalogue[grant.name];
  const { from, name, style } = grant;
  // Keep the native family and chosen branch for XP, inherited mechanics and
  // existing customised gains. Only the public award belongs on the sheet.
  return { arme: weapon, sermentEveille: { from, name, style, weapon, skills } };
}

function createRecognitions({sql, guild, readPlayers, dossiers, ensureSchema, problem}) {
  const ledger = dossiers.resonance;
  async function sync() {
    if (!guild()) return;
    await ensureSchema();
    await ledger.ensureSchema();
    // A level-up can happen long after the last choice. Compare both the
    // character's progression and the server-side ledger checkpoint.
    const candidates = await sql`
      SELECT r.player_id, r.revision::text AS version, b.binding_id::text AS binding, k.value AS fingerprint
      FROM np_mj_resonance_state r
      JOIN np_mj_bindings b USING (guild_id,player_id)
      JOIN np_store s ON s.key='players'
      CROSS JOIN LATERAL jsonb_array_elements(s.value) p
      CROSS JOIN LATERAL (SELECT jsonb_build_array(p->'level',p->'branch',p->'classe',p->'name',
        p->'sermentEveille'->'name',b.binding_id::text) AS value) k
      LEFT JOIN np_mj_recognition_scan prev ON prev.guild_id=r.guild_id AND prev.player_id=r.player_id
      WHERE r.guild_id=${guild()} AND p->>'id'=r.player_id
        AND (prev.revision IS DISTINCT FROM r.revision OR prev.fingerprint IS DISTINCT FROM k.value)
        AND NOT EXISTS (SELECT 1 FROM np_mj_dossiers d WHERE d.guild_id=r.guild_id AND d.player_id=r.player_id
          AND d.binding_id IS NOT NULL AND d.resonance_watch IS NOT NULL AND d.resonance_due IS NOT NULL)
        AND NOT EXISTS (SELECT 1 FROM np_mj_drafts d WHERE d.guild_id=r.guild_id
          AND d.recognition->>'playerId'=r.player_id AND d.status IN ('sending','uncertain'))
      ORDER BY prev.checked_at NULLS FIRST, r.player_id LIMIT 12`;
    if (!candidates.length) return;
    const players = await readPlayers();
    for (const row of candidates) {
      const player = players.find(p => String(p.id) === row.player_id);
      if (!player) continue;
      const snapshot = await ledger.get(row.player_id, player);
      if (snapshot.pending || snapshot.revision !== row.version) continue;
      const grant = grantFor(player, snapshot.decision);
      const channelId = snapshot.latestChannelId || '';
      const id = (8000000000000000000n + randomBytes(8).readBigUInt64BE(0) % 1000000000000000000n).toString();
      const plan = grant && channelId ? { ...grant, bindingId: row.binding } : null;
      // The scan claim and the draft are atomic. Preserve a reviewer's edits
      // when a later choice leaves the same recognition in place.
      await sql`WITH checkpoint AS (
        INSERT INTO np_mj_recognition_scan (guild_id,player_id,revision,fingerprint,checked_at)
        SELECT guild_id,player_id,revision,${JSON.stringify(row.fingerprint)}::jsonb,now()
        FROM np_mj_resonance_state WHERE guild_id=${guild()} AND player_id=${row.player_id}
          AND revision=${row.version}::bigint
        ON CONFLICT (guild_id,player_id) DO UPDATE SET revision=excluded.revision,
          fingerprint=excluded.fingerprint, checked_at=now()
        WHERE np_mj_recognition_scan.revision < excluded.revision OR
          (np_mj_recognition_scan.revision = excluded.revision
            AND np_mj_recognition_scan.fingerprint IS DISTINCT FROM excluded.fingerprint)
        RETURNING *
      ), candidate AS (
        SELECT c.guild_id,c.player_id,h.channel_id,h.channel_name,
          ${JSON.stringify(plan)}::jsonb || jsonb_build_object('watchId',h.watch_id::text) AS plan
        FROM checkpoint c JOIN np_mj_channels h ON h.guild_id=c.guild_id AND h.active AND h.channel_id=${channelId}
        JOIN np_mj_bindings b ON b.guild_id=c.guild_id AND b.player_id=c.player_id
          AND b.binding_id::text=${row.binding} WHERE ${Boolean(plan)}
      ), obsolete AS (
        UPDATE np_mj_drafts d SET status='archived',updated_at=now(),revision=d.revision+1,
          error='Le parcours a changé depuis cette proposition.'
        FROM checkpoint c WHERE d.guild_id=c.guild_id AND d.recognition->>'playerId'=c.player_id
          AND d.status='ready' AND NOT EXISTS (SELECT 1 FROM candidate a WHERE a.plan=d.recognition)
      )
      INSERT INTO np_mj_drafts(id,guild_id,channel_id,channel_name,requested_by,status,draft_text,recognition)
      SELECT ${id},a.guild_id,a.channel_id,a.channel_name,'resonance','ready',${plan ? announcement(plan) : ''},a.plan
      FROM candidate a WHERE NOT EXISTS (SELECT 1 FROM np_mj_drafts d WHERE d.guild_id=a.guild_id
        AND d.recognition->>'playerId'=a.player_id AND
        (d.status IN ('sending','uncertain') OR (d.status='ready' AND d.recognition=a.plan)))`;
    }
  }

  async function check(row) {
    const plan = row.recognition;
    const player = (await readPlayers()).find(p => String(p.id) === plan.playerId);
    const link = (await dossiers.bindings()).find(b => b.playerId === plan.playerId);
    if (!player || link?.bindingId !== plan.bindingId || await dossiers.watchId(row.channel_id) !== plan.watchId) {
      throw problem(409, 'La fiche, la liaison ou le suivi du salon a changé. Vérifie le dossier.');
    }
    const current = await ledger.get(plan.playerId, player);
    const fresh = grantFor(player, current.decision);
    if (!fresh || current.latestChannelId !== row.channel_id || Object.keys(fresh).some(key => fresh[key] !== plan[key])) {
      throw problem(409, 'La Résonance a évolué ou une analyse reste en attente. Actualise le dossier.');
    }
    if (!row.draft_text.includes(plan.title) || !row.draft_text.includes(plan.displayName)) {
      throw problem(400, 'Conserve le nom du personnage et le nom du style ou de l’évolution dans l’annonce.');
    }
    return { version: current.revision, patch: patchFor(fresh) };
  }

  // Discord is confirmed. A stale grant must never overwrite staff changes
  // or replay a prior award. The announcement and sheet share one commit.
  async function confirm(row, messageId, {version, patch}) {
    const plan = row.recognition;
    const [final] = await sql`WITH eligible AS (
      SELECT b.player_id FROM np_mj_bindings b
      JOIN np_mj_channels c ON c.guild_id=b.guild_id AND c.channel_id=${row.channel_id}
      JOIN np_mj_resonance_state r ON r.guild_id=b.guild_id AND r.player_id=b.player_id
      WHERE b.guild_id=${guild()} AND b.player_id=${plan.playerId} AND b.binding_id::text=${plan.bindingId}
        AND c.watch_id::text=${plan.watchId} AND c.active AND r.revision=${version}::bigint
      FOR SHARE OF b,c,r
    ), locked AS (
      SELECT value FROM np_store WHERE key='players' AND EXISTS (SELECT 1 FROM eligible) FOR UPDATE
    ), sheets AS (
      SELECT p.item,p.ord,p.item->>'id'=${plan.playerId}
        AND p.item->>'classe'=${plan.from}
        AND coalesce(nullif(p.item->>'branch',''),'Aucune')=${plan.style}
        AND coalesce(p.item->'sermentEveille'->>'from','')<>${plan.from}
        AND (p.item->>'level')::integer >= ${plan.kind === 'style' ? 2 : 10} AS matched
      FROM locked CROSS JOIN LATERAL jsonb_array_elements(value) WITH ORDINALITY AS p(item,ord)
    ), published AS (
      UPDATE np_mj_drafts SET status='sent',message_id=${messageId},revision=revision+1,updated_at=now(),
        error=CASE WHEN EXISTS (SELECT 1 FROM sheets WHERE matched) THEN NULL
          ELSE 'Annonce envoyée. La fiche ou la Résonance a changé pendant l’envoi, vérifie le dossier avant de corriger la fiche.' END
      WHERE guild_id=${guild()} AND id=${row.id} AND status='sending' AND revision=${row.revision}
      RETURNING *
    ), saved AS (
      UPDATE np_store SET updated_at=now(),value=(SELECT jsonb_agg(
        CASE WHEN matched THEN item || ${JSON.stringify(patch)}::jsonb ELSE item END ORDER BY ord) FROM sheets)
      WHERE key='players' AND EXISTS (SELECT 1 FROM published WHERE error IS NULL)
    ) SELECT * FROM published`;
    return final;
  }

  return { sync, check, confirm };
}

module.exports = { createRecognitions };
