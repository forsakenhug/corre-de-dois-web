import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,makeMission,visible,shareText,route} from './docs/model.mjs';
test('builds a real mission from the reference workflow',()=>{
 const m=makeMission({title:'  Traga um café gelado  ',person:'Jess',detail:'Sem açúcar',location:'Praça A & B',reward:'Escolher filme',kind:'coffee'},'one');
 assert.equal(m.title,'Traga um café gelado');assert.equal(m.status,'pending');
 assert.match(shareText(m),/Escolher filme/);assert.match(shareText(m),/Pra%C3%A7a%20A%20%26%20B/);
});
test('state transitions and board filters',()=>{
 const m=makeMission({title:'Café',person:'Jess'},'one');
 for(const [a,s,g] of [['nonsense','pending','open'],['accept','accepted','open'],['complete','done','done'],['decline','done','done']]){
  m.status=advance(m.status,a);assert.equal(m.status,s);assert.deepEqual(visible([m],g),[m]);
 }
 assert.equal(advance('pending','decline'),'declined');
 assert.deepEqual(visible([m],'open'),[]);
});
test('rejects empty titles, sanitizes category keys and omits empty optional fields',()=>{
 assert.throws(()=>makeMission({title:'  ',person:'Jess'},'one'));
 const m=makeMission({title:'Café',person:'Jess',kind:'__proto__'},'one');
 assert.equal(m.kind,'other');assert.doesNotMatch(shareText(m),/Destino|Recompensa/);
 assert.equal(new URL(route('a&b')).searchParams.get('query'),'a&b');
});
import {safePlace,navUrl,routeEndpoint,decodeRoute,encodeMission,decodeMission} from './docs/gps.mjs';
test('GPS fixes an exact destination, encodes directional links and requests actual Geometry',()=>{
 const place=safePlace({label:'Cafeteria ☕',point:[-2.531123456,-44.296]});
 assert.deepEqual(place.point,[-2.531123,-44.296]);
 assert.equal(new URL(navUrl(place)).searchParams.get('destination'),'-2.531123,-44.296');
 assert.match(routeEndpoint([-2.530,-44.29],place.point,'foot'),/routed-foot\/route\/v1\/foot\/-44\.290000,-2\.530000;-44\.296000,-2\.531123/);
 assert.throws(()=>routeEndpoint([100,2],place.point,'car'));
 assert.deepEqual(decodeRoute({code:'Ok',routes:[{distance:614,duration:400,geometry:{coordinates:[[-44.29,-2.53],[-44.296,-2.531]]}}]}).points,[[-2.53,-44.29],[-2.531,-44.296]]);
 assert.throws(()=>decodeRoute({code:'NoRoute'}));
});
test('share transfers destination but never origin or GPS position',()=>{
 const m={title:'Buscar café', person:'Jess', destination:{label:'Padaria ☕',point:[-2.5,-44.2]},origin:[11,18]};
 const hash=encodeMission(m), recovered=decodeMission(hash);
 assert.equal(recovered.destination.label,'Padaria ☕');
 assert.equal(recovered.origin,undefined);
 assert.equal(decodeMission('#missao=%zz'),null);
 assert.equal(decodeMission('#missao='+encodeURIComponent('{"title":"x","person":"x","destination":{"label":"x","point":[99,99]}}')),null);
});
import {makeCoastalMap} from './docs/map-style.mjs';
test('vector design separates streets, blocks, greenery and water',()=>{
 const a=makeCoastalMap(), b=makeCoastalMap();
 const byId=Object.fromEntries(a.layers.map(l=>[l.id,l]));
 assert.equal(byId.water['source-layer'],'water');
 assert.equal(byId['ground-street']['source-layer'],'transportation');
 assert.notEqual(byId['ground-street'].paint['line-color'],byId['ground-highway'].paint['line-color']);
 assert.equal(byId.buildings['source-layer'],'building');
 const order=a.layers.map(l=>l.id);
 assert.ok(order.indexOf('water')<order.indexOf('bridge-highway'));
 assert.ok(order.indexOf('place-names')<order.indexOf('street-names'));
 assert.ok(byId['bridge-street'].filter.some(part=>part[0]==='=='&&part[2]==='bridge'));
 assert.ok(byId['ground-street'].filter.some(part=>part[0]==='!='&&part[2]==='tunnel'));
 a.sources.streets.attribution='changed';
 assert.match(b.sources.streets.attribution,/OpenStreetMap/);
});

import {describeStep} from './docs/gps.mjs';
test('defaults to driving and keeps an off-street pin out of the route geometry',()=>{
 const start=[-2.5295,-44.3016],pin=[-2.529313,-44.305656];
 const url=new URL(routeEndpoint(start,pin));
 assert.match(url.pathname,/^\/routed-car\/route\/v1\/driving\//);
 assert.equal(url.searchParams.get('overview'),'full');
 assert.equal(url.searchParams.get('steps'),'true');
 assert.equal(new URL(navUrl({point:pin})).searchParams.get('travelmode'),'driving');
 const points=[[-44.301665,-2.529499],[-44.3025,-2.5298],[-44.305804,-2.529921]];
 const r=decodeRoute({code:'Ok',waypoints:[{location:points[0],distance:7.2,name:'Travessa da Passagem'},{location:points[2],distance:69.2}],routes:[{distance:1473,duration:208.3,geometry:{coordinates:points},legs:[{steps:[{name:'Rua do Sol',maneuver:{location:points[1],type:'turn',modifier:'left'}}]}]}]});
 assert.deepEqual(r.points.at(-1),r.arrival.point);
 assert.notDeepEqual(r.points.at(-1),pin);
 assert.equal(Math.round(r.arrival.offset),69);
 assert.equal(describeStep(r.steps[0]),'Vire à esquerda · Rua do Sol');
});

import {missionFragment, readMission, replyFragment, readReply, replyAllowed} from './docs/share.mjs';
const missionId='95a63fb0-a1ef-482f-bbae-481f35ac25c1';
const token='8d8ac0d1-72df-4e32-b30f-0b427682d649';
test('public links work for errands with and without a destination',()=>{
 const m={id:missionId,token,title:'Traga um café gelado',person:'Lia',destination:{label:'Praça',point:[-2.5,-44.3]},currentPosition:[-2,-44]};
 const incoming=readMission(missionFragment(m));
 assert.equal(incoming.title,m.title);assert.equal(incoming.token,token);
 assert.deepEqual(incoming.destination,m.destination);
 assert.equal(incoming.currentPosition,undefined);
 assert.equal(readMission(missionFragment({...m,destination:null})).destination,null);
 assert.equal(readMission('#missao=%7B%7D'),null);
});
test('reply is bound to a mission; terminal or foreign updates never apply',()=>{
 const r=readReply(replyFragment({sourceId:missionId,token,status:'done'}));
 const m={id:missionId,token,status:'pending'};
 assert.equal(replyAllowed(m,r),true);
 assert.equal(replyAllowed({...m,status:'accepted'},r),true);
 assert.equal(replyAllowed({...m,status:'declined'},r),false);
 assert.equal(replyAllowed({...m,token:'wrong'},r),false);
 assert.equal(replyAllowed({...m,incoming:true},r),false);
 assert.throws(()=>replyFragment({sourceId:missionId,token,status:'pending'}),/Invalid reply status/);
});

import {glyph,userMissions} from './docs/mission-icons.mjs';
test('mission dashboard removes old tutorial data and preserves user missions',()=>{
 assert.deepEqual(userMissions(null),[]);
 const real={id:'mine',title:'Buscar café',destination:null};
 assert.deepEqual(userMissions([{id:'example',demo:true},real,null]),[real]);
});
test('every usable map category has distinctive, controlled achromatic SVG geometry',()=>{
 const icons=['coffee','errand','surprise','other'].map(glyph);
 assert.equal(new Set(icons).size,4);
 assert.ok(icons.every(svg=>svg.includes('viewBox="0 0 24 24"')));
 assert.equal(glyph('<img onerror>'),glyph('other'));
});

import {clampZoom,mapOptions,mapZoomStep} from './docs/map-controls.mjs';
test('map controls clamp fractional zoom and avoid hijacking dashboard scroll',()=>{
 assert.equal(clampZoom(14.63),14.75);
 assert.equal(clampZoom(0),4);
 assert.equal(clampZoom(400),19);
 const board=mapOptions(false), live=mapOptions(false,true), accessible=mapOptions(true,true);
 assert.equal(board.zoomSnap,mapZoomStep);
 assert.equal(board.zoomDelta,.5);
 assert.equal(board.scrollWheelZoom,false);
 assert.equal(live.scrollWheelZoom,true);
 assert.equal(live.touchZoom,true);
 assert.equal(accessible.zoomAnimation,false);
 assert.equal(accessible.fadeAnimation,false);
});

test('compact invite and reply preserve Unicode and remain compatible with old links',()=>{
 const id='aabbccdd-eeee-4aaa-8bbb-cccc11112222',token='12345678-dead-4eef-abcd-123456789abc';
 const m={id,token,title:'Café ☕ com João, no fim da tarde',person:'João',kind:'coffee',detail:'Me traz uma tapioca, por favor?',reward:'🎁',destination:{label:'Casa das Tulhas, São Luís',point:[-2.529313,-44.305656]}};
 const old='#missao='+encodeURIComponent(JSON.stringify({...m,t:token,token:undefined}));
 const created=missionFragment(m);
 assert.match(created,/^#m=[\w-]+$/);
 assert.deepEqual(readMission(created),readMission(old));
 assert.equal(readMission(created).destination.point[0],m.destination.point[0]);
 assert.ok(created.length<old.length*.65,{newLength:created.length,oldLength:old.length});
 const reply=replyFragment({sourceId:id,token,status:'accepted'});
 const legacy='#resposta='+encodeURIComponent(JSON.stringify({id,t:token,status:'accepted'}));
 assert.deepEqual(readReply(reply),readReply(legacy));
 assert.equal(reply.length,47);
 assert.equal(readMission('#m=abc'),null);
 assert.equal(readMission(created+'='),null);
 assert.equal(readReply(reply+'AQ'),null);
});
