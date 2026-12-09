export const kinds={coffee:'☕',errand:'▣',surprise:'✦',other:'◇'};
export const filters=['open','done','all'];
export const clean=(value,max)=>String(value??'').trim().slice(0,max);
export function makeMission(data,id){
  const title=clean(data.title,72),person=clean(data.person,36);
  if(!title||!person)throw Error('Preencha o título e o apelido.');
  return {id,title,person,kind:Object.hasOwn(kinds,data.kind)?data.kind:'other',detail:clean(data.detail,240),location:clean(data.location,100),reward:clean(data.reward,60),status:'pending'};
}
export function advance(status,action){
  return ({pending:{accept:'accepted',decline:'declined'},accepted:{complete:'done',decline:'declined'}})[status]?.[action]??status;
}
export const statusText={pending:'Pendente',accepted:'Aceita',done:'Concluída',declined:'Recusada'};
export const visible=(missions,filter)=>missions.filter(m=>filter==='all'||(['pending','accepted'].includes(m.status)?filter==='open':filter==='done'));
export const route=place=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(place);
export function shareText(m){
  return ['✦ NOVA MISSÃO',m.title,'Para: '+m.person,m.detail,m.location?'Destino: '+m.location+'\n'+route(m.location):'',m.reward?'Recompensa: '+m.reward:'','Topa? Me responde aqui pra eu marcar no painel.'].filter(Boolean).join('\n\n');
}
