import {brochureIsPublic} from "./_shared/brochure-mode.js";
import {clientBookingConfig} from "./_shared/client-booking-config.js";

const pages=new Set(["about","pricing","contact","faq","restorative-massage","deep-tissue-massage",
 "athletic-recovery","assisted-stretching","integrated-bodywork"]);

function pageName(path){
 const name=path.replace(/^\//,"").replace(/\/$/,"").replace(/\.html$/,"");
 return name===""||name==="index"?"":pages.has(name)?name:null;
}

export async function onRequest({request,env,next}){
 if(!["GET","HEAD"].includes(request.method))return next();
 const url=new URL(request.url);
 const legacy=/^\/brochure(?:\/|$)/.test(url.pathname);
 const name=pageName(legacy?url.pathname.slice("/brochure".length):url.pathname);
 if(name===null)return next();
 const bookingOpen=Boolean(clientBookingConfig(request,env)?.live);
 if(!bookingOpen&&!brochureIsPublic(request,env))return next();
 const canonical="/"+name;
 if(url.pathname!==canonical)return new Response(null,{status:302,headers:{
  Location:canonical+url.search,"Cache-Control":"no-store",
 }});
 const asset=new URL(name?"/brochure/"+name:"/brochure/",url);
 const response=await env.ASSETS.fetch(new Request(asset,request));
 if(!response.ok||!response.headers.get("Content-Type")?.startsWith("text/html"))return response;
 const headers=new Headers(response.headers);
 headers.set("Cache-Control","no-store");
 const page=new HTMLRewriter()
  .on("a[href]",{element(link){
   const href=link.getAttribute("href");
   if(href==="/api/live-test-calendar"){
    link.setAttribute("href",bookingOpen?"/book":"/booking-updates");
    link.setInnerContent(bookingOpen?"Book an appointment":"Appointments");
   }else if(/^[a-z-]+\.html(?:[?#].*)?$/.test(href)){
    const target=new URL(href,url.origin);
    const targetName=pageName(target.pathname);
    if(targetName!==null)link.setAttribute("href","/"+targetName+target.search+target.hash);
   }
  }})
  .on('link[href^="assets/"]',{element(link){link.setAttribute("href","/brochure/"+link.getAttribute("href"));}})
  .on('img[src^="assets/"]',{element(img){img.setAttribute("src","/brochure/"+img.getAttribute("src"));}})
  .on("[data-preview], [data-booking-preview-only]",{element(element){element.remove();}})
  .on(bookingOpen?"[data-booking-live]":"[data-booking-closed]",{element(element){element.removeAttribute("hidden");}});
 return page.transform(new Response(response.body,{status:response.status,headers}));
}
