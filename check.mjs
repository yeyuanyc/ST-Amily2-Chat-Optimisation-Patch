import fs from 'node:fs';
import assert from 'node:assert/strict';
import {SourceTextModule,SyntheticModule} from 'node:vm';
import {patch} from './index.js';
const core=new URL('../ST-Amily2-Chat-Optimisation/core/',import.meta.url);
const files=['historiographer.js','historiography-ledger.js','historiography/editor-protection.js','historiography/segmented-ledger.js','historiography/segmented-runtime.js'];
const read=f=>fs.readFileSync(new URL(f,core),'utf8');
const text='中'.repeat(300000);
for (const patched of [false,true]) {
 const modules=new Map();
 for(const f of [...files,'historiography/constants.js','utils/sha256.js']){
  const js=patched && files.includes(f)?patch(f,read(f)):read(f);
  const id=new URL(f,core).href;
  const m=new SourceTextModule(js,{identifier:id});
  if(patched&&files.includes(f)) assert(!m.dependencySpecifiers.some(x=>x.startsWith('.')));
  modules.set(id,m);
 }
 // Real ledger and runtime, with in-memory storage and no network or ST UI.
 let book={entries:{}};
 const mock={
  createWorldInfoEntry:(name,draft)=>{const uid=Object.keys(draft.entries).length;return draft.entries[uid]={uid};},
  mutateBookStrict:async(name,fn)=>{const draft=structuredClone(book);const mutation=await fn(draft,book);if(mutation.changed)book=draft;return {committed:mutation.changed,mutation};},
  isScopedWorldbookTarget:()=>false,loadBookFresh:async()=>structuredClone(book),loadWorldInfo:async()=>structuredClone(book),tryCaptureRevision:()=>null,captureRevision:()=>({}),storeRevisions:()=>{},
 };
 const runtime=modules.get(new URL('historiography/segmented-runtime.js',core).href);
 await runtime.link((spec,ref)=>{
  const url=new URL(spec,ref.identifier).href;
  if(modules.has(url))return modules.get(url);
  const keys=['createWorldInfoEntry','fingerprintLegacyRecoveryBook','planLegacyHistoricalRecovery','planLegacyHistoricalRecoveryAsync','assertLegacyRecoveryScanCurrent','loadWorldInfo','mutateBookStrict','loadBookFresh','isScopedWorldbookTarget','applyRevisionRecovery','captureRevision','prepareRevisionRecovery','storeRevisions','tryCaptureRevision','validateHistoriographyVectorJob','validateHistoriographyVectorReceipt'];
  return new SyntheticModule(keys,function(){for(const key of keys)this.setExport(key,mock[key]??(()=>{throw Error('Unexpected call: '+key)}));});
 });
 await runtime.evaluate();
 const legacy=modules.get(new URL('historiography-ledger.js',core).href).namespace;
 assert.equal(legacy.appendMicroSummaryBlock('',text,1,3,5000).fits,patched);
 const ledger=modules.get(new URL('historiography/segmented-ledger.js',core).href).namespace;
 const result=ledger.estimateHistoriographyResidency({tailContent:text,maxTokens:5000});
 console.log({patched,result});
 assert.equal(ledger.normalizeHistoriographyResidentMaxTokens(5000),patched?Infinity:5000);
 for(const [maxTailTokens,maxResidentTokens] of [[5000,5000],[1000000,5000]]){
  book={entries:{}};
  const data=await runtime.namespace.appendSegmentedSummary({bookName:'test',scopeKey:'test',summary:text,startFloor:1,endFloor:3,activation:{},maxTailTokens,maxResidentTokens,assertTarget:async()=>{}});
  console.log({maxTailTokens,maxResidentTokens,committed:data.committed,reason:data.mutation?.reason});
  assert.equal(data.committed,patched);
  if(!patched)assert.equal(data.mutation.reason,maxTailTokens===5000?'tail-budget':'resident-budget');
  else assert(Object.values(book.entries).some(x=>x.content?.includes(text)));
 }
}
