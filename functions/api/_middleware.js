// All API routes are private sandbox routes until a separate production launch review.
import {verifyOwner} from "../_shared/owner-access.js";
export async function onRequest(context){
 const {request,env}=context;
 const headers={"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow"};
 if(!new URL(request.url).hostname.endsWith(".the-tissue-theory.pages.dev")||!env.STRIPE_SECRET_KEY?.trim().startsWith("sk_test_"))return new Response("Unavailable",{status:404,headers});
 // The diagnostic verifies its own token and must remain reachable to diagnose configuration.
 if(new URL(request.url).pathname==="/api/owner-access-check")return context.next();
 const v=await verifyOwner(request,env);
 if(!v.ok)return new Response("Private owner access required. Use the owner authentication checker.",{status:403,headers});
 return context.next();
}
