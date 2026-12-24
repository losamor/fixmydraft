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
const res=await onRequest({request:req(body),env:{GROQ_API_KEY:'test-key'}});assert.equal(res.status,200);assert.deepEqual(await res.json(),{result:'We were happy.'});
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
