const EARTH_RADIUS = 6371008.8;
const RAD = Math.PI / 180;
const MAX_POINTS = 25000;
const MAX_STEPS = 1000;
const clamp = (value, low, high) => Math.min(high, Math.max(low,value));
const validNumber = (value, max) => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= max;
const validPoint = value => Array.isArray(value) && value.length === 2 && validNumber(value[0],90) && validNumber(value[1],180);
const wrap = difference => ((difference + 540) % 360) - 180;
const freezePoint = value => Object.freeze([value[0],value[1]]);
const plain = value => typeof value === 'string' ? value.slice(0,120) : '';

function distance(a,b){
 const h = Math.sin((b[0]-a[0])*RAD/2)**2 + Math.cos(a[0]*RAD)*Math.cos(b[0]*RAD)*Math.sin(wrap(b[1]-a[1])*RAD/2)**2;
 return 2*EARTH_RADIUS*Math.asin(Math.sqrt(clamp(h,0,1)));
}

function segment(a,b,start,length){
 const scale = Math.max(1e-7, Math.cos((a[0]+b[0])*RAD/2));
 const lng = wrap(b[1]-a[1]);
 const dx = lng*RAD*EARTH_RADIUS*scale, dy = (b[0]-a[0])*RAD*EARTH_RADIUS;
 return Object.freeze({a,b,scale,lng,dx,dy,start,length});
}

function project(segment,point,index){
 const {a,b,dx,dy,scale,lng,start,length} = segment;
 const x = wrap(point[1]-a[1])*RAD*EARTH_RADIUS*scale;
 const y = (point[0]-a[0])*RAD*EARTH_RADIUS;
 const factor = clamp((dx*x+dy*y)/(dx**2+dy**2),0,1);
 const projected = factor===0?a:factor===1?b:[a[0]+(b[0]-a[0])*factor,wrap(a[1]+lng*factor)];
 return {point:projected,position:start+length*factor,offset:distance(projected,point),segment:index};
}

function matchStep(segments,point,fromIndex,position){
 let best = null;
 for(let index=fromIndex;index<segments.length;index++){
  const item=project(segments[index],point,index);
  if(item.position<position-.01)continue;
  if(!best || item.offset<best.offset)best=item;
  if(item.offset<1)break;
 }
 return best;
}

export function buildRouteGuide(route){
 const raw = route?.points;
 if(!Array.isArray(raw)||raw.length<2||raw.length>MAX_POINTS)return null;
 for(const point of raw)if(!validPoint(point))return null;
 const points=Object.freeze(raw.map(freezePoint)), segments=[];
 let total=0;
 for(let i=1;i<points.length;i++){
  const length=distance(points[i-1],points[i]);
  if(length<.01)continue;
  segments.push(segment(points[i-1],points[i],total,length));
  total+=length;
 }
 if(!segments.length)return null;
 const steps=[];
 let cursor=0,previous=0;
 for(const original of Array.isArray(route.steps)?route.steps.slice(0,MAX_STEPS):[]){
  if(!validPoint(original?.point))continue;
  const type=plain(original.type);
  if(type==='arrive')continue;
  const match=type==='depart'&&!steps.length
   ?{segment:0,position:0,offset:distance(original.point,points[0])}
   :matchStep(segments,original.point,cursor,previous);
  if(!match || match.offset>65)continue;
  cursor=match.segment;
  previous=Math.max(previous,match.position);
  steps.push(Object.freeze({point:freezePoint(original.point),type,modifier:plain(original.modifier),name:plain(original.name),position:previous}));
 }
 if(steps[0]?.type!=='depart')steps.unshift(Object.freeze({point:points[0],type:'depart',modifier:'',name:'',position:0}));
 steps.push(Object.freeze({point:points.at(-1),type:'arrive',modifier:'',name:'',position:total}));
 return Object.freeze({distance:total,points,steps:Object.freeze(steps),segments:Object.freeze(segments)});
}

export function previewStep(guide,index){
 if(!guide?.steps?.length||!Number.isInteger(index)||index<0||index>=guide.steps.length)return null;
 const step=guide.steps[index],next=guide.steps[index+1];
 return Object.freeze({index,total:guide.steps.length,point:step.point,step,position:step.position,
  distanceToNext:next?Math.max(0,next.position-step.position):null});
}

export function matchRoutePosition(guide,fix,{previousDistance,maxOffRoute=35}={}){
 if(!guide?.segments?.length)return null;
 const current=fix?.coords??fix;
 const point=Array.isArray(current)?current:[current?.latitude,current?.longitude];
 if(!validPoint(point))return null;
 const accuracy=validNumber(current?.accuracy,5000)&&current.accuracy>=0?current.accuracy:(Array.isArray(fix)?0:null);
 const limit=Number.isFinite(maxOffRoute)?clamp(maxOffRoute,8,200):35;
 const previous=Number.isFinite(previousDistance)?clamp(previousDistance,0,guide.distance):null;
 let nearest=null,consistent=null;
 for(let index=0;index<guide.segments.length;index++){
  const item=project(guide.segments[index],point,index);
  if(!nearest || item.offset < nearest.offset)nearest=item;
  if(previous===null)continue;
  // At loops or parallel roads, prefer the nearby continuation when it is only slightly farther away.
  const score=item.offset + Math.min(14,Math.abs(item.position-previous)*.035);
  if(!consistent || score<consistent.score)consistent={...item,score};
 }
 const chosen=consistent?.offset<=nearest.offset+Math.min(12,limit*.3)?consistent:nearest;
 const state=accuracy===null||accuracy>Math.max(60,limit*2) ? 'uncertain'
  :chosen.offset-accuracy>limit?'off-route'
  :chosen.offset+accuracy<=limit?'on-route':'uncertain';
 const nextStepIndex=guide.steps.findIndex(step=>step.position>chosen.position+8);
 return Object.freeze({state,position:chosen.position,offset:chosen.offset,point:freezePoint(chosen.point),
  distanceRemaining:Math.max(0,guide.distance-chosen.position),nextStepIndex:nextStepIndex<0?guide.steps.length-1:nextStepIndex});
}

