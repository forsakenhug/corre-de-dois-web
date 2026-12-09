import {missionFragment,readMission,replyFragment,readReply,replyAllowed} from './share.mjs';
import {glyph,userMissions,categoryNames} from './mission-icons.mjs';
import {mapOptions,setZoomRail} from './map-controls.mjs?v=map-controls-1';
import {coastalLayer} from './map-tiles.mjs?v=map-controls-1';
import {makeMission,advance,statusText,visible,route,shareText} from './model.mjs';
import {city,validPoint,safePlace,navUrl,routeEndpoint,decodeRoute,describeStep,findPlaces} from './gps.mjs';
const $=s=>document.querySelector(s);
let destination=null;
const storageKey='corre-de-dois:v1';
let missions=[], filter='open', timer, boardMap, boardPins, focusedMission, viewSignature;
let boardTiles, useRelief=true;
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
try{useRelief=localStorage.getItem('corre-de-dois:map-flat')!=='1';}catch{}
const demoPlace=safePlace({label:'Casa das Tulhas · São Luís',point:[-2.529313,-44.305656]});
const demo={...makeMission({title:'Traga um café gelado',person:'Lia',kind:'coffee',detail:'Sem açúcar, por favor.',reward:'Você escolhe o filme.'},'demo-coffee'),demo:true,destination:demoPlace,location:demoPlace.label};
try {
  const saved=JSON.parse(localStorage.getItem(storageKey));
  missions=userMissions(saved);
} catch {}
function remember(){try{localStorage.setItem(storageKey,JSON.stringify(missions));return true;}catch{tell('O navegador não permitiu salvar. As missões ficam só nesta sessão.');return false;}}
function tell(message){
 const active=[...document.querySelectorAll('dialog[open]')].at(-1);
 let toast=$('#toast');
 if(active){toast=active.querySelector('.dialog-toast')??el('div','','dialog-toast');toast.setAttribute('role','status');if(!toast.isConnected)active.append(toast);}
 clearTimeout(timer);toast.textContent=message;timer=setTimeout(()=>{toast.textContent='';},4200);
}
const el=(tag,text,cls)=>{
 const node=document.createElement(tag);
 if(text!==null)node.textContent=text;
 if(cls)node.className=cls;
 return node;
};
function btn(text,cls,handler){
 const e=el('button',text,cls);e.type='button';e.onclick=handler;return e;
}
function link(text,url,cls){
 const e=el('a',text,cls);e.href=url;e.target='_blank';e.rel='noopener noreferrer';return e;
}
function close(id){$('#'+id).close();}
function render(){
 const rows=visible(missions,filter);
 $('#count').textContent=rows.length===1?'1 missão':rows.length+' missões';
 $('#list').replaceChildren();
 $('#pins').replaceChildren();
 const points=[[33,42],[57,33],[28,72],[51,59],[20,52],[61,47]];
 rows.forEach(m=>{
  const card=btn(null,'card',()=>show(m.id));
  const symbol=icon(m.kind,'glyph');
  const copy=el('span',null);
  copy.append(el('strong',m.title),el('span',m.demo?'Exemplo · '+m.person:'Para '+m.person,'sub'));
  card.append(symbol,copy,el('span',statusText[m.status],'flag'));$('#list').append(card);
 });
 if(!rows.length){
   const blank=el('div',null,'empty-panel');
   if(!missions.length){
    blank.append(icon('other','empty-symbol'),el('strong','Nenhuma missão por aqui'),el('p','As missões que você criar ou receber aparecem aqui.'),btn('Criar primeira missão','primary',()=>$('#editor').showModal()));
   }else blank.append(el('p','Nenhuma missão neste filtro.','empty'));
   $('#list').append(blank);
 }
 if(!window.L)rows.slice(0,points.length).forEach((m,i)=>{
  const pin=btn(null,'pin',()=>show(m.id));pin.append(icon(m.kind));
  pin.setAttribute('aria-label','Abrir missão: '+m.title);
  pin.style.left=points[i][0]+'%';pin.style.top=points[i][1]+'%';$('#pins').append(pin);
 });
 syncBoard(rows);
 document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===filter)));
}
function show(id){
 const m=id===demo.id?demo:missions.find(x=>x.id===id);if(!m)return;
 const d=$('#detail');d.replaceChildren();d.className='details mission-sheet';
 const head=el('div',null,'dialog-head');
 const x=btn('×','close',()=>close('mission'));x.setAttribute('aria-label','Fechar');
 const heading=el('div',null,'mission-heading');
 heading.append(el('span',m.demo?'DEMONSTRAÇÃO':m.incoming?'MISSÃO RECEBIDA':'SUA MISSÃO','mission-kicker'),el('h2',m.title));
 head.append(icon(m.kind,'mission-emblem'),heading,x);d.append(head);
 d.append(el('p','Para '+m.person+' · '+(categoryNames[m.kind]??'Outra')+' · '+statusText[m.status],'mission-meta'));
 if(m.detail)d.append(el('p',m.detail));
 if(m.reward){const reward=el('p',null,'mission-reward');reward.append(icon('heart'),el('span',m.reward));d.append(reward);}
 if(m.location){
   d.append(el('p','Destino: '+m.location));
   if(m.destination)d.append(btn(m.demo?'Testar rota de carro':'Abrir GPS','light',()=>{close('mission');openMap('route',m.destination,()=>show(id),m.demo?[-2.5295,-44.3016]:null,m.kind);}));
   else d.append(link('Ver destino no Google Maps',route(m.location)));
 }
 const outgoing=el('div',null,'actions');
 if(!m.incoming&&!m.demo){
  if(!m.token){m.token=crypto.randomUUID();remember();}
  const url=siteLink(missionFragment(m)), message=outbound(m)+'\n\nAbra a missão: '+url;
  outgoing.append(link('Enviar missão pelo WhatsApp','https://wa.me/?text='+encodeURIComponent(message),'primary outside'),
    copyButton('Copiar link da missão',url,d));d.append(outgoing);
  d.append(el('p','O link inclui a missão e o destino. Envie só a quem você quer convidar.','nav-note'));
 }else if(m.incoming&&m.status!=='pending'){
  const answer=siteLink(replyFragment(m)), message=statusText[m.status]+': '+m.title+'\n\n'+answer;
  outgoing.append(link('Devolver resposta pelo WhatsApp','https://wa.me/?text='+encodeURIComponent(message),'primary outside'),
    copyButton('Copiar link da resposta',answer,d));d.append(outgoing);
  d.append(el('p','Para atualizar o painel de quem enviou, devolva a resposta pelo link.','nav-note'));
 }
 const steps=el('div',null,'actions');
 const allowed={pending:[['accept','Marcar como aceita'],['decline','Marcar como recusada']],accepted:[['complete','Marcar como concluída'],['decline','Marcar como recusada']]};
 for(const [action,label] of m.demo?[]:(allowed[m.status]??[]))steps.append(btn(m.incoming?({accept:'Aceitar missão',decline:'Recusar missão',complete:'Concluir missão'})[action]:label,action==='decline'?'ghost':'light',()=>{
  m.status=advance(m.status,action);remember();render();show(id);d.querySelector('.close').focus();
 }));
 if(steps.childElementCount)d.append(steps);
 if(!$('#mission').open)$('#mission').showModal();
}
const kindSelect=$('#form select[name=kind]');
function paintKind(){
 const k=kindSelect.value;
 $('#kind-preview').replaceChildren(icon(k),el('span',(categoryNames[k]??'Outra')+' · símbolo no mapa'));
}
kindSelect.onchange=paintKind;paintKind();
$('#add').onclick=()=>$('#editor').showModal();
$('[data-close]').onclick=()=>close('editor');
$('#form').onsubmit=e=>{
 e.preventDefault();
 try{
   const m=makeMission({...Object.fromEntries(new FormData(e.target)),location:destination?.label},crypto.randomUUID());
   if(destination)m.destination=destination;
   m.token=crypto.randomUUID();
   missions.unshift(m);const saved=remember();e.target.reset();paintKind();destination=null;$('#places').replaceChildren();$('#picked').textContent='Nenhum destino escolhido.';close('editor');filter='open';render();show(m.id);if(saved)tell('Missão criada.');
 }catch(error){tell(error.message);}
};
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;render();});
function outbound(m){
 return shareText({...m,location:''}).replace('Topa? Abra a missão para responder.',(m.destination?'Destino: '+m.destination.label+'\n'+navUrl(m.destination)+'\n\n':m.location?'Destino: '+m.location+'\n'+route(m.location)+'\n\n':'')+'Topa? Abra a missão para responder.');
}
function pick(value){
 destination=value;
 $('#picked').textContent='Destino: '+destination.label;
 $('#places').replaceChildren();
}
$('#search-place').onclick=async()=>{
 const b=$('#search-place'),out=$('#places');
 b.disabled=true;out.textContent='Buscando no OpenStreetMap…';
 try{
  const places=await findPlaces($('#place-query').value);
  out.replaceChildren(...places.map(p=>btn(p.label,'ghost',()=>pick(p))));
  if(!places.length)out.textContent='Nenhum resultado. Inclua a cidade ou marque o ponto no mapa.';
 }catch(e){out.textContent=e.message;}
 finally{b.disabled=false;}
};
$('#place-query').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#search-place').click();}});
$('#choose-pin').onclick=()=>openMap('pick',destination);
let nav=null, lastRoute=0;
const guide=$('#street-guide'), streetSteps=$('#street-steps');
const dlg=$('#navigator'),stats=$('#nav-stats'),note=$('#nav-note'),actions=$('#nav-actions');
$('#exit-map').onclick=()=>dlg.close();
dlg.addEventListener('close',()=>{
 if(!nav)return;
 if(nav.watch!=null)navigator.geolocation.clearWatch(nav.watch);
 nav.request?.abort();
 nav.map?.remove();
 const after=nav.after;nav=null;after?.();
});
function icon(kind,cls=''){
 const span=el('span',null,'ui-icon '+cls);span.setAttribute('aria-hidden','true');span.innerHTML=glyph(kind);return span;
}
function pinIcon(kind,origin=false){
 return L.divIcon({html:'<span>'+glyph(origin?'direction':kind)+'</span>',className:'nav-pin'+(origin?' nav-origin':''),iconSize:[40,40],iconAnchor:[20,20]});
}
function highlightMission(m){
 focusedMission=m?.id??null;
 const frame=$('#map-feature');
 frame.replaceChildren();
 if(!m){frame.hidden=true;return;}
 frame.hidden=false;
 const action=btn(null,'map-callout',()=>show(m.id));
 const copy=el('span',null,'map-callout-copy');
 copy.append(el('span',m.demo?'DEMONSTRAÇÃO':m.incoming?'MISSÃO RECEBIDA':'MISSÃO MARCADA','map-callout-tag'),el('strong',m.title));
 if(m.detail||m.destination?.label)copy.append(el('span',m.detail||m.destination.label,'map-callout-location'));
 action.append(icon(m.kind,'map-callout-icon'),copy,el('span','Ver missão','map-callout-open'));frame.append(action);
}
function clearRoute(state){
 state.line.forEach(part=>part.remove());state.line=[];state.lastResult=null;if(state.fit)state.fit.hidden=true;
 guide.hidden=true;guide.open=false;streetSteps.replaceChildren();
}
function syncBoard(rows){
 const info=$('#mapmsg');
 if(!window.L){
   $('#map-source').textContent='Ilustração • mapa real indisponível';
   info.textContent='Abra uma missão na lista.';
   return;
 }
 if(!boardMap){
  $('#board-map').closest('.map').classList.add('has-streets');
  boardMap=L.map('board-map',{...mapOptions(reducedMotion),zoomControl:false}).setView(demoPlace.point,15);
  const view=boardTiles=tileLayer(false);
  L.control.scale({position:'bottomleft',imperial:false,maxWidth:80}).addTo(boardMap);
  trackTiles(view,$('#board-map').parentElement,$('#map-source'));view.addTo(boardMap);
  setZoomRail(boardMap,$('#atlas-zoom'),$('#atlas-zoom-value'));
  L.control.zoom({position:'bottomright',zoomInTitle:'Aproximar',zoomOutTitle:'Afastar'}).addTo(boardMap);
  boardPins=L.layerGroup().addTo(boardMap);
  $('#board-map').closest('.map').classList.add('has-streets');
  $('#map-source').textContent='Ruas e destinos reais';
 }
 boardPins.clearLayers();
 const placed=rows.filter(m=>safePlace(m.destination)&&(!atlas?.open||atlasMatch(m,atlasFilter)));
 const points=placed.map(m=>{
  const title='Destacar missão: '+m.title;
  const marker=L.marker(m.destination.point,{icon:pinIcon(m.kind),title,alt:title}).addTo(boardPins);
  marker.on('click',()=>focusMapMission(m));
  return m.destination.point;
 });
 const signature=placed.map(m=>m.id+'@'+m.destination.point.join(',')).join('|');
 if(signature!==viewSignature&&!atlas.open){
  if(points.length>1)boardMap.fitBounds(L.latLngBounds(points).pad(.28),{maxZoom:16});
  else if(points.length===1)boardMap.setView(points[0],14);
 }
 viewSignature=signature;
 refreshAtlasLayers();
 highlightMission(placed.find(m=>m.id===focusedMission)??placed[0]);
 if(atlas.open)renderAtlasIndex(placed);
 info.textContent=points.length?'Toque num pino para trocar a missão em destaque.':'Adicione um destino à missão para aparecer no mapa.';
}
function focusMapMission(m){
 highlightMission(m);
 boardMap.setView(m.destination.point,Math.max(boardMap.getZoom(),16),{animate:atlas.open&&!reducedMotion});
 if(atlas.open)showAtlasPanel(false);
 if(atlas.open){
  const wasOnIndex=atlas.contains(document.activeElement)&&document.activeElement?.classList.contains('atlas-index-row');
  renderAtlasIndex(visible(missions,filter).filter(x=>safePlace(x.destination)&&atlasMatch(x,atlasFilter)));
  if(wasOnIndex){if(atlasPanelToggle.offsetWidth)atlasPanelToggle.focus();else $('#atlas-index [aria-pressed="true"]')?.focus();}
 }
}
function tileLayer(routing){
 const layer=coastalLayer(L,routing);
 layer.options.relief=useRelief;
 return layer;
}
function trackTiles(tiles,host,caption){
 let failed=false,attempted=false,completed=false;
 const notice=el('div',null,'map-health');notice.hidden=true;
 const copy=el('span','Carregando ruas…');copy.setAttribute('role','status');
 const retry=btn('Tentar novamente','ghost',()=>{completed=false;failed=false;tiles.redraw();});
 retry.hidden=true;notice.append(copy,retry);host.append(notice);
 const state=()=>{notice.hidden=completed&&!failed;retry.hidden=!failed;copy.textContent=failed?'Parte do mapa não carregou.':'Carregando ruas…';
  if(caption)caption.textContent=failed?'Ruas parcialmente indisponíveis':'Ruas e destinos reais';};
 tiles.on('loading',()=>{failed=false;attempted=true;if(!completed)state();});
 tiles.on('tileerror',()=>{failed=true;if(attempted)state();});
 tiles.on('load',()=>{completed=true;state();});
 notice.hidden=false;
}
function interestText(state){
 return state.mode==='pick'?'Toque no mapa ou use “Marcar centro do mapa”.':'Escolha como sair e toque em “Usar minha localização”.';
}
function openMap(mode,place,after,demoOrigin,kind='other'){
 if(dlg.open)return;
 const state={mode,place,after,profile:'car',watch:null,pos:null,marker:null,line:[],lastResult:null};
 nav=state;actions.replaceChildren();guide.hidden=true;guide.open=false;streetSteps.replaceChildren();
 note.textContent='';
 $('#nav-title').textContent=mode==='pick'?'Marque o destino':place.label;
 stats.textContent=interestText(state);
 $('#route-ribbon').hidden=mode!=='route';
 $('#route-symbol').replaceChildren(icon(kind));
 $('#route-head').textContent='DESTINO MARCADO';
 $('#route-sub').textContent=place?.label??'';
 dlg.showModal();
 if(mode==='route'){
   const fallback=link('Google Maps',navUrl(place),'ghost outside');actions.append(fallback);state.fallback=fallback;
 }
 if(!window.L){stats.textContent='Mapa indisponível neste navegador.';return;}
 const starting=place?.point??city;
 const map=L.map('live-map',mapOptions(reducedMotion,true)).setView(starting,place?16:14);state.map=map;
 const tiles=tileLayer(mode==='route');state.tiles=tiles;
 L.control.scale({position:'bottomleft',imperial:false,maxWidth:80}).addTo(map);
 $('#navigator .map-health')?.remove();
 trackTiles(tiles,$('#live-map').parentElement);tiles.addTo(map);
 const fit=btn('Enquadrar rota','ghost',()=>fitRoute(state));fit.classList.add('route-fit');fit.hidden=true;actions.append(fit);state.fit=fit;
 const marker=(point)=>{
  if(state.marker)state.marker.setLatLng(point);
  else state.marker=L.marker(point,{icon:pinIcon(kind),alt:'Destino',keyboard:false}).addTo(map);
 };
 if(place)marker(place.point);
 if(mode==='pick'){
  const assign=pt=>{
    state.place=safePlace({label:$('#place-query').value.trim()||'Ponto marcado no mapa',point:[pt.lat,pt.lng]});
    marker(state.place.point);stats.textContent='Ponto escolhido. Confirme para usar na missão.';confirm.disabled=false;
  };
  const center=btn('Marcar centro do mapa','ghost',()=>assign(map.getCenter()));
  const confirm=btn('Usar este ponto','primary',()=>{if(state.place){pick(state.place);dlg.close();}});
  confirm.disabled=!place;
  map.on('click',e=>assign(e.latlng));
  actions.append(center,confirm);return;
 }
 const select=el('select',null);select.setAttribute('aria-label','Meio de transporte');
 for(const [value,name] of [['car','De carro'],['foot','A pé']]){
   const option=el('option',name);option.value=value;select.append(option);
 }
 select.className='nav-mode';select.onchange=()=>{
   state.profile=select.value;state.fallback.href=navUrl(place,state.profile);
   state.request?.abort();clearRoute(state);$('#route-head').textContent='DESTINO MARCADO';$('#route-sub').textContent=place.label;
   if(state.pos)stats.textContent='Meio alterado. Toque em “Recalcular rota”.';
 };
 const run=btn('Usar minha localização','primary',()=>gpsStart(state));state.button=run;
 const start=btn('Escolher saída no mapa','ghost',()=>{
   if(state.watch!=null){navigator.geolocation.clearWatch(state.watch);state.watch=null;}
   state.request?.abort();clearRoute(state);state.origin?.remove();state.origin=null;
   state.pos=null;state.gpsToken=null;state.button.textContent='Usar minha localização';
   stats.textContent='Toque no ponto de saída no mapa.';state.manual=true;
 });
 map.on('click',event=>{
   if(!state.manual)return;state.manual=false;
   setOrigin(state,[event.latlng.lat,event.latlng.lng]);
   state.button.textContent='Recalcular rota';calculate(state);
 });
 note.textContent='Seu parceiro não recebe sua localização. Para calcular o trajeto, a origem e o destino são enviados ao serviço de rotas FOSSGIS. O ponto acompanha você enquanto esta tela fica aberta.';
 actions.prepend(select,run,start);
 if(demoOrigin){setOrigin(state,demoOrigin);state.button.textContent='Recalcular rota';calculate(state);}
}
function setOrigin(state,point){
 if(!validPoint(point))return;
 state.pos=point;
 if(state.origin)state.origin.setLatLng(point);
 else state.origin=L.marker(point,{icon:pinIcon('●',true),alt:'Ponto de partida',keyboard:false}).addTo(state.map);
}
function gpsStart(state){
 if(state.pos){calculate(state);return;}
 if(!navigator.geolocation){stats.textContent='GPS indisponível. Escolha uma saída no mapa.';return;}
 state.manual=false;
 if(state.watch!=null)navigator.geolocation.clearWatch(state.watch);
 const token={};state.gpsToken=token;
 stats.textContent='Aguardando permissão e sinal do GPS…';
 state.watch=navigator.geolocation.watchPosition(position=>{
  if(nav!==state||state.gpsToken!==token)return;
  const first=!state.pos;setOrigin(state,[position.coords.latitude,position.coords.longitude]);
  if(Number.isFinite(position.coords.heading))state.origin?.getElement()?.style.setProperty('--heading',position.coords.heading+'deg');
  if(first){state.button.textContent='Recalcular rota';calculate(state);}
 },()=>{
  if(nav!==state||state.gpsToken!==token)return;
  stats.textContent='Não consegui acessar o GPS. Escolha a saída no mapa ou use o Google Maps.';
 },{enableHighAccuracy:true,maximumAge:4000,timeout:12000});
}
function fitRoute(state,animate=!reducedMotion){
 if(!state.lastResult)return;
 state.map.fitBounds(L.latLngBounds([...state.lastResult.points,state.place.point]).pad(.08),{maxZoom:17,paddingTopLeft:[30,82],paddingBottomRight:[26,28],animate});
}
async function calculate(state){
 if(state.busy||!state.pos)return;
 if(Date.now()-lastRoute<1200){stats.textContent='Aguarde um instante para recalcular.';return;}
 lastRoute=Date.now();state.busy=true;state.button.disabled=true;
 stats.textContent='Calculando pelas ruas…';
 const profile=state.profile;const origin=state.pos;const request=new AbortController();state.request=request;
 const timeout=setTimeout(()=>request.abort('route-timeout'),11000);
 try{
  const res=await fetch(routeEndpoint(state.pos,state.place.point,profile),{signal:request.signal});
  if(!res.ok)throw Error();
  const result=decodeRoute(await res.json());
  if(nav!==state||profile!==state.profile||!state.pos||(!state.watch&&state.pos!==origin))return;
  clearRoute(state);
  const trace={lineCap:'round',lineJoin:'round',smoothFactor:0,interactive:false};
  state.line=[
   L.polyline(result.points,{...trace,color:'#401a3c',weight:9,opacity:.98}).addTo(state.map),
   L.polyline(result.points,{...trace,color:'#ff69b7',weight:5.5,opacity:1}).addTo(state.map)
  ];
  if(!state.watch)state.origin?.setLatLng(result.origin.point);
  state.line.push(L.circleMarker(result.arrival.point,{radius:5,color:'#fff5fd',fillColor:'#f278b4',fillOpacity:1,weight:2,interactive:false}).addTo(state.map));
  
  const distance=result.distance<1000?Math.round(result.distance)+' m':(result.distance/1000).toFixed(1).replace('.',',')+' km';
  const ride=profile==='car'?'De carro':'A pé';
  const gap=result.arrival.offset??0;
  const arrivalNote=gap>25?' A rota termina na via, a '+Math.round(gap)+' m do pino em linha reta.':'';
  state.lastResult=result;
  fitRoute(state,false);state.fit.hidden=false;
  stats.textContent=ride+' · '+distance+' · '+Math.max(1,Math.round(result.duration/60))+' min estimados.'+arrivalNote;
  $('#route-head').textContent=profile==='car'?'ROTA DE CARRO':'ROTA A PÉ';
  $('#route-sub').textContent=distance+' • '+Math.max(1,Math.round(result.duration/60))+' min';
  if(result.steps.length){
   streetSteps.append(...result.steps.filter(step=>step.type!=='arrive').map(step=>el('li',describeStep(step))));
   guide.hidden=false;
  }
 }catch{
  if(nav===state&&(!request.signal.aborted||request.signal.reason==='route-timeout'))stats.textContent='A rota não pôde ser calculada agora. Use o Google Maps ou tente outra origem.';
 }finally{clearTimeout(timeout);state.request=null;state.busy=false;state.button.disabled=false;}
}
$('#example-route').onclick=()=>show(demo.id);
const atlas=$('#atlas'), district=$('#mission-district'), atlasSlot=$('#atlas-slot'), atlasLive=$('#atlas-live');
const anchor=document.createComment('mission-map');
district.before(anchor);
const markerStorage='corre-de-dois:map-markers-v1';
let personalPins=[], waypoint=null, atlasFilter='all', extras, searchTarget=null;
const atlasPanel=$('#atlas-panel'), atlasPanelToggle=$('#atlas-panel-toggle');
function showAtlasPanel(open){
 atlasPanel.dataset.expanded=String(open);
 atlasPanelToggle.setAttribute('aria-expanded',String(open));
}
atlasPanelToggle.onclick=()=>showAtlasPanel(atlasPanel.dataset.expanded!=='true');
try{personalPins=(JSON.parse(localStorage.getItem(markerStorage))??[]).filter(p=>typeof p?.id==='string'&&safePlace(p)).slice(0,16);}catch{}
const atlasMatch=(m,category)=>category==='all'||category===m.kind;
const pinPoint=()=>{
 const c=boardMap.getCenter();
 const point=[c.lat,c.lng];
 if(searchTarget&&boardMap.distance(searchTarget.point,point)<2)return searchTarget;
 return safePlace({label:'Ponto no mapa',point});
};
function refreshAtlasLayers(){
 if(!boardMap||!window.L)return;
 if(!extras)extras=L.layerGroup().addTo(boardMap);else extras.clearLayers();
 const add=(point,kind,name)=>L.marker(point,{icon:pinIcon(kind),title:name,alt:name,keyboard:false,zIndexOffset:200}).addTo(extras);
 if(waypoint)add(waypoint.point,'direction','Destino GPS');
 if(atlasFilter==='all'||!atlas.open||atlasFilter==='personal')for(const p of personalPins)add(p.point,'star','Marcador pessoal');
}
function persistPins(){
 try{localStorage.setItem(markerStorage,JSON.stringify(personalPins));return true;}
 catch{return false;}
}
function renderAtlasIndex(placed){
 const index=$('#atlas-index');index.replaceChildren();
 if(!placed.length&&!(atlasFilter==='personal'||atlasFilter==='all'))index.append(el('p','Nenhuma missão com destino nesta categoria.'));
 if(atlasFilter==='all'&&!placed.length&&!personalPins.length)index.append(el('p','Sem missões com destino. Use a mira para marcar um ponto.'));
 for(const m of placed){
  const item=btn(null,'atlas-index-row',()=>focusMapMission(m));
  item.setAttribute('aria-pressed',String(m.id===focusedMission));item.append(icon(m.kind),el('span',m.title));
  index.append(item);
 }
 if(atlasFilter==='all'||atlasFilter==='personal'){
  if(atlasFilter==='personal'&&!personalPins.length)index.append(el('p','Nenhum marcador pessoal.'));
  for(const p of personalPins){
   const item=el('div',null,'atlas-personal');
   const focus=btn(null,'atlas-index-row',()=>{
    boardMap.setView(p.point,Math.max(boardMap.getZoom(),16),{animate:!reducedMotion});
    showAtlasPanel(false);if(atlasPanelToggle.offsetWidth)atlasPanelToggle.focus();
   });
   focus.append(icon('star'),el('span',p.label));
   const remove=btn('×','ghost',()=>{
    personalPins=personalPins.filter(x=>x.id!==p.id);persistPins();syncBoard(visible(missions,filter));$('#atlas-pin').focus();atlasLive.textContent='Marcador removido.';
   });
   remove.setAttribute('aria-label','Remover '+p.label);item.append(focus,remove);index.append(item);
  }
 }
 $('#atlas-route').hidden=!waypoint;$('#atlas-clear').hidden=!waypoint;$('#atlas-waypoint').textContent=waypoint?'Trocar destino':'Definir destino';
}
function drawAtlasFilters(){
 const filters=$('#atlas-filters');filters.replaceChildren();
 for(const [kind,name] of [['all','Tudo'],...Object.entries(categoryNames),['personal','Marcadores pessoais']]){
  const b=btn(null,'ghost',()=>{atlasFilter=kind;drawAtlasFilters();syncBoard(visible(missions,filter));$('#atlas-filters').querySelector('[data-active="true"]')?.focus();});
  b.dataset.active=String(atlasFilter===kind);b.setAttribute('aria-pressed',b.dataset.active);
  if(kind!=='all')b.append(icon(kind==='personal'?'star':kind));
  b.append(el('span',name));filters.append(b);
 }
}
const atlasSearch=$('#atlas-search'),atlasResults=$('#atlas-results');
let searchSequence=0;
atlasSearch.onsubmit=async event=>{
 event.preventDefault();const turn=++searchSequence,button=$('#atlas-search-submit');
 button.disabled=true;atlasResults.textContent='Buscando locais…';
 try{
  const places=await findPlaces($('#atlas-query').value);
  if(turn!==searchSequence||!atlas.open)return;
  if(!places.length){atlasResults.textContent='Nenhum local encontrado. Tente incluir a cidade.';return;}
  atlasResults.replaceChildren(...places.map(place=>btn(place.label,'atlas-index-row',()=>{
   searchTarget=place;
   waypoint=place;
   boardMap.setView(place.point,17,{animate:!reducedMotion});
   refreshAtlasLayers();renderAtlasIndex(visible(missions,filter).filter(m=>safePlace(m.destination)&&atlasMatch(m,atlasFilter)));
   atlasLive.textContent='Destino escolhido: '+place.label;
   showAtlasPanel(false);$('#atlas-route').focus();
  })));
 }catch(error){if(turn===searchSequence)atlasResults.textContent=error.message;}
 finally{if(turn===searchSequence)button.disabled=false;}
};
const reliefToggle=$('#atlas-relief');
reliefToggle.setAttribute('aria-pressed',String(useRelief));
reliefToggle.onclick=()=>{
 useRelief=!useRelief;
 reliefToggle.setAttribute('aria-pressed',String(useRelief));
 for(const layer of [boardTiles,nav?.tiles])if(layer){layer.options.relief=useRelief;layer.redraw();}
 try{localStorage.setItem('corre-de-dois:map-flat',useRelief?'0':'1');}catch{}
};
$('#open-atlas').onclick=()=>{
 if(!boardMap){tell('O mapa não está disponível neste navegador.');return;}
 const center=boardMap.getCenter();
 atlasSlot.append(district);atlas.showModal();atlasFilter='all';drawAtlasFilters();
 showAtlasPanel(false);boardMap.scrollWheelZoom.enable();
 boardMap.invalidateSize({pan:false,animate:false});boardMap.panTo(center,{animate:false});syncBoard(visible(missions,filter));
 boardMap.getContainer().focus({preventScroll:true});
};
$('#close-atlas').onclick=()=>atlas.close();
atlas.addEventListener('close',()=>{
 const center=boardMap.getCenter();
 searchSequence++;$('#atlas-search-submit').disabled=false;atlasResults.replaceChildren();
 boardMap.scrollWheelZoom.disable();anchor.after(district);atlasFilter='all';
 boardMap.invalidateSize({pan:false,animate:false});boardMap.panTo(center,{animate:false});
 syncBoard(visible(missions,filter));$('#open-atlas').focus({preventScroll:true});
});
$('#atlas-home').onclick=()=>{
 const m=missions.find(x=>x.id===focusedMission);
 boardMap.setView(m?.destination?.point??waypoint?.point??demoPlace.point,15,{animate:false});
 if(m?.destination)highlightMission(m);
 atlasLive.textContent='Mapa recentrado.';
};
$('#atlas-pin').onclick=()=>{
 if(personalPins.length>=16){atlasLive.textContent='Limite de 16 marcadores. Remova um primeiro.';return;}
 const place=pinPoint(),next=personalPins.length+1;
 personalPins.push({...place,id:crypto.randomUUID(),label:place.label==='Ponto no mapa'?'Marcador '+next:place.label});
 const saved=persistPins();syncBoard(visible(missions,filter));
 atlasLive.textContent=saved?'Marcador salvo neste navegador.':'Marcador salvo apenas nesta sessão.';
};
$('#atlas-waypoint').onclick=()=>{
 const point=pinPoint();waypoint={...point,label:point.label==='Ponto no mapa'?'Destino no mapa':point.label};
 syncBoard(visible(missions,filter));
 atlasLive.textContent='Destino marcado. Abra “Ver rota” para escolher a saída.';
};
$('#atlas-route').onclick=()=>{if(waypoint)openMap('route',waypoint,null,null,'direction');};
$('#atlas-clear').onclick=()=>{waypoint=null;syncBoard(visible(missions,filter));$('#atlas-waypoint').focus();atlasLive.textContent='Destino removido.';};
atlas.addEventListener('keydown',e=>{
 if(e.target!==boardMap?.getContainer()||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.key==='Enter'){e.preventDefault();$('#atlas-waypoint').click();}
 if(e.key.toLowerCase()==='m'){e.preventDefault();$('#atlas-pin').click();}
 if(e.key.toLowerCase()==='r'){e.preventDefault();$('#atlas-home').click();}
});
render();
window.addEventListener('load',()=>syncBoard(visible(missions,filter)),{once:true});
function siteLink(fragment){return location.origin+location.pathname+fragment;}
function copyButton(label,value,container){
 const button=btn(label,'ghost',async()=>{
  try{await navigator.clipboard.writeText(value);button.textContent='Link copiado';}
  catch{
   let box=container.querySelector('.copy-field');
   if(!box){box=el('textarea',null,'copy-field');box.readOnly=true;box.rows=3;box.setAttribute('aria-label','Link para copiar');container.append(box);}
   box.value=value;box.focus();box.select();
  }
 });
 return button;
}
function openFragment(){
 const hash=location.hash;
 if(!hash.startsWith('#missao=')&&!hash.startsWith('#resposta='))return;
 history.replaceState(null,'',location.pathname+location.search);
 const incoming=readMission(hash), reply=readReply(hash);
 if(incoming){
   const id='received-'+incoming.id;
   let m=missions.find(x=>x.id===id&&x.token===incoming.token);
   if(!m){
    if(missions.some(x=>x.id===id)){tell('Esse link não corresponde à missão recebida.');return;}
    const own=missions.find(x=>x.id===incoming.id&&!x.incoming&&x.token===incoming.token);
    if(own){show(own.id);return;}
    m=makeMission({...incoming,location:incoming.destination?.label},id);
    Object.assign(m,{incoming:true,sourceId:incoming.id,token:incoming.token,destination:incoming.destination});
    missions.unshift(m);remember();
   }
   filter='all';render();show(id);return;
 }
 if(reply){
   const m=missions.find(x=>!x.incoming&&!x.demo&&x.id===reply.id);
   if(!replyAllowed(m,reply)){tell('Essa resposta não corresponde a uma missão aberta neste navegador.');return;}
   const body=$('#receipt-detail');body.replaceChildren();
   const head=el('div',null,'dialog-head');
   const closeButton=btn('×','close',()=>close('receipt'));closeButton.setAttribute('aria-label','Fechar');
   head.append(el('h2','Resposta recebida'),closeButton);body.append(head);
   body.append(el('p',m.title+' · '+statusText[reply.status]));
   const controls=el('div',null,'actions');
   controls.append(btn('Atualizar minha missão','primary',()=>{
    if(!replyAllowed(m,reply))return;
    m.status=reply.status;remember();close('receipt');filter='all';render();show(m.id);
   }));
   body.append(controls);$('#receipt').showModal();return;
 }
 tell('Link de missão inválido ou incompleto.');
}
openFragment();
window.addEventListener('hashchange',openFragment);
