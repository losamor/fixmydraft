/* Text-only, whitespace-preserving diff and validated device preferences. No draft storage. */
(function(root){
  'use strict';
  const languages=['en','es','fr','it','de','pt','ru'];
  const tones=['Natural','Formal','Friendly','Academic','Professional','Persuasive','Conversational','Concise','Creative','Sales-focused','Olde English','Office Groupchat',"Work email","Group chat","Social post","Article","Customer reply","Sales copy"];
  const contexts=['general','email','article','social','work'];
  const variants=['preserve','uk','us'];
  const defaults={language:'en',tone:'Natural',context:'general',variant:'preserve',avoid:''};
  const key='fix-my-draft-preferences-v1';
  function validatePreferences(value){
    const p=value&&typeof value==='object'?value:{};
    const out={language:languages.includes(p.language)?p.language:defaults.language,tone:tones.includes(p.tone)?p.tone:defaults.tone,context:contexts.includes(p.context)?p.context:defaults.context,variant:variants.includes(p.variant)?p.variant:defaults.variant,avoid:typeof p.avoid==='string'?p.avoid.slice(0,500):''};
    if(out.language!=='en'&&out.tone==='Olde English')out.tone='Natural';
    return out;
  }
  function loadPreferences(storage){try{return validatePreferences(JSON.parse(storage.getItem(key)||'{}'))}catch{return {...defaults}}}
  function savePreferences(storage,value){const p=validatePreferences(value);try{storage.setItem(key,JSON.stringify(p))}catch{}return p}
  function tokenize(text){return String(text).match(/\s+|[\p{L}\p{N}\p{M}]+(?:['’][\p{L}\p{N}\p{M}]+)*|[^\s\p{L}\p{N}\p{M}]+/gu)||[]}
  function diff(before,after){
    const a=tokenize(before),b=tokenize(after),out=[];
    function add(type,text){if(!text)return;const last=out.at(-1);if(last?.type===type)last.text+=text;else out.push({type,text})}
    let prefix=0,suffix=0;
    while(prefix<a.length&&prefix<b.length&&a[prefix]===b[prefix])prefix++;
    while(suffix<a.length-prefix&&suffix<b.length-prefix&&a[a.length-1-suffix]===b[b.length-1-suffix])suffix++;
    add('equal',a.slice(0,prefix).join(''));
    const x=a.slice(prefix,a.length-suffix),y=b.slice(prefix,b.length-suffix),n=x.length,m=y.length;
    // Bound worst-case memory and time. A coarse replacement is exact, just less granular.
    if((n+1)*(m+1)>8000000){add('removed',x.join(''));add('added',y.join(''))}
    else{
      const stride=m+1,dp=new Uint16Array((n+1)*stride);
      for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)dp[i*stride+j]=x[i]===y[j]?1+dp[(i+1)*stride+j+1]:Math.max(dp[(i+1)*stride+j],dp[i*stride+j+1]);
      let i=0,j=0;
      while(i<n||j<m){
        if(i<n&&j<m&&x[i]===y[j]){add('equal',x[i]);i++;j++}
        else if(i<n&&(j===m||dp[(i+1)*stride+j]>=dp[i*stride+j+1])){add('removed',x[i++])}
        else add('added',y[j++]);
      }
    }
    if(suffix)add('equal',a.slice(a.length-suffix).join(''));
    return out;
  }
  // Group actual contiguous edits, leaving unchanged text untouched.
  function summarize(before,after){
    const ops=diff(before,after),changes=[];
    for(let i=0;i<ops.length;i++){
      if(ops[i].type==='equal')continue;
      const left=i>0&&ops[i-1].type==='equal'?ops[i-1].text:'';
      let removed='',added='';
      while(i<ops.length&&ops[i].type!=='equal'){
        if(ops[i].type==='removed')removed+=ops[i].text;
        else added+=ops[i].text;
        i++;
      }
      const right=i<ops.length?ops[i].text:'';
      changes.push({removed,added,left:left.slice(-110),right:right.slice(0,110)});
      i--;
    }
    return changes;
  }
  // A stable, lossless decision plan, one choice per contiguous change group.
  function proofPlan(before,after){
    const ops=diff(before,after),plan=[];let index=0;
    for(let i=0;i<ops.length;i++){
      if(ops[i].type==='equal'){plan.push({type:'equal',text:ops[i].text});continue}
      let removed='',added='';
      while(i<ops.length&&ops[i].type!=='equal'){
        if(ops[i].type==='removed')removed+=ops[i].text;else added+=ops[i].text;i++;
      }
      plan.push({type:'change',index:index++,removed,added});i--;
    }
    return plan;
  }
  function applyProofPlan(plan,decisions){
    return plan.map(part=>part.type==='equal'?part.text:decisions[part.index]==='accepted'?part.added:part.removed).join('');
  }
  // Narrow, evidence-based rules supplement AI tips when the model gives none.
  function explain(change){
    const old=change.removed.trim(),fresh=change.added.trim(),a=old.toLowerCase(),b=fresh.toLowerCase();
    const left=change.left.trim().toLowerCase(),right=change.right.trim().toLowerCase();
    const plural=/(?:^|\b)(we|they|you|people|documents|files|reports|students|employees|customers|members|children|results|items|teams|workers|users)\s*$/u.test(left);
    const singular=/(?:^|\b)(he|she|it)\s*$/u.test(left);
    const evidence=(category,explanation)=>({category,explanation,before:old,after:fresh});
    if(a==='was'&&b==='were'&&plural)return evidence('Subject–verb agreement','Use “were” with plural subjects and “you”, rather than “was”.');
    if(a==='is'&&b==='are'&&plural)return evidence('Subject–verb agreement','Use “are” with plural subjects and “you”, rather than “is”.');
    if(a==='has'&&b==='have'&&plural)return evidence('Subject–verb agreement','Use “have” with plural subjects and “you”.');
    if(a==='have'&&b==='has'&&singular)return evidence('Subject–verb agreement','Use “has” with third-person singular subjects such as “he”, “she” and “it”.');
    if(a==='likes'&&b==='like'&&plural)return evidence('Subject–verb agreement','In the present tense, use the base verb “like” with a plural subject.');
    if(a==='does'&&b==='do'&&plural)return evidence('Subject–verb agreement','Use “do” with plural subjects and “you”.');
    if(a==='do'&&b==='does'&&singular)return evidence('Subject–verb agreement','Use “does” with third-person singular subjects.');
    if(old==='i'&&fresh==='I')return evidence('Capitalisation','The pronoun “I” is always capitalised in English.');
    if((a==='a'&&b==='an')||(a==='an'&&b==='a'))return evidence('Articles','Choose “a” before a consonant sound and “an” before a vowel sound.');
    if((a==='your'&&["you're","you’re"].includes(b))||(["you're","you’re"].includes(a)&&b==='your'))return evidence('Word choice','“You’re” means “you are”; “your” shows possession.');
    if((a==='its'&&["it's","it’s"].includes(b))||(["it's","it’s"].includes(a)&&b==='its'))return evidence('Word choice','“It’s” means “it is” or “it has”; “its” shows possession.');
    if(a&&a.replace(/['’]/g,'')===b.replace(/['’]/g,'')&&/['’]/.test(b)&&! /['’]/.test(a)&&/^(dont|doesnt|didnt|cant|wont|isnt|arent|wasnt|werent|hasnt|havent|hadnt|thats|theres|youre|theyre|weve|ive|im|ill|well|youll)$/u.test(a))return evidence('Punctuation','An apostrophe marks omitted letters in a contraction.');
    if(a==='theres'&&b==='there are')return evidence('Subject–verb agreement','Use “there are” when introducing plural things.');
    return null;
  }
  function teachingTip(before,after,language='en'){
    if(language!=='en'||before===after)return null;
    for(const change of summarize(before,after)){const note=explain(change);if(note)return note}
    return null;
  }
  root.FMDReview={diff,summarize,proofPlan,applyProofPlan,explain,teachingTip,validatePreferences,loadPreferences,savePreferences,defaults,languages,tones,contexts,variants,key};
})(globalThis);
