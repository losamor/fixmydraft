import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest,parseEdit} from '../functions/api/rewrite.js';
function req(body,opts={}) {return new Request('https://light-ai.example/api/rewrite',{method:'POST',headers:{'Content-Type':'application/json',...opts.headers},body:JSON.stringify(body)})}
const body={text:'We was happy to see everyone at the meeting yesterday because the team have worked very hard on the new project.',mode:'correct',tone:'Natural'};
test('rejects missing key, invalid input and cross-origin requests',async()=>{
assert.equal((await onRequest({request:req(body),env:{}})).status,503);
assert.equal((await onRequest({request:req({...body,text:''}),env:{}})).status,400);
assert.equal((await onRequest({request:req({...body,mode:'rewrite',tone:'__proto__'}),env:{}})).status,400);
assert.equal((await onRequest({request:req(body,{headers:{Origin:'https://evil.example'}}),env:{}})).status,403);
assert.equal((await onRequest({request:new Request('https://light-ai.example/api/rewrite'),env:{}})).status,405)
});
test('server sends key only to Groq and returns edited text',async(t)=>{
const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);
globalThis.fetch=async(url,options)=>{assert.equal(url,'https://api.groq.com/openai/v1/chat/completions');assert.equal(options.headers.Authorization,'Bearer test-key');const parsed=JSON.parse(options.body);assert.equal(parsed.model,'openai/gpt-oss-20b');assert.equal(parsed.messages[1].content,body.text);assert.match(parsed.messages[0].content,/delve/);return Response.json({choices:[{message:{content:'We were happy.'},finish_reason:'stop'}]})};
const res=await onRequest({request:req(body),env:{GROQ_API_KEY:'test-key'}});assert.equal(res.status,200);assert.deepEqual(await res.json(),{result:'We were happy.',tip:null,provider:'Groq'});
});
test('handles rate limits and truncation',async(t)=>{
const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);
globalThis.fetch=async()=>Response.json({}, {status:429});assert.equal((await onRequest({request:req(body),env:{GROQ_API_KEY:'key'}})).status,429);
globalThis.fetch=async()=>Response.json({choices:[{message:{content:'partial'},finish_reason:'length'}]});assert.equal((await onRequest({request:req(body),env:{GROQ_API_KEY:'key'}})).status,502);
});
test('enforces 20–1000 words and accepts the exact boundaries',async(t)=>{
const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);
let calls=0;globalThis.fetch=async()=>{calls++;return Response.json({choices:[{message:{content:'Edited draft'},finish_reason:'stop'}]})};
const env={GROQ_API_KEY:'test',GROQ_AVOID_PHRASES:'synergy'};
for(const n of [1,19,1001]){const res=await onRequest({request:req({...body,text:Array(n).fill('word').join(' ')}),env});assert.equal(res.status,400)}
for(const n of [20,1000]){const res=await onRequest({request:req({...body,text:Array(n).fill('word').join(' ')}),env});assert.equal(res.status,200)}
assert.equal(calls,2)
});
function eligibleReq(body,country='NG'){const r=req({...body,geminiProfessional:true});Object.defineProperty(r,'cf',{value:{country}});return r}
const dual={GROQ_API_KEY:'groq-key',GEMINI_API_KEY:'gemini-key'};
test('Gemini handles eligible professional edits, keeps keys server side',async(t)=>{
const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);
globalThis.fetch=async(url,options)=>{
assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');assert.equal(options.headers['x-goog-api-key'],'gemini-key');
const data=JSON.parse(options.body);assert.equal(data.contents[0].parts[0].text,body.text);assert.match(data.systemInstruction.parts[0].text,/delve/);
return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:'hidden thought',thought:true},{text:'Edited draft'}]}}]});
};
const res=await onRequest({request:eligibleReq(body),env:dual});
assert.deepEqual(await res.json(),{result:'Edited draft',tip:null,provider:'Gemini'});
});
test('Groq fallback for Gemini rate limits and service failures',async(t)=>{
const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);
for(const status of [429,503,403]){
let calls=[];globalThis.fetch=async(url)=>{calls.push(url);return url.includes('googleapis')?Response.json({error:{}},{status}):Response.json({choices:[{message:{content:'Fallback result'},finish_reason:'stop'}]})};
const res=await onRequest({request:eligibleReq(body),env:dual});assert.equal(res.status,200);assert.deepEqual(await res.json(),{result:'Fallback result',tip:null,provider:'Groq'});assert.equal(calls.length,2);
}
});
test('No Gemini without adult professional opt-in and eligible region',async(t)=>{
const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);
globalThis.fetch=async(url)=>{assert.match(url,/api\.groq\.com/);return Response.json({choices:[{message:{content:'Groq edit'},finish_reason:'stop'}]})};
for(const request of [req(body),eligibleReq(body,'GB'),eligibleReq(body,'DE'),eligibleReq(body,'XX')]){assert.equal((await onRequest({request,env:dual})).status,200)}
});
test('Does not bypass Gemini safety blocks or truncation',async(t)=>{
const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);
for(const [payload,expected] of [[{promptFeedback:{blockReason:'SAFETY'}},422],[{candidates:[{finishReason:'MAX_TOKENS'}]},502]]){
let calls=0;globalThis.fetch=async()=>{calls++;return Response.json(payload)};
assert.equal((await onRequest({request:eligibleReq(body),env:dual})).status,expected);assert.equal(calls,1);
}
});
test('accepts both new tones and includes their distinct instructions',async(t)=>{
const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);
for(const [tone,expected] of [['Olde English',/Shakespeare-inspired/],['Office Groupchat',/Slack, Teams or WhatsApp/]]){
globalThis.fetch=async(url,options)=>{const parsed=JSON.parse(options.body);assert.match(parsed.messages[0].content,expected);return Response.json({choices:[{message:{content:'Edited draft'},finish_reason:'stop'}]})};
const res=await onRequest({request:req({...body,mode:'rewrite',tone}),env:{GROQ_API_KEY:'test'}});assert.equal(res.status,200);
}
});
test('all seven languages are validated and passed to the selected provider',async(t)=>{
const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);
const languages={en:'English',es:'Spanish',fr:'French',it:'Italian',de:'German',pt:'Portuguese',ru:'Russian'};
let expected='English';
globalThis.fetch=async(url,opts)=>{
const body=JSON.parse(opts.body);
const sys=url.includes('googleapis')?body.systemInstruction.parts[0].text:body.messages[0].content;
assert.ok(sys.includes('Write the entire edited result in '+expected+'.'),sys);
return url.includes('googleapis')?Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:'Edited draft'}]}}]}):Response.json({choices:[{message:{content:'Edited draft'},finish_reason:'stop'}]});
};
for(const [language,name] of Object.entries(languages)){
expected=name;
assert.equal((await onRequest({request:req({...body,language}),env:dual})).status,200);
assert.equal((await onRequest({request:eligibleReq({...body,language}),env:dual})).status,200);
}
});
test('rejects unsupported languages and Olde English with non-English output',async(t)=>{
const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);
let calls=0;globalThis.fetch=async()=>{calls++;throw Error('Unexpected request')};
for(const data of [{...body,language:'xx'},{...body,language:'__proto__'},{...body,language:'es',mode:'rewrite',tone:'Olde English'}]){
assert.equal((await onRequest({request:req(data),env:dual})).status,400);
}
assert.equal(calls,0);
});
test('tips are grounded in changed source and result excerpts and use one request',async(t)=>{
const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);
const text='The documents was ready yesterday and the team have confirmed that the remaining project details are accurate and ready to share.';
const edited=text.replace('documents was','documents were');
const tip={category:'subject–verb agreement',before:'The documents was ready',after:'The documents were ready',explanation:'Use “were” with the plural subject “documents”.'};
let calls=0;
globalThis.fetch=async(url,opts)=>{calls++;const p=JSON.parse(opts.body);assert.equal(p.response_format.type,'json_object');assert.match(p.messages[0].content,/objectively incorrect/);assert.match(p.messages[0].content,/return a single JSON object/i);assert.match(p.messages[0].content,/British English/);assert.match(p.messages[0].content,/Writing context: Email/);assert.match(p.messages[0].content,/do not replace correct wording/i);return Response.json({choices:[{message:{content:JSON.stringify({result:edited,tip})},finish_reason:'stop'}]})};
const res=await onRequest({request:req({...body,text,context:'email',variant:'uk',avoid:'synergy'}),env:dual});
assert.deepEqual(await res.json(),{result:edited,tip,provider:'Groq'});assert.equal(calls,1);
assert.equal(parseEdit(JSON.stringify({result:text,tip}),text).tip,null);
assert.equal(parseEdit(JSON.stringify({result:edited,tip:{...tip,before:'not present'}}),text).tip,null);
assert.equal(parseEdit(JSON.stringify({result:edited,tip:{...tip,category:'style'}}),text).tip,null);
assert.equal(parseEdit('{"result":',text),null);
});
test('every rewrite style accepts every compatible output language; precisely distinguishes rewriting from grammar',async(t)=>{
const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);
const tones=['Natural','Formal','Friendly','Academic','Professional','Persuasive','Conversational','Concise','Creative','Sales-focused','Olde English','Office Groupchat',"Work email","Group chat","Social post","Article","Customer reply","Sales copy"];
let calls=0;
globalThis.fetch=async(url,opts)=>{calls++;const p=JSON.parse(opts.body);const system=url.includes('googleapis')?p.systemInstruction.parts[0].text:p.messages[0].content;assert.match(system,/Rewrite for improved clarity, flow/);assert.match(system,/Writing context: Work message/);assert.match(system,/avoid introducing or replace these phrases/);return url.includes('googleapis')?Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:'{"result":"edited","tip":null}'}]}}]}):Response.json({choices:[{message:{content:'{"result":"edited","tip":null}'},finish_reason:'stop'}]})};
for(const tone of tones)for(const language of ['en','es','fr','it','de','pt','ru']){
if(tone==='Olde English'&&language!=='en')continue;
const params={...body,mode:'rewrite',tone,language,context:'work',variant:'us',avoid:'synergy'};
for(const request of [req(params),eligibleReq(params)])assert.equal((await onRequest({request,env:dual})).status,200);
}
assert.equal(calls,240);
});
test('rejects invalid preferences before contacting APIs',async()=>{
for(const params of [{context:'invalid'},{variant:'whatever'},{avoid:'x'.repeat(501)},{avoid:['bad']}])assert.equal((await onRequest({request:req({...body,...params}),env:dual})).status,400)
});
test('notes returned only when anchored to actual source and output',()=>{
const original='The documents was ready. I didnt send the message.';
const result='The documents were ready. I didn’t send the message.';
const valid={category:'punctuation',before:'I didnt send',after:'I didn’t send',explanation:'Use an apostrophe to mark the missing letters in a contraction.'};
const fake={...valid,before:'Never happened'};
const parsed=parseEdit(JSON.stringify({result,tip:null,notes:[valid,fake]}),original);
assert.deepEqual(parsed.notes,[valid]);assert.equal(parsed.tip,null);
});
test('both providers receive proofreading-specific instructions and preserve source language; proofread accepts additional notes in same call',async(t)=>{
 const originalFetch=globalThis.fetch;t.after(()=>globalThis.fetch=originalFetch);
 const pairs=[['We was here','We were here'],['They was there','They were there'],['The team have finished','The team has finished'],['The documents was ready','The documents were ready'],['The plan are clear','The plan is clear'],['We has a plan','We have a plan'],['It is is done','It is done']];
 const original=pairs.map(p=>p[0]).join('. ')+'.';const result=pairs.map(p=>p[1]).join('. ')+'.';
 const notes=pairs.map(([before,after])=>({before,after,category:'grammar',explanation:'Correct the grammatical error in this phrase.'}));let calls=0;
 globalThis.fetch=async(url,opts)=>{calls++;const p=JSON.parse(opts.body),system=url.includes('googleapis')?p.systemInstruction.parts[0].text:p.messages[0].content;assert.match(system,/careful final proofread, not a rewrite/);assert.match(system,/Keep the original language/);assert.match(system,/British English/);assert.match(system,/up to 30 other/);assert.doesNotMatch(system,/Write the entire edited result in French/);const content=JSON.stringify({result,tip:null,notes});return url.includes('googleapis')?Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:content}]}}]}):Response.json({choices:[{message:{content},finish_reason:'stop'}]})};
 const params={...body,text:original,mode:'proofread',language:'fr',variant:'uk'};for(const request of [req(params),eligibleReq(params)]){const r=await onRequest({request,env:dual});assert.equal(r.status,200);assert.equal((await r.json()).notes.length,7)}assert.equal(calls,2);
 assert.equal(parseEdit(JSON.stringify({result,tip:null,notes}),original).notes.length,4)
});
