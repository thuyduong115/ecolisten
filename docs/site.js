const app = document.querySelector('#app');
const lang = document.querySelector('#language');
let messages, projects, t, map, role = 'resident', stage = 'all', step = 4;
const roles = ['resident','corp','admin'];
const stages = ['all','candidate','operating','under_construction'];
const num = n => n.toLocaleString(lang.value, {maximumFractionDigits: 2});
const pct = n => num(n*100)+'%';
const chip = p => `<i class="${p.stage}"></i>${p.name}`;
const source = p => `<a href="${p.source || 'https://github.com/thuyduong115/ecolisten/blob/main/data/reference/commune_tree_cover.csv'}" target="_blank" rel="noopener">${t.source} ↗</a>`;

function render() {
  if (map) map.remove();
  map = null;
  document.documentElement.lang = lang.value;
  t = messages[lang.value];
  app.innerHTML = `<section class="hero"><small>${t.region} &nbsp; / &nbsp; ${t.tag}</small>
    <h1>${t.hero}</h1><p>${t.intro}</p></section>
    <div class="chooser"><p>${t.demo}</p><nav>${roles.map(r=>
      `<button id="${r}" aria-pressed="${role===r}">${t[r]}</button>`).join('')}</nav></div>
    <section id="view"></section>
    <footer>EcoListen &nbsp; / &nbsp; Đà Nẵng <a href="https://github.com/thuyduong115/ecolisten">${t.code} ↗</a></footer>`;
  roles.forEach(r => document.getElementById(r).onclick = () => {role=r; render();});
  const view = document.querySelector('#view');
  ({resident: residentView, corp: decisionView, admin: reviewView})[role](view);
}

// Natural Earth 1:10m countries, roads and rivers clipped to the region.
// Commune labels use the same public reference table as the project export.
let regionalData;
async function fallback(target, tiles, status) {
  target.removeLayer(tiles);
  target.attributionControl.addAttribution('<a href="https://www.naturalearthdata.com/">Natural Earth</a> · HDX');
  try {
    regionalData ??= fetch('./region.json').then(r=>r.json());
    const data = await regionalData;
    if (target !== map) return;
    target.getContainer().style.background='#c6e3ed';
    const layer = (key,style) => L.geoJSON(data[key], {interactive:false,style}).addTo(target);
    layer('admin_0_countries',{color:'#91a885',weight:1.4,fillColor:'#e6efdc',fillOpacity:1});
    layer('roads',{color:'#fff',weight:1.6});
    layer('rivers_lake_centerlines',{color:'#7fbedb',weight:1.7});
    const labels=L.layerGroup().addTo(target);
    function labelPlaces(){
      labels.clearLayers();
      const used=[];
      // Leave room around each label, even on small screens.
      for(const [name,lat,lon] of data.labels){
        const pos=target.latLngToLayerPoint([lat,lon]);
        if(used.some(q=>Math.abs(q.x-pos.x)<100 && Math.abs(q.y-pos.y)<42)) continue;
        used.push(pos);
        const icon=L.divIcon({className:'place',html:name,iconSize:[100,18],iconAnchor:[50,-12]});
        L.marker([lat,lon],{icon,interactive:false,keyboard:false,zIndexOffset:-1000}).addTo(labels);
      }
    }
    target.on('zoomend',labelPlaces);
    labelPlaces();
    status.textContent=t.fallback;
  } catch {
    regionalData = null;
    status.textContent=t.offline;
  }
}

function residentView(view) {
  const list = projects.filter(p => stage==='all'||p.stage===stage);
  view.innerHTML = `<h2>${t.map}</h2><div class="filters">${stages.map(s =>
    `<button data-filter="${s}" aria-pressed="${s===stage}"><i class="${s}"></i>${t[s]} · ${s==='all'?42:projects.filter(p=>p.stage===s).length}</button>`).join('')}</div>
    <p>${t.note}</p><div class="atlas"><div id="map"></div><div class="list">${list.map((p,i)=>
    `<button class="plant" data-id="${i}"><b>${chip(p)}</b> <span>${num(p.mw)} MW</span><small>${p.places} · ${t[p.precision]}</small></button>`).join('')}</div></div><p id="tileStatus" role="status"></p>`;
  view.querySelectorAll('[data-filter]').forEach(el=>el.onclick=()=>{stage=el.dataset.filter;render();});
  map = L.map('map',{scrollWheelZoom:false, attributionControl:false});
  L.control.attribution({prefix:false}).addTo(map);
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
    maxZoom:19, attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);
  const status=view.querySelector('#tileStatus');
  tiles.once('tileerror',()=>{if(map?.hasLayer(tiles)) fallback(map,tiles,status);});
  map.fitBounds(list.map(p=>p.point),{padding:[24,24]});
  const groups = new Map();
  list.forEach(p=>{
    const key = p.point.join(',');
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(p);
  });
  const pins = new Map();
  for (const group of groups.values()) {
    const p=group[0];
    const icon=L.divIcon({className:'pin '+(group.length>1?'multi':p.stage),
      iconSize:group.length>1?[26,26]:[18,18],html:group.length>1?String(group.length):''});
    const pin=L.marker(p.point,{icon,title:group.map(q=>q.name).join(', ')}).addTo(map);
    pin.bindPopup(group.map(q=>`<div class="info"><b>${chip(q)} · ${num(q.mw)} MW</b><br>${t[q.stage]} · ${q.places}<br>${t[q.precision]} · ${source(q)}</div>`).join(''),{maxHeight:200});
    group.forEach(q=>pins.set(q,pin));
  }
  view.querySelectorAll('.plant').forEach(btn=>btn.onclick=()=>{
    const p=list[btn.dataset.id];
    map.setView(p.point,11,{animate:false});
    pins.get(p).openPopup();
    if(innerWidth<760) view.querySelector('#map').scrollIntoView({block:'center'});
  });
}

function decisionView(view) {
  const rows=projects.filter(p=>p.stage==='candidate').sort((a,b)=>b.equal-a.equal);
  view.innerHTML=`<h2>${t.compare} · 211 MW</h2><p>${t.advice}</p>${rows.map(p=>
    `<details><summary><b>${p.name} · ${num(p.mw)} MW</b>
    <span class="${p.reserve?'avoid':'survey'}">${p.reserve?t.avoid:t.survey}</span></summary>
    <p>${p.places} · ${t.tree} ${num(p.tree)}% · ${t.cum} ${num(p.cumMW)} MW</p>
    <p>${t.sensitivity} <b>${pct(p.equal)}</b> &nbsp; (5–95%: ${pct(p.smin)} – ${pct(p.smax)})</p>
    <p>${p.reserve?t.reserve+'. ':''}${t.missing} ${source(p)}</p></details>`).join('')}`;
}

function reviewView(view) {
  const current = step || 4;
  const next = {4:'confirm',5:'field',6:'finish'}[step];
  view.innerHTML=`<h2>${t.review} <span class="avoid">${t.sim}</span></h2><p>${t.notice}</p>
    <div class="flow"><ol>${t.steps.split(';').map((s,i)=>
      `<li data-step="${i+1}" ${i+1===current?'aria-current="step"':''} class="${i<current?'done':''}"><b>${i+1}</b>${s}</li>`).join('')}</ol>
    <div class="actions" aria-live="polite"><small>EL-001 · ${t.sim}</small>
    <h2>${step?t.steps.split(';')[step-1]:t.closed}</h2>
    ${next?`<button id="advance">${t[next]}</button>`:''}
    ${step===4?`<button id="false">${t.false}</button>`:''}
    ${step===6?`<button id="unclear">${t.unclear}</button>`:''}
    <button id="reset">↻ ${t.reset}</button></div></div>`;
  view.querySelectorAll('button').forEach(b=>b.onclick=()=>{
    step=({advance:step+1,reset:4,false:0,unclear:4})[b.id];
    reviewView(view);
  });
}

async function start() {
  lang.disabled=true;
  try {
    [messages,projects]=await Promise.all(['messages','projects'].map(async file=>{
      const res=await fetch('./'+file+'.json?v=2');
      if(!res.ok) throw Error(file);
      return res.json();
    }));
    lang.onchange=render;
    lang.disabled=false;
    render();
  } catch(e) {
    app.textContent=messages?.[lang.value]?.error || 'EcoListen · '+e.message;
    console.error(e);
  }
}
start();
