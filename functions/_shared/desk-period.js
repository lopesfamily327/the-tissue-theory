const easternDay=new Intl.DateTimeFormat("en-CA",{
 timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit",
});
const easternTime=new Intl.DateTimeFormat("en-GB",{
 timeZone:"America/New_York",hour:"2-digit",minute:"2-digit",hourCycle:"h23",
});

function easternMidnight(date){
 const nominal=Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate());
 // At noon UTC the offset is unambiguous. Correct it at midnight on DST change days.
 let instant=nominal+5*3600000;
 for(let i=0;i<2;i++){
  const [hour,minute]=easternTime.format(new Date(instant)).split(":").map(Number);
  const minutes=hour*60+minute;
  instant-=(minutes>720?minutes-1440:minutes)*60000;
 }
 return instant;
}

export function deskPeriod(value,now=new Date()){
 if(value!=="week"&&value!=="month")return {value:"all",label:"All time",start:null,end:null};
 const parts=Object.fromEntries(easternDay.formatToParts(now).map(({type,value})=>[type,value]));
 const start=new Date(Date.UTC(Number(parts.year),Number(parts.month)-1,Number(parts.day)));
 const end=new Date(start);
 if(value==="week"){
  start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7);
  end.setTime(start.getTime());
  end.setUTCDate(end.getUTCDate()+7);
 }else{
  start.setUTCDate(1);
  end.setUTCMonth(end.getUTCMonth()+1,1);
 }
 return {value,label:value==="week"?"This week":"This month",start:easternMidnight(start),end:easternMidnight(end)};
}

export async function deskTotals(db,period){
 const {start,end}=period;
 const manualBase="SELECT decision,SUM(cents) AS total FROM client_booking_outcomes WHERE decision IN ('check','venmo')";
 const cardBase=`SELECT coalesce(sum(CASE WHEN state='paid' THEN amount ELSE 0 END),0) AS gross,
 coalesce(sum(CASE WHEN state='paid' THEN refunded ELSE 0 END),0) AS refunds,
 (SELECT count(*) FROM client_booking_payments WHERE state!='paid') AS pending
 FROM client_booking_payments p LEFT JOIN client_booking_card_dates d ON p.booking_id=d.booking_id`;
 if(start===null)return Promise.all([
  db.prepare(manualBase+" GROUP BY decision").all(),db.prepare(cardBase).first(),
 ]);
 return Promise.all([
  db.prepare(manualBase+" AND recorded_at>=? AND recorded_at<? GROUP BY decision").bind(start,end).all(),
  db.prepare(cardBase+" WHERE d.received_at>=? AND d.received_at<?").bind(start,end).first(),
 ]);
}
