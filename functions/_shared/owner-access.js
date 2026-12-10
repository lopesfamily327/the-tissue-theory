// Owner-only Access JWT verification. No secrets or client data in source.
// Fail closed if the administrator has not configured issuer, audience and email.
export async function verifyOwner(request,env){
 const issuer=env.ACCESS_TEAM_DOMAIN?.trim(),aud=env.ACCESS_AUD?.trim(),email=env.ACCESS_OWNER_EMAIL?.trim().toLowerCase();
 const missing=[];
 if(!issuer)missing.push("ACCESS_TEAM_DOMAIN missing");
 else if(!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer))missing.push("ACCESS_TEAM_DOMAIN invalid format");
 if(!aud)missing.push("ACCESS_AUD missing");
 else if(!/^[a-f0-9]{64}$/.test(aud))missing.push("ACCESS_AUD invalid format");
 if(!email)missing.push("ACCESS_OWNER_EMAIL missing");
 if(missing.length)return {ok:false,reason:"Owner configuration: "+missing.join("; ")};
 try{
 const token=request.headers.get("Cf-Access-Jwt-Assertion")||"";
 if(token.length>16000||!/^[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+$/.test(token))return {ok:false,reason:"Owner sign-in required"};
 const [h,p,s]=token.split(".");
 const bytes=x=>Uint8Array.from(atob(x.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(x.length/4)*4,"=")),c=>c.charCodeAt(0));
 const header=JSON.parse(new TextDecoder().decode(bytes(h))),payload=JSON.parse(new TextDecoder().decode(bytes(p)));
 const now=Date.now()/1000;
 if(header.alg!=="RS256"||typeof header.kid!=="string"||payload.iss!==issuer||!Array.isArray(payload.aud)||!payload.aud.includes(aud)||payload.type!=="app"||!Number.isFinite(payload.exp)||payload.exp<=now||!Number.isFinite(payload.iat)||payload.iat>now+30||(payload.nbf!==undefined&&(!Number.isFinite(payload.nbf)||payload.nbf>now))||typeof payload.email!=="string"||payload.email.toLowerCase()!==email)return {ok:false,reason:"Owner authorization denied"};
 const r=await fetch(issuer+"/cdn-cgi/access/certs",{redirect:"manual",headers:{Accept:"application/json"}});
 if(!r.ok)return {ok:false,reason:"Access verification unavailable"};
 const keys=(await r.json()).keys;
 const key=Array.isArray(keys)&&keys.find(k=>k.kid===header.kid&&k.kty==="RSA"&&(!k.alg||k.alg==="RS256"));
 if(!key)return {ok:false,reason:"Access signing key unavailable"};
 const publicKey=await crypto.subtle.importKey("jwk",key,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
 if(!await crypto.subtle.verify("RSASSA-PKCS1-v1_5",publicKey,bytes(s),new TextEncoder().encode(h+"."+p)))return {ok:false,reason:"Invalid Access signature"};
 return {ok:true};
 }catch{return {ok:false,reason:"Access verification failed"};}
}
