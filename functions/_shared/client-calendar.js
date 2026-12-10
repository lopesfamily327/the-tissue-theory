import {services} from "./service-catalog.js";

export function clientCalendarIssues(config,service,event){
 const issues=[];
 const expected="https://api.calendly.com/event_types/"+config.ids[service];
 if(event?.uri!==expected||event.profile?.owner!==config.owner)issues.push("Event or calendar owner mismatch");
 if(event?.duration!==services[service].minutes)issues.push("Duration mismatch");
 if(event?.secret!==true)issues.push("Event is visible on the public Calendly profile");
 if(event?.is_paid!==false)issues.push("Calendly payments must be disabled");
 if(event?.locations?.length!==1||event.locations[0]?.kind!=="physical"||event.locations[0].location!==config.venue)issues.push("Location mismatch");
 return issues;
}
