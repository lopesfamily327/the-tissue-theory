export function questions(event,row,live=true){
 let sentEnhancement=false;
 const answers=[];
 for(const question of event.custom_questions||[]){
  if(!question.enabled)continue;
  const label=question.name.trim().toLowerCase();
  let value;
  if(label==="first name")value=row.first_name;
  else if(label==="last name")value=row.last_name;
  else if(label==="email")value=row.email;
  else if(label==="phone number")value=row.phone;
  else if(label==="is this your first visit?")value=row.first_visit==="yes"?"Yes":"No";
  else if(label.startsWith("what are your main goals"))value=row.goal;
  else if(label.startsWith("please provide 24 hours"))value="I have read and agree to the cancellation policy.";
  else if(label==="which enhancement would you prefer?")value=row.enhancement;
  else if(!live&&label==="please share anything that will help prepare for our meeting."){
   value=["Fictional sandbox rehearsal.", "First visit: "+(row.first_visit==="yes"?"Yes":"No")+".",
    row.goal&&"Goal: "+row.goal+".",row.enhancement&&"Enhancement: "+row.enhancement+".",
    "Cancellation policy accepted."].filter(Boolean).join(" ");
  }
  else if(!question.required)continue;
  if(value&&question.answer_choices?.length)value=question.answer_choices.find(choice=>choice.trim()===value);
  if(!value||!Number.isInteger(question.position)||question.position<0){
   if(question.required)throw Error("Required Calendly question changed");
   continue;
  }
  if(answers.some(item=>item.position===question.position))throw Error("Duplicate question position");
  if(row.enhancement&&value.includes(row.enhancement)&&
   (label==="which enhancement would you prefer?"||(!live&&label==="please share anything that will help prepare for our meeting.")))sentEnhancement=true;
  answers.push({question:question.name,answer:value,position:question.position});
 }
 if(row.enhancement&&!sentEnhancement)throw Error("Calendly enhancement unavailable");
 return answers;
}
