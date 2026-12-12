import {brochureIsPublic} from "./_shared/brochure-mode.js";
import {verifyOwner} from "./_shared/owner-access.js";

const headers={"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store",
 "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'"};
const page=(content,status=200)=>new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="/favicon.ico?v=tissue-theory"><title>Appointments | The Tissue Theory</title><style>body{background:#f7f2e8;color:#513d30;font:17px/1.6 Georgia,serif;margin:0}main{max-width:540px;margin:3rem auto;padding:1.3rem}img{width:76px}a{color:#874934}</style><main><a href="/" aria-label="The Tissue Theory home"><img src="/assets/header-logo.png" alt="" width="76" height="76"></a><p>The Tissue Theory · Stafford, Virginia</p>'+content+'<p><a href="/">Back to the website</a></p></main></html>',{status,headers});

export async function onRequest({request,env}){
 const url=new URL(request.url);
 const preview=url.origin==="https://booking-sandbox.the-tissue-theory.pages.dev";
 if(preview){
  if((await verifyOwner(request,env)).ok!==true)return page("<h1>Owner sign-in required</h1>",403);
 }else if(!brochureIsPublic(request,env))return page("<h1>Page unavailable</h1>",404);
 if(!["GET","HEAD"].includes(request.method)){
  return new Response(null,{status:405,headers:{...headers,Allow:"GET, HEAD"}});
 }
 const notice=page("<h1>No appointments are available right now.</h1><p>Check back soon.</p>");
 return request.method==="HEAD"?new Response(null,{headers}):notice;
}
