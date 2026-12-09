import {clean} from './model.mjs';
import {safePlace} from './gps.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const states=['accepted','declined','done'];
const kinds=['coffee','errand','surprise','other'];
const utf8=new TextEncoder(), decoder=new TextDecoder('utf-8',{fatal:true});
const limit=6200;
function unpack(hash,type){
 const prefix='#'+type+'=';
 if(typeof hash!=='string'||hash.length>limit||!hash.startsWith(prefix))return null;
 try{return JSON.parse(decodeURIComponent(hash.slice(prefix.length)));}catch{return null;}
}
function asBytes(value){
 if(!uuid.test(value))throw new TypeError('Invalid link identifier');
 return Uint8Array.from(value.replaceAll('-','').match(/../g),v=>Number.parseInt(v,16));
}
function asUuid(bytes){
 const s=Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');
 return [s.slice(0,8),s.slice(8,12),s.slice(12,16),s.slice(16,20),s.slice(20,32)].join('-');
}
function pack(prefix,id,token,flags,body=new Uint8Array()){
 const bytes=new Uint8Array(33+body.length);
 bytes.set(asBytes(id));bytes.set(asBytes(token),16);bytes[32]=flags;bytes.set(body,33);
 return prefix+btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
function compact(hash,prefix){
 if(typeof hash!=='string'||!hash.startsWith(prefix)||hash.length>limit)return null;
 const encoded=hash.slice(prefix.length);
 if(!/^[A-Za-z0-9_-]+$/.test(encoded))return null;
 try{
  const bytes=Uint8Array.from(atob(encoded.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
  if(bytes.length<33)return null;
  return {id:asUuid(bytes.subarray(0,16)),t:asUuid(bytes.subarray(16,32)),flags:bytes[32],body:bytes.subarray(33)};
 }catch{return null;}
}
export const isShareFragment=hash=>typeof hash==='string'&&/^#(?:m|r|missao|resposta)=/.test(hash);
export function missionFragment(m){
 const dest=safePlace(m.destination),kind=kinds.indexOf(m.kind);
 const fields=[m.title,m.person];
 let flags=kind<0?3:kind;
 if(m.detail){flags|=4;fields.push(m.detail);}
 if(m.reward){flags|=8;fields.push(m.reward);}
 if(dest){flags|=16;fields.push(Math.round(dest.point[0]*1e6),Math.round(dest.point[1]*1e6),dest.label);}
 return pack('#m=',m.id,m.token,flags,utf8.encode(JSON.stringify(fields)));
}
function compactMission(hash){
 const packed=compact(hash,'#m=');
 if(!packed||packed.flags>31)return null;
 const {flags}=packed;
 try{
  const fields=JSON.parse(decoder.decode(packed.body));
  const expected=2+Number(Boolean(flags&4))+Number(Boolean(flags&8))+3*Number(Boolean(flags&16));
  if(!Array.isArray(fields)||fields.length!==expected)return null;
  let i=2;
  const detail=flags&4?fields[i++]:'',reward=flags&8?fields[i++]:'';
  if(![fields[0],fields[1],detail,reward].every(x=>typeof x==='string'))return null;
  let destination=null;
  if(flags&16){
   const [lat,lng,label]=fields.slice(i);
   if(!Number.isInteger(lat)||!Number.isInteger(lng)||typeof label!=='string')return null;
   destination=safePlace({point:[lat/1e6,lng/1e6],label});
   if(!destination)return null;
  }
  return {id:packed.id,t:packed.t,title:fields[0],person:fields[1],kind:kinds[flags&3],detail,reward,destination};
 }catch{return null;}
}
export function readMission(hash){
 const m=compactMission(hash)??unpack(hash,'missao');
 if(!uuid.test(m?.id)||!uuid.test(m?.t)||!clean(m.title,72)||!clean(m.person,36))return null;
 return {id:m.id,token:m.t,title:clean(m.title,72),person:clean(m.person,36),kind:clean(m.kind,15),detail:clean(m.detail,240),reward:clean(m.reward,60),destination:safePlace(m.destination)};
}
export function replyFragment(m){
 const index=states.indexOf(m.status);
 if(index<0)throw new TypeError('Invalid reply status');
 return pack('#r=',m.sourceId,m.token,index);
}
export function readReply(hash){
 const packed=compact(hash,'#r=');
 const m=packed&&packed.body.length===0?{...packed,status:states[packed.flags]}:unpack(hash,'resposta');
 if(!uuid.test(m?.id)||!uuid.test(m?.t)||!states.includes(m.status))return null;
 return {id:m.id,token:m.t,status:m.status};
}
export function replyAllowed(m,reply){
 if(!m||!reply||m.incoming||m.id!==reply.id||m.token!==reply.token)return false;
 return m.status==='pending'?states.includes(reply.status):m.status==='accepted'&&['done','declined'].includes(reply.status);
}
