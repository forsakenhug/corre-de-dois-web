import {missionFragment,readMission,replyFragment,readReply,replyAllowed,isShareFragment} from './share.mjs?v=invites-1';
import {glyph,userMissions,categoryNames} from './mission-icons.mjs';
import {mapOptions,setZoomRail} from './map-controls.mjs?v=invites-1';
import {coastalLayer} from './map-tiles.mjs?v=mission-signal-1';
import {makeMission,advance,statusText,visible,route} from './model.mjs';
import {city,validPoint,safePlace,navUrl,routeEndpoint,decodeRoute,describeStep,findPlaces} from './gps.mjs?v=mission-flow-1';
import {buildRouteGuide,previewStep} from './route-guide.mjs';
import {locale,tr,applyLanguage} from './i18n.mjs?v=mission-signal-1';
applyLanguage();
const tx=(key,params)=>tr(key,params);
const $=s=>document.querySelector(s);
let destination=null;
const storageKey='corre-de-dois:v1';
let missions=[], filter='open', timer, boardMap, boardPins, focusedMission, viewSignature;
let boardTiles, useRelief=true, latestMission=null;
const announced=new Set();
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
try{useRelief=localStorage.getItem('corre-de-dois:map-flat')!=='1';}catch{}
const demoPlace=safePlace({label:'Casa das Tulhas · São Luís',point:[-2.529313,-44.305656]});
const demo={...makeMission({title:tr('Traga um café gelado'),person:'Lia',kind:'coffee',detail:tr('Sem açúcar, por favor.'),reward:tr('Você escolhe o filme.')},'demo-coffee'),demo:true,destination:demoPlace,location:demoPlace.label};
try {
  const saved=JSON.parse(localStorage.getItem(storageKey));
  missions=userMissions(saved);
} catch {}
function remember(){try{localStorage.setItem(storageKey,JSON.stringify(missions));return true;}catch{tell(tr('O navegador não permitiu salvar. As missões ficam só nesta sessão.'));return false;}}
function tell(message){
 const active=[...document.querySelectorAll('dialog[open]')].at(-1);
 let toast=$('#toast');
 if(active){toast=active.querySelector('.dialog-toast')??el('div',tr(''),'dialog-toast');toast.setAttribute('role','status');if(!toast.isConnected)active.append(toast);}
 clearTimeout(timer);toast.textContent=message;timer=setTimeout(()=>{toast.textContent=tr('');},4200);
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
 $('#mobile-count').textContent=String(rows.length);$('#mobile-count').hidden=!rows.length;
 $('#count').textContent=rows.length===1?tr('1 missão'):tx('{count} missões',{count:rows.length});
 $('#list').replaceChildren();
 $('#pins').replaceChildren();
 const points=[[33,42],[57,33],[28,72],[51,59],[20,52],[61,47]];
 rows.forEach(m=>{
  const card=btn(null,'card',()=>show(m.id));
  const symbol=icon(m.kind,'glyph');
  const copy=el('span',null);
  copy.append(el('strong',m.title),el('span',m.demo?'Exemplo · '+m.person:tx('Para {person}',{person:m.person}),'sub'));
  card.append(symbol,copy,el('span',tr(statusText[m.status]),'flag'));$('#list').append(card);
 });
 if(!rows.length){
   const blank=el('div',null,'empty-panel');
   if(!missions.length){
    blank.append(icon('other','empty-symbol'),el('strong',tr('Nenhuma missão por aqui')),el('p',tr('As missões que você criar ou receber aparecem aqui.')),btn(tr('Criar primeira missão'),'primary',openEditor));
   }else blank.append(el('p',tr('Nenhuma missão neste filtro.'),'empty'));
   $('#list').append(blank);
 }
 if(!window.L)rows.slice(0,points.length).forEach((m,i)=>{
  const pin=btn(null,'pin',()=>show(m.id));pin.append(icon(m.kind));
  pin.setAttribute('aria-label',tx('Abrir missão: {title}',{title:m.title}));
  pin.style.left=points[i][0]+'%';pin.style.top=points[i][1]+'%';$('#pins').append(pin);
 });
 syncBoard(rows);
 document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===filter)));
}
function show(id){
 if($('#mobile-missions').open)$('#mobile-missions').close();
 const m=id===demo.id?demo:missions.find(x=>x.id===id);if(!m)return;
 const d=$('#detail');d.replaceChildren();d.className='details mission-sheet';
 const head=el('div',null,'dialog-head');
 const x=btn(tr('×'),'close',()=>close('mission'));x.setAttribute('aria-label',tr('Fechar'));
 const heading=el('div',null,'mission-heading');
 heading.append(el('span',tr(m.demo?'DEMONSTRAÇÃO':m.incoming?'MISSÃO RECEBIDA':'SUA MISSÃO'),'mission-kicker'),el('h2',m.title));
 head.append(icon(m.kind,'mission-emblem'),heading,x);d.append(head);
 d.append(el('p',tx('Para {person}',{person:m.person})+' · '+(tr(categoryNames[m.kind]??'Outra'))+' · '+tr(statusText[m.status]),'mission-meta'));
 if(m.detail)d.append(el('p',m.detail));
 if(m.reward){const reward=el('p',null,'mission-reward');reward.append(icon('heart'),el('span',m.reward));d.append(reward);}
 if(m.location){
   d.append(el('p',tx('Destino: {place}',{place:m.location})));
   if(m.destination)d.append(btn(tr(m.demo?'Testar rota de carro':'Abrir GPS'),'light',()=>{close('mission');openMap('route',m.destination,()=>show(id),m.demo?[-2.5295,-44.3016]:null,m.kind);}));
   else d.append(link(tr('Ver destino no Google Maps'),route(m.location)));
 }
 const outgoing=el('div',null,'actions');
 if(!m.incoming&&!m.demo){
  if(!m.token){m.token=crypto.randomUUID();remember();}
  const url=siteLink(missionFragment(m)), message=outbound(m)+'\n\n'+tr('Abra a missão:')+' '+url;
  outgoing.append(link(tr('Enviar missão pelo WhatsApp'),'https://wa.me/?text='+encodeURIComponent(message),'primary outside'),
    copyButton('Copiar link da missão',url,d));d.append(outgoing);
  d.append(el('p',tr('Só aparece no seu aparelho até você enviar. Qualquer pessoa com o link pode abrir e responder.'),'nav-note'));
 }else if(m.incoming&&m.status!=='pending'){
  const answer=siteLink(replyFragment(m)), message=tr(statusText[m.status])+': '+m.title+'\n\n'+answer;
  outgoing.append(link(tr('Devolver resposta pelo WhatsApp'),'https://wa.me/?text='+encodeURIComponent(message),'primary outside'),
    copyButton('Copiar link da resposta',answer,d));d.append(outgoing);
  d.append(el('p',tr('Para atualizar o painel de quem enviou, devolva a resposta pelo link.'),'nav-note'));
 }
 const steps=el('div',null,'actions');
 const allowed={pending:[['accept','Marcar como aceita'],['decline','Marcar como recusada']],accepted:[['complete','Marcar como concluída'],['decline','Marcar como recusada']]};
 for(const [action,label] of m.demo?[]:(allowed[m.status]??[]))steps.append(btn(tr(m.incoming?({accept:'Aceitar missão',decline:'Recusar missão',complete:'Concluir missão'})[action]:label),action==='decline'?'ghost':'light',()=>{
  m.status=advance(m.status,action);remember();render();show(id);d.querySelector('.close').focus();
 }));
 if(steps.childElementCount)d.append(steps);
 if(!$('#mission').open)$('#mission').showModal();
}
const kindSelect=$('#form select[name=kind]');
function paintKind(){
 const k=kindSelect.value;
 $('#kind-preview').replaceChildren(icon(k),el('span',(tr(categoryNames[k]??'Outra'))+' · '+tr('símbolo no mapa')));
}
kindSelect.onchange=paintKind;paintKind();
const mobileSheet=$('#mobile-missions'),missionBoard=$('.board');
const boardAnchor=document.createComment('mission-board');missionBoard.before(boardAnchor);
function openEditor(){if(mobileSheet.open)mobileSheet.close();$('#editor').showModal();setEditorStep(editorStep);}
$('#add').onclick=openEditor;$('#mobile-add').onclick=openEditor;
$('#mobile-mission-open').onclick=()=>{$('#mobile-board-slot').append(missionBoard);mobileSheet.showModal();};
$('#mobile-mission-close').onclick=()=>mobileSheet.close();
mobileSheet.addEventListener('close',()=>{boardAnchor.after(missionBoard);});
mobileSheet.querySelector('.mobile-example').onclick=()=>show(demo.id);
$('#mobile-center').onclick=()=>{
 if(!boardMap){tell(tr('O mapa não está disponível neste navegador.'));return;}
 const mission=missions.find(x=>x.id===focusedMission);
 boardMap.setView(mission?.destination?.point??waypoint?.point??demoPlace.point,mission?.destination?15.5:15,{animate:!reducedMotion});
};
$('[data-close]').onclick=()=>close('editor');
const editorForm=$('#form');
let editorStep=0;
function setEditorStep(step,focus=true){
 editorStep=step;
 $('#editor-brief').hidden=step!==0;$('#editor-location').hidden=step!==1;$('#editor-back').hidden=step===0;
 for(const [i,id] of ['#mission-step-brief','#mission-step-place'].entries()){
  $(id).setAttribute('aria-current',i===step?'step':'false');
 }
 if(step===1)$('#editor-brief-summary').textContent=editorForm.elements.title.value.trim()+' · '+tx('Para {person}',{person:editorForm.elements.person.value.trim()});
 $('#editor-submit').textContent=tr(step===0?'Escolher destino':destination?'Criar missão':'Criar sem destino');
 if(focus)(step===0?editorForm.elements.title:$('#editor-place-title')).focus({preventScroll:true});
 if(focus)$('#editor').scrollTop=0;
}
$('#editor-back').onclick=()=>setEditorStep(0);
$('#editor-clear-place').onclick=()=>{pick(null);$('#place-query').focus();};
editorForm.onsubmit=e=>{
 e.preventDefault();
 for(const field of [editorForm.elements.title,editorForm.elements.person]){
  if(!field.value.trim()){
   setEditorStep(0,false);field.focus();tell(tr('Preencha o título e o apelido.'));return;
  }
 }
 if(editorStep===0){setEditorStep(1);return;}
 try{
   const m=makeMission({...Object.fromEntries(new FormData(e.target)),location:destination?.label},crypto.randomUUID());
   latestMission=m.id;focusedMission=m.id;
   if(destination)m.destination=destination;
   m.token=crypto.randomUUID();
   missions.unshift(m);const saved=remember();e.target.reset();paintKind();pick(null);
   editorForm.querySelector('.mission-extras').open=false;setEditorStep(0,false);
   close('editor');filter='open';render();show(m.id);if(saved)tell(tr('Missão criada.'));
 }catch(error){tell(tr(error.message));}
};
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;render();});
function outbound(m){
 return [tr('✦ NOVA MISSÃO'),m.title,tx('Para {person}',{person:m.person}),m.detail,
  m.location?tx('Destino: {place}',{place:m.destination?.label??m.location}):'',
  m.reward?tx('Recompensa: {reward}',{reward:m.reward}):''].filter(Boolean).join('\n');
}
function pick(value){
 destination=value;
 $('#picked').textContent=destination?tx('Destino: {place}',{place:destination.label}):tr('Nenhum destino escolhido.');
 $('#editor-clear-place').hidden=!destination;
 $('#places').replaceChildren();
 if(editorStep===1){
  $('#editor-submit').textContent=tr(destination?'Criar missão':'Criar sem destino');
  if(destination&&$('#editor').open)$('#editor-submit').focus({preventScroll:true});
 }
}
$('#search-place').onclick=async()=>{
 const b=$('#search-place'),out=$('#places');
 b.disabled=true;out.textContent=tr('Buscando no OpenStreetMap…');
 try{
  const places=await findPlaces($('#place-query').value);
  out.replaceChildren(...places.map(p=>btn(p.label,'ghost',()=>pick(p))));
  if(!places.length)out.textContent=tr('Nenhum resultado. Inclua a cidade ou marque o ponto no mapa.');
 }catch(e){out.textContent=tr(e.message);}
 finally{b.disabled=false;}
};
$('#place-query').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#search-place').click();}});
$('#choose-pin').onclick=()=>openMap('pick',destination,()=>{if($('#editor').open)(destination?$('#editor-submit'):$('#choose-pin')).focus({preventScroll:true});});
let nav=null, lastRoute=0;
const guide=$('#street-guide'), streetSteps=$('#street-steps'), preview=$('#route-preview');
$('#route-prev').onclick=()=>nav&&focusTurn(nav,nav.turn-1);
$('#route-next').onclick=()=>nav&&focusTurn(nav,nav.turn+1);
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
function pinIcon(kind,origin=false,mission=null){
 const flags=origin?' nav-origin':mission?(mission.id===focusedMission?' mission-pin-selected':'')+(mission.status==='accepted'?' mission-pin-active':'')+(mission.status==='done'?' mission-pin-complete':''):''; 
 const flare=mission?.reward?'<i class="mission-pin-reward">'+glyph('heart')+'</i>':'';
 return L.divIcon({html:'<span>'+glyph(origin?'direction':kind)+'</span>'+flare,className:'nav-pin'+flags,iconSize:[40,40],iconAnchor:[20,20]});
}
function missionLabel(m){
 if(m.demo)return 'DEMONSTRAÇÃO';
 if(m.status==='accepted')return 'EM ANDAMENTO';
 if(m.status==='done')return 'CONCLUÍDA';
 if(m.status==='declined')return 'RECUSADA';
 if(m.id===latestMission)return 'NOVA MISSÃO';
 return m.incoming?'MISSÃO RECEBIDA':'MISSÃO MARCADA';
}
function highlightMission(m){
 focusedMission=m?.id??null;
 const frame=$('#map-feature');
 frame.replaceChildren();
 boardPins?.eachLayer(mk=>{const id=mk.options.missionId;if(id){const selected=id===focusedMission;mk.getElement()?.classList.toggle('mission-pin-selected',selected);mk.setZIndexOffset(selected?800:0);}});
 if(!m){frame.hidden=true;return;}
 frame.hidden=false;
 const action=btn(null,'map-callout',()=>show(m.id));
 action.setAttribute('aria-label',tx('Abrir missão: {title}',{title:m.title}));
 const copy=el('span',null,'map-callout-copy');
 const tag=el('span',tr(missionLabel(m)),'map-callout-tag');
 action.dataset.missionStatus=m.status;
 if(m.id===latestMission&&!announced.has(m.id)){action.classList.add('mission-dispatch-in');announced.add(m.id);}
 const initial=(Array.from(String(m.person??'').trim())[0]??'✦').toLocaleUpperCase(locale);
 const badge=el('span',initial,'map-callout-monogram');badge.setAttribute('aria-hidden','true');
 const title=el('strong',m.title,'map-callout-title');
 const arrow=el('span','›','map-callout-chevron');arrow.setAttribute('aria-hidden','true');
 const header=el('span',null,'map-callout-header');header.append(badge,title,arrow);
 copy.append(header);
 if(m.reward){
  const reward=el('span',null,'map-callout-meta map-callout-reward');reward.append(icon('heart'),el('span',m.reward));copy.append(reward);
 }
 if(m.detail)copy.append(el('span',m.detail,'map-callout-detail'));
 if(m.destination?.label){
  const place=el('span',null,'map-callout-meta map-callout-place');place.append(icon('other'),el('span',m.destination.label));copy.append(place);
 }
 action.append(tag,copy);frame.append(action);
}
function installMapCredits(map,routing=false){
 const control=L.control({position:'bottomright'});
 control.onAdd=()=>{
  const dock=el('div',null,'map-credit-dock');
  const info=el('div',null,'map-credit-panel');info.hidden=true;
  const item=(label,url)=>link(label,url,'map-credit-link');
  const osm=()=>item('© OpenStreetMap','https://www.openstreetmap.org/copyright');
  const tiles=()=>item('© OpenMapTiles','https://openmaptiles.org/docs/terminology/attribution/');
  const provider=()=>item('OpenFreeMap','https://openfreemap.org/');
  const visible=el('span',null,'map-credit-core');
  const wide=el('span',null,'map-credit-wide');wide.append(tiles(),provider());visible.append(osm(),wide);
  const toggle=btn('ⓘ','map-credit-toggle',()=>setOpen(info.hidden));
  toggle.setAttribute('aria-label',tr('Créditos do mapa'));
  toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls',map.getContainer().id+'-credits');
  info.id=map.getContainer().id+'-credits';
  info.append(el('strong',tr('Créditos do mapa')),osm(),tiles(),provider(),item('Leaflet','https://leafletjs.com/'));
  if(routing)info.append(item('FOSSGIS / OSRM','https://routing.openstreetmap.de/about.html'));
  function setOpen(open){info.hidden=!open;toggle.setAttribute('aria-expanded',String(open));}
  dock.append(visible,toggle,info);
  L.DomEvent.disableClickPropagation(dock);
  L.DomEvent.disableScrollPropagation(dock);
  dock.addEventListener('keydown',event=>{
   if(event.key==='Escape'&&!info.hidden){event.preventDefault();event.stopPropagation();setOpen(false);toggle.focus({preventScroll:true});}
  });
  return dock;
 };
 control.addTo(map);
 return control;
}
function clearRoute(state){
 state.line.forEach(part=>part.remove());state.line=[];state.lastResult=null;if(state.fit)state.fit.hidden=true;
 state.turnDot?.remove();state.turnDot=null;state.turnGuide=null;state.turn=null;
 guide.hidden=true;guide.open=false;streetSteps.replaceChildren();preview.hidden=true;
}
function syncBoard(rows){
 const info=$('#mapmsg');
 if(!window.L){
   $('#map-source').textContent=tr('Ilustração • mapa real indisponível');
   info.textContent=tr('Abra uma missão na lista.');
   return;
 }
 if(!boardMap){
  $('#board-map').closest('.map').classList.add('has-streets');
  boardMap=L.map('board-map',{...mapOptions(reducedMotion),zoomControl:false,attributionControl:false}).setView(demoPlace.point,15);
  const view=boardTiles=tileLayer(false);
  installMapCredits(boardMap);
  L.control.scale({position:'bottomleft',imperial:false,maxWidth:80}).addTo(boardMap);
  trackTiles(view,$('#board-map').parentElement,$('#map-source'));view.addTo(boardMap);
  setZoomRail(boardMap,$('#atlas-zoom'),$('#atlas-zoom-value'),locale,tr);
  L.control.zoom({position:'bottomright',zoomInTitle:tr('Aproximar'),zoomOutTitle:tr('Afastar')}).addTo(boardMap);
  boardPins=L.layerGroup().addTo(boardMap);
  $('#board-map').closest('.map').classList.add('has-streets');
  $('#map-source').textContent=tr('Ruas e destinos reais');
 }
 boardPins.clearLayers();
 const placed=rows.filter(m=>safePlace(m.destination)&&(!atlas?.open||atlasMatch(m,atlasFilter)));
 const points=placed.map(m=>{
  const title=tx('Destacar missão: {title}',{title:m.title});
  const marker=L.marker(m.destination.point,{icon:pinIcon(m.kind,false,m),title,alt:title,missionId:m.id}).addTo(boardPins);
  marker.on('click',()=>focusMapMission(m));
  return m.destination.point;
 });
 const signature=placed.map(m=>m.id+'@'+m.destination.point.join(',')).join('|');
 if(signature!==viewSignature&&!atlas.open){
  if(points.length>1)boardMap.fitBounds(L.latLngBounds(points).pad(.28),{maxZoom:16});
  else if(points.length===1)boardMap.setView(points[0],matchMedia('(max-width:730px)').matches?15:14);
 }
 viewSignature=signature;
 refreshAtlasLayers();
 highlightMission(placed.find(m=>m.id===focusedMission)??placed[0]);
 if(atlas.open)renderAtlasIndex(placed);
 info.textContent=tr(points.length?'Toque num pino para trocar a missão em destaque.':'Adicione um destino à missão para aparecer no mapa.');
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
 const copy=el('span',tr('Carregando ruas…'));copy.setAttribute('role','status');
 const retry=btn(tr('Tentar novamente'),'ghost',()=>{completed=false;failed=false;tiles.redraw();});
 retry.hidden=true;notice.append(copy,retry);host.append(notice);
 const state=()=>{notice.hidden=completed&&!failed;retry.hidden=!failed;copy.textContent=tr(failed?'Parte do mapa não carregou.':'Carregando ruas…');
  if(caption)caption.textContent=tr(failed?'Ruas parcialmente indisponíveis':'Ruas e destinos reais');};
 tiles.on('loading',()=>{failed=false;attempted=true;if(!completed)state();});
 tiles.on('tileerror',()=>{failed=true;if(attempted)state();});
 tiles.on('load',()=>{completed=true;state();});
 notice.hidden=false;
}
function interestText(state){
 return tr(state.mode==='pick'?'Toque no mapa ou use “Marcar centro do mapa”.':'Escolha como sair e toque em “Usar minha localização”.');
}
function openMap(mode,place,after,demoOrigin,kind='other',received=null){
 if(dlg.open)return;
 const state={mode,place,after,profile:'car',watch:null,pos:null,marker:null,line:[],lastResult:null};
 nav=state;actions.replaceChildren();
 dlg.classList.toggle('received-view',Boolean(received));
 $('#route-ribbon').dataset.received=String(Boolean(received));
 const delivery=$('#nav-received');delivery.hidden=!received;delivery.replaceChildren();
 if(received){
  const meta=el('div',null,'nav-mission-meta');
  meta.append(el('span',tx('Uma missão para {person}',{person:received.person})));
  if(received.reward){const reward=el('span',null,'nav-mission-reward');reward.append(icon('heart'),el('span',received.reward));meta.append(reward);}
  delivery.append(meta,btn(tr('Ver detalhes da missão'),'light',()=>dlg.close()));
 }
 guide.hidden=true;guide.open=false;streetSteps.replaceChildren();preview.hidden=true;
 note.textContent=tr('');
 $('#nav-title').textContent=received?received.title:mode==='pick'?tr('Marque o destino'):place.label;
 stats.textContent=interestText(state);
 $('#route-ribbon').hidden=mode!=='route';
 $('#route-symbol').replaceChildren(icon(kind));
 $('#route-head').textContent=received?tr(missionLabel(received)):tr('DESTINO MARCADO');
 $('#route-sub').textContent=place?.label??'';
 dlg.showModal();
 if(mode==='route'){
   const fallback=link(tr('Google Maps'),navUrl(place),'ghost outside');actions.append(fallback);state.fallback=fallback;
 }
 if(!window.L){stats.textContent=tr('Mapa indisponível neste navegador.');return;}
 const starting=place?.point??city;
 const map=L.map('live-map',{...mapOptions(reducedMotion,true),zoomControl:false,attributionControl:false}).setView(starting,place?16:14);state.map=map;
 L.control.zoom({zoomInTitle:tr('Aproximar'),zoomOutTitle:tr('Afastar')}).addTo(map);
 const tiles=tileLayer(mode==='route');state.tiles=tiles;
 installMapCredits(map,mode==='route');
 L.control.scale({position:'bottomleft',imperial:false,maxWidth:80}).addTo(map);
 $('#navigator .map-health')?.remove();
 trackTiles(tiles,$('#live-map').parentElement);tiles.addTo(map);
 const fit=btn(tr('Enquadrar rota'),'ghost',()=>fitRoute(state));fit.classList.add('route-fit');fit.hidden=true;actions.append(fit);state.fit=fit;
 const marker=(point)=>{
  if(state.marker)state.marker.setLatLng(point);
  else state.marker=L.marker(point,{icon:pinIcon(kind),alt:tr('Destino'),keyboard:false}).addTo(map);
 };
 if(place)marker(place.point);
 if(mode==='pick'){
  const assign=pt=>{
    state.place=safePlace({label:$('#place-query').value.trim()||tr('Ponto marcado no mapa'),point:[pt.lat,pt.lng]});
    marker(state.place.point);stats.textContent=tr('Ponto escolhido. Confirme para usar na missão.');confirm.disabled=false;
  };
  const center=btn(tr('Marcar centro do mapa'),'ghost',()=>assign(map.getCenter()));
  const confirm=btn(tr('Usar este ponto'),'primary',()=>{if(state.place){pick(state.place);dlg.close();}});
  confirm.disabled=!place;
  map.on('click',e=>assign(e.latlng));
  actions.append(center,confirm);return;
 }
 const select=el('select',null);select.setAttribute('aria-label',tr('Meio de transporte'));
 for(const [value,name] of [['car','De carro'],['foot','A pé']]){
   const option=el('option',tr(name));option.value=value;select.append(option);
 }
 select.className='nav-mode';select.onchange=()=>{
   state.profile=select.value;state.fallback.href=navUrl(place,state.profile);
   state.request?.abort();clearRoute(state);$('#route-head').textContent=tr('DESTINO MARCADO');$('#route-sub').textContent=place.label;
   if(state.pos)stats.textContent=tr('Meio alterado. Toque em “Recalcular rota”.');
 };
 const run=btn(tr('Usar minha localização'),'primary',()=>gpsStart(state));state.button=run;
 const start=btn(tr('Escolher saída no mapa'),'ghost',()=>{
   if(state.watch!=null){navigator.geolocation.clearWatch(state.watch);state.watch=null;}
   state.request?.abort();clearRoute(state);state.origin?.remove();state.origin=null;
   state.pos=null;state.gpsToken=null;state.button.textContent=tr('Usar minha localização');
   stats.textContent=tr('Toque no ponto de saída no mapa.');state.manual=true;
 });
 map.on('click',event=>{
   if(!state.manual)return;state.manual=false;
   setOrigin(state,[event.latlng.lat,event.latlng.lng]);
   state.button.textContent=tr('Recalcular rota');calculate(state);
 });
 note.textContent=tr('Seu parceiro não recebe sua localização. Para calcular o trajeto, a origem e o destino são enviados ao serviço de rotas FOSSGIS. O ponto acompanha você enquanto esta tela fica aberta.');
 actions.prepend(select,run,start);
 if(demoOrigin){setOrigin(state,demoOrigin);state.button.textContent=tr('Recalcular rota');calculate(state);}
}
function setOrigin(state,point){
 if(!validPoint(point))return;
 state.pos=point;
 if(state.origin)state.origin.setLatLng(point);
 else state.origin=L.marker(point,{icon:pinIcon('●',true),alt:tr('Ponto de partida'),keyboard:false}).addTo(state.map);
}
function gpsStart(state){
 if(state.pos){calculate(state);return;}
 if(!navigator.geolocation){stats.textContent=tr('GPS indisponível. Escolha uma saída no mapa.');return;}
 state.manual=false;
 if(state.watch!=null)navigator.geolocation.clearWatch(state.watch);
 const token={};state.gpsToken=token;
 stats.textContent=tr('Aguardando permissão e sinal do GPS…');
 state.watch=navigator.geolocation.watchPosition(position=>{
  if(nav!==state||state.gpsToken!==token)return;
  const first=!state.pos;setOrigin(state,[position.coords.latitude,position.coords.longitude]);
  if(Number.isFinite(position.coords.heading))state.origin?.getElement()?.style.setProperty('--heading',position.coords.heading+'deg');
  if(first){state.button.textContent=tr('Recalcular rota');calculate(state);}
 },()=>{
  if(nav!==state||state.gpsToken!==token)return;
  stats.textContent=tr('Não consegui acessar o GPS. Escolha a saída no mapa ou use o Google Maps.');
 },{enableHighAccuracy:true,maximumAge:4000,timeout:12000});
}
function focusTurn(state,index,center=true){
 if(!Number.isInteger(index))return;
 const turn=previewStep(state.turnGuide,index);
 if(!turn)return;
 state.turn=turn.index;
 $('#route-step-index').textContent=tx('Manobra {current} de {total}',{current:turn.index+1,total:turn.total});
 $('#route-step-text').textContent=describeStep(turn.step,tr);
 $('#route-prev').setAttribute('aria-disabled',String(turn.index===0));
 $('#route-next').setAttribute('aria-disabled',String(turn.index===turn.total-1));
 streetSteps.querySelectorAll('button').forEach((button,i)=>button.setAttribute('aria-current',i===turn.index?'step':'false'));
 if(!center)return;
 if(!state.turnDot)state.turnDot=L.circleMarker(turn.point,{radius:8,color:'#faf0e7',fillColor:'#ba3688',fillOpacity:1,weight:3,interactive:false}).addTo(state.map);
 else state.turnDot.setLatLng(turn.point);
 state.map.setView(turn.point,Math.max(16.75,state.map.getZoom()),{animate:!reducedMotion});
}
function fitRoute(state,animate=!reducedMotion){
 if(!state.lastResult)return;
 state.turnDot?.remove();state.turnDot=null;
 state.map.fitBounds(L.latLngBounds([...state.lastResult.points,state.place.point]).pad(.08),{maxZoom:17,paddingTopLeft:[30,82],paddingBottomRight:[26,28],animate});
}
async function calculate(state){
 if(state.busy||!state.pos)return;
 if(Date.now()-lastRoute<1200){stats.textContent=tr('Aguarde um instante para recalcular.');return;}
 lastRoute=Date.now();state.busy=true;state.button.disabled=true;
 stats.textContent=tr('Calculando pelas ruas…');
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
  
  const distance=result.distance<1000?Math.round(result.distance)+' m':(result.distance/1000).toLocaleString(locale,{minimumFractionDigits:1,maximumFractionDigits:1})+' km';
  const minutes=Math.max(1,Math.round(result.duration/60));
  const ride=profile==='car'?'De carro':'A pé';
  const gap=result.arrival.offset??0;
  const arrivalNote=gap>25?' '+tx('A rota termina na via, a {distance} m do pino em linha reta.',{distance:Math.round(gap)}):'';
  state.lastResult=result;
  fitRoute(state,false);state.fit.hidden=false;
  stats.textContent=tx('{ride} · {distance} · {minutes} min estimados.',{ride:tr(ride),distance,minutes})+arrivalNote;
  $('#route-head').textContent=tr(profile==='car'?'ROTA DE CARRO':'ROTA A PÉ');
  $('#route-sub').textContent=tx('{distance} · {minutes} min',{distance,minutes});
  state.turnGuide=buildRouteGuide(result);
  if(state.turnGuide&&state.turnGuide.steps.length>1){
   streetSteps.append(...state.turnGuide.steps.map((step,i)=>{
    const item=el('li',null);item.append(btn(describeStep(step,tr),'ghost',()=>focusTurn(state,i)));return item;
   }));
   guide.hidden=false;preview.hidden=false;
   focusTurn(state,0,false);
  }
 }catch{
  if(nav===state&&(!request.signal.aborted||request.signal.reason==='route-timeout'))stats.textContent=tr('A rota não pôde ser calculada agora. Use o Google Maps ou tente outra origem.');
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
 if(waypoint)add(waypoint.point,'direction',tr('Destino GPS'));
 if(atlasFilter==='all'||!atlas.open||atlasFilter==='personal')for(const p of personalPins)add(p.point,'star',tr('Marcador pessoal'));
}
function persistPins(){
 try{localStorage.setItem(markerStorage,JSON.stringify(personalPins));return true;}
 catch{return false;}
}
function renderAtlasIndex(placed){
 const index=$('#atlas-index');index.replaceChildren();
 if(!placed.length&&!(atlasFilter==='personal'||atlasFilter==='all'))index.append(el('p',tr('Nenhuma missão com destino nesta categoria.')));
 if(atlasFilter==='all'&&!placed.length&&!personalPins.length)index.append(el('p',tr('Sem missões com destino. Use a mira para marcar um ponto.')));
 for(const m of placed){
  const item=btn(null,'atlas-index-row',()=>focusMapMission(m));
  item.setAttribute('aria-pressed',String(m.id===focusedMission));item.append(icon(m.kind),el('span',m.title));
  index.append(item);
 }
 if(atlasFilter==='all'||atlasFilter==='personal'){
  if(atlasFilter==='personal'&&!personalPins.length)index.append(el('p',tr('Nenhum marcador pessoal.')));
  for(const p of personalPins){
   const item=el('div',null,'atlas-personal');
   const focus=btn(null,'atlas-index-row',()=>{
    boardMap.setView(p.point,Math.max(boardMap.getZoom(),16),{animate:!reducedMotion});
    showAtlasPanel(false);if(atlasPanelToggle.offsetWidth)atlasPanelToggle.focus();
   });
   focus.append(icon('star'),el('span',p.label));
   const remove=btn(tr('×'),'ghost',()=>{
    personalPins=personalPins.filter(x=>x.id!==p.id);persistPins();syncBoard(visible(missions,filter));$('#atlas-pin').focus();atlasLive.textContent=tr('Marcador removido.');
   });
   remove.setAttribute('aria-label',tx('Remover {place}',{place:p.label}));item.append(focus,remove);index.append(item);
  }
 }
 $('#atlas-route').hidden=!waypoint;$('#atlas-clear').hidden=!waypoint;$('#atlas-waypoint').textContent=waypoint?tr('Trocar destino'):tr('Definir destino');
}
function drawAtlasFilters(){
 const filters=$('#atlas-filters');filters.replaceChildren();
 for(const [kind,name] of [['all','Tudo'],...Object.entries(categoryNames),['personal','Marcadores pessoais']]){
  const b=btn(null,'ghost',()=>{atlasFilter=kind;drawAtlasFilters();syncBoard(visible(missions,filter));$('#atlas-filters').querySelector('[data-active="true"]')?.focus();});
  b.dataset.active=String(atlasFilter===kind);b.setAttribute('aria-pressed',b.dataset.active);
  if(kind!=='all')b.append(icon(kind==='personal'?'star':kind));
  b.append(el('span',tr(name)));filters.append(b);
 }
}
const atlasSearch=$('#atlas-search'),atlasResults=$('#atlas-results');
let searchSequence=0;
atlasSearch.onsubmit=async event=>{
 event.preventDefault();const turn=++searchSequence,button=$('#atlas-search-submit');
 button.disabled=true;atlasResults.textContent=tr('Buscando locais…');
 try{
  const places=await findPlaces($('#atlas-query').value);
  if(turn!==searchSequence||!atlas.open)return;
  if(!places.length){atlasResults.textContent=tr('Nenhum local encontrado. Tente incluir a cidade.');return;}
  atlasResults.replaceChildren(...places.map(place=>btn(place.label,'atlas-index-row',()=>{
   searchTarget=place;
   waypoint=place;
   boardMap.setView(place.point,17,{animate:!reducedMotion});
   refreshAtlasLayers();renderAtlasIndex(visible(missions,filter).filter(m=>safePlace(m.destination)&&atlasMatch(m,atlasFilter)));
   atlasLive.textContent=tx('Destino escolhido: {place}',{place:place.label});
   showAtlasPanel(false);$('#atlas-route').focus();
  })));
 }catch(error){if(turn===searchSequence)atlasResults.textContent=tr(error.message);}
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
 if(!boardMap){tell(tr('O mapa não está disponível neste navegador.'));return;}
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
 atlasLive.textContent=tr('Mapa recentrado.');
};
$('#atlas-pin').onclick=()=>{
 if(personalPins.length>=16){atlasLive.textContent=tr('Limite de 16 marcadores. Remova um primeiro.');return;}
 const place=pinPoint(),next=personalPins.length+1;
 personalPins.push({...place,id:crypto.randomUUID(),label:place.label==='Ponto no mapa'?tx('Marcador {number}',{number:next}):place.label});
 const saved=persistPins();syncBoard(visible(missions,filter));
 atlasLive.textContent=tr(saved?'Marcador salvo neste navegador.':'Marcador salvo apenas nesta sessão.');
};
$('#atlas-waypoint').onclick=()=>{
 const point=pinPoint();waypoint={...point,label:point.label==='Ponto no mapa'?tr('Destino no mapa'):point.label};
 syncBoard(visible(missions,filter));
 atlasLive.textContent=tr('Destino marcado. Abra “Ver rota” para escolher a saída.');
};
$('#atlas-route').onclick=()=>{if(waypoint)openMap('route',waypoint,null,null,'direction');};
$('#atlas-clear').onclick=()=>{waypoint=null;syncBoard(visible(missions,filter));$('#atlas-waypoint').focus();atlasLive.textContent=tr('Destino removido.');};
atlas.addEventListener('keydown',e=>{
 if(e.target!==boardMap?.getContainer()||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.key==='Enter'){e.preventDefault();$('#atlas-waypoint').click();}
 if(e.key.toLowerCase()==='m'){e.preventDefault();$('#atlas-pin').click();}
 if(e.key.toLowerCase()==='r'){e.preventDefault();$('#atlas-home').click();}
});
render();
window.addEventListener('load',()=>syncBoard(visible(missions,filter)),{once:true});
function siteLink(fragment){return location.origin+location.pathname+'?v=1'+fragment;}
function copyButton(label,value,container){
 const button=btn(tr(label),'ghost',async()=>{
  try{await navigator.clipboard.writeText(value);button.textContent=tr('Link copiado');}
  catch{
   let box=container.querySelector('.copy-field');
   if(!box){box=el('textarea',null,'copy-field');box.readOnly=true;box.rows=3;box.setAttribute('aria-label',tr('Link para copiar'));container.append(box);}
   box.value=value;box.focus();box.select();
  }
 });
 return button;
}
function openFragment(){
 const hash=location.hash;
 if(!isShareFragment(hash))return;
 history.replaceState(null,'',location.pathname+location.search);
 const incoming=readMission(hash), reply=readReply(hash);
 if(incoming){
   const id='received-'+incoming.id;
   let m=missions.find(x=>x.id===id&&x.token===incoming.token);
   if(!m){
    if(missions.some(x=>x.id===id)){tell(tr('Esse link não corresponde à missão recebida.'));return;}
    const own=missions.find(x=>x.id===incoming.id&&!x.incoming&&x.token===incoming.token);
    if(own){show(own.id);return;}
    m=makeMission({...incoming,location:incoming.destination?.label},id);
    Object.assign(m,{incoming:true,sourceId:incoming.id,token:incoming.token,destination:incoming.destination});
    missions.unshift(m);remember();latestMission=m.id;focusedMission=m.id;
   }
   filter='all';render();
   if(m.destination&&window.L){
    if(dlg.open){show(id);return;}
    openMap('route',m.destination,()=>show(id),null,m.kind,m);
   }else show(id);
   return;
 }
 if(reply){
   const m=missions.find(x=>!x.incoming&&!x.demo&&x.id===reply.id);
   if(!replyAllowed(m,reply)){tell(tr('Essa resposta não corresponde a uma missão aberta neste navegador.'));return;}
   const body=$('#receipt-detail');body.replaceChildren();
   const head=el('div',null,'dialog-head');
   const closeButton=btn(tr('×'),'close',()=>close('receipt'));closeButton.setAttribute('aria-label',tr('Fechar'));
   head.append(el('h2','Resposta recebida'),closeButton);body.append(head);
   body.append(el('p',m.title+' · '+tr(statusText[reply.status])));
   const controls=el('div',null,'actions');
   controls.append(btn(tr('Atualizar minha missão'),'primary',()=>{
    if(!replyAllowed(m,reply))return;
    m.status=reply.status;remember();close('receipt');filter='all';render();show(m.id);
   }));
   body.append(controls);$('#receipt').showModal();return;
 }
 tell(tr('Link de missão inválido ou incompleto.'));
}
openFragment();
window.addEventListener('hashchange',openFragment);
