import {brochureIsPublic} from "./_shared/brochure-mode.js";

const tokenPattern=/^[a-zA-Z0-9_-]{43,128}$/;
const headers={"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow"};
const missing=()=>new Response(null,{status:404,headers});

function matchesToken(given,expected){
 if(!tokenPattern.test(given)||given.length!==expected.length)return false;
 let difference=0;
 for(let i=0;i<expected.length;i++)difference|=given.charCodeAt(i)^expected.charCodeAt(i);
 return difference===0;
}

export async function onRequest({request,env}){
 const key=env.BOOKING_UPDATES_SYNC_KEY?.trim()||"";
 if(request.method!=="GET"||!brochureIsPublic(request,env)||!env.CLIENT_BOOKING_DB||!tokenPattern.test(key))return missing();
 const authorization=request.headers.get("Authorization")||"";
 if(!authorization.startsWith("Bearer ")||!matchesToken(authorization.slice(7),key))return missing();
 const raw=new URL(request.url).searchParams.get("after")||"0";
 const after=Number(raw);
 if(!/^\d{1,16}$/.test(raw)||!Number.isSafeInteger(after))return new Response(null,{status:400,headers});
 try{
  const records=await env.CLIENT_BOOKING_DB.prepare(`SELECT rowid AS id,email,subscribed_at
   FROM booking_update_subscribers WHERE rowid>? ORDER BY rowid LIMIT 100`).bind(after).all();
  return Response.json({signups:records.results},{headers});
 }catch{return new Response(null,{status:503,headers});}
}
