const domains=["thetissuetheory.com","tissuetheory.com","www.thetissuetheory.com","www.tissuetheory.com"];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function clientBookingConfig(request,env){
 const url=new URL(request.url);
 const mode=env.CLIENT_BOOKING_MODE;
 const live=mode==="live";
 if(url.protocol!=="https:"||(!live&&mode!=="owner-preview"))return null;
 if(live){
  if(!domains.includes(url.hostname)||url.hostname!==env.CLIENT_BOOKING_HOST)return null;
 }else if(url.hostname!=="booking-sandbox.the-tissue-theory.pages.dev")return null;
 const stripeKey=env.CLIENT_BOOKING_STRIPE_KEY?.trim()||"";
 const calendarToken=env.CLIENT_BOOKING_CALENDLY_TOKEN?.trim()||"";
 const venue=env.CLIENT_BOOKING_CALENDLY_LOCATION?.trim()||"";
 const owner=env.CLIENT_BOOKING_CALENDLY_OWNER?.trim()||"";
 if(!new RegExp("^sk_"+(live?"live":"test")+"_[A-Za-z0-9_]+$").test(stripeKey)
  ||!/^https:\/\/api\.calendly\.com\/users\/[0-9a-f-]{36}$/i.test(owner)
  ||!calendarToken||/[^\x21-\x7e]/.test(calendarToken)||!venue||!env.CLIENT_BOOKING_DB||env.CLIENT_BOOKING_DB===env.DB)return null;
 const ids={
  signature:env.CLIENT_BOOKING_EVENT_60,
  signature_plus:env.CLIENT_BOOKING_EVENT_75,
  extended:env.CLIENT_BOOKING_EVENT_90,
  extended_plus:env.CLIENT_BOOKING_EVENT_105,
 };
 if(Object.values(ids).some(id=>typeof id!=="string"||!uuid.test(id))||new Set(Object.values(ids)).size!==4)return null;
 return {live,stripeKey,calendarToken,owner,venue,ids,db:env.CLIENT_BOOKING_DB};
}
