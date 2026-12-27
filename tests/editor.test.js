import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const review=fs.readFileSync(new URL('../public/review.js',import.meta.url),'utf8');
const docx=fs.readFileSync(new URL('../public/docx.js',import.meta.url),'utf8');
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
class Element{
  constructor(tag='div'){this.tagName=tag;this.value='';this.textContent='';this.className='';this.children=[];this.events={};this.dataset={};this.attributes={};this.hidden=false;this.disabled=false;this.checked=false;this.classList={toggle:(c,on)=>{const cls=new Set(this.className.split(/\s+/).filter(Boolean));if(on)cls.add(c);else cls.delete(c);this.className=[...cls].join(' ')}}}
  append(...children){this.children.push(...children)}
  replaceChildren(...children){this.children=children}
  addEventListener(n,fn){this.events[n]=fn}
  dispatch(n,args={}){return this.events[n]?.({preventDefault(){},...args})}
  setAttribute(k,v){this.attributes[k]=v}
  click(){if(!this.disabled)return this.onclick?.()}
  focus(){} select(){} remove(){}
  showModal(){this.open=true} close(){this.open=false}
  get options(){return this.children}
  get selectedOptions(){return this.children.filter(c=>c.value===this.value)}
}
function harness(store=new Map([['fix-my-draft-terms-v1','standard']])){
 const els={};for(const match of html.matchAll(/<([\w-]+)[^>]*\bid="([^"]+)"[^>]*>/g)){els[match[2]]=new Element(match[1])}
 for(const id of ['language','context','variant']){const select=html.match(new RegExp('<select id="'+id+'"[^>]*>([\\s\\S]*?)</select>'))[1];for(const m of select.matchAll(/<option value="([^"]+)">([^<]+)<\/option>/g)){const o=new Element('option');o.value=m[1];o.textContent=m[2];els[id].append(o)}}
 const localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
 let copied='',downloads=[],requests=[],responseHandler;
 const document={getElementById:id=>els[id],createElement:tag=>new Element(tag),createTextNode:text=>({tagName:'#text',textContent:text}),querySelectorAll:sel=>sel==='.tone'?els.tones.children:[],addEventListener(){},body:new Element('body')};
 const sandbox={document,window:{localStorage},location:{search:''},URLSearchParams,AbortController,TextEncoder,Blob,Uint8Array,URL:{createObjectURL(blob){downloads.push(blob);return 'blob:mock'},revokeObjectURL(){}},setTimeout:(fn,ms)=>({fn,ms}),clearTimeout(){},navigator:{clipboard:{async writeText(s){copied=s},async readText(){return 'Clipboard draft'}}},fetch:async(url,options)=>{requests.push({url,body:JSON.parse(options.body)});return responseHandler(url,options)}};
 vm.createContext(sandbox);vm.runInContext(review,sandbox);vm.runInContext(docx,sandbox);vm.runInContext(script,sandbox);
 return {els,store,requests,downloads,get copied(){return copied},respond(fn){responseHandler=fn}};
}
const draft='The documents was ready yesterday and the team have confirmed that the remaining project details are accurate and ready to share.';
const fixed=draft.replace('documents was','documents were');
const tip={category:'subject–verb agreement',before:'The documents was ready',after:'The documents were ready',explanation:'Use “were” with a plural subject.'};
const success=(result=fixed,nextTip=tip)=>Response.json({result,tip:nextTip,provider:'Groq'});
test('editor remembers preferences, not draft; sends context, regional spelling and tone',async()=>{
 const h=harness();const e=h.els;
 e.context.value='email';e.context.dispatch('change');e.variant.value='uk';e.variant.dispatch('change');e.avoid.value='delve';e.avoid.dispatch('input');e.preferredTone.value='Professional';e.preferredTone.dispatch('change');e.language.value='fr';e.language.dispatch('change');
 e.input.value=draft;e.input.dispatch('input');e.rewrite.click();h.respond(()=>success(fixed,null));await e.run.click();
 assert.equal(h.requests[0].body.context,'email');assert.equal(h.requests[0].body.variant,'uk');assert.equal(h.requests[0].body.tone,'Professional');assert.equal(h.requests[0].body.avoid,'delve');assert.equal(h.requests[0].body.language,'fr');assert.equal(h.requests[0].body.mode,'rewrite');
 assert.equal(e.resultTitle.textContent,'Rewritten text');
 const reloaded=harness(h.store);assert.equal(reloaded.els.input.value,'');assert.equal(reloaded.els.output.value,'');assert.equal(reloaded.els.context.value,'email');assert.equal(reloaded.els.preferredTone.value,'Professional');assert.equal(reloaded.els.language.value,'fr');
 assert.ok(![...h.store.values()].join('').includes(draft));
});
test('changes, clean copy, real tip, failed edit recovery, undo and input invalidation',async()=>{
 const h=harness();const e=h.els;e.input.value=draft;e.input.dispatch('input');h.respond(()=>success());await e.run.click();
 assert.equal(e.output.value,fixed);assert.equal(e.tip.hidden,false);assert.equal(e.resultTitle.textContent,'Grammar edit');
 e.viewChanges.click();assert.equal(e.changeView.hidden,false);assert.equal(e.output.hidden,true);assert.ok(e.changeText.children.some(n=>n.tagName==='del'&&n.textContent==='was'));assert.ok(e.changeText.children.some(n=>n.tagName==='ins'&&n.textContent==='were'));
 await e.copy.click();assert.equal(h.copied,fixed);e.viewChanges.click();assert.equal(e.changeView.hidden,true);
 h.respond(()=>Response.json({error:'Rate limited'},{status:429}));await e.regenerate.click();assert.equal(e.output.value,'');assert.equal(e.tip.hidden,true);assert.equal(e.copy.disabled,true);assert.equal(e.undo.disabled,false);
 e.undo.click();assert.equal(e.output.value,fixed);assert.equal(e.tip.hidden,false);e.undo.click();assert.equal(e.input.value,draft);assert.equal(e.output.value,'');
 h.respond(()=>success());await e.run.click();e.input.value=draft+' More text.';e.input.dispatch('input');assert.equal(e.output.value,'');assert.equal(e.tip.hidden,true);assert.equal(e.packButton.disabled,true);assert.equal(e.undo.disabled,true);
});
test('late response cannot resurrect a previous draft; no tip invented for unchanged result',async()=>{
 const h=harness();const e=h.els;e.input.value=draft;e.input.dispatch('input');let resolve;h.respond(()=>new Promise(r=>{resolve=r}));const pending=e.run.click();e.input.value=draft+' Additional text.';e.input.dispatch('input');resolve(success());await pending;assert.equal(e.output.value,'');assert.equal(e.tip.hidden,true);
 h.respond(()=>success(e.input.value,null));await e.run.click();assert.equal(e.output.value,e.input.value);assert.equal(e.tip.hidden,true);
});
test('Draft Pack saves lead separately and exports the current clean result as DOCX; plain text is clean',async()=>{
 const h=harness();const e=h.els;e.input.value=draft;e.input.dispatch('input');h.respond(url=>url==='/api/leads'?Response.json({ok:true}):success());await e.run.click();
 e.viewChanges.click();e.packButton.click();e.email.value='test@example.com';await e.packForm.dispatch('submit');assert.equal(h.downloads.length,1);const zip=Buffer.from(await h.downloads[0].arrayBuffer());assert.equal(zip.subarray(0,2).toString(),'PK');assert.ok(zip.includes(Buffer.from(fixed)));assert.ok(zip.includes(Buffer.from(draft)));assert.deepEqual(h.requests.at(-1).body,{email:'test@example.com',marketing:false});
 e.packButton.click();e.downloadText.click();assert.equal(await h.downloads[1].text(),fixed);
});
test('review visible by default and teaches actual correction even if provider omits tip',async()=>{
 const h=harness(),e=h.els;e.input.value=draft;e.input.dispatch('input');
 h.respond(()=>success(fixed,null));await e.run.click();
 assert.equal(e.improvementReview.hidden,false);assert.equal(e.improvementTitle.textContent,'What was corrected');assert.equal(e.changeView.hidden,true);
 assert.equal(e.tip.hidden,false);assert.match(e.tipText.textContent,/plural subjects/);
 const row=e.correctionList.children[0];const pair=row.children[0];assert.equal(pair.children[0].textContent,'was');assert.equal(pair.children[2].textContent,'were');assert.match(row.children[1].textContent,/Subject–verb agreement/);
 e.input.value=draft+' More text.';e.input.dispatch('input');assert.equal(e.improvementReview.hidden,true);assert.equal(e.tip.hidden,true);
});
test('unchanged result has no fabricated teaching tip and rewrite labels changes honestly',async()=>{
 const h=harness(),e=h.els;e.input.value=draft;e.input.dispatch('input');h.respond(()=>success(draft,null));await e.run.click();assert.equal(e.improvementReview.hidden,false);assert.equal(e.improvementTitle.textContent,'Your draft looks good');assert.equal(e.tip.hidden,true);assert.equal(e.correctionList.children.length,0);
 e.rewrite.click();h.respond(()=>success(fixed,null));await e.run.click();assert.equal(e.improvementTitle.textContent,'What changed');assert.match(e.improvementSummary.textContent,/not necessarily grammar errors/);
});

test('first visit requires terms; standard and optional professional mode are saved and reversible',async()=>{
 const h=harness(new Map()),e=h.els;assert.equal(e.privacyDialog.open,true);assert.equal(e.closePrivacy.hidden,true);
 e.input.value=draft;e.input.dispatch('input');await e.run.click();assert.equal(h.requests.length,0);
 e.acceptTerms.click();assert.equal(e.privacyDialog.open,false);assert.equal(h.store.get('fix-my-draft-terms-v1'),'standard');
 h.respond(()=>success());await e.run.click();assert.equal(h.requests[0].body.geminiProfessional,false);
 e.privacyButton.click();assert.equal(e.privacyDialog.open,true);e.acceptWork.click();await e.run.click();assert.equal(h.requests.at(-1).body.geminiProfessional,true);
 const again=harness(h.store);assert.equal(again.els.privacyDialog.open,undefined);again.els.privacyButton.click();again.els.acceptTerms.click();assert.equal(h.store.get('fix-my-draft-terms-v1'),'standard');
});
test('all eight examples are selectable and load distinct full-length drafts with matching mode and tone',async()=>{
 const h=harness(),e=h.els;assert.equal(e.exampleTabs.children.length,8);const seen=new Set();
 for(const button of e.exampleTabs.children){button.click();e.example.click();assert.ok(e.input.value.trim().split(/\s+/).length>=20);seen.add(e.input.value);assert.ok(e.sampleBefore.children.length);assert.ok(e.sampleAfter.children.length)}
 assert.equal(seen.size,8);assert.equal(h.requests.length,0);assert.equal(e.preferredTone.value,'Sales copy');
});

test('every example has a matching editor option that sends the correct style to the backend', async()=>{
 const h=harness(),e=h.els;h.respond(()=>success(fixed,null));
 const filters=e.preferredTone.options.map(o=>o.value);
 for(const [i,style] of ['Grammar','Work email','Group chat','Social post','Article','Academic','Customer reply','Sales copy'].entries()){
   e.exampleTabs.children[i].click();e.example.click();
   if(i===0){assert.equal(e.tones.hidden,true)}else{assert.ok(filters.includes(style));assert.equal(e.tones.hidden,false);assert.equal(e.preferredTone.value,style)}
   await e.run.click();assert.equal(h.requests.at(-1).body.mode,i===0?'correct':'rewrite');if(i>0)assert.equal(h.requests.at(-1).body.tone,style);
 }
});
test('proofread opens marked text, preserves language choice and outer whitespace, shows every correction and copies clean result',async()=>{
 const h=harness(),e=h.els;const before='We was here. They was there. The team have finished. The documents was ready. The plan are clear. We has a plan. It is is done.';
 const after='We were here. They were there. The team has finished. The documents were ready. The plan is clear. We have a plan. It is done.';
 e.language.value='fr';e.language.dispatch('change');e.input.value='  '+before+'\n';e.input.dispatch('input');e.proofread.click();
 assert.equal(e.language.disabled,true);assert.equal(e.tones.hidden,true);assert.equal(e.runLabel.textContent,'Proofread draft');
 h.respond(()=>success(after,null));await e.run.click();assert.equal(h.requests[0].body.mode,'proofread');
 assert.equal(e.changeView.hidden,false);assert.equal(e.output.hidden,true);assert.equal(e.improvementTitle.textContent,'Review suggested corrections');assert.ok(e.correctionList.children.length>6);assert.equal(e.moreCorrections.hidden,true);
 assert.equal(e.output.value,'  '+before+'\n');assert.equal(e.copy.disabled,true);assert.equal(e.packButton.disabled,true);assert.equal(e.applyProof.disabled,true);await e.copy.click();assert.equal(h.copied,'');e.acceptRemaining.click();assert.equal(e.applyProof.disabled,false);assert.equal(e.output.value,'  '+before+'\n');e.applyProof.click();assert.equal(e.output.value,'  '+after+'\n');await e.copy.click();assert.equal(h.copied,'  '+after+'\n');assert.equal(e.output.hidden,false);
 e.rewrite.click();assert.equal(e.language.disabled,false);assert.equal(e.language.value,'fr');e.input.value=before+' New words.';e.input.dispatch('input');assert.equal(e.improvementReview.hidden,true)
});
test('proofread with no changes shows an honest result and no invented tip',async()=>{
 const h=harness(),e=h.els;e.input.value=draft;e.input.dispatch('input');e.proofread.click();h.respond(()=>success(draft,null));await e.run.click();assert.equal(e.improvementTitle.textContent,'No corrections found');assert.equal(e.changeView.hidden,true);assert.equal(e.tip.hidden,true)
});
test('editor and guide share identical frame CSS',()=>{
 const guide=fs.readFileSync(new URL('../public/how-to-use/index.html',import.meta.url),'utf8');
 const frame=s=>s.match(/\/\* Shared page frame[^]*?<\/style>/)[0];assert.equal(frame(html),frame(guide))
});

test('proofreading applies only accepted suggestions and keeps rejected text; decisions can be reversed before applying',async()=>{
 const h=harness(),e=h.els;
 const source='We was ready to leave the office early yesterday, but we didnt know whether the documents was ready to share with the team.';
 const proposed='We were ready to leave the office early yesterday, but we didn’t know whether the documents were ready to share with the team.';
 e.input.value=source;e.input.dispatch('input');e.proofread.click();h.respond(()=>success(proposed,null));await e.run.click();
 assert.equal(e.correctionList.children.length,3);assert.equal(e.applyProof.disabled,true);assert.equal(e.useResult.disabled,true);assert.equal(e.output.value,source);
 const actions=e.correctionList.children.map(row=>row.children.at(-1).children);
 actions[0][0].click();actions[1][0].click();actions[1][1].click();assert.match(e.proofProgress.textContent,/1 accepted · 1 rejected · 1 to review/);
 assert.equal(e.applyProof.disabled,true);e.rejectRemaining.click();assert.equal(e.applyProof.disabled,false);assert.equal(e.input.value,source);assert.equal(e.output.value,source);e.applyProof.click();
 const expected=source.replace('We was','We were');assert.equal(e.output.value,expected);assert.equal(e.input.value,source);assert.equal(e.copy.disabled,false);assert.equal(e.improvementTitle.textContent,'Proofreading complete');
 await e.copy.click();assert.equal(h.copied,expected);e.packButton.click();e.downloadText.click();assert.equal(await h.downloads.at(-1).text(),expected);assert.equal(h.requests.length,1);
 e.undo.click();assert.equal(e.output.value,source);assert.equal(e.copy.disabled,true);assert.equal(e.applyProof.disabled,false);
 e.correctionList.children[0].children.at(-1).children[1].click();e.applyProof.click();assert.equal(e.output.value,source);assert.equal(e.copy.disabled,false)
});
