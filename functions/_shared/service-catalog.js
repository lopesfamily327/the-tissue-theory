export const services = {
 signature: { name: "Signature Bodywork", minutes: 60, cents: 10000, id: "3bf40b55-a5bf-4fc7-9355-415b6ecbbc80" },
 signature_plus: { name: "Signature Bodywork + Enhancement", minutes: 75, cents: 12500, id: "a5fce0da-5d63-49dc-a810-58b282c23528" },
 extended: { name: "Extended Signature Bodywork", minutes: 90, cents: 14500, id: "65cec9ee-a0e9-458d-897b-ef13a78f51c3" },
 extended_plus: { name: "Extended Bodywork + Enhancement", minutes: 105, cents: 17000, id: "96ed617d-8d43-4c9e-9a1a-cdd1cdcf148a" },
};

export const calendars = {
 ...services,
 internal_test: { name: "Internal technical test", minutes: 15, id: "34dd6eca-bef7-4e7f-a938-b8d16fa34802" },
};

export function availableStarts(collection, start, end) {
 if (!Array.isArray(collection)) throw Error("Unexpected Calendly response");
 return [...new Set(collection
  .filter(slot => slot?.status === "available")
  .map(slot => Date.parse(slot.start_time))
  .filter(time => time >= start && time < end))]
  .sort((a, b) => a - b);
}
