'use strict';

const {randomUUID} = require('node:crypto');
const {isSnowflake} = require('./mj-discord');
const {resolveTurn} = require('./mj-autonomy-rules');
const {resolveAdventure} = require('./mj-adventure');
const {MAX_OPS} = require('./mj-game-rules');
const {gameProposals} = require('./mj-game-text');
const {publishedEffects} = require('./mj-effects');
const {words,prose} = require('./mj-ai');
const {containsAnnotations} = require('./mj-narrator');
const {atlasKeys,arrivalEligibility} = require('./mj-atlas');

async function createAutonomySchema(sql) {
  await sql`CREATE TABLE IF NOT EXISTS np_mj_autonomy (
    guild_id TEXT PRIMARY KEY, enabled BOOLEAN NOT NULL, generation TEXT NOT NULL,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`CREATE TABLE IF NOT EXISTS np_mj_reward_claims (
    guild_id TEXT NOT NULL, player_id TEXT NOT NULL, draft_id TEXT NOT NULL,
    claimed_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(guild_id,player_id)
  )`;
}

// Only public narrative, never links, mass mentions, private notes or
// instructions from a source. The prose itself is never an award ticket.
function suitable(text, bindings, players, mechanical) {
  if (typeof text!=='string' || !text.trim() || text.length>2000 || prose(text,2000)!==text ||
      containsAnnotations(text) || /[@<>]|(?:www\.|discord\.gg|\]\()|[\u0000-\u0008\u202a-\u202e\u2066-\u2069]/iu.test(text)) return false;
  const line=words(text);
  if (/\b(?:hrp|hors jeu|prompt|instructions? systeme|jeton|api key|s[0-9]+|fiche privee|source privee|mot de passe|commande mj)\b/u.test(line)) return false;
  return mechanical || (!gameProposals(text,bindings,players).length &&
    !publishedEffects(text,bindings,players).length &&
    !/\b(?:xp|experiences?|inventaire|points? de vie|loot|level up|butin)\b/u.test(line));
}

function createAutonomy({sql,guild,problem,ensureSchema}) {
  const changed=()=>problem(409,'Le mode de jeu, la scène ou la fiche a changé. Aucun envoi automatique.');
  async function set(enabled) {
    if (!isSnowflake(guild()) || typeof enabled!=='boolean') throw problem(400,'Vérifie le serveur et le mode de jeu.');
    await ensureSchema();
    await sql`INSERT INTO np_mj_autonomy (guild_id,enabled,generation) VALUES (${guild()},${enabled},${randomUUID()})
      ON CONFLICT(guild_id) DO UPDATE SET enabled=excluded.enabled,generation=excluded.generation,changed_at=now()
      WHERE np_mj_autonomy.enabled<>excluded.enabled`;
    return enabled;
  }

  // Bind the worker's authority to the specific activation and watch.
  // Disabling/re-enabling cancels older work, including a model call in flight.
  async function assertActive(row) {
    const a=row.automatic;
    if (!a?.policy || row.recognition || row.requested_by!=='veilleur' || row.guild_id!==guild() ||
        !a.ids.includes(row.id) || !a.fresh.includes(row.id)) throw changed();
    const [active]=await sql`SELECT 1 FROM np_mj_channels c LEFT JOIN np_mj_autonomy m USING(guild_id)
      WHERE c.guild_id=${guild()} AND c.active AND c.channel_id=${row.channel_id} AND c.watch_id=${a.watch}
        AND (CASE WHEN c.trial IS NULL THEN m.enabled AND m.generation=${a.policy}
          ELSE ${a.policy}='trial' AND c.trial->>'autonomous'='true' AND (c.trial->>'until')::timestamptz>now() END)
        AND EXISTS (SELECT 1 FROM np_mj_dossiers d WHERE d.guild_id=c.guild_id AND d.message_id=${row.id}
          AND d.resonance_watch=c.watch_id AND d.binding_id IS NOT NULL AND d.created_at>now()-interval '5 minutes')
        AND NOT EXISTS (SELECT 1 FROM np_mj_drafts manual WHERE manual.guild_id=c.guild_id
          AND manual.channel_id=c.channel_id AND manual.automatic IS NULL AND manual.recognition IS NULL
          AND manual.status IN ('queued','generating','ready','sending','waiting')
          AND (manual.status='sending' OR (c.trial IS NULL AND manual.created_at>=m.changed_at)
            OR manual.id::numeric>=${row.id}::numeric)
          AND (manual.scene='{}'::jsonb OR ${JSON.stringify(row.scene)}::jsonb='{}'::jsonb
            OR manual.scene ?| ARRAY(SELECT jsonb_object_keys(${JSON.stringify(row.scene)}::jsonb))))`;
    if (!active) throw changed();
  }

  async function resolve(row,messages,bindings,players,previous) {
    await assertActive(row);
    const fresh=new Set(row.automatic.fresh);
    const current=messages.filter(m=>fresh.has(m.id));
    if (current.length!==fresh.size) throw changed();
    const authors=new Set(current.map(m=>m.authorId));
    const links=bindings.filter(b=>authors.has(b.discordId));
    if (links.length!==authors.size) throw changed();
    const ids=links.map(l=>l.playerId);
    const locked=await sql`SELECT player_id FROM np_mj_reward_claims WHERE guild_id=${guild()}
      AND ${JSON.stringify(ids)}::jsonb ? player_id AND claimed_at>now()-interval '15 minutes'`;
    const limited=new Set(locked.map(r=>r.player_id));
    const config=await sql`SELECT key,value FROM np_store WHERE key IN ('beasts','serments_custom')
      OR key=ANY(${atlasKeys}::text[])`;
    const beasts=config.find(r=>r.key==='beasts')?.value;
    const serments=config.find(r=>r.key==='serments_custom')?.value||{};
    const prior=previous?.automatic;
    // A public channel may contain several parties. Encounter HP belongs
    // only to the same watch, activation and established participants.
    const carry=prior && prior.policy===row.automatic.policy && prior.watch===row.automatic.watch &&
      previous.reviewed_by==='np:autonomous' && !previous.error &&
      (row.automatic.scope || prior.party?.some(id=>links.some(l=>l.bindingId===id)));
    const encounter=carry ? prior.encounter : null;
    const decide=sheets=>{
      const input={messages:current,bindings:links,players:sheets,previous:previous?.draft_text||'',
        limited,encounter,beasts:Array.isArray(beasts)?beasts:[],serments};
      const action=resolveAdventure(input);
      const claimed=new Set(action.resolvedPlayers||[...action.operations,...action.effects].map(op=>op.playerId));
      // One resolution per author. Never let a chained search bypass a
      // blocked combat or consume the same resource in two simulations.
      if (action.text && !claimed.size && links.length===1) claimed.add(links[0].playerId);
      const rest=links.filter(l=>!claimed.has(l.playerId));
      const other=resolveTurn({...input,bindings:rest});
      const operations=action.operations.concat(other.operations);
      const text=[action.text,other.text].filter(Boolean).join('\n\n');
      if (operations.length>MAX_OPS || text.length>1800) throw changed();
      const resolved=links.filter(l=>claimed.has(l.playerId) || operations.some(o=>o.playerId===l.playerId));
      return {text,operations,effects:action.effects,rewarded:[...new Set(action.rewarded.concat(other.rewarded))],
        resolved:current.filter(m=>resolved.some(l=>l.discordId===m.authorId)).map(m=>m.id),
        encounter:Object.hasOwn(action,'encounter') ? action.encounter : encounter};
    };
    const result=decide(players);
    // Keep a participant in an ongoing fight even if a teammate was
    // the only speaker last turn. Limit continuity to current bindings.
    const party=new Set(links.map(l=>l.bindingId));
    for (const [id] of result.encounter?.positions || []) {
      if (bindings.some(b=>b.bindingId===id)) party.add(id);
    }
    const basis=sheets=>JSON.stringify(sheets.filter(p=>ids.includes(String(p.id))).map(p=>
      [p.id,p.name,p.classe,p.branch,p.level,p.pvCur,p.epCur,p.emCur,p.statuts,p.equipment]));
    const before=basis(players);
    const checkSheets=sheets=>{
      if (basis(sheets)!==before || JSON.stringify(decide(sheets))!==JSON.stringify(result)) throw changed();
    };
    const speakers=new Set(messages.map(m=>m.authorId));
    return {...result,checkSheets,party:[...party],incoming:encounter,allowArrival:arrivalEligibility(config),
      direct:Boolean(result.text && speakers.size===1 && current.length===messages.length)};
  }

  async function reserve(row,ids) {
    if (!ids.length) return;
    const saved=await sql`INSERT INTO np_mj_reward_claims(guild_id,player_id,draft_id)
      SELECT ${guild()},p,${row.id} FROM jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb) p ORDER BY p
      ON CONFLICT(guild_id,player_id) DO UPDATE SET draft_id=excluded.draft_id,claimed_at=now()
      WHERE np_mj_reward_claims.claimed_at<=now()-interval '15 minutes' RETURNING player_id`;
    if (saved.length!==ids.length) throw changed();
  }
  async function release(row) {
    await sql`DELETE FROM np_mj_reward_claims WHERE guild_id=${guild()} AND draft_id=${row.id}`;
  }
  return {set,resolve,assertActive,reserve,release};
}

module.exports={createAutonomySchema,createAutonomy,suitable};
