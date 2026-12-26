const API_BASE = "https://clock-api.aguilar996.workers.dev";  const adminToken = sessionStorage.getItem("clockAdminToken");  if (!adminToken) {   window.location.replace("index.html"); }
const TIME_ZONE = "America/Toronto";
const state = { period: "week", cursor: null, report: null };
const $ = id => document.getElementById(id);
const el = { tabs:[...document.querySelectorAll("[data-period]")], previous:$("previousPeriod"), next:$("nextPeriod"), title:$("periodTitle"), range:$("periodRange"), earned:$("totalEarned"), time:$("totalTime"), count:$("shiftCount"), list:$("shiftList"), status:$("status"), csv:$("downloadCsv") };

function torontoDateKey(date=new Date()) {
  const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:TIME_ZONE,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date).map(x=>[x.type,x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
function utcDate(key){ return new Date(`${key}T12:00:00Z`); }
function key(date){ return date.toISOString().slice(0,10); }
function addDays(date,n){ const d=new Date(date); d.setUTCDate(d.getUTCDate()+n); return d; }
function startFor(period,date=new Date()){
  const d=utcDate(torontoDateKey(date));
  if(period==="week"){ const offset=(d.getUTCDay()+6)%7; return addDays(d,-offset); }
  if(period==="month") return new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1,12));
  return new Date(Date.UTC(d.getUTCFullYear(),0,1,12));
}
function move(date,period,amount){
  const d=new Date(date);
  if(period==="week") return addDays(d,7*amount);
  if(period==="month") return new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+amount,1,12));
  return new Date(Date.UTC(d.getUTCFullYear()+amount,0,1,12));
}
function endExclusive(start,period){ return period==="week"?addDays(start,7):move(start,period,1); }
function fmt(date,opts={month:"short",day:"numeric",year:"numeric"}){ return date.toLocaleDateString("en-CA",{timeZone:"UTC",...opts}); }
function label(start,period){
  if(period==="week") return `${fmt(start)} – ${fmt(addDays(start,6))}`;
  if(period==="month") return fmt(start,{month:"long",year:"numeric"});
  return String(start.getUTCFullYear());
}
function money(cents){ return new Intl.NumberFormat("en-CA",{style:"currency",currency:"CAD"}).format((Number(cents)||0)/100); }
function duration(minutes){ const n=Math.max(0,Number(minutes)||0); return `${Math.floor(n/60)}h ${String(n%60).padStart(2,"0")}m`; }
function esc(v){ return String(v).replace(/[&<>'"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c])); }
function csvCell(v){ const s=String(v??""); return /[",\r\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s; }
function setLoading(v){ el.previous.disabled=v; el.next.disabled=v||state.cursor>=startFor(state.period); el.csv.disabled=v||!state.report; el.tabs.forEach(b=>b.disabled=v); }
function updateHeader(){
  const current=key(state.cursor)===key(startFor(state.period));
  const names={week:"week",month:"month",year:"year"};
  el.title.textContent=current?`This ${names[state.period]}`:`Selected ${names[state.period]}`;
  el.range.textContent=label(state.cursor,state.period);
  el.next.disabled=current;
  el.csv.textContent=`Download selected ${names[state.period]} (CSV)`;
}
async function load(){
  updateHeader(); setLoading(true); el.status.className="status"; el.status.textContent="Loading report…";
  try{
    const url=new URL("/api/report",API_BASE); url.searchParams.set("period",state.period); url.searchParams.set("start",key(state.cursor));
    const r = await fetch(url.toString(), {   headers: {     Authorization: `Bearer ${adminToken}`   } });  if (r.status === 401) {   sessionStorage.removeItem("clockAdminToken");   window.location.replace("index.html");   return; } const text=await r.text(); let data;
    try{data=JSON.parse(text);}catch{throw new Error(`The API returned an invalid response (${r.status}).`);}
    if(!r.ok||!data.ok) throw new Error(data.error||`Unable to load report (${r.status}).`);
    state.report=data; render(data); el.status.textContent="";
  }catch(e){ state.report=null; el.status.className="status error"; el.status.textContent=e.message; el.list.innerHTML='<div class="empty">The report could not be loaded.</div>'; }
  finally{setLoading(false); updateHeader();}
}
function render(r){
  el.earned.textContent=money(r.earningsCents); el.time.textContent=duration(r.totalMinutes); el.count.textContent=String(r.shiftCount);
  el.list.innerHTML=r.breakdown.length?r.breakdown.map(s=>`<article class="shift"><div><strong>${esc(s.label)}</strong><p>${esc(s.subLabel)}</p></div><div class="shift-amount">${money(s.earningsCents)}<p>${duration(s.minutes)}</p></div></article>`).join(""):'<div class="empty">No completed shifts in this period.</div>';
}
function download(){
  const r=state.report;if(!r)return;
  const rows=[["Period",label(state.cursor,state.period)],["Date","Clock in / out and rate","Minutes","Hours","Earnings (CAD)"],...r.breakdown.map(s=>[s.label,s.subLabel,s.minutes,(s.minutes/60).toFixed(2),(s.earningsCents/100).toFixed(2)]),[],["Period total","",r.totalMinutes,(r.totalMinutes/60).toFixed(2),(r.earningsCents/100).toFixed(2)]];
  const blob=new Blob(["\uFEFF"+rows.map(row=>row.map(csvCell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"});
  const href=URL.createObjectURL(blob),a=document.createElement("a");a.href=href;a.download=`workclock-${state.period}-${key(state.cursor)}.csv`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),0);
}
el.tabs.forEach(b=>b.addEventListener("click",()=>{state.period=b.dataset.period;state.cursor=startFor(state.period);el.tabs.forEach(x=>x.setAttribute("aria-selected",String(x===b)));load();}));
el.previous.addEventListener("click",()=>{state.cursor=move(state.cursor,state.period,-1);load();});
el.next.addEventListener("click",()=>{const n=move(state.cursor,state.period,1),max=startFor(state.period);state.cursor=n>max?max:n;load();});
el.csv.addEventListener("click",download);
state.cursor=startFor(state.period);load();
