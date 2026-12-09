import {clean, route} from './model.mjs';
export const city=[-2.5317,-44.2988];
export const validPoint=v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite)&&Math.abs(v[0])<=90&&Math.abs(v[1])<=180;
export function safePlace(value){
 if(!value||!validPoint(value.point)||!clean(value.label,180))return null;
 return {label:clean(value.label,180),point:value.point.map(n=>Math.round(n*1e6)/1e6)};
}
export const navUrl=(dest,mode='car')=>dest
 ? 'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(dest.point.join(','))+'&travelmode='+(mode==='car'?'driving':'walking')+'&dir_action=navigate'
 : route('');
export function routeEndpoint(start,end,mode='car'){
 if(!validPoint(start)||!validPoint(end))throw Error('Coordenadas inválidas.');
 const transport=mode==='car'?'car':'foot',coords=[start,end].map(([x,y])=>[y,x].map(n=>n.toFixed(6)).join(',')).join(';');
 return 'https://routing.openstreetmap.de/routed-'+transport+'/route/v1/'+(transport==='car'?'driving':'foot')+'/'+coords+'?overview=full&geometries=geojson&steps=true&alternatives=false';
}
export function decodeRoute(result){
 const best=result?.routes?.[0];
 if(result?.code!=='Ok'||!Array.isArray(best?.geometry?.coordinates))throw Error('Não foi possível encontrar uma rota.');
 const points=best.geometry.coordinates.map(([lng,lat])=>[lat,lng]);
 if(points.length<2||!points.every(validPoint)||!Number.isFinite(best.distance)||!Number.isFinite(best.duration))throw Error('Trajeto indisponível.');
 const waypoint=(w,fallback)=>{
  const point=Array.isArray(w?.location)?[w.location[1],w.location[0]]:null;
  return {point:validPoint(point)?point:fallback,name:clean(w?.name,100),offset:Number.isFinite(w?.distance)?Math.max(0,w.distance):null};
 };
 const steps=(Array.isArray(best.legs)?best.legs:[]).flatMap(leg=>Array.isArray(leg.steps)?leg.steps:[]).flatMap(step=>{
  const {type,modifier,location}=step.maneuver??{};
  if(!Array.isArray(location))return [];
  const point=[location[1],location[0]];
  return validPoint(point)?[{point,type,modifier,name:clean(step.name,100)}]:[];
 });
 return {points,distance:best.distance,duration:best.duration,origin:waypoint(result.waypoints?.[0],points[0]),arrival:waypoint(result.waypoints?.[1],points.at(-1)),steps};
}
export function describeStep(step,tr=text=>text){
 if(!step)return '';
 if(step.type==='depart')return step.name?tr('Saia pela {street}').replace('{street}',()=>step.name):tr('Siga pela via indicada');
 if(step.type==='arrive')return tr('Chegada pela via');
 const d=step.modifier??'';
 let action='Siga em frente';
 if(step.type==='roundabout'||step.type==='rotary')action='Entre na rotatória';
 else if(d==='uturn')action='Faça o retorno';
 else if(step.type==='fork'&&(d.includes('left')||d.includes('right')))action=d.includes('left')?'Mantenha-se à esquerda':'Mantenha-se à direita';
 else if(d.includes('left')||d.includes('right'))action=d.includes('left')?'Vire à esquerda':'Vire à direita';
 return tr(action)+(step.name?' · '+step.name:'');
}
const cached=new Map();let lastSearch=0;
export async function findPlaces(query){
 const q=clean(query,100);
 if(q.length<4)throw Error('Digite o nome e a cidade do estabelecimento.');
 if(cached.has(q))return cached.get(q);
 if(Date.now()-lastSearch<1200)throw Error('Aguarde um instante antes de buscar de novo.');
 lastSearch=Date.now();
 const res=await fetch('https://photon.komoot.io/api/?'+new URLSearchParams({q,limit:'5'}),{signal:AbortSignal.timeout(10000)});
 if(!res.ok)throw Error('Busca indisponível. Você pode marcar o ponto no mapa.');
 const data=await res.json();
 const result=(data.features??[]).flatMap(f=>{
  if(f.geometry?.type!=='Point')return [];
  const [lng,lat]=f.geometry.coordinates??[];
  const p=f.properties??{};
  const label=[...new Set([p.name,[p.street,p.housenumber].filter(Boolean).join(' '),p.city||p.county,p.state].filter(Boolean))].join(', ');
  const item=safePlace({label,point:[lat,lng]});
  return item?[item]:[];
 });
 cached.set(q,result);
 return result;
}
export function encodeMission(m){
 if(!safePlace(m.destination))throw Error('Selecione um destino.');
 const payload={title:clean(m.title,72),person:clean(m.person,36),detail:clean(m.detail,240),reward:clean(m.reward,60),kind:clean(m.kind,15),destination:safePlace(m.destination)};
 return '#missao='+encodeURIComponent(JSON.stringify(payload));
}
export function decodeMission(fragment){
 if(typeof fragment!=='string'||!fragment.startsWith('#missao=')||fragment.length>6400)return null;
 try{
  const m=JSON.parse(decodeURIComponent(fragment.slice(8)));
  if(!safePlace(m?.destination)||!clean(m.title,72)||!clean(m.person,36))return null;
  return {title:clean(m.title,72),person:clean(m.person,36),detail:clean(m.detail,240),reward:clean(m.reward,60),kind:clean(m.kind,15),destination:safePlace(m.destination)};
 }catch{return null;}
}
