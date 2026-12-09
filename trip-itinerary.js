
'use strict';
/* Adaptive day routing without changing the shared Google Sheet.
   Draft order changes persist on this device only. */
(function(){
 const days=[...(window.TRIP_BANGKOK_DAYS||[]),...(window.TRIP_DAYS||[])];
 const DRAFT_KEY='thailand-living-map:itinerary-draft:v1';
 const params=new URLSearchParams(location.search);
 let mode=['itinerary','calendar'].includes(params.get('view'))?'itinerary':'explore';
 let itineraryView=['timeline','all'].includes(params.get('panel'))?params.get('panel'):'map';
 let calendarDate=Math.max(6,Math.min(16,Math.trunc(Number(params.get('date'))||0)||7));
 const linkedDay=days.find(d=>d.id===params.get('day'));
 if(!params.get('date'))calendarDate=Number(linkedDay?.date.match(/Jan (\d+)/)?.[1])||(params.get('tripCity')==='Chiang Mai'?13:7);
 let tripCity=linkedDay?.city||(params.get('tripCity')==='Chiang Mai'?'Chiang Mai':'Bangkok');
 let day=params.get('day')==='all'?'all':linkedDay?.id||days.find(d=>d.city===tripCity)?.id||'all';
 let showNear=true, radiusKm=3, drafts={};
 const auxMarkers=new Set();
 try{const saved=JSON.parse(localStorage.getItem(DRAFT_KEY)||'{}');if(saved&&typeof saved==='object')drafts=saved;}catch{}
 let explorer={city:'All',category:'All',query:'',favoritesOnly:false};
 const lookup=id=>state.places.find(p=>String(p.id)===String(id));
 const byDay=id=>days.find(d=>d.id===id)||(id==='extra-'+calendarDate?calendarDay():null);
 const escapeText=s=>esc(String(s||''));
 const valid=p=>p&&coords(p);
 const point=p=>[Number(p.lat),Number(p.lng)];
 const dayIds=d=>{
  const original=d.stops||[];
  const candidate=Array.isArray(drafts[d.id])?drafts[d.id]:original;
  return [...new Set(candidate.filter(id=>typeof id==='string' && (original.includes(id)||!!lookup(id))))];
 };
 const cityDays=()=>days.filter(d=>d.city===tripCity);
 const activeDays=()=>day==='all'?cityDays():[byDay(day)].filter(d=>d&&d.city===tripCity);
 const distanceKm=(a,b)=>{
  const r=Math.PI/180,dlat=(Number(b.lat)-Number(a.lat))*r,dlng=(Number(b.lng)-Number(a.lng))*r;
  const x=Math.sin(dlat/2)**2+Math.cos(Number(a.lat)*r)*Math.cos(Number(b.lat)*r)*Math.sin(dlng/2)**2;
  return 12742*Math.asin(Math.min(1,Math.sqrt(x)));
 };
 const fmtDist=v=>v<1?Math.round(v*1000)+' m':v.toFixed(1)+' km';
 const persist=()=>{
  try{localStorage.setItem(DRAFT_KEY,JSON.stringify(drafts));}catch(e){console.warn('Itinerary changes not saved',e);}
 };
 function setUrl(){
  try{const url=new URL(location.href);url.searchParams.delete('day');url.searchParams.delete('tripCity');if(mode==='itinerary'){url.searchParams.set('view','itinerary');url.searchParams.set('date',calendarDate);url.searchParams.set('panel',itineraryView);}else{url.searchParams.delete('date');url.searchParams.delete('view');url.searchParams.delete('panel');}history.replaceState(null,'',url);}catch(e){}
 }
 function syncItineraryDate(){const d=calendarDay();tripCity=calendarCity();day=d?.id||'unassigned';}
 function setItineraryView(next){
  itineraryView=['timeline','all'].includes(next)?next:'map';
  const panel=$('itinerary-timeline'),open=mode==='itinerary'&&itineraryView!=='map';
  panel.hidden=!open;document.body.classList.toggle('timeline-mode',open);
  if(mode==='itinerary'){
   const b=$('discover-toggle');b.querySelector('.discover-button-label').textContent=open?'MAP':'LIST';b.setAttribute('aria-label',open?'Return to itinerary map':'Open itinerary list');b.setAttribute('aria-expanded','false');
   b.querySelector('svg').innerHTML=open?'<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15"/>':'<path d="M8 5h13M8 12h13M8 19h13"/><circle cx="3" cy="5" r="1"/><circle cx="3" cy="12" r="1"/><circle cx="3" cy="19" r="1"/>';
  }else{
   $('discover-toggle').querySelector('svg').innerHTML='<circle cx="10.8" cy="10.8" r="6.7"/><path d="m16 16 5 5"/>';
  }
  $('calendar-strip').querySelectorAll('[data-itinerary-view]').forEach(b=>{const on=b.dataset.itineraryView===itineraryView;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});
  if(!open&&map)requestAnimationFrame(()=>map.invalidateSize({pan:false}));
  setUrl();
 }
 function switchItineraryView(next){
  closeDetails();setDiscoverOpen(false);setItineraryView(next);
  $('itinerary-timeline').scrollTop=0;render(true);
 }
 function overviewHtml(){
  const sections=Array.from({length:11},(_,i)=>{
   const n=i+6,d=days.find(x=>new RegExp('Jan '+n+'(?:\\D|$)').test(x.date))||{id:'extra-'+n,city:n>=13?'Chiang Mai':'Bangkok',short:'Open day',stops:[],color:'#7655ED'};
   const names=dayIds(d).map(lookup).filter(Boolean);
   const ev=calendarEvents.filter(e=>n>=e.from&&n<=e.to&&e.city===d.city);
   const label=new Date(Date.UTC(2027,0,n)).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
   return '<article class="overview-day"><button type="button" class="overview-day-head" data-open-date="'+n+'"><span class="overview-date" style="--route-color:'+d.color+'">'+n+'</span><span><strong>'+escapeText(label)+' · '+escapeText(d.city)+'</strong><small>'+escapeText(d.short)+' · '+names.length+' stops</small></span><span aria-hidden="true">›</span></button>'+
    (names.length?'<ol>'+names.map(p=>'<li>'+escapeText(p.name)+'</li>').join('')+'</ol>':'<p class="overview-empty">No planned stops yet</p>')+
    (ev.length?'<details class="overview-events"><summary>'+ev.length+' events & exhibitions</summary>'+ev.map(e=>'<p><strong>'+escapeText(e.title)+'</strong><br>'+escapeText(e.when)+'</p>').join('')+'</details>':'')+'</article>';
  }).join('');
  return '<div class="cal-heading"><h2>Full trip itinerary</h2><p>Jan 6–16, 2027 · Bangkok & Chiang Mai</p></div><p class="cal-note">Select any day to open its editable timeline.</p>'+sections;
 }
 function selectCalendarDate(n){
  if(!Number.isInteger(n)||n<6||n>16)return;
  calendarDate=n;syncItineraryDate();closeDetails();setDiscoverOpen(false);
  if(itineraryView==='all')setItineraryView('timeline');
  $('itinerary-timeline').scrollTop=0;render();
  const button=$('calendar-strip').querySelector('[data-cal-date="'+n+'"]');
  const scroller=$('calendar-strip').querySelector('.calendar-days');
  if(button&&scroller)scroller.scrollLeft=Math.max(0,button.offsetLeft-scroller.offsetLeft-(scroller.clientWidth-button.offsetWidth)/2);
 }
 function findNearby(){
  if(!showNear||!state.places.length)return [];
  const chosen=activeDays().flatMap(d=>dayIds(d)).map(lookup).filter(valid);
  const selected=new Set(chosen.map(p=>String(p.id)));
  if(!chosen.length)return [];
  return state.places.filter(p=>p.city===tripCity&&valid(p)&&!selected.has(String(p.id))).map(p=>{
   let distance=Infinity,anchor=null;
   for(const main of chosen){const next=distanceKm(p,main);if(next<distance){distance=next;anchor=main;}}
   const scheduled=cityDays().find(d=>dayIds(d).includes(p.id));
   return {p,distance,anchor,scheduled:scheduled?.id||''};
  }).filter(x=>x.distance<=radiusKm).sort((a,b)=>a.distance-b.distance||a.p.name.localeCompare(b.p.name)).slice(0,day==='all'?32:24);
 }
 function addToDay(id){
  const d=calendarDay(),p=lookup(id);
  if(!d||!p)return;
  const ids=dayIds(d);
  if(ids.includes(id))return;
  // Insert near the nearest already-planned stop instead of appending at random.
  let at=ids.length-1,closest=Infinity;
  ids.forEach((sid,i)=>{const s=lookup(sid);if(!valid(s)||!valid(p))return;const dist=distanceKm(s,p);if(dist<closest){closest=dist;at=i;}});
  ids.splice(Math.max(0,at+1),0,id);
  drafts[d.id]=ids;persist();closeDetails();render();
 }
 function skipFromDay(id,did){
  const d=byDay(did||day)||calendarDay();if(!d)return;
  drafts[d.id]=dayIds(d).filter(x=>x!==id);persist();closeDetails();render();
 }
 function resetDraft(){
  for(const d of activeDays())delete drafts[d.id];
  persist();closeDetails();render();
 }
 function popup(p,kind,index,number,fromDay){
  const tag=kind==='primary'?'Planned stop '+number:'Nearby alternative';
  return '<div class="popup trip-popup"><strong>'+escapeText(p.name)+'</strong><small>'+escapeText(tag)+'</small><p>'+escapeText(p.highlights)+'</p><div class="trip-popup-actions">'+
   (kind==='aux'&&day!=='all'?'<button type="button" data-trip-add="'+escapeText(p.id)+'">Add to today</button>':'')+
   '<button type="button" data-trip-focus="'+escapeText(p.id)+'">Place details &amp; Maps</button></div></div>';
 }
 // Render the category glyph and sequence badge inside a single SVG so
 // legacy pin CSS cannot hide the number or displace the glyph.
 function orderedPin(p,color,label,event=false,optional=false){
  const primary=cats(p)[0]||'All';
  const glyph=symbolSVG(primary,22).replace('<svg class="category-icon"', '<svg x="11" y="10" style="display:block;overflow:visible;color:#fff;stroke:#fff"');
  const badge=String(label);
  const badgeR=badge.length>1?10:9;
  const html='<svg class="route-glyph-svg" style="display:block;width:44px;height:52px;overflow:visible;filter:drop-shadow(0 3px 4px rgba(15,26,64,.30))" viewBox="0 0 44 52" width="44" height="52" aria-hidden="true" focusable="false">'+
    '<path d="M22 2.8C11.4 2.8 3.9 10.4 3.9 21c0 11.9 12.8 23.5 18.1 28.2C27.3 44.5 40.1 32.9 40.1 21 40.1 10.4 32.6 2.8 22 2.8Z" fill="'+color+'" stroke="#fff" stroke-width="2.6" stroke-linejoin="round"/>'+
    glyph+
    '<circle cx="35" cy="9" r="'+badgeR+'" fill="'+(optional?'#fff':'#182440')+'" stroke="'+(optional?color:'#fff')+'" stroke-width="1.5"/>'+
    '<text x="35" y="9.4" text-anchor="middle" dominant-baseline="central" style="font:800 '+(badge.length>1?'9':'11')+'px DM Sans,Arial,sans-serif;fill:'+(optional?'#182440':'#fff')+';stroke:none;display:block;opacity:1">'+escapeText(badge)+'</text>'+
    (event&&!optional?'<circle cx="7" cy="32" r="7.2" fill="#fff" stroke="#7655ed" stroke-width="1.4"/><path d="M7 28v4l2.6 1.7" fill="none" stroke="#7655ed" stroke-width="1.6" stroke-linecap="round"/>':'')+
    '</svg>';
  return L.divIcon({html,className:'map-marker map-glyph-marker ordered-route-pin',iconSize:[44,52],iconAnchor:[22,49]});
 }
 function putMarker(p,kind,d,index,number,hasEvent=false){
  if(!valid(p))return;
  let marker;
  if(kind==='primary'){
   const icon=orderedPin(p,d.color,number,hasEvent);
   marker=L.marker(point(p),{icon,zIndexOffset:1100,title:number+'. '+p.name+(hasEvent?' · calendar event':''),alt:number+'. '+p.name}).addTo(markers);
  }else{
   const dark=document.documentElement.dataset.uiTheme==='night';
   marker=L.circleMarker(point(p),{radius:6,color:dark?'#9ba9c8':'#8897b4',weight:2,opacity:1,fillColor:dark?'#15233f':'#fff',fillOpacity:1}).addTo(markers);
   auxMarkers.add(marker);
  }
  marker.bindPopup(popup(p,kind,index,number,d?.id));
  marker.on('click',()=>{focus(p.id);marker.closePopup();});
  if(!markerById.has(p.id)||kind==='primary')markerById.set(p.id,marker);
 }
 function moveStop(id,target){
  const d=calendarDay(),ids=dayIds(d),from=ids.indexOf(id);
  if(from<0||target<0||target>=ids.length||from===target)return;
  ids.splice(target,0,ids.splice(from,1)[0]);drafts[d.id]=ids;persist();render(true);
 }
 function travelConnector(a,b,d){
  if(!valid(a)||!valid(b))return '<div class="leg-connector">Route not mapped</div>';
  const km=distanceKm(a,b),walk=km<1.1,city=d.city==='Bangkok',mode=walk?'walking':city&&km<8?'transit':'driving';
  const hint=walk?'Walk':city&&km<8?'Check BTS / MRT or Grab':'Grab / taxi';
  const orig=point(a).join(','),dest=point(b).join(',');
  const base='https://www.google.com/maps/dir/?api=1&origin='+encodeURIComponent(orig)+'&destination='+encodeURIComponent(dest)+'&travelmode=';
  // Only reuse original travel notes when the original adjacent pair still matches.
  const i=d.stops.indexOf(b.id),original=i>0&&d.stops[i-1]===a.id?d.transfers[i]:'';
  return '<details class="leg-connector"><summary><span class="leg-dots">⋮</span><span>'+hint+' <span class="leg-distance">· '+fmtDist(km)+' straight line</span></span><span class="leg-chevron">›</span></summary><div class="leg-expanded">'+(original?'<p>Original draft: '+escapeText(original)+'</p>':'')+'<p>Open live directions for actual route and travel time.</p><a href="'+base+'walking" target="_blank" rel="noopener">Walk ↗</a> <a href="'+base+'transit" target="_blank" rel="noopener">Transit ↗</a> <a href="'+base+'driving" target="_blank" rel="noopener">Car / Grab route ↗</a></div></details>';
 }
 function listOneDay(d){
  const ids=dayIds(d),available=ids.map(lookup).filter(Boolean);
  return '<div class="route-edit-head"><span>'+escapeText(d.short||'Daily route')+'</span><small>Drag to reorder</small></div>'+
   '<div class="route-list">'+
   available.map((p,i)=>{
    const id=String(p.id),idx=ids.indexOf(id),events=calendarList().filter(e=>{const ep=calendarPlace(e);return ep&&String(ep.id)===id;});
    return (i?travelConnector(available[i-1],p,d):'')+
    '<article class="route-edit-card" data-route-id="'+escapeText(id)+'"><div class="route-card-row"><button class="route-drag" type="button" aria-label="Drag '+escapeText(p.name)+' to reorder" title="Drag to reorder">⠿</button><span class="route-order" style="--route-color:'+d.color+'">'+(idx+1)+'</span><button class="route-place" type="button" data-trip-focus="'+escapeText(id)+'"><strong>'+escapeText(p.name)+'</strong><small>'+escapeText(cats(p)[0]||p.location_type)+'</small></button><span class="route-glyph">'+symbolSVG(cats(p)[0]||'All',20)+'</span></div>'+
    events.map(e=>'<div class="route-event-time">'+escapeText(e.kind==='timed'?'Fixed time · '+e.when:e.when)+'</div>').join('')+
    '<details class="route-card-details"><summary>Options</summary><p>'+escapeText(p.highlights||'')+'</p><div class="route-actions"><button type="button" data-route-move="'+escapeText(id)+'" data-route-dir="-1" '+(idx===0?'disabled':'')+'>↑ Earlier</button><button type="button" data-route-move="'+escapeText(id)+'" data-route-dir="1" '+(idx===ids.length-1?'disabled':'')+'>↓ Later</button><button type="button" data-trip-skip="'+escapeText(id)+'" data-trip-skip-day="'+d.id+'">Remove</button></div></details></article>';
   }).join('')+
   '</div>'+(!available.length?'<p class="cal-note">An open day. Add a location to start your route.</p>':'')+
   '<details class="route-add"><summary>＋ Add location</summary><label class="route-search-label">Search saved places<input id="route-search" type="search" placeholder="Search '+escapeText(d.city)+'…" autocomplete="off"></label><div id="route-search-results"></div></details>'+
   (d.wellness?'<details class="route-card-details route-evening"><summary>Optional evening idea</summary><p>'+escapeText(d.wellness)+'</p></details>':'');
 }
 function searchRoutePlaces(query=''){
  const d=calendarDay(),el=$('route-search-results');if(!el)return;
  const selected=new Set(dayIds(d));const q=query.trim().toLowerCase();
  const matches=state.places.filter(p=>p.city===d.city&&!selected.has(String(p.id))&&String(p.name+' '+p.categories).toLowerCase().includes(q)).slice(0,20);
  el.innerHTML=matches.length?matches.map(p=>'<button class="route-search-item" type="button" data-trip-add="'+escapeText(p.id)+'"><span>'+escapeText(p.name)+'</span><span>＋</span></button>').join(''):'<p class="cal-note">No matching saved places.</p>';
 }
 function wireRouteDrag(panel){
  let drag=null,frame=0;
  const clear=()=>{if(frame)cancelAnimationFrame(frame);frame=0;if(drag){drag.card.classList.remove('route-dragging');drag.target?.classList.remove('route-drop');}drag=null;};
  function scrollTick(){if(!drag)return;const bounds=panel.getBoundingClientRect();if(drag.y<bounds.top+110)panel.scrollTop-=8;else if(drag.y>bounds.bottom-55)panel.scrollTop+=8;frame=requestAnimationFrame(scrollTick);}
  panel.addEventListener('pointerdown',e=>{
   const handle=e.target.closest('.route-drag');if(!handle||e.button!==0)return;
   const card=handle.closest('[data-route-id]');drag={card,handle,id:card.dataset.routeId,pointer:e.pointerId,y:e.clientY,target:null};
   handle.setPointerCapture(e.pointerId);card.classList.add('route-dragging');frame=requestAnimationFrame(scrollTick);e.preventDefault();
  });
  panel.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.pointer)return;drag.y=e.clientY;const cards=[...panel.querySelectorAll('[data-route-id]')];const target=cards.reduce((best,c)=>Math.abs(c.getBoundingClientRect().top+c.offsetHeight/2-e.clientY)<Math.abs(best.getBoundingClientRect().top+best.offsetHeight/2-e.clientY)?c:best,cards[0]);if(target!==drag.target){drag.target?.classList.remove('route-drop');drag.target=target;if(target!==drag.card)target.classList.add('route-drop');}});
  panel.addEventListener('pointerup',e=>{if(!drag||e.pointerId!==drag.pointer)return;const id=drag.id,target=drag.target?.dataset.routeId;clear();if(target&&target!==id)moveStop(id,dayIds(calendarDay()).indexOf(target));});
  panel.addEventListener('pointercancel',clear);
  panel.addEventListener('lostpointercapture',clear);
 }
 function alternativesHtml(nearby){
  if(!showNear)return '';
  return '<details class="trip-alternatives"><summary><span>NEARBY OPTIONS</span><span class="trip-alts-count">'+nearby.length+'</span></summary><div class="trip-alternatives-inner">'+
    (nearby.length?nearby.map(x=>'<article class="trip-option"><span class="trip-alt-marker"></span>'+
     '<div class="trip-stop-main" role="button" tabindex="0" data-trip-focus="'+escapeText(x.p.id)+'">'+
     '<strong>'+escapeText(x.p.name)+'</strong>'+
     '<small>'+escapeText(fmtDist(x.distance))+' straight line from '+escapeText(x.anchor.name)+'</small></div>'+
     (day!=='all'?'<button type="button" data-trip-add="'+escapeText(x.p.id)+'">+ ADD</button>':'')+
     '</article>').join(''):'<div class="empty">No mapped alternatives at this distance. Increase the radius in Route options.</div>')+
     '<p class="trip-hint">Nearby distance is straight-line, not driving distance.</p></div></details>';
 }
 function renderTripMode(preserveView=false){return mode==='itinerary'?renderCalendar(preserveView):false;}
 window.renderTripMode=renderTripMode;
 function setMode(next){
  if(!['explore','itinerary'].includes(next)||next===mode)return;
  if(next!=='explore'){
   if(mode==='explore')explorer={city:state.city,category:state.category,query:state.query,favoritesOnly:state.favoritesOnly};
   mode=next;
  }else{
   mode='explore';
   state.city=explorer.city;state.category=explorer.category;state.query=explorer.query;state.favoritesOnly=explorer.favoritesOnly;
   $('place-search').value=explorer.query;
   document.querySelectorAll('button[data-city]').forEach(b=>{const active=b.dataset.city===state.city;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
  }
  document.body.classList.toggle('itinerary-mode',mode!=='explore');
  document.body.classList.toggle('calendar-mode',mode==='itinerary');
  $('calendar-strip').hidden=mode!=='itinerary';
  setDiscoverOpen(false);
  if(typeof updateDiscoverLabel==='function')updateDiscoverLabel();
  $('trip-day-picker').hidden=true;
  $('trip-controls').hidden=true;
  if(mode==='itinerary')syncItineraryDate();
  setItineraryView(itineraryView);
  document.querySelectorAll('#mode-picker button[data-mode]').forEach(b=>{const selected=b.dataset.mode===mode;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected));});
  const title=document.querySelector('#drawer-grab .grab-copy strong');if(title)title.textContent=mode==='itinerary'?'YOUR ROUTE':'DISCOVER ↗';
  closeDetails();setUrl();render();
 }
 function selectDay(id){if(id!=='all'&&(!byDay(id)||byDay(id).city!==tripCity))return;day=id;closeDetails();setUrl();render();}
 function setTripCity(city){
  if(!['Bangkok','Chiang Mai'].includes(city)||city===tripCity)return;
  tripCity=city;
  day=cityDays()[0]?.id||'all';
  closeDetails();renderDayPicker();setUrl();render();
 }
 function renderDayPicker(){
  const nav=$('trip-day-picker');
  nav.innerHTML='<div class="trip-city-switch" role="group" aria-label="Itinerary city">'+
    ['Bangkok','Chiang Mai'].map(city=>'<button type="button" data-trip-city="'+city+'" class="'+(city===tripCity?'active':'')+'" aria-pressed="'+(city===tripCity)+'">'+city+'</button>').join('')+
    '</div><div class="trip-day-scroll" role="group" aria-label="'+tripCity+' itinerary days">'+
    cityDays().map(d=>'<button type="button" data-day="'+d.id+'" class="'+(d.id===day?'active':'')+'" aria-pressed="'+(d.id===day)+'">Day '+(d.number||d.id)+'</button>').join('')+
    '<button type="button" data-day="all" class="'+(day==='all'?'active':'')+'" aria-pressed="'+(day==='all')+'">All</button></div>';
 }
 function tripClick(e){
  const add=e.target.closest('[data-trip-add]');if(add){e.preventDefault();e.stopPropagation();addToDay(add.dataset.tripAdd);return;}
  const skip=e.target.closest('[data-trip-skip]');if(skip){e.preventDefault();e.stopPropagation();skipFromDay(skip.dataset.tripSkip,skip.dataset.tripSkipDay);return;}
  const focusButton=e.target.closest('[data-trip-focus]');if(focusButton){focus(focusButton.dataset.tripFocus);return;}
 }

 // Date-aware map mode. No change to the existing itinerary or shared place feed.
 const calendarEvents=[
  {id:'bab',city:'Bangkok',from:6,to:12,title:'Angels & Mara — Bangkok Art Biennale',venue:'BACC and other venues',when:'Oct 29 – Feb 28 · venue hours vary',kind:'exhibition',place:'bkk-bab-bacc',source:'https://www.bkkartbiennale.com/press/bangkok-art-biennale-angels-and-mara',note:'Multi-venue exhibition. BACC is the representative map pin; check the official venue schedule.'},
  {id:'bright',city:'Bangkok',from:6,to:10,title:'Bright at Midnight',venue:'Bangkok Kunsthalle',when:'Ends Jan 10 · check gallery hours',kind:'exhibition',match:'Bangkok Kunsthalle',source:'https://www.bangkokartcity.org/discover-detail/bright-at-midnight',note:'Bas Jan Ader exhibition. Closing January 10.'},
  {id:'ballet',city:'Bangkok',from:9,to:10,title:'Ballet Soundtrack Show',venue:'Muangthai Rachadalai Theatre',when:'18:30–20:30 · ticketed',kind:'timed',match:'Muangthai Rachadalai Theatre',source:'https://balletsoundtrackshow.com/bangkok',note:'Organizer’s Bangkok booking page lists Jan 9 and 10; reconfirm before purchasing.'},
  {id:'forming',city:'Bangkok',from:13,to:13,title:'Forming Forces — opening reception',venue:'West Eden, Sukhumvit 31',when:'18:00–21:00 · Bangkok',kind:'timed',match:'West Eden',source:'https://www.westedenbkk.com/exhibitions/forming-forces/',note:'Outside the current Chiang Mai route; only relevant if plans change.'},
  {id:'bosang',city:'Chiang Mai',from:15,to:16,title:'Bo Sang Umbrella Festival',venue:'Bo Sang Village',when:'Jan 15–17 expected · time TBA',kind:'tentative',place:'cm-bosangfestival',source:'https://thailandwhatson.com/events/bo-sang-umbrella-festival-2027/',note:'Expected dates, not yet officially confirmed. Check departure timing on Jan 16.'}
 ];
 const calendarDay=()=>days.find(d=>new RegExp('Jan '+calendarDate+'(?:\\D|$)').test(d.date))||{id:'extra-'+calendarDate,city:calendarDate>=13?'Chiang Mai':'Bangkok',date:'Jan '+calendarDate,number:calendarDate-6,short:'Open day',color:'#7655ED',stops:[],transfers:[]};
 const calendarCity=()=>calendarDay()?.city||(calendarDate>=13?'Chiang Mai':'Bangkok');
 const calendarList=()=>calendarEvents.filter(e=>calendarDate>=e.from&&calendarDate<=e.to);
 const calendarPlace=e=>lookup(e.place)||state.places.find(p=>e.match&&p.city===e.city&&String(p.name).toLowerCase().includes(e.match.toLowerCase()));
 function eventPin(e,p,label){
  if(!valid(p))return;
  const col=e.kind==='timed'?'#e34e97':e.kind==='tentative'?'#d89945':'#7655ed';
  const icon=orderedPin(p,col,label,true,true);
  L.marker(point(p),{icon,zIndexOffset:1050,title:e.title}).addTo(markers).on('click',()=>{closeDetails();switchItineraryView('timeline');requestAnimationFrame(()=>$('cal-event-'+e.id)?.scrollIntoView({block:'nearest'}));});
 }
 function renderCalendar(preserveView=false){
  if(!map||!markers)return true;
  syncItineraryDate();
  const d=calendarDay(),city=calendarCity(),events=calendarList().slice().sort((a,b)=>(a.kind==='timed'?0:1)-(b.kind==='timed'?0:1)||a.when.localeCompare(b.when));
  const planned=d?dayIds(d).map(lookup).filter(Boolean):[];
  const eventNumber=e=>{const p=calendarPlace(e);const i=p?planned.findIndex(x=>String(x.id)===String(p.id)):-1;return i>=0?String(i+1):'E'+(events.indexOf(e)+1);};
  const mapped=planned.filter(valid),points=mapped.map(point);
  markers.clearLayers();markerById.clear();auxMarkers.clear();
  if(mapped.length>1)L.polyline(points,{color:d.color,opacity:.55,weight:3,dashArray:'7,8',interactive:false}).addTo(markers);
  planned.forEach((p,i)=>{if(valid(p))putMarker(p,'primary',d,i,i+1,events.some(e=>{const ep=calendarPlace(e);return e.city===city&&ep&&String(ep.id)===String(p.id);}));});
  const nearby=d?findNearby():[];
  const eventPlaces=new Set();
  events.filter(e=>e.city===city).forEach(e=>{const p=calendarPlace(e);if(valid(p)&&!mapped.some(x=>String(x.id)===String(p.id))&&!eventPlaces.has(String(p.id))){eventPin(e,p,eventNumber(e));eventPlaces.add(String(p.id));points.push(point(p));}});
  for(const a of nearby)if(!eventPlaces.has(String(a.p.id)))putMarker(a.p,'aux',null,null,null);
  const title=new Date(Date.UTC(2027,0,calendarDate)).toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric',timeZone:'UTC'});
  $('calendar-strip').querySelectorAll('[data-cal-date]').forEach(b=>{const on=Number(b.dataset.calDate)===calendarDate;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});
  $('calendar-summary').textContent=city+' · '+planned.length+' stops · '+events.filter(e=>e.city===city).length+' events';
  setItineraryView(itineraryView);
  $('drawer-summary').textContent=title+' · '+city;
  $('itinerary-timeline').innerHTML='<div class="cal-heading"><h2>'+escapeText(title)+'</h2><p>'+escapeText(city)+' · Thailand local time (ICT)</p></div>'+
   (d?.warning?'<p class="cal-note">'+escapeText(d.warning)+'</p>':'')+
   '<div class="cal-section">EVENTS & EXHIBITIONS · OPTIONAL</div>'+
   (events.length?events.map(e=>{const p=calendarPlace(e),away=e.city!==city;return '<article class="cal-card" id="cal-event-'+e.id+'"><span class="cal-tag '+e.kind+'">'+escapeText(eventNumber(e))+' · '+(away?'OTHER CITY · ':'')+(e.kind==='timed'?'FIXED TIME':e.kind==='tentative'?'TENTATIVE':'LIMITED RUN')+'</span><strong>'+escapeText(e.title)+'</strong><small>'+escapeText(e.when)+' · '+escapeText(e.venue)+'</small><details><summary>Details & links</summary><p>'+escapeText(e.note)+'</p><div class="cal-links"><a href="'+e.source+'" target="_blank" rel="noopener noreferrer">Event source ↗</a>'+(valid(p)&&!away?'<button type="button" data-trip-focus="'+escapeText(p.id)+'">View venue ↗</button>':'<a target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(e.venue+' '+e.city+' Thailand')+'">Venue map ↗</a>')+(valid(p)&&!away&&!planned.some(x=>String(x.id)===String(p.id))?'<button type="button" data-trip-add="'+escapeText(p.id)+'">＋ Add to route</button>':'')+'</div></details></article>';}).join(''):'<p class="cal-note">No date-specific events added yet.</p>')+
   '<div class="cal-section">OUR ROUTE · FLEXIBLE SEQUENCE</div>'+
   (d?listOneDay(d):'<p class="cal-note">No itinerary assigned to this date. City is a planning assumption.</p>')+
   (d?'<details class="cal-route-options"><summary>Route options</summary><div class="cal-options"><label><input type="checkbox" id="cal-show-near" '+(showNear?'checked':'')+'> Nearby alternatives</label><label>Within <select id="cal-radius"><option value="1" '+(radiusKm===1?'selected':'')+'>1 km</option><option value="3" '+(radiusKm===3?'selected':'')+'>3 km</option><option value="7" '+(radiusKm===7?'selected':'')+'>7 km</option><option value="20" '+(radiusKm===20?'selected':'')+'>20 km</option></select></label><button type="button" id="cal-reset">Reset draft</button></div></details>'+alternativesHtml(nearby):'')+
   '<p class="cal-note">Numbered pins follow the route. E-numbered events are optional, not scheduled stops. A small clock marks a route stop with a calendar event. Map lines indicate sequence, not directions.</p>';
  if(itineraryView==='all')$('itinerary-timeline').innerHTML=overviewHtml();else searchRoutePlaces();
  if(!preserveView){if(points.length>1)map.fitBounds(points,{paddingTopLeft:[36,95],paddingBottomRight:[36,45],maxZoom:14,animate:false});else if(points.length)map.setView(points[0],13,{animate:false});else map.setView(city==='Bangkok'?[13.746,100.534]:[18.788,98.986],12,{animate:false});}
  return true;
 }
 function initCalendar(){
  const style=document.createElement('style');
  style.textContent=`
   #calendar-strip[hidden],#itinerary-timeline[hidden]{display:none!important}
   #itinerary-timeline .route-edit-head{display:flex;justify-content:space-between;align-items:center;gap:8px;color:var(--ui-muted);font:600 11px/1.4 DM Sans,sans-serif;margin:8px 0}
   #itinerary-timeline .route-edit-head small{font-size:10px}
   #itinerary-timeline .route-edit-card{padding:9px 10px;border:1px solid var(--ui-border);border-radius:14px;background:var(--ui-panel);color:var(--ui-text);box-shadow:0 2px 6px var(--ui-shadow)}
   .route-card-row{display:flex;align-items:center;gap:8px;min-height:36px}.route-drag{touch-action:none;cursor:grab;flex:none;border:0;background:transparent;color:var(--ui-muted);font-size:23px;line-height:1;min-width:25px;min-height:38px;padding:0}.route-dragging{opacity:.55}.route-edit-card.route-drop{outline:2px solid var(--ui-primary);outline-offset:2px}
   .route-order{display:grid;place-items:center;flex:none;width:26px;height:26px;border-radius:9px;background:var(--route-color);color:#fff;font:800 12px/1 DM Sans,sans-serif}.route-place{display:flex;flex:1;min-width:0;flex-direction:column;align-items:flex-start;gap:3px;background:none;border:0;color:var(--ui-text);text-align:left;padding:0}.route-place strong{font:750 13px/1.3 DM Sans,sans-serif;overflow-wrap:anywhere}.route-place small{font:500 11px/1.2 DM Sans,sans-serif;color:var(--ui-muted)}.route-glyph{color:var(--ui-primary);flex:none}.route-glyph svg{stroke:currentColor!important;fill:none!important}
   .route-card-details{margin:7px 0 0;color:var(--ui-muted);font:500 11px/1.4 DM Sans,sans-serif}.route-card-details summary{cursor:pointer;color:var(--ui-primary);padding:4px 0}.route-card-details p{margin:6px 0}.route-actions{display:flex;gap:5px;flex-wrap:wrap}.route-actions button,.route-search-item{border:1px solid var(--ui-border);border-radius:8px;background:var(--ui-chip);color:var(--ui-text);padding:7px;font:650 11px DM Sans,sans-serif}.route-actions button:disabled{opacity:.4}.route-event-time{margin:5px 0 0 35px;color:var(--ui-accent);font:700 11px DM Sans,sans-serif}
   .leg-connector{margin:0 0 0 24px;color:var(--ui-muted);font:600 11px/1.4 DM Sans,sans-serif}.leg-connector summary{display:flex;gap:8px;align-items:center;list-style:none;min-height:33px;cursor:pointer}.leg-connector summary::-webkit-details-marker{display:none}.leg-dots{font-size:20px;color:var(--ui-primary)}.leg-distance{font-weight:500}.leg-chevron{margin-left:auto;margin-right:12px}.leg-expanded{padding:4px 0 10px 17px}.leg-expanded p{margin:4px 0}.leg-expanded a{color:var(--ui-primary);display:inline-block;margin:5px 10px 3px 0;font-weight:700;text-decoration:underline}
   .route-add{margin:12px 0;border:1px dashed var(--ui-primary);border-radius:13px;background:var(--ui-panel);padding:11px;color:var(--ui-text);font:650 13px DM Sans,sans-serif}.route-add summary{cursor:pointer;color:var(--ui-primary)}.route-search-label{display:block;font-size:11px;color:var(--ui-muted);margin:10px 0}.route-search-label input{display:block;width:100%;margin-top:5px;border:1px solid var(--ui-border);border-radius:9px;background:var(--ui-chip);color:var(--ui-text);padding:10px;font-size:16px}.route-search-item{width:100%;display:flex;justify-content:space-between;gap:8px;text-align:left;margin:4px 0;padding:10px}.route-evening{padding:8px;border-radius:10px;background:var(--ui-panel)}
   #itinerary-timeline{position:absolute;inset:100px 0 0;z-index:700;background:var(--ui-bg);color:var(--ui-text);overflow:auto;overscroll-behavior:contain;padding:12px 16px max(24px,env(safe-area-inset-bottom));font-family:DM Sans,sans-serif;touch-action:pan-y;isolation:isolate}
   html[data-design][data-ui-theme] .masthead{z-index:1200!important;pointer-events:auto!important}
   html[data-design][data-ui-theme] .masthead button{pointer-events:auto!important;touch-action:manipulation}
   .timeline-mode .map-wrap{pointer-events:none!important}
   .timeline-mode .map-wrap #map{visibility:hidden}
   #calendar-strip{position:absolute!important;z-index:850!important;top:10px;left:10px;right:auto;pointer-events:auto!important;touch-action:pan-x!important;max-width:calc(100% - 70px);}
   .timeline-mode #calendar-strip{max-width:calc(100% - 20px);width:min(550px,calc(100% - 20px))!important}
   .calendar-scroll-row{display:flex;gap:3px;align-items:center;min-width:0}.calendar-scroll-row .calendar-days{flex:1;min-width:0;touch-action:pan-x!important;overscroll-behavior-x:contain;cursor:grab;-webkit-overflow-scrolling:touch;position:relative}.calendar-scroll-row .calendar-days button{touch-action:pan-x!important;flex:0 0 34px}.date-arrow{width:23px;height:36px;flex:none;border:0;border-radius:8px;color:var(--ui-primary);background:var(--ui-chip);font-size:18px;line-height:1;touch-action:manipulation}
   .cal-nav-row{display:flex;align-items:center;justify-content:space-between;gap:4px;margin-top:5px}.cal-nav-row #calendar-summary{margin:0;font-size:9px;white-space:normal;flex:1;min-width:0}.cal-view-buttons{display:flex;gap:2px;flex:none;background:var(--ui-chip);border-radius:8px;padding:2px}.cal-view-buttons button{border:0;background:transparent;color:var(--ui-muted);font:700 10px/1 DM Sans,sans-serif;padding:6px 7px;border-radius:6px;touch-action:manipulation}.cal-view-buttons button.active{background:var(--ui-primary);color:white}
   .overview-day{margin:0 0 12px;border:1px solid var(--ui-border);border-radius:14px;background:var(--ui-panel);padding:10px}.overview-day-head{display:flex;align-items:center;gap:10px;width:100%;border:0;background:none;color:var(--ui-text);text-align:left;padding:0}.overview-day-head span:nth-child(2){flex:1;min-width:0}.overview-day-head strong,.overview-day-head small{display:block}.overview-day-head strong{font-size:13px}.overview-day-head small{color:var(--ui-muted);font-size:11px;margin-top:3px}.overview-date{display:grid;place-items:center;width:33px;height:33px;flex:none;border-radius:10px;background:var(--route-color);color:#fff;font-weight:800}.overview-day ol{padding-left:32px;margin:10px 0;color:var(--ui-text);font-size:12px;line-height:1.6}.overview-day li{padding-left:3px}.overview-empty,.overview-events{font-size:11px;color:var(--ui-muted);margin:8px 0 0}.overview-events summary{color:var(--ui-primary);cursor:pointer}.overview-events p{line-height:1.4;margin:7px 0}
   #calendar-strip .calendar-days::-webkit-scrollbar{display:none}
   .timeline-mode #locate{visibility:hidden}
   .timeline-mode #calendar-strip{width:min(530px,calc(100vw - 76px))}
   #itinerary-timeline .trip-stop,#itinerary-timeline .trip-option,#itinerary-timeline .trip-alternatives,#itinerary-timeline .trip-wellness{background:var(--ui-panel);color:var(--ui-text);border-color:var(--ui-border)}
   #itinerary-timeline .trip-stop-main strong{color:var(--ui-text)}
   #itinerary-timeline .trip-stop-main small,#itinerary-timeline .trip-step-expanded{color:var(--ui-muted)}
   #itinerary-timeline .trip-index{display:grid;place-items:center;width:26px;height:26px;flex:none;color:white;background:var(--trip-color);border-radius:9px}
   .cal-route-options{margin:12px 0;color:var(--ui-text);font-size:12px;border:1px solid var(--ui-border);border-radius:12px;padding:10px;background:var(--ui-panel)}
   .cal-options{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-top:10px}.cal-options button,.cal-options select{background:var(--ui-chip);color:var(--ui-text);border:1px solid var(--ui-border);border-radius:7px;padding:6px}
   @media(min-width:851px){#itinerary-timeline{padding-left:max(24px,calc((100% - 660px)/2));padding-right:max(24px,calc((100% - 660px)/2));}}
   #calendar-strip{pointer-events:auto;min-width:0;width:min(530px,calc(100vw - 76px));padding:5px 7px;background:var(--ui-glass);border:1px solid var(--ui-border);border-radius:14px;box-shadow:0 4px 14px var(--ui-shadow);backdrop-filter:blur(16px);color:var(--ui-text)}
   .calendar-days{display:flex;gap:3px;overflow-x:auto;scrollbar-width:none}
   .calendar-days::-webkit-scrollbar{display:none}
   .calendar-days button{flex:1 0 34px;border:0;background:var(--ui-chip);border-radius:9px;color:var(--ui-text);padding:3px 4px;min-height:38px;font:800 13px/1.1 "DM Sans",sans-serif}
   .calendar-days button small{display:block;font-size:9px;font-weight:600;margin-bottom:2px}
   .calendar-days button.active{background:linear-gradient(105deg,#596dFA,#b45ae8);color:#fff}
   #calendar-summary{font:600 10px/1.2 "DM Sans",sans-serif;color:var(--ui-muted);margin:4px 2px 0}
   .calendar-event-marker{background:transparent;border:0}
   .calendar-event-marker span{display:grid;place-items:center;width:29px;height:29px;border:2px solid #fff;border-radius:50%;color:white;font:bold 22px/1 sans-serif;box-shadow:0 2px 7px #0004}
   .calendar-mode #trip-legend,.calendar-mode #home-base-entry,.calendar-mode #home-base-hub,.calendar-mode .browse-tools,.calendar-mode #favorites-only,.calendar-mode #map-area-selector{display:none!important}
   .cal-heading h2{font:700 23px/1.2 "Space Grotesk",sans-serif;margin:2px 0;color:var(--ui-text)}
   .cal-heading p,.cal-note{font:500 12px/1.5 "DM Sans",sans-serif;color:var(--ui-muted);margin:5px 0 12px}
   .cal-section{font:800 10px/1.3 "DM Sans",sans-serif;letter-spacing:.07em;color:var(--ui-muted);margin:15px 0 7px}
   .cal-card{display:flex;flex-direction:column;gap:5px;background:var(--ui-panel);border:1px solid var(--ui-border);border-radius:13px;padding:12px;margin:0 0 7px;color:var(--ui-text)}
   .cal-card strong{font:800 14px/1.3 "DM Sans",sans-serif}
   .cal-card small{font:500 11px/1.4 "DM Sans",sans-serif;color:var(--ui-muted)}
   .cal-tag{align-self:flex-start;color:var(--ui-primary);font:800 9px/1.2 "DM Sans",sans-serif}
   .cal-tag.timed{color:var(--ui-accent)}.cal-tag.tentative{color:var(--ui-muted)}
   .cal-card details{font:500 12px/1.4 "DM Sans",sans-serif;color:var(--ui-muted)}
   .cal-card summary{cursor:pointer;color:var(--ui-primary);padding:4px 0}
   .cal-links{display:flex;flex-wrap:wrap;gap:12px;align-items:center}
   .cal-links a,.cal-links button{font:700 11px/1.4 "DM Sans",sans-serif;color:var(--ui-primary);background:none;border:0;text-decoration:underline;padding:4px 0}
   .cal-stop{display:flex;align-items:center;gap:9px;width:100%;text-align:left;background:var(--ui-panel);border:1px solid var(--ui-border);border-radius:11px;color:var(--ui-text);padding:9px;margin-bottom:5px}
   .cal-stop span{display:grid;place-items:center;flex:none;width:24px;height:24px;border-radius:8px;color:white;font:800 11px/1 "DM Sans",sans-serif}
   .cal-stop strong{flex:1;font:700 12px/1.4 "DM Sans",sans-serif}
   @media(max-width:850px){html[data-ui-theme] .masthead .mode-picker{max-width:210px!important}html[data-ui-theme] .masthead .mode-picker button{font-size:10px!important;padding:7px 5px!important}html[data-ui-theme] #theme-toggle button{min-width:29px!important;padding:5px!important}html[data-ui-theme] #theme-toggle button span{display:none!important}}
  `;
  document.head.appendChild(style);
  const panel=document.createElement('section');panel.id='itinerary-timeline';panel.hidden=true;panel.setAttribute('aria-label','Itinerary list');$('map').closest('.workspace').appendChild(panel);
  $('discover-toggle').addEventListener('click',e=>{if(mode!=='itinerary')return;e.preventDefault();e.stopImmediatePropagation();closeDetails();setDiscoverOpen(false);switchItineraryView(itineraryView==='map'?'timeline':'map');},true);
  wireRouteDrag(panel);
  panel.addEventListener('input',e=>{if(e.target.id==='route-search')searchRoutePlaces(e.target.value);});
  panel.addEventListener('click',e=>{const open=e.target.closest('[data-open-date]');if(open){selectCalendarDate(Number(open.dataset.openDate));return;}const m=e.target.closest('[data-route-move]');if(m){moveStop(m.dataset.routeMove,dayIds(calendarDay()).indexOf(m.dataset.routeMove)+Number(m.dataset.routeDir));return;}if(e.target.closest('#cal-reset')){resetDraft();return;}if(e.target.closest('[data-trip-focus]'))setItineraryView('map');tripClick(e);});
  panel.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[role=button][data-trip-focus]')){e.preventDefault();setItineraryView('map');focus(e.target.dataset.tripFocus);}});
  panel.addEventListener('change',e=>{if(e.target.id==='cal-show-near'){showNear=e.target.checked;render(true);}else if(e.target.id==='cal-radius'){radiusKm=Number(e.target.value)||3;render(true);}});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&mode==='itinerary'&&itineraryView!=='map'){switchItineraryView('map');}});
  const strip=document.createElement('div');strip.id='calendar-strip';strip.hidden=true;
  strip.innerHTML='<div class="calendar-scroll-row"><button class="date-arrow" type="button" data-scroll-date="-1" aria-label="Earlier dates">‹</button><div class="calendar-days" role="group" aria-label="January 2027 trip dates">'+Array.from({length:11},(_,i)=>{const n=i+6;return '<button type="button" data-cal-date="'+n+'" aria-label="January '+n+'" aria-pressed="false"><small>'+new Date(Date.UTC(2027,0,n)).toLocaleDateString('en-US',{weekday:'short',timeZone:'UTC'})+'</small>'+n+'</button>';}).join('')+'</div><button class="date-arrow" type="button" data-scroll-date="1" aria-label="Later dates">›</button></div><div class="cal-nav-row"><div id="calendar-summary" aria-live="polite"></div><div class="cal-view-buttons" role="group" aria-label="Itinerary view"><button type="button" data-itinerary-view="map">Map</button><button type="button" data-itinerary-view="timeline">Day</button><button type="button" data-itinerary-view="all">All</button></div></div>';
  $('map').closest('.workspace').appendChild(strip);
  const scroller=strip.querySelector('.calendar-days');let mouseDrag=null,suppressClick=false;
  scroller.addEventListener('wheel',e=>{if(scroller.scrollWidth<=scroller.clientWidth)return;scroller.scrollLeft+=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;e.preventDefault();},{passive:false});
  scroller.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'||e.button!==0)return;mouseDrag={x:e.clientX,left:scroller.scrollLeft,moved:false};suppressClick=false;});
  scroller.addEventListener('pointermove',e=>{if(!mouseDrag||!e.buttons)return;const dx=e.clientX-mouseDrag.x;if(Math.abs(dx)>5){mouseDrag.moved=true;scroller.setPointerCapture(e.pointerId);scroller.scrollLeft=mouseDrag.left-dx;e.preventDefault();}});
  scroller.addEventListener('pointerup',()=>{suppressClick=!!mouseDrag?.moved;mouseDrag=null;});scroller.addEventListener('pointercancel',()=>{mouseDrag=null;});
  strip.addEventListener('click',e=>{const v=e.target.closest('[data-itinerary-view]');if(v){switchItineraryView(v.dataset.itineraryView);return;}const a=e.target.closest('[data-scroll-date]');if(a){scroller.scrollBy({left:Number(a.dataset.scrollDate)*110,behavior:'smooth'});return;}const b=e.target.closest('[data-cal-date]');if(b&&!suppressClick)selectCalendarDate(Number(b.dataset.calDate));suppressClick=false;});
 }

 function initTrip(){
  const nav=$('trip-day-picker');
  initCalendar();
  renderDayPicker();
  $('mode-picker').addEventListener('click',e=>{const b=e.target.closest('[data-mode]');if(b)setMode(b.dataset.mode);});
  nav.addEventListener('click',e=>{
   const city=e.target.closest('[data-trip-city]');
   if(city){setTripCity(city.dataset.tripCity);return;}
   const b=e.target.closest('[data-day]');
   if(b)selectDay(b.dataset.day);
  });
  $('trip-controls').addEventListener('change',e=>{
   if(e.target.id==='trip-show-near'){showNear=e.target.checked;render(true);}
   else if(e.target.id==='trip-radius'){radiusKm=Number(e.target.value)||3;render(true);}
  });
  $('trip-controls').addEventListener('click',e=>{if(e.target.closest('#trip-reset'))resetDraft();});
  $('places-list').addEventListener('click',tripClick);
  $('places-list').addEventListener('keydown',e=>{
   if(e.key==='Enter'||e.key===' '){const b=e.target.closest('[data-trip-focus]');if(b){e.preventDefault();focus(b.dataset.tripFocus);}}
  });
  $('map').addEventListener('click',e=>{
   const add=e.target.closest('[data-trip-add]');
   if(add){e.preventDefault();e.stopPropagation();addToDay(add.dataset.tripAdd);return;}
   const details=e.target.closest('[data-trip-focus]');
   if(details){e.preventDefault();e.stopPropagation();focus(details.dataset.tripFocus);}
  });
  document.addEventListener('thailand:themechange',()=>{
   const dark=document.documentElement.dataset.uiTheme==='night';
   for(const m of auxMarkers)m.setStyle({color:dark?'#9ba9c8':'#8897b4',fillColor:dark?'#15233f':'#fff'});
  });
  const legend=document.createElement('div');legend.className='trip-map-legend';legend.id='trip-legend';
  legend.innerHTML='<span class="solid">NUMBERED / PLAN</span> · <span class="muted">OUTLINE / OPTIONAL</span>';
  $('map').parentElement.appendChild(legend);
  if(mode!=='explore'){const initial=mode;mode='explore';setMode(initial);requestAnimationFrame(()=>{const b=$('calendar-strip').querySelector('[data-cal-date="'+calendarDate+'"]');if(b)b.scrollIntoView({block:'nearest',inline:'nearest'});});}else{legend.hidden=true;}
  // Keep legend visibility in step with mode changes via a lightweight observer.
  const obs=new MutationObserver(()=>{legend.hidden=!document.body.classList.contains('itinerary-mode')||document.body.classList.contains('calendar-mode');});
  obs.observe(document.body,{attributes:true,attributeFilter:['class']});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initTrip);else initTrip();
})();
