import {readFileSync as read, writeFileSync as write, mkdirSync, mkdtempSync,readdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync,spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import assert from 'node:assert/strict';
const tmp=mkdtempSync(join(tmpdir(),'midnight-'));
const file=n=>join(tmp,n);
const save=(p,v)=>write(p,JSON.stringify(v,null,2)+'\n');
const bin=(pkg,name)=>resolve('node_modules/@knolo',pkg,'bin',name+'.mjs');
const box=bin('box','knolo-box'),cli=bin('cli','knolo'),mcp=bin('mcp','knolo-mcp');
const run=(entry,...args)=>execFileSync(process.execPath,[entry,...args],{encoding:'utf8',windowsHide:true,env:{...process.env,HOME:tmp,USERPROFILE:tmp,GROK_HOME:file('isolated')}});
const cases=[
 ['fold','Repeated hour', '2026-11-01T01:30:00-04:00','2026-11-01T01:30:00-05:00',60,
 'A pager opens and clears at 01:30. Did it close immediately?',
 'Keep both messages. Dropping the offsets makes the two wall readings identical. An export with no offsets cannot settle the question. Ask for original instants.'],
 ['gap','Skipped hour','2026-03-08T01:55:00-05:00','2026-03-08T03:05:00-04:00',10,
 'The courier drove from 01:55 to 03:05. Did the delivery miss a 15 minute promise?',
 'Only ten minutes passed. Labels spanning an offset change exaggerate the duration here. Check the service limit against elapsed time.'],
 ['fraction','Half hour rollback','2026-04-05T01:55:00+11:00','2026-04-05T01:35:00+10:30',10,
 'A response appears twenty minutes before the ticket. Is the row corrupt?',
 'Sort on the instants. The offset fell by thirty minutes. Adding a hardcoded sixty minutes to a negative difference would give forty, also wrong.'],
 ['dateline','Calendar reversal','2026-06-02T00:15:00+14:00','2026-06-01T00:45:00-10:00',30,
 'Two offices log a handoff on different dates. Which date belongs in the daily count?',
 'The recipient logs the earlier calendar date but the later instant. Choose a reporting zone before grouping. Elapsed time cannot choose that policy for you.'],
 ['quarter','Quarter hour offset','2026-07-08T23:55:00+05:45','2026-07-08T18:25:00Z',15,
 'The status page shows a UTC recovery and the first alert has a local timestamp. How long was the incident?',
 'The first alert is at 18:10 UTC. Preserve the 45 minute component. Rounding the offset to six hours doubles the measured duration.'],
 ['leap','Leap day boundary','2024-02-28T23:50:00Z','2024-03-01T00:10:00Z',1460,
 'The overnight batch started in February and finished in March. Was it just twenty minutes?',
 'The missing date is February 29. Keep dates in the calculation. Using just clock labels hides a full day.']
];
mkdirSync(file('cards'));
for(const [slug,title,a,b,minutes,question,lesson] of cases){
 const utc=x=>new Date(x).toISOString();
 assert.equal((Date.parse(b)-Date.parse(a))/60000,minutes,slug);
 const card=['# '+title,question,'Start: '+a+' = '+utc(a),'End: '+b+' = '+utc(b),'Elapsed: '+minutes+' minutes.',lesson].join('\n\n')+'\n';
 write(file('cards/'+slug+'.md'),card);
}
save(file('box.json'),{output:file('out'),grokHome:file('isolated'),agentId:'demo',agents:['demo'],scopes:{skills:{roots:[]},memory:{roots:[]},transcripts:{roots:[]},files:{roots:[file('cards')]}}});
run(box,'build','--config',file('box.json'));

const config=file('out/knolo-mcp.json'),pack=file('out/files.v5');
const child=spawn(process.execPath,[mcp,'--config',config],{stdio:['pipe','pipe','inherit'],windowsHide:true});
const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
let seq=0;
async function rpc(method,params,notify=false){
 const id=notify?undefined:++seq;
 child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
 if(notify)return;
 for(;;){
  const {done,value}=await lines.next();
  assert(!done,'MCP closed');
  const msg=JSON.parse(value);
  if(msg.id!==id)continue;
  if(msg.error)throw Error(JSON.stringify(msg.error));
  return msg.result;
 }
}
const timer=setTimeout(()=>child.kill(),15000);
try{
 await rpc('initialize',{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'midnight',version:'1.0.0'}});
 await rpc('notifications/initialized',{},true);
 const list=await rpc('tools/list',{});

 assert(list.tools.some(v=>v.name==='knolo_search'));
 const pins=JSON.parse(read(file('out/pins.json'))).scopes;
 assert.deepEqual(Object.keys(pins),['files']);
 const {sha256,stateRoot}=pins.files;
 const output=process.argv[2]||file('evidence');
 if(!process.argv[2]){
  const ref=JSON.parse(read('evidence/pin.json'));
  assert.equal(stateRoot,ref.stateRoot);
  assert.equal(sha256,ref.sha256);
 }
 mkdirSync(output);
 write(join(output,'shift.v5'),read(pack));
 save(join(output,'pin.json'),{sha256,stateRoot});
 for(const [slug,title,a,b,minutes] of cases){
  const before=new Set(readdirSync(file('out/audit')));
  const z=await rpc('tools/call',{name:'knolo_search',arguments:{imageIds:['files'],query:'"'+title.toLowerCase()+'"'}});
  const {hits}=JSON.parse(z.content[0].text);
  assert.equal(hits.length,1,title);
  assert(hits[0].excerpt.includes('cards/'+slug+'.md'));
  assert(hits[0].excerpt.includes('Elapsed: '+minutes+' minutes.'));
  assert.equal(hits[0].stateRoot,stateRoot);
  const fresh=readdirSync(file('out/audit')).filter(f=>!before.has(f)&&f.endsWith('.json'));
  assert.equal(fresh.length,1);
  const bundle=join(output,slug+'.json');
  run(cli,'receipt','export',fresh[0].slice(0,-5),'--config',config,'--out',bundle,'--redact');
  const verified=run(cli,'receipt','verify',bundle,'--pack',pack);
  const citation=run(cli,'receipt','cite',bundle,'--pack',pack);
  const result=JSON.parse(verified);
  assert.equal(result.ok,true);
  assert.equal(result.decision,'allow');
  assert.equal(result.integrity,'record-and-replay');
  assert.equal(JSON.parse(citation).pack.stateRoot,stateRoot);
  if(!process.argv[2]){
   const original=JSON.parse(run(cli,'receipt','verify','evidence/'+slug+'.json','--pack','evidence/shift.v5'));
   assert.equal(original.ok,true);
   assert.equal(original.byteSha256,sha256);
  }
  write(join(output,slug+'.txt'),verified+'\n'+citation);
  console.log(slug,minutes,'min',result.integrity);
 }
 console.log(sha256,stateRoot);
}finally{child.stdin.end();child.kill();clearTimeout(timer)}
