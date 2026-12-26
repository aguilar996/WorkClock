(() => {
  const token = sessionStorage.getItem('clockAdminToken');
  if (!token) { location.replace('index.html'); return; }
  const C = window.CLOCK_CONFIG;
  const apiBase = C.API_URL.replace(/\/$/, '');
  const $ = id => document.getElementById(id);
  const names = ['Dad', 'Mom', 'Sav'];
  let splits = [60, 30, 10];
  let earningsCents = 0;
  const tz = 'America/Toronto';
  const localParts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone:tz, year:'numeric', month:'2-digit', day:'2-digit' }).formatToParts(new Date()).map(p => [p.type,p.value]));
  const today = new Date(`${localParts.year}-${localParts.month}-${localParts.day}T12:00:00Z`);
  const monday = new Date(today);
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay()+6)%7);
  let cursor = new Date(monday);
  const key = date => date.toISOString().slice(0,10);
  const addDays = (date, days) => { const d = new Date(date); d.setUTCDate(d.getUTCDate()+days); return d; };
  const money = cents => new Intl.NumberFormat(C.locale || 'en-CA',{style:'currency',currency:C.currency || 'CAD'}).format(cents/100);
  const dateLabel = date => date.toLocaleDateString('en-CA',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
  function allocations() {
    // Round first two allocations to cents; give remainder to third to ensure exact total.
    const dad = Math.round(earningsCents * splits[0] / 100);
    const mom = Math.round(earningsCents * splits[1] / 100);
    return [dad, mom, earningsCents - dad - mom];
  }
  function updateSliders() {
    const amounts = allocations();
    const rows = document.querySelectorAll('#paymentRows .row');
    rows.forEach((row, i) => {
      row.querySelector('strong').textContent = `${names[i]} · ${splits[i]}%`;
      row.querySelector('.amount').textContent = money(amounts[i]);
      row.querySelector('input[type="range"]').value = String(splits[i]);
    });
  }
  function render() {
    $('weekLabel').textContent = `${dateLabel(cursor)} – ${dateLabel(addDays(cursor,6))}`;
    $('nextWeek').disabled = cursor >= monday;
    $('totalEarned').textContent = money(earningsCents);
    const amounts = allocations();
    const container = $('paymentRows');
    container.replaceChildren();
    names.forEach((name,i) => {
      const row = document.createElement('div'); row.className='row';
      const head = document.createElement('div'); head.className='row-head';
      const label = document.createElement('strong'); label.textContent = `${name} · ${splits[i]}%`;
      const amount = document.createElement('span'); amount.className='amount'; amount.textContent=money(amounts[i]);
      head.append(label,amount);
      const slider=document.createElement('input'); slider.type='range'; slider.min='0'; slider.max='100'; slider.step='1'; slider.value=String(splits[i]); slider.setAttribute('aria-label',`${name} percentage`);
      slider.addEventListener('input', () => {
        const value = Number(slider.value);
        const others=[0,1,2].filter(j=>j!==i);
        const remaining=100-value;
        const old=splits[others[0]]+splits[others[1]];
        const first=old ? Math.round(remaining*splits[others[0]]/old) : Math.round(remaining/2);
        splits[i]=value; splits[others[0]]=first; splits[others[1]]=remaining-first;
        updateSliders();
      });
      row.append(head,slider); container.append(row);
    });
  }
  async function load() {
    $('status').className='status'; $('status').textContent='Loading weekly earnings…';
    const url=new URL('/api/report',apiBase);
    url.searchParams.set('period','week'); url.searchParams.set('start',key(cursor));
    try {
      const response=await fetch(url,{headers:{Authorization:`Bearer ${token}`}});
      if(response.status===401) { sessionStorage.removeItem('clockAdminToken'); location.replace('index.html'); return; }
      const result=await response.json();
      if(!response.ok || !result.ok) throw new Error(result.error || `Request failed (${response.status})`);
      if(!Number.isSafeInteger(result.earningsCents) || result.earningsCents < 0) throw new Error('Invalid weekly earnings');
      earningsCents=result.earningsCents; $('status').textContent='';
    } catch(error) { earningsCents=0; $('status').className='status error'; $('status').textContent=error.message || 'Unable to load payments'; }
    render();
  }
  $('previousWeek').addEventListener('click',()=>{cursor=addDays(cursor,-7);load();});
  $('nextWeek').addEventListener('click',()=>{if(cursor<monday){cursor=addDays(cursor,7);load();}});
  $('resetSplits').addEventListener('click',()=>{splits=[60,30,10];render();});
  $('paymentsApp').hidden=false;
  load();
})();
