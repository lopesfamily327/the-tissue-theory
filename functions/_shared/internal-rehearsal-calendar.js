export const rehearsalCalendar = {
 name: "Internal sandbox rehearsal",
 minutes: 60,
 id: "d8e4723e-e230-4ed2-9a6f-49aa83b05e59",
 location: "Internal sandbox rehearsal only — no physical appointment",
};

export const rehearsalCalendars = [
 {...rehearsalCalendar, service:"signature", path:"/api/internal-rehearsal", table:"internal_rehearsal_bookings", purpose:"internal-60-minute-rehearsal"},
 ...[
  [75,"1e535840-b378-4b26-8fad-d1533e30472c","signature_plus"],
  [90,"2968cff6-607f-4fdb-b953-91529cfa34a0","extended"],
  [105,"566bae19-c3f9-4e19-a819-77cf3777fd0b","extended_plus"],
 ].map(([minutes,id,service])=>({
  ...rehearsalCalendar, minutes,id,service,
  path:"/api/internal-rehearsal-"+minutes,
  table:"internal_rehearsal_bookings_"+minutes,
  purpose:"internal-"+minutes+"-minute-rehearsal",
 })),
];

export function matchesRehearsalCalendar(event,calendar=rehearsalCalendar) {
 const { id, minutes, location } = calendar;
 return event?.uri === "https://api.calendly.com/event_types/" + id
  && event.duration === minutes
  && event.secret === true
  && event.is_paid === false
  && event.locations?.length === 1
  && event.locations[0]?.kind === "physical"
  && event.locations[0].location === location;
}
