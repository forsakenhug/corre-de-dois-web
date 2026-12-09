import {clean} from './model.mjs';
import {safePlace} from './gps.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const states=['accepted','declined','done'];
const encode=(type,data)=>'#'+type+'='+encodeURIComponent(JSON.stringify(data));
function unpack(hash,type){
 const prefix='#'+type+'=';
 if(typeof hash!=='string'||hash.length>6200||!hash.startsWith(prefix))return null;
 try{return JSON.parse(decodeURIComponent(hash.slice(prefix.length)));}catch{return null;}
}
export function missionFragment(m){
 return encode('missao',{id:m.id,t:m.token,title:m.title,person:m.person,kind:m.kind,detail:m.detail,reward:m.reward,destination:safePlace(m.destination)});
}
export function readMission(hash){
 const m=unpack(hash,'missao');
 if(!uuid.test(m?.id)||!uuid.test(m?.t)||!clean(m.title,72)||!clean(m.person,36))return null;
 return {id:m.id,token:m.t,title:clean(m.title,72),person:clean(m.person,36),kind:clean(m.kind,15),detail:clean(m.detail,240),reward:clean(m.reward,60),destination:safePlace(m.destination)};
}
export function replyFragment(m){
 return encode('resposta',{id:m.sourceId,t:m.token,status:m.status});
}
export function readReply(hash){
 const m=unpack(hash,'resposta');
 if(!uuid.test(m?.id)||!uuid.test(m?.t)||!states.includes(m.status))return null;
 return {id:m.id,token:m.t,status:m.status};
}
export function replyAllowed(m,reply){
 if(!m||!reply||m.incoming||m.id!==reply.id||m.token!==reply.token)return false;
 return m.status==='pending'?states.includes(reply.status):m.status==='accepted'&&['done','declined'].includes(reply.status);
}
