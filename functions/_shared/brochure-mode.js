export function brochureIsPublic(request,env){
 const url=new URL(request.url);
 return env.SITE_BROCHURE_MODE==="public"&&url.protocol==="https:"&&
  ["thetissuetheory.com","www.thetissuetheory.com","tissuetheory.com","www.tissuetheory.com"].includes(url.hostname)&&
  url.hostname===env.CLIENT_BOOKING_HOST;
}
