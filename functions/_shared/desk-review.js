import {classifyCancellation,cancellationDecision} from "./cancellation-policy.js";
import {services} from "./service-catalog.js";

export async function inspectVisit(config,row,now=Date.now()){
 const event=row.calendly_event,person=row.calendly_invitee;
 if(row.status!=="confirmed"||!Object.hasOwn(services,row.service_code)||
  !/^https:\/\/api\.calendly\.com\/scheduled_events\/[a-zA-Z0-9-]+$/.test(event)||
  !person?.startsWith(event+"/invitees/")||!/^[a-zA-Z0-9-]+$/.test(person.slice(event.length+10)))throw Error("Invalid reference");
 const get=async url=>{
  const response=await fetch(url,{headers:{Authorization:"Bearer "+config.calendarToken,Accept:"application/json"},redirect:"manual",cache:"no-store"});
  if(!response.ok)throw Error("Calendar unavailable");
  return (await response.json()).resource;
 };
 const [meeting,invitee]=await Promise.all([get(event),get(person)]);
 const start=Date.parse(row.start_time),end=Date.parse(row.end_time);
 if(meeting.uri!==event||invitee.uri!==person||invitee.event!==event||invitee.email?.toLowerCase()!==row.email.toLowerCase()||
  !meeting.event_memberships?.some(member=>member.user===config.owner)||
  meeting.event_type!=="https://api.calendly.com/event_types/"+config.ids[row.service_code]||
  Date.parse(meeting.start_time)!==start||Date.parse(meeting.end_time)!==end||
  end-start!==services[row.service_code].minutes*60000)throw Error("Calendar mismatch");
 if(invitee.rescheduled||invitee.new_invitee)return "rescheduled";
 if(invitee.status==="canceled"&&meeting.status==="canceled"){
  const cancellation=invitee.cancellation||meeting.cancellation;
  if(cancellation?.canceler_type!=="invitee")return "manual";
  return classifyCancellation(row.start_time,cancellation.created_at)||"manual";
 }
 if(invitee.status!=="active"||meeting.status!=="active"||invitee.cancellation||meeting.cancellation)return "manual";
 if(now<end)return "upcoming";
 if(invitee.no_show?.uri)return "no_show";
 return invitee.no_show===null?"ended":"manual";
}

export function resolution(row,state,choice){
 if(state==="ended"&&["check","venmo"].includes(choice))
  return {decision:choice,cents:services[row.service_code].cents};
 if(state==="timely_cancel"&&choice==="timely")return cancellationDecision(row.service_code,state,"unknown");
 if(["late_cancel","no_show"].includes(state)&&["first","repeat"].includes(choice))
  return cancellationDecision(row.service_code,state,choice);
 return null;
}

export const recordSQL=`INSERT OR IGNORE INTO client_booking_outcomes
 (booking_id,occurrence,decision,cents,recorded_at)
 SELECT id,?,?,?,? FROM client_booking_requests WHERE id=? AND status='confirmed'
 AND calendly_event=? AND calendly_invitee=? AND service_code=?
 AND NOT EXISTS (SELECT 1 FROM client_booking_payments WHERE booking_id=client_booking_requests.id)`;
