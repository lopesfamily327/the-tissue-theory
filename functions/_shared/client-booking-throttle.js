const windowMs=15*60*1000;
const maxAttempts=6;

export async function takeClientBookingAttempt(db,key,ip,now=Date.now()){
 if(typeof ip!=="string"||!(/^[0-9a-f:.]{3,45}$/i.test(ip)))return {ok:false,retryAt:null};
 const retryAt=Math.floor(now/windowMs)*windowMs+windowMs;
 const encoder=new TextEncoder();
 const signingKey=await crypto.subtle.importKey("raw",encoder.encode(key),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const signature=await crypto.subtle.sign("HMAC",signingKey,encoder.encode(retryAt+":"+ip.toLowerCase()));
 const bucket=Array.from(new Uint8Array(signature),byte=>byte.toString(16).padStart(2,"0")).join("");
 const [,attempt]=await db.batch([
  db.prepare("DELETE FROM client_booking_attempts WHERE expires_at<=?").bind(now),
  db.prepare(`INSERT INTO client_booking_attempts (bucket,attempts,expires_at) VALUES (?,1,?)
   ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 WHERE attempts<?`).bind(bucket,retryAt,maxAttempts),
 ]);
 return {ok:attempt.meta?.changes===1,retryAt};
}
