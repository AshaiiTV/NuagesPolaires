'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.resolve(__dirname,'../assets/js/main.js'),'utf8');
const handler=source.slice(source.indexOf('async function archiveSysLog(){'),source.indexOf('function downloadArchive('));
const appendLog=source.slice(source.indexOf('var _staffLogRead='),source.indexOf('async function archiveSysLog(){'));
function appendFixture(){
  const reads=[],writes=[],errors=[];
  let log;
  const context={
    CU:{role:'mj',name:'Maître'},roleKey:account=>account.role,
    _dbSessionGeneration:1,_dbVersions:{},_LOG_KEY:'np_syslog',
    _dbCall:()=>new Promise(resolve=>reads.push(resolve)),
    _reportDbWriteError:key=>errors.push(key),getSysLog:()=>log,
    saveSysLog:entries=>{log=entries;writes.push(entries);}
  };
  context.window=context;
  vm.createContext(context);vm.runInContext(appendLog,context);
  return {context,reads,writes,errors,resolve:async value=>{
    context._dbVersions.np_syslog='rev';
    log=value;
    reads.at(-1)({status:200,value});
    await new Promise(resolve=>setImmediate(resolve));
  }};
}
test('Staff entries share the first read and keep existing history after reload',async()=>{
  const f=appendFixture();
  f.context.sysLog('event_cree');f.context.sysLog('event_notif');
  assert.equal(f.reads.length,1);assert.equal(f.writes.length,0);
  await f.resolve([{action:'history'}]);
  assert.deepEqual(Array.from(f.writes.at(-1),e=>e.action),['event_notif','event_cree','history']);
  f.context.sysLog('event_modif');
  assert.equal(f.reads.length,1);assert.equal(f.writes.at(-1).length,4);
});
test('A pending staff log read cannot write after a session change or replace malformed history',async()=>{
  const previous=appendFixture();previous.context.sysLog('event_cree');
  previous.context._dbSessionGeneration++;
  await previous.resolve([]);assert.equal(previous.writes.length,0);
  const malformed=appendFixture();malformed.context.sysLog('event_cree');
  await malformed.resolve({legacy:true});malformed.context.sysLog('event_modif');
  assert.equal(malformed.writes.length,0);assert.equal(malformed.errors.length,1);
});
function fixture(){
 const state={log:[{ts:1,detail:'Archived log'}],players:[{id:'p',name:'Player',classe:'Mizu',history:[{ts:1,text:'Archived history'}]}],archives:[],notices:[],writes:[]};
 const clone=v=>JSON.parse(JSON.stringify(v));
 const context={_LOG_KEY:'np_syslog',_dbVersions:{np_syslog:'old-log',players:'old-players'},_cloneForDb:clone,getSysLog:()=>state.log,gp:()=>state.players,getSysLogArchive:()=>state.archives,esc:s=>s,confirm:()=>true,notif:(message,type)=>state.notices.push({message,type}),renderDatabase:()=>{},saveSysLogArchive:async a=>{state.archives=clone(a);state.writes.push('archive');},saveSysLog:async a=>{state.log=clone(a);state.writes.push('log');},sp:async a=>{state.players=clone(a);state.writes.push('players');}};
 vm.createContext(context);vm.runInContext(handler,context);return {state,context};
}
test('System archive stores log and histories before clearing them',async()=>{
 const {state,context}=fixture();await context.archiveSysLog();
 assert.deepEqual(state.writes,['archive','log','players']);assert.equal(state.archives[0].entries.length,2);assert.equal(state.players[0].history.length,0);assert.ok(state.notices.some(n=>n.type==='ok'));
});
test('A log arriving during archive save is kept in the active log',async()=>{
 const {state,context}=fixture();const save=context.saveSysLogArchive;context.saveSysLogArchive=async a=>{await save(a);state.log.unshift({ts:2,detail:'New log'});context._dbVersions.np_syslog='new-log';};
 await context.archiveSysLog();assert.deepEqual(state.writes,['archive']);assert.equal(state.log[0].detail,'New log');assert.equal(state.players[0].history.length,1);assert.ok(!state.notices.some(n=>n.type==='ok'));
});
test('A history arriving after archive save is not cleared unarchived',async()=>{
 const {state,context}=fixture();const save=context.saveSysLog;context.saveSysLog=async a=>{await save(a);state.players[0].history.unshift({ts:2,text:'New history'});context._dbVersions.players='new-players';};
 await context.archiveSysLog();assert.deepEqual(state.writes,['archive','log']);assert.equal(state.players[0].history[0].text,'New history');assert.ok(!state.notices.some(n=>n.type==='ok'));
});
