import {brochureIsPublic} from "./_shared/brochure-mode.js";
import {clientBookingConfig} from "./_shared/client-booking-config.js";

export async function onRequest({request,env,next}){
 const url=new URL(request.url);
 if(!["GET","HEAD"].includes(request.method))return next();
 const home=url.pathname==="/"||url.pathname==="/index.html";
 const brochure=/^\/brochure(?:\/?|\/[a-z-]+(?:\.html)?\/?)$/.test(url.pathname);
 const bookingOpen=Boolean(clientBookingConfig(request,env)?.live);
 if((!home&&!brochure)||(!bookingOpen&&!brochureIsPublic(request,env)))return next();

 // A temporary redirect lets the coming-soon page return immediately on pause.
 if(home)return new Response(null,{status:302,headers:{Location:"/brochure/","Cache-Control":"no-store"}});
 const response=await next();
 if(!response.ok||!response.headers.get("Content-Type")?.startsWith("text/html"))return response;
 const headers=new Headers(response.headers);
 headers.set("Cache-Control","no-store");
 const livePage=new HTMLRewriter()
  .on('a[href="/api/live-test-calendar"]',{element(link){
   link.setAttribute("href",bookingOpen?"/book":"/booking-updates");
   link.setInnerContent(bookingOpen?"Book an appointment":"Appointments");
  }})
  .on("[data-preview], [data-booking-preview-only]",{element(element){element.remove();}})
  .on(bookingOpen?"[data-booking-live]":"[data-booking-closed]",{element(element){element.removeAttribute("hidden");}});
 return livePage.transform(new Response(response.body,{status:response.status,headers}));
}
