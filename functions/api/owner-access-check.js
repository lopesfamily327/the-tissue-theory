import {verifyOwner} from "../_shared/owner-access.js";
export async function onRequestGet({request,env}){
 if(!new URL(request.url).hostname.endsWith(".the-tissue-theory.pages.dev")||!env.STRIPE_SECRET_KEY?.startsWith("sk_test_"))return new Response("Unavailable",{status:404});
 const v=await verifyOwner(request,env);
 return new Response(v.ok?"Owner authentication verified. Signature, issuer, audience, expiry and owner email checked. No records accessed.":v.reason,{status:v.ok?200:403,headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow"}});
}