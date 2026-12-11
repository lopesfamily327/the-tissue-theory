import {rehearsalCalendars} from "./internal-rehearsal-calendar.js";
const domains=["thetissuetheory.com","tissuetheory.com","www.thetissuetheory.com","www.tissuetheory.com"];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function clientBookingConfig(request,env,{ownerDesk=false}={}){
 const url=new URL(request.url);
 const preview=url.hostname==="booking-sandbox.the-tissue-theory.pages.dev";
 const mode=env.CLIENT_BOOKING_MODE??(preview?"owner-preview":"closed");
 const live=mode==="live"||(ownerDesk&&mode==="paused");
 if(url.protocol!=="https:"||(!live&&mode!=="owner-preview"))return null;
 if(live){
  if(!domains.includes(url.hostname)||url.hostname!==env.CLIENT_BOOKING_HOST)return null;
 }else if(!preview)return null;
 const stripeKey=(env.CLIENT_BOOKING_STRIPE_KEY??(!live?env.STRIPE_SECRET_KEY:null))?.trim()||"";
 const calendarToken=(env.CLIENT_BOOKING_CALENDLY_TOKEN??(!live?env.CALENDLY_API_TOKEN:null))?.trim()||"";
 const venue=env.CLIENT_BOOKING_CALENDLY_LOCATION?.trim()||(!live?rehearsalCalendars[0].location:"");
 const owner=env.CLIENT_BOOKING_CALENDLY_OWNER?.trim()||(!live?"https://api.calendly.com/users/a02cbff4-f890-486c-b68a-1a74a718b843":"");
 const db=env.CLIENT_BOOKING_DB??(!live?env.DB:null);
 if(!new RegExp("^sk_"+(live?"live":"test")+"_[A-Za-z0-9_]+$").test(stripeKey)
  ||!/^https:\/\/api\.calendly\.com\/users\/[0-9a-f-]{36}$/i.test(owner)
  ||!calendarToken||/[^\x21-\x7e]/.test(calendarToken)||!venue||!db||(live&&db===env.DB))return null;
 const rateLimitKey=env.CLIENT_BOOKING_RATE_LIMIT_KEY?.trim()||"";
 if(live&&(!/^[A-Za-z0-9_-]{32,128}$/.test(rateLimitKey)||rateLimitKey===stripeKey||rateLimitKey===calendarToken))return null;
 const ids={
  signature:env.CLIENT_BOOKING_EVENT_60??(!live?rehearsalCalendars.find(item=>item.minutes===60).id:null),
  signature_plus:env.CLIENT_BOOKING_EVENT_75??(!live?rehearsalCalendars.find(item=>item.minutes===75).id:null),
  extended:env.CLIENT_BOOKING_EVENT_90??(!live?rehearsalCalendars.find(item=>item.minutes===90).id:null),
  extended_plus:env.CLIENT_BOOKING_EVENT_105??(!live?rehearsalCalendars.find(item=>item.minutes===105).id:null),
 };
 if(Object.values(ids).some(id=>typeof id!=="string"||!uuid.test(id))||new Set(Object.values(ids)).size!==4)return null;
 return {live,stripeKey,calendarToken,owner,venue,ids,db,rateLimitKey};
}
