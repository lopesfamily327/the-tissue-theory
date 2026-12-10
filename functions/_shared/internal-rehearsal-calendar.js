export const rehearsalCalendar = {
 name: "Internal sandbox rehearsal",
 minutes: 60,
 id: "d8e4723e-e230-4ed2-9a6f-49aa83b05e59",
 location: "Internal sandbox rehearsal only — no physical appointment",
};

export function matchesRehearsalCalendar(event) {
 const { id, minutes, location } = rehearsalCalendar;
 return event?.uri === "https://api.calendly.com/event_types/" + id
  && event.duration === minutes
  && event.secret === true
  && event.is_paid === false
  && event.locations?.length === 1
  && event.locations[0]?.kind === "physical"
  && event.locations[0].location === location;
}
