import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/review.js';
const {diff,loadPreferences,savePreferences,key}=globalThis.FMDReview;
function reconstruct(ops){return [ops.filter(o=>o.type!=='added').map(o=>o.text).join(''),ops.filter(o=>o.type!=='removed').map(o=>o.text).join('')]}
test('diff preserves exact text, markup, punctuation, whitespace and Unicode',()=>{
for(const [a,b] of [['The documents was ready.','The documents were ready.'],['Hello, world!','Hello world.'],['  extra\n space','extra space'],['Bonjour, je suis là.','Bonjour, nous sommes là.'],['Вот мой текст.','Вот наш текст.'],['<script>hi</script>','<script>bye</script>'],['same','same'],['','new'],['removed','']])assert.deepEqual(reconstruct(diff(a,b)),[a,b]);
const changes=diff('The documents was ready.','The documents were ready.');assert.ok(changes.some(o=>o.type==='removed'&&o.text==='was'));assert.ok(changes.some(o=>o.type==='added'&&o.text==='were'));
});
test('large diff uses bounded fallback with exact source and result',()=>{const a='a '.repeat(2500),b='b '.repeat(2500);assert.deepEqual(reconstruct(diff(a,b)),[a,b])});
test('preferences persist only allowlisted settings; no drafts or provider opt-in',()=>{
const data=new Map(),store={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
const prefs=savePreferences(store,{language:'fr',tone:'Professional',context:'work',variant:'uk',avoid:'delve',draft:'private',geminiProfessional:true});
assert.deepEqual(loadPreferences(store),prefs);assert.equal(data.size,1);assert.ok(!data.get(key).includes('private'));assert.ok(!data.get(key).includes('geminiProfessional'));
savePreferences(store,{language:'es',tone:'Olde English',avoid:'x'.repeat(600)});assert.equal(loadPreferences(store).tone,'Natural');assert.equal(loadPreferences(store).avoid.length,500);
assert.equal(loadPreferences({getItem(){throw Error('blocked')}}).language,'en');
});
test('summaries provide exact changed words and only narrow supported teaching rules',()=>{
 const {summarize,teachingTip}=globalThis.FMDReview;
 const before='The documents was ready. I didnt send them.',after='The documents were ready. I didn’t send them.';
 const changes=summarize(before,after);
 assert.deepEqual(changes.map(c=>[c.removed,c.added]),[['was','were'],['didnt','didn’t']]);
 assert.match(teachingTip(before,after).explanation,/plural subjects/);
 assert.equal(teachingTip('This is a good idea.','This is a brilliant idea.'),null);
 assert.equal(teachingTip(before,after,'fr'),null);
});
test('proofreading plan is lossless for pending, rejected, accepted, and mixed decisions',()=>{
 const {proofPlan,applyProofPlan,summarize}=globalThis.FMDReview;
 for(const [a,b] of [['We was ready. We didnt go.','We were ready. We didn’t go.'],['Hello world!','Hello, world.'],['  one\n  two','  one two'],['A <b>hi</b>','A <b>bye</b>'],['','new'],['removed',''],['same','same'],['a '.repeat(2500),'b '.repeat(2500)]]){
  const plan=proofPlan(a,b),changes=plan.filter(p=>p.type==='change');assert.deepEqual(changes.map(c=>[c.removed,c.added]),summarize(a,b).map(c=>[c.removed,c.added]));
  assert.equal(applyProofPlan(plan,changes.map(()=> 'pending')),a);assert.equal(applyProofPlan(plan,changes.map(()=> 'rejected')),a);assert.equal(applyProofPlan(plan,changes.map(()=> 'accepted')),b)
 }
 const a='We was ready. We didnt go.',b='We were ready. We didn’t go.';
 assert.equal(applyProofPlan(proofPlan(a,b),['accepted','rejected']),'We were ready. We didnt go.');
});
