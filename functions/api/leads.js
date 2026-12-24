// Records only contact information and consent; never stores drafts.
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function onRequest({request,env}){
  if(request.method!=='POST')return json({error:'Method not allowed.'},405);
  const origin=request.headers.get('Origin');
  if(origin && origin!==new URL(request.url).origin)return json({error:'Request not allowed.'},403);
  if(!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json'))return json({error:'Invalid request.'},415);
  let data;try{
    if(Number(request.headers.get('Content-Length'))>2048)return json({error:'Invalid request.'},413);
    const reader=request.body.getReader();let size=0,parts=[];
    while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>2048){await reader.cancel();return json({error:'Invalid request.'},413)}parts.push(value)}
    const body=new Uint8Array(size);let offset=0;for(const p of parts){body.set(p,offset);offset+=p.length}
    data=JSON.parse(new TextDecoder().decode(body));
  }catch{return json({error:'Invalid request.'},400)}
  const email=typeof data?.email==='string'?data.email.trim().toLowerCase():'';
  if(email.length>254||!(/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email))||typeof data.marketing!=='boolean')return json({error:'Please enter a valid email address.'},400);
  if(!env.LEADS_DB)return json({error:'The Draft Pack is temporarily unavailable. You can still download plain text.'},503);
  try{
    await env.LEADS_DB.prepare(`INSERT INTO draft_pack_leads(email, source, marketing_opt_in) VALUES (?, 'draft_pack', ?)
      ON CONFLICT(email) DO UPDATE SET last_requested_at=CURRENT_TIMESTAMP, download_count=download_count+1, marketing_opt_in=excluded.marketing_opt_in`).bind(email,data.marketing?1:0).run();
    return json({ok:true});
  }catch{return json({error:'Could not save your request. Please try again, or download plain text.'},503)}
}
