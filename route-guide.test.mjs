import test from 'node:test';
import assert from 'node:assert/strict';
import {buildRouteGuide,previewStep,matchRoutePosition} from './docs/route-guide.mjs';

const a=[-2.53,-44.305], b=[-2.53,-44.302], c=[-2.528,-44.302];
const sample=()=>({points:[a,b,b,c],steps:[
 {point:a,type:'depart',name:'Rua do Sol'},
 {point:b,type:'turn',modifier:'left',name:'Rua da Paz'},
 {point:c,type:'arrive'}
]});
test('ordered previews follow a real street-shaped route and include arrival',()=>{
 const guide=buildRouteGuide(sample());
 assert.equal(guide.segments.length,2);
 assert.ok(guide.distance>550&&guide.distance<560);
 assert.deepEqual(previewStep(guide,1).point,b);
 assert.equal(previewStep(guide,1).step.name,'Rua da Paz');
 assert.ok(Math.abs(previewStep(guide,1).distanceToNext-222)<1);
 assert.equal(previewStep(guide,2).step.type,'arrive');
 assert.equal(previewStep(guide,2).distanceToNext,null);
 assert.equal(previewStep(guide,-1),null);
 assert.equal(previewStep(guide,3),null);
 assert.equal(Object.isFrozen(guide.steps[0].point),true);
 assert.notEqual(guide.steps[0].point,a);
});
test('synthesizes only useful start and finish for geometry without valid steps',()=>{
 const guide=buildRouteGuide({points:[a,b,c],steps:[null,{point:[50,80],type:'turn'}]});
 assert.deepEqual(guide.steps.map(step=>step.type),['depart','arrive']);
 assert.equal(buildRouteGuide({points:[a,a]}),null);
 assert.equal(buildRouteGuide({points:[a,[99,2]]}),null);
 assert.equal(buildRouteGuide({points:Array(25001).fill(a)}),null);
 assert.equal(buildRouteGuide({points:[a,,b]}),null);
});
test('matches a foreground fix, distinguishes inaccurate and off-route fixes',()=>{
 const guide=buildRouteGuide(sample());
 const origin=matchRoutePosition(guide,a);
 assert.equal(origin.position,0);
 assert.equal(origin.state,'on-route');
 const on=matchRoutePosition(guide,{coords:{latitude:-2.53,longitude:-44.304,accuracy:8}});
 assert.equal(on.state,'on-route');
 assert.equal(on.nextStepIndex,1);
 assert.ok(on.position>110&&on.position<112);
 const off=matchRoutePosition(guide,{latitude:-2.531,longitude:-44.304,accuracy:8});
 assert.equal(off.state,'off-route');
 assert.equal(matchRoutePosition(guide,{latitude:-2.531,longitude:-44.304,accuracy:90}).state,'uncertain');
 assert.equal(matchRoutePosition(guide,{latitude:95,longitude:-44.304,accuracy:8}),null);
});
test('uses continuity at crossings instead of jumping to a later lap',()=>{
 const guide=buildRouteGuide({points:[[0,0],[0,.002],[.002,.002],[.002,0],[0,0],[0,.003]]});
 const pos=matchRoutePosition(guide,[0,.001],{previousDistance:103});
 assert.ok(pos.position<130);
 const lap=matchRoutePosition(guide,[0,.001],{previousDistance:1000});
 assert.ok(lap.position>900);
});
test('handles a route that crosses the antimeridian',()=>{
 const guide=buildRouteGuide({points:[[0,179.999],[0,-179.999]]});
 assert.ok(guide.distance>220&&guide.distance<225);
 const half=matchRoutePosition(guide,[0,180]);
 assert.equal(half.state,'on-route');
 assert.ok(Math.abs(half.position-guide.distance/2)<.01);
});
