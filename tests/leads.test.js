import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest} from '../functions/api/leads.js';
function req(body,headers={}){return new Request('https://fixmydraft.pages.dev/api/leads',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)})}
test('saves only normalized email and explicit consent',async()=>{
 let vals,stmt;
 const DB={prepare(sql){stmt=sql;return{bind(...v){vals=v;return{run:async()=>({success:true})}}}}};
 const res=await onRequest({request:req({email:' Person@Example.com ',marketing:false,original:'private draft'}),env:{LEADS_DB:DB}});
 assert.equal(res.status,200);assert.deepEqual(vals,['person@example.com',0]);assert.match(stmt,/draft_pack_leads/);assert.deepEqual(await res.json(),{ok:true});
});
test('rejects invalid requests and missing database',async()=>{
 assert.equal((await onRequest({request:req({email:'invalid',marketing:true}),env:{}})).status,400);
 assert.equal((await onRequest({request:req({email:'a@b.co',marketing:1}),env:{}})).status,400);
 assert.equal((await onRequest({request:req({email:'a@b.co',marketing:false}),env:{}})).status,503);
 assert.equal((await onRequest({request:req({email:'a@b.co',marketing:false},{Origin:'https://evil.example'}),env:{}})).status,403);
});
