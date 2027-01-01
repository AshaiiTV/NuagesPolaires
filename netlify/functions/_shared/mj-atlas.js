'use strict';

const atlas = require('../../../assets/js/atlas-lieux');

const fold = text => text.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\d]+/gu,' ').trim();
const title = name => fold(name).replace(/^(?:le|la|les|l) /,'');
const arrivalResult = 'La destination est atteinte.';
const privateZones = [...Object.keys(atlas.origins),...Object.keys(atlas.siteParents)];
const atlasKeys = atlas.regionalFog
  ? [...Object.keys(atlas.regions).filter(zone=>zone!=='foret'),...privateZones].map(atlas.discoveryKey) : [];

// Keep this view of the turn server-side. A blocked target generates no
// verdict or explanation. A second check in the receipt handles races.
function arrivalEligibility(settings) {
  const states = new Map(settings.map(({key,value})=>[key,value]));
  return zone => {
    const key = atlas.discoveryKey(zone);
    return (!states.has(key) || states.get(key)===true) &&
      atlas.requiredRegions(zone).every(parent=>states.get(atlas.discoveryKey(parent))===true);
  };
}

// Only the title of an authenticated scene is needed. Never evaluate scene
// code or add its name, its key or the catalogue to the model's choices.
let destinations;
function destination(name) {
  if (!destinations) {
    destinations = new Map();
    function index(label,zone) {
      const key = title(label);
      if (key) destinations.set(key, destinations.has(key) && destinations.get(key)!==zone ? null : zone);
    }
    for (const place of atlas.places) index(place.name,place.region);
    for (const [zone,region] of Object.entries(atlas.regions)) index(region.name,zone);
    const {readScene} = require('./atlas-content');
    for (const zone of privateZones) {
      try {
        const literal = readScene(zone).match(/\bname"?\s*:\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/u)?.[1];
        if (literal) index(literal[0]==='"' ? JSON.parse(literal) : literal.slice(1,-1).replace(/\\'/g,"'"),zone);
      } catch {
        // A missing scene key must not interrupt unrelated RP or reveal a site.
      }
    }
  }
  return destinations.get(title(name));
}

// A gesture only makes an arrival *eligible* for arbitration. It can never
// grant access by itself, even when it uses the exact name of a hidden site.
function arrivalGesture(source,placeKey) {
  if (!atlas.regionalFog) return;
  const raw = source.excerpt.trim().replace(/^[*_]+|[*_]+$/g,'');
  if (!/^[\p{L}][\p{L}\p{M}\d ’'-]*[.!]?$/u.test(raw)) return;
  const text = fold(raw);
  const actor = fold(source.label);
  const prefix = [actor,actor.split(' ')[0]].find(n => n && text.startsWith(n+' '));
  const action = prefix ? text.slice(prefix.length+1) : text;
  const verb = prefix
    ? /^(?:entre|arrive|atteint|penetre|decouvre|(?:tente|essaie) (?:d (?:entrer|arriver|atteindre)|de (?:penetrer|decouvrir)))\b/
    : /^(?:j (?:entre|arrive|atteins)|je (?:penetre|decouvre)|(?:je tente|j essaie) (?:d (?:entrer|arriver|atteindre)|de (?:penetrer|decouvrir)))\b/;
  if (!verb.test(action)) return;
  const name = action.replace(verb,'').trim().replace(/^(?:dans|au|aux|a|sur) /,'');
  if (!name && /^(?:j )?entre$/.test(action)) return presence(placeKey);
  if (!name) return;
  const zone = destination(name);
  if (zone && zone!=='foret') return {zone};
}

function presence(placeKey) {
  if (!atlas.regionalFog || !placeKey) return;
  const zone = atlas.places.find(p => p.key===placeKey)?.region;
  if (zone && zone!=='foret') return {zone,placeKey};
}

// Transient evidence comes from this worker's closed verdict. No request,
// old receipt, draft or manual edit can supply it. Match the exact final line.
function discoveryPlan(row,proofs) {
  if (!atlas.regionalFog || !proofs?.length || row.requested_by!=='veilleur' ||
      row.reviewed_by!=='np:autonomous' || !row.automatic?.policy || row.automatic.policy==='trial') return [];
  const fresh = new Set(row.automatic.fresh);
  const lines = new Set(row.draft_text.split('\n'));
  const targets = [];
  for (const {id,line,zone,placeKey} of proofs) {
    const source = row.sources.find(s => s.kind==='message' && s.id===id);
    if (!fresh.has(id) || !source?.bindingId || !source.playerId || !lines.has(line) ||
        (placeKey && row.world_context?.placeKey!==placeKey)) continue;
    targets.push({key:atlas.discoveryKey(zone), parents:atlas.requiredRegions(zone).map(atlas.discoveryKey),
      message:id, player:source.playerId, binding:source.bindingId, place:placeKey || null});
  }
  return targets;
}

// Same statement and successful RETURNING receipt as memories and game
// effects. With no autonomous proof, leave the original SQL untouched,
// including on installations without a Companion store.
function withDiscoveries(receipt,targets) {
  if (!targets.length) return receipt;
  return (parts,...values) => {
    const query = parts.slice();
    query[query.length-1] += ', atlas_targets AS (SELECT * FROM jsonb_to_recordset(';
    query.push(`::jsonb) AS a(key text, parents text[], message text, player text, binding text, place text)
      ), atlas_confirmed AS (
        SELECT a.key,a.parents FROM published p CROSS JOIN atlas_targets a
        JOIN np_mj_channels c ON c.guild_id=p.guild_id AND c.channel_id=p.channel_id AND c.active
          AND c.trial IS NULL AND c.watch_id::text=p.automatic->>'watch'
        JOIN np_mj_autonomy m ON m.guild_id=c.guild_id AND m.enabled AND m.generation=p.automatic->>'policy'
        JOIN np_mj_dossiers d ON d.guild_id=p.guild_id AND d.channel_id=c.channel_id AND d.kind='rp'
          AND d.message_id=a.message AND d.player_id=a.player AND d.binding_id::text=a.binding
          AND d.resonance_watch=c.watch_id AND d.created_at>=m.changed_at AND d.created_at>now()-interval '5 minutes'
        JOIN np_mj_bindings b ON b.guild_id=d.guild_id AND b.player_id=d.player_id AND b.binding_id=d.binding_id
        WHERE (SELECT ok FROM game_ready) AND p.error IS NULL AND p.message_id IS NOT NULL
          AND (a.place IS NULL OR (d.position_watch_id=c.watch_id AND EXISTS (
            SELECT 1 FROM location WHERE place_key=a.place
          ) AND (c.place_key=a.place OR (c.place_key IS NULL AND c.channel_name=p.channel_name))))
        FOR SHARE OF b,c,m
      ), atlas_opened AS (
        INSERT INTO np_store(key,value)
        SELECT DISTINCT a.key,'true'::jsonb FROM atlas_confirmed a
        WHERE NOT EXISTS (SELECT 1 FROM unnest(a.parents) need(key) WHERE NOT EXISTS (
          SELECT 1 FROM np_store s WHERE s.key=need.key AND s.value='true'::jsonb FOR SHARE
        ))
        ORDER BY a.key ON CONFLICT(key) DO NOTHING
      )`);
    return receipt(query,...values,JSON.stringify(targets));
  };
}

module.exports = {atlasKeys,arrivalEligibility,arrivalGesture,arrivalResult,presence,discoveryPlan,withDiscoveries};
