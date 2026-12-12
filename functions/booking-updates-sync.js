// The email request flow has no spreadsheet sync. Historical signups remain owner-only.
export function onRequest(){
 return new Response(null,{status:404,headers:{"Cache-Control":"no-store"}});
}
