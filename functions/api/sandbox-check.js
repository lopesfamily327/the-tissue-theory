// Sandbox diagnostic only. No booking creation or charges.
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","Content-Type":"text/plain; charset=utf-8"};
const reply=(s,status=200)=>new Response(s,{status,headers});
export async function onRequestGet({request,env}) {
 const url=new URL(request.url);
 if (!env.STRIPE_SECRET_KEY?.startsWith("sk_test_") || !env.DB || !url.hostname.endsWith(".the-tissue-theory.pages.dev")) return reply("Sandbox unavailable",404);
 try {
 const rows=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('clients','reservations','cancellation_reviews','webhook_receipts')").all();
 const r=await fetch("https://api.stripe.com/v1/products?limit=1",{headers:{Authorization:"Bearer "+env.STRIPE_SECRET_KEY}});
 const data=await r.json();
 if (!r.ok || data.object!=="list" || data.data.some(p=>p.livemode!==false)) return reply("Stripe sandbox verification failed",503);
 return reply("Stripe sandbox: connected\nDatabase tables: "+rows.results.length+"/4\nNo payments or bookings created.");
 } catch {return reply("Connection check failed",503);}
}
