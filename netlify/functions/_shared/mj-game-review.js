'use strict';

const {createHmac} = require('node:crypto');
const {gameProposals, actionProposals} = require('./mj-game-text');
const {applyGame, MAX_OPS} = require('./mj-game-rules');
const {activeName} = require('../../../assets/js/combat-effects');
const slots = ['helmet','chest','legs','weapon'];
const fields = ['inventory','equipment','history','pvCur','pvMax','epCur','epMax','emCur','emMax',
  'xp','level','xpMax','progressionVersion','mjProfile','sLevel','sXp','sXpMax'];
const differs = (a,b) => JSON.stringify(a)!==JSON.stringify(b);

function createGameReview(sql,problem) {
  const stale = () => problem(409,'Le texte, la liaison ou une fiche a changé. Vérifie à nouveau les effets avant l’envoi.');
  const invalid = () => problem(400,'Vérifie les mouvements de cette scène et les personnages concernés.');

  // Include only the participants in the revision. Another group's turn should
  // not invalidate this one. The digest never grants permission to edit a sheet.
  async function snapshot(row,text,revision,plan,role) {
    const ids = plan.participants.map(p=>p.playerId);
    const rows = await sql`SELECT item, md5(item::text) AS stamp
      FROM np_store CROSS JOIN LATERAL jsonb_array_elements(value) AS p(item)
      WHERE key='players' AND ${JSON.stringify(ids)}::jsonb ? (item->>'id')`;
    const [custom] = await sql`SELECT value,md5(value::text) AS stamp FROM np_store WHERE key='serments_custom'`;
    const sheets = new Map(rows.map(r=>[r.item.id,r]));
    if (rows.length!==ids.length || ids.some(id=>!sheets.has(id))) throw stale();
    const versions = plan.participants.map(({playerId,bindingId})=>[playerId,bindingId,sheets.get(playerId).stamp]);
    const secret = process.env.NP_JWT_SECRET;
    if (!secret || secret.length<32) throw problem(503,'La vérification des fiches est indisponible.');
    const ticket = createHmac('sha256',secret).update(JSON.stringify([
      'np-game-v1',row.guild_id,row.id,revision,role,text,versions,custom?.stamp
    ])).digest('hex');
    return {sheets,ticket,serments:custom?.value||{},customStamp:custom?.stamp||null};
  }

  function simulate(state,playerId,ops,role,now,sourceId) {
    const before = state.sheets.get(playerId).item;
    // The internal engine receives only re-simulated server operations.
    // The panel can pass only the authenticated human role (mj or admin).
    const restricted = role!=='admin' && role!=='np:engine';
    const weapon = () => problem(403,'Seul un administrateur peut changer l’arme équipée.');
    if (restricted && ops.some(op=>op.slot==='weapon')) throw weapon();
    let after;
    try {
      after = applyGame(before,ops,{now,serments:state.serments,sourceId:sourceId+'/'+playerId});
    } catch (error) {
      if (error?.code!=='GAME_RULE') throw error;
      throw problem(400,error.message);
    }
    if (restricted && differs(before.equipment?.weapon,after.equipment?.weapon)) throw weapon();
    return after;
  }

  async function preview(row,text,plan,role) {
    if (!plan.players.length || row.recognition) return;
    const state = await snapshot(row,text,row.revision,plan,role);
    const players = plan.players.map(({playerId,name})=>{
      const sheet=state.sheets.get(playerId).item;
      const items=(Array.isArray(sheet.inventory)?sheet.inventory:[]).slice(0,500)
        .filter(i=>typeof i?.name==='string' && Number.isSafeInteger(i.qty) && i.qty>0)
        .map(({name,qty})=>({name,qty}));
      const equipped={};
      for (const slot of slots) {
        const value = slot==='weapon' && !Object.hasOwn(sheet.equipment||{},slot) ? sheet.arme : sheet.equipment?.[slot];
        const worn=activeName(value);
        if (worn) equipped[slot]=worn;
      }
      return {playerId,name,items,equipped};
    });
    const proposals=[], checked=new Map(), now=Date.now();
    function suggest({playerId,...operation},origin) {
      if (!state.sheets.has(playerId) || proposals.length>=MAX_OPS) return;
      const previous=checked.get(playerId)||[];
      const next=[...previous,operation];
      const proposal={playerId,...operation,origin};
      try {
        simulate(state,playerId,next,role,now,row.id);
        if (origin==='mj') checked.set(playerId,next);
      } catch(error) {
        if (!error.panelStatus) throw error;
        proposal.warning=error.message;
      }
      proposals.push(proposal);
    }
    for (const proposal of gameProposals(text,plan.participants,plan.sheets)) suggest(proposal,'mj');
    // A player's words are requests, never authority. If the MJ already
    // resolved that action in the final passage, don't offer a second grant.
    const speakers=new Map(plan.participants.map(p=>[p.playerId,p.bindingId]));
    const seen=new Set();
    for (const s of row.sources) {
      if (s.kind!=='message' || !s.bindingId || speakers.get(s.playerId)!==s.bindingId ||
          typeof s.excerpt!=='string' || seen.has(s.id)) continue;
      seen.add(s.id);
      for (const op of actionProposals(s.excerpt,s.playerId)) {
        if (proposals.some(p=>p.playerId===op.playerId && p.kind===op.kind &&
            (p.origin==='mj'|| (p.name===op.name && p.slot===op.slot)))) continue;
        suggest(op,'rp');
      }
    }
    return {ticket:state.ticket,players,proposals,canEditWeapon:role==='admin'};
  }

  async function prepare(row,plan,input,role) {
    // Older clients cannot silently apply an unseen suggestion.
    if (input===undefined) return null;
    if (!input || !Array.isArray(input.operations) || input.operations.length>MAX_OPS ||
        !plan.players.length || row.recognition || Object.keys(input).some(k=>!['ticket','operations'].includes(k))) throw invalid();
    const state = await snapshot(row,row.draft_text,row.revision-1,plan,role);
    if (input.ticket!==state.ticket) throw stale();
    if (!input.operations.length) return null;
    const groups = new Map();
    for (const action of input.operations) {
      if (!action || !state.sheets.has(action.playerId)) throw invalid();
      const {playerId,...operation}=action;
      if (!groups.has(playerId)) groups.set(playerId,[]);
      groups.get(playerId).push(operation);
    }
    const now=Date.now(), changes=[];
    for (const [playerId,ops] of groups) {
      const {item,stamp}=state.sheets.get(playerId);
      const after=simulate(state,playerId,ops,role,now,row.id);
      const patch={}, remove=[];
      for (const field of fields) if (differs(item[field],after[field])) {
        if (after[field]===undefined) remove.push(field);
        else patch[field]=after[field];
      }
      if (!Object.keys(patch).length && !remove.length) continue;
      const binding=plan.participants.find(b=>b.playerId===playerId);
      changes.push({player_id:playerId,ref:binding.bindingId,stamp,patch,remove});
    }
    return changes.length ? {changes,customStamp:state.customStamp,guild:row.guild_id} : null;
  }

  return {preview,prepare};
}

module.exports={createGameReview};
