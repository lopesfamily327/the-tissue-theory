// Read-only preview diagnostic. Never creates or changes Calendly events.
const H={"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow"};
const reply=(s,status=200)=>new Response(s,{status,headers:H});
const expected={"3bf40b55-a5bf-4fc7-9355-415b6ecbbc80":60,"a5fce0da-5d63-49dc-a810-58b282c23528":75,"65cec9ee-a0e9-458d-897b-ef13a78f51c3":90,"96ed617d-8d43-4c9e-9a1a-cdd1cdcf148a":105};
const account="https://api.calendly.com/users/a02cbff4-f890-486c-b68a-1a74a718b843";
export async function onRequestGet({request,env}){
 if(!new URL(request.url).hostname.endsWith(".the-tissue-theory.pages.dev")||!env.STRIPE_SECRET_KEY?.startsWith("sk_test_")||!env.DB||!env.CALENDLY_API_TOKEN)return reply("Preview credentials unavailable",404);
 let stage="Account";
 try{
 const token=env.CALENDLY_API_TOKEN.trim();
 if(!token||/[^\x21-\x7e]/.test(token))return reply("Calendly credential contains invalid whitespace or characters. Recopy the token without spaces.",400);
 const get=async path=>{
 let r;
 try{r=await fetch("https://api.calendly.com/"+path,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"manual"});}catch{const e=new Error();e.detail="Network request or header construction failed";throw e;}
 if(!r.ok){const e=new Error();e.status=r.status;e.detail=r.status>=300&&r.status<400?"API returned a redirect (not followed to protect credentials)":r.status===401?"Token rejected or expired":r.status===403?"Permission denied": "API returned an error";throw e;}
 try{return await r.json();}catch{const e=new Error();e.status=r.status;e.detail="Response was not valid JSON";throw e;}
 };
 const u=await get("users/me");
 if(u.resource?.uri!==account)return reply("Unexpected Calendly account. Test stopped.",409);
 stage="Event types";
 const data=await get("event_types?user="+encodeURIComponent(account)+"&count=100");
 if(!Array.isArray(data.collection))return reply("Unexpected event type response",503);
 const matched=data.collection.filter(x=>Object.hasOwn(expected,x.uri?.split("/").pop()||""));
 const correct=matched.filter(x=>x.duration===expected[x.uri.split("/").pop()]);
 const inactive=matched.filter(x=>x.active===false);
 return reply("Calendly account: connected\nExpected services found: "+matched.length+"/4\nCorrect durations: "+correct.length+"/4\nServices inactive: "+inactive.length+"/4\nNo appointments created or changed.");
 }catch(e){return reply("Calendly check failed at: "+stage+"\nHTTP status: "+(Number.isInteger(e.status)?e.status:"unavailable")+"\nDiagnostic: "+(e.detail||"Unexpected response processing failure")+"\nNo appointments created or changed.",503);}
}
