// Read-only availability probe; does not activate event types or create bookings.
const ids={internal_test:"34dd6eca-bef7-4e7f-a938-b8d16fa34802",signature:"3bf40b55-a5bf-4fc7-9355-415b6ecbbc80",signature_plus:"a5fce0da-5d63-49dc-a810-58b282c23528",extended:"65cec9ee-a0e9-458d-897b-ef13a78f51c3",extended_plus:"96ed617d-8d43-4c9e-9a1a-cdd1cdcf148a"};
const headers={"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"};
const reply=(s,status=200)=>new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Availability check</title><style>body{max-width:720px;margin:40px auto;padding:20px;background:#f7f2e8;color:#513d30;font:17px/1.6 Georgia,serif}table{width:100%;border-collapse:collapse}td,th{padding:12px;border-bottom:1px solid #c8b79c;text-align:left}a{color:#a85c45}</style><h1>The Tissue Theory</h1><h2>Read-only availability check</h2>'+s+'<p>No appointments created or services activated.</p><a href="/api/booking-test">Return to booking preview</a>',{status,headers});
export async function onRequestGet({request,env}){
 if(!new URL(request.url).hostname.endsWith(".the-tissue-theory.pages.dev")||!env.STRIPE_SECRET_KEY?.startsWith("sk_test_")||!env.DB||!env.CALENDLY_API_TOKEN)return reply("Preview unavailable",404);
 const token=env.CALENDLY_API_TOKEN.trim();
 if(!token||/[^\x21-\x7e]/.test(token))return reply("Invalid token formatting",400);
 const get=async path=>{const r=await fetch("https://api.calendly.com/"+path,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"manual"});return {status:r.status,data:r.ok?await r.json():null};};
 try{
 const account=await get("users/me");if(account.status!==200||account.data?.resource?.uri!=="https://api.calendly.com/users/a02cbff4-f890-486c-b68a-1a74a718b843")return reply("Account verification failed.",503);
 const start=new Date(Date.now()+86400000+60000),end=new Date(start.getTime()+6*86400000);
 const rows=await Promise.all(Object.entries(ids).map(async ([key,id])=>{try{
 const e=await get("event_types/"+id);
 if(e.status!==200||e.data?.resource?.uri!=="https://api.calendly.com/event_types/"+id)return [key,"Unknown","Event lookup HTTP "+e.status];
 const q=new URLSearchParams({event_type:e.data.resource.uri,start_time:start.toISOString(),end_time:end.toISOString()});
 const a=await get("event_type_available_times?"+q.toString());
 const slots=a.data?.collection;
 return [key,e.data.resource.active===false?"Inactive":"Active",a.status!==200?"HTTP "+a.status:Array.isArray(slots)?slots.filter(x=>x.status==="available"&&Number.isFinite(Date.parse(x.start_time))).length+" available times returned":"Unexpected response"];
 }catch{return [key,"Unknown","Request failed"];}}));
 return reply("<p>Six-day future window: "+start.toISOString().slice(0,10)+" to "+end.toISOString().slice(0,10)+" (UTC).</p><table><thead><tr><th>Service</th><th>State</th><th>API result</th></tr></thead><tbody>"+rows.map(r=>"<tr>"+r.map(x=>"<td>"+x+"</td>").join("")+"</tr>").join("")+"</tbody></table><p>Empty results are not proof that inactive services can provide usable live availability. Booking preview remains simulated.</p>");
 }catch{return reply("Availability diagnostic failed safely.",503);}
}