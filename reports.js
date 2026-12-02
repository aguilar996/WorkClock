// If the report page is hosted separately from the Worker, set the Worker URL here.
// Example: const API_BASE = "https://workclock.example.workers.dev";
const API_BASE = "https://clock-api.aguilar996.workers.dev";
const TIME_ZONE = "America/Toronto";
let selectedWeekStart = startOfTorontoWeek(new Date());
let currentReport = null;

const elements = {
  previous: document.querySelector("#previousWeek"), next: document.querySelector("#nextWeek"),
  title: document.querySelector("#weekTitle"), range: document.querySelector("#weekRange"),
  earned: document.querySelector("#totalEarned"), time: document.querySelector("#totalTime"),
  count: document.querySelector("#shiftCount"), list: document.querySelector("#shiftList"),
  status: document.querySelector("#status"), csv: document.querySelector("#downloadCsv")
};

function dateKeyInToronto(date) {
  const parts = new Intl.DateTimeFormat("en-CA", {timeZone: TIME_ZONE, year:"numeric", month:"2-digit", day:"2-digit"}).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}
function startOfTorontoWeek(date) {
  const key = dateKeyInToronto(date);
  const noonUtc = new Date(`${key}T12:00:00Z`);
  const weekday = new Intl.DateTimeFormat("en-US", {timeZone: TIME_ZONE, weekday:"short"}).format(date);
  const dayIndex = {Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6}[weekday];
  noonUtc.setUTCDate(noonUtc.getUTCDate() - ((dayIndex + 6) % 7));
  return noonUtc;
}
function addDays(date, days) { const result = new Date(date); result.setUTCDate(result.getUTCDate()+days); return result; }
function formatDate(date) { return date.toLocaleDateString("en-CA", {timeZone:"UTC", month:"short", day:"numeric", year:"numeric"}); }
function money(cents) { return new Intl.NumberFormat("en-CA", {style:"currency", currency:"CAD"}).format((Number(cents)||0)/100); }
function duration(minutes) { const value=Math.max(0,Number(minutes)||0); return `${Math.floor(value/60)}h ${String(value%60).padStart(2,"0")}m`; }
function escapeHtml(value) { return String(value).replace(/[&<>'"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c])); }
function csvCell(value) { const text=String(value??""); return /[",\r\n]/.test(text) ? `"${text.replace(/"/g,'""')}"` : text; }
function setLoading(loading) { elements.previous.disabled=loading; elements.next.disabled=loading; elements.csv.disabled=loading || !currentReport; }

async function loadWeek() {
  setLoading(true); elements.status.className="status"; elements.status.textContent="Loading week…";
  const start = dateKeyInToronto(selectedWeekStart);
  try {
    const response = await fetch(`${API_BASE}/api/report?period=week&start=${encodeURIComponent(start)}`);
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error || "Unable to load report");
    currentReport=data; render(data); elements.status.textContent="";
  } catch(error) {
    currentReport=null; elements.status.className="status error"; elements.status.textContent=error.message;
    elements.list.innerHTML='<div class="empty">The report could not be loaded.</div>';
  } finally { setLoading(false); }
}
function render(report) {
  const endInclusive=addDays(selectedWeekStart,6);
  const todayStart=startOfTorontoWeek(new Date());
  elements.title.textContent=dateKeyInToronto(selectedWeekStart)===dateKeyInToronto(todayStart)?"This week":"Selected week";
  elements.range.textContent=`${formatDate(selectedWeekStart)} – ${formatDate(endInclusive)}`;
  elements.earned.textContent=money(report.earningsCents); elements.time.textContent=duration(report.totalMinutes); elements.count.textContent=String(report.shiftCount);
  elements.next.disabled = selectedWeekStart >= todayStart;
  elements.list.innerHTML = report.breakdown.length ? report.breakdown.map(shift => `<article class="shift"><div><strong>${escapeHtml(shift.label)}</strong><p>${escapeHtml(shift.subLabel)}</p></div><div class="shift-amount">${money(shift.earningsCents)}<p>${duration(shift.minutes)}</p></div></article>`).join("") : '<div class="empty">No completed shifts in this week.</div>';
}
function downloadCsv() {
  if (!currentReport) return;
  const rows=[["Date","Clock in / out and rate","Minutes","Hours","Earnings (CAD)"], ...currentReport.breakdown.map(s=>[s.label,s.subLabel,s.minutes,(s.minutes/60).toFixed(2),(s.earningsCents/100).toFixed(2)]),[],["Week total","",currentReport.totalMinutes,(currentReport.totalMinutes/60).toFixed(2),(currentReport.earningsCents/100).toFixed(2)]];
  const csv="\uFEFF"+rows.map(row=>row.map(csvCell).join(",")).join("\r\n");
  const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
  const link=document.createElement("a"); link.href=url; link.download=`workclock-${currentReport.periodStart || dateKeyInToronto(selectedWeekStart)}.csv`; document.body.append(link); link.click(); link.remove(); URL.revokeObjectURL(url);
}
elements.previous.addEventListener("click",()=>{selectedWeekStart=addDays(selectedWeekStart,-7);loadWeek();});
elements.next.addEventListener("click",()=>{const candidate=addDays(selectedWeekStart,7);const current=startOfTorontoWeek(new Date());selectedWeekStart=candidate>current?current:candidate;loadWeek();});
elements.csv.addEventListener("click",downloadCsv);
loadWeek();
