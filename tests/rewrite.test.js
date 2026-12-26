import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest} from '../functions/api/rewrite.js';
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
const res=await onRequest({request:req(body),env:{GROQ_API_KEY:'test-key'}});assert.equal(res.status,200);assert.deepEqual(await res.json(),{result:'We were happy.',provider:'Groq'});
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
assert.deepEqual(await res.json(),{result:'Edited draft',provider:'Gemini'});
});
test('Groq fallback for Gemini rate limits and service failures',async(t)=>{
const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);
for(const status of [429,503,403]){
let calls=[];globalThis.fetch=async(url)=>{calls.push(url);return url.includes('googleapis')?Response.json({error:{}},{status}):Response.json({choices:[{message:{content:'Fallback result'},finish_reason:'stop'}]})};
const res=await onRequest({request:eligibleReq(body),env:dual});assert.equal(res.status,200);assert.deepEqual(await res.json(),{result:'Fallback result',provider:'Groq'});assert.equal(calls.length,2);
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
