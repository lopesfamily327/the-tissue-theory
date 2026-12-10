export const sandboxGoals = {
 none: "Prefer not to answer",
 relaxation: "General relaxation",
 mobility: "General mobility",
};

export const enhancements = [
 "Restorative Foot Massage",
 "Head and Scalp Massage",
 "Restorative Facial Massage",
 "Assisted Stretching",
];

export function rehearsalIntake(questions, metadata, email) {
 const enabled=questions.filter(item=>item.enabled);
 if(metadata.policy!=="accepted"||!["yes","no"].includes(metadata.first_visit)
  ||!Object.hasOwn(sandboxGoals,metadata.demo_goal)){
  return enabled.some(item=>item.required)?null:[];
 }
 const visit=metadata.first_visit==="yes"?"Yes":"No";
 const goal=metadata.demo_goal==="none"?null:sandboxGoals[metadata.demo_goal];
 const enhancement=/^[0-3]$/.test(metadata.demo_enhancement||"")?enhancements[Number(metadata.demo_enhancement)]:null;
 const consent="I have read and agree to the cancellation policy.";
 const answers=[];
 for(const item of enabled){
  const name=item.name?.trim().toLowerCase();
  let answer;
  if(name==="first name")answer="Test";
  else if(name==="last name")answer="Client";
  else if(name==="phone number")answer="202-555-0142";
  else if(name==="email")answer=email;
  else if(name==="is this your first visit?")answer=visit;
  else if(name?.startsWith("what are your main goals for this session?"))answer=goal;
  else if(name?.startsWith("please provide 24 hours"))answer=consent;
  else if(name==="which enhancement would you prefer?")answer=enhancement;
  else if(name==="please share anything that will help prepare for our meeting."){
   answer=["Fictional sandbox rehearsal.", "First visit: "+visit+".", goal&&"Goal: "+goal+".", enhancement&&"Enhancement: "+enhancement+".", "Cancellation policy accepted."].filter(Boolean).join(" ");
  }
  if(answer&&item.answer_choices?.length){
   answer=item.answer_choices.find(option=>option.trim()===answer);
  }
  if(!answer||!Number.isInteger(item.position)||item.position<0){
   if(item.required)return null;
   continue;
  }
  answers.push({question:item.name,position:item.position,answer});
 }
 return answers;
}
