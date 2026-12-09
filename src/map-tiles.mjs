import {VectorTile} from '@mapbox/vector-tile';
import {PbfReader} from 'pbf';
import {makeCoastalMap} from '../docs/map-style.mjs';

const design=makeCoastalMap(), size=256, vectorLimit=14, maxCached=110;
let metadata;
const cache=new Map();
function tileMetadata(){
 if(!metadata)metadata=fetch(design.sources.streets.url,{signal:AbortSignal.timeout(14000)})
  .then(r=>{if(!r.ok)throw Error('Tile index unavailable');return r.json();})
  .then(v=>{if(!v.tiles?.[0]?.startsWith('https://tiles.openfreemap.org/'))throw Error('Invalid tile index');return v.tiles[0];})
  .catch(e=>{metadata=null;throw e;});
 return metadata;
}
async function getVectorTile(z,x,y){
 const n=2**z; x=((x%n)+n)%n;
 const key=[z,x,y].join('/');
 if(cache.has(key))return cache.get(key);
 const promise=tileMetadata().then(template=>fetch(template.replace('{z}',z).replace('{x}',x).replace('{y}',y),{signal:AbortSignal.timeout(14000)}))
  .then(r=>{if(!r.ok)throw Error('Map tile unavailable');return r.arrayBuffer();})
  .then(bytes=>new VectorTile(new PbfReader(new Uint8Array(bytes))))
  .catch(e=>{cache.delete(key);throw e;});
 cache.set(key,promise);
 if(cache.size>maxCached)cache.delete(cache.keys().next().value);
 return promise;
}
function value(expr,p,z,type){
 if(!Array.isArray(expr))return expr;
 const [op,...args]=expr;
 const read=v=>value(v,p,z,type);
 switch(op){
 case 'get':return p[args[0]];
 case 'literal':return args[0];
 case 'in':return read(args[1]).includes(read(args[0]));
 case '!=':return read(args[0])!==read(args[1]);
 case 'all':return args.every(read);
 case 'geometry-type':return ({1:'Point',2:'LineString',3:'Polygon'})[type];
 case 'match':return args[1].includes(read(args[0]))?args[2]:args[3];
 case 'interpolate':{
  const stops=args.slice(2);if(z<=stops[0])return stops[1];
  for(let i=2;i<stops.length;i+=2)if(z<=stops[i]){
   const t=(z-stops[i-2])/(stops[i]-stops[i-2]);return (1-t)*stops[i-1]+t*stops[i+1];
  }
  return stops.at(-1);
 }
 default:return undefined;
 }
}
function path(ctx,parts,project,close){
 ctx.beginPath();
 for(const part of parts){
  if(!part.length)continue;
  const [first,...rest]=part;ctx.moveTo(...project(first));
  for(const point of rest)ctx.lineTo(...project(point));
  if(close)ctx.closePath();
 }
}
function label(ctx,def,f,parts,project,z,used){
 const name=f.properties['name:latin']??f.properties.name;
 if(!name||name.length>48)return;
 let position,angle=0,street=def.id==='street-names';
 if(street){
  const route=parts.reduce((a,b)=>a.length>b.length?a:b,[]);
  let best=0,chosen;
  for(let i=1;i<route.length;i++){
   const a=project(route[i-1]), b=project(route[i]);
   const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
   if(len>best){best=len;chosen=[a,b];}
  }
  if(!chosen||best<name.length*4.8)return;
  const [a,b]=chosen;position=[(a[0]+b[0])/2,(a[1]+b[1])/2];
  angle=Math.atan2(b[1]-a[1],b[0]-a[0]);if(Math.abs(angle)>Math.PI/2)angle+=Math.PI;
 }else if(parts[0]?.[0])position=project(parts[0][0]);
 if(!position)return;
 const [x,y]=position;
 if(x<17||x>239||y<14||y>242||used.some(([a,b])=>Math.abs(x-a)<65&&Math.abs(y-b)<18))return;
 used.push([x,y]);
 const px=street?Math.min(12,Math.max(8,z-5)):Math.min(13,Math.max(10,z-2));
 ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.font='800 '+px+'px system-ui';
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.strokeStyle=def.paint['text-halo-color'];ctx.lineWidth=2.4;ctx.strokeText(street?name:name.toUpperCase(),0,0);ctx.fillStyle=def.paint['text-color'];ctx.fillText(street?name:name.toUpperCase(),0,0);ctx.restore();
}
function render(canvas,vector,z,dx,dy,overzoom,ratio){
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');
 ctx.setTransform(ratio,0,0,ratio,0,0);
 ctx.fillStyle=design.layers[0].paint['background-color'];ctx.fillRect(0,0,size,size);
 ctx.lineJoin='round';ctx.lineCap='round';const used=[];
 for(const def of design.layers.slice(1)){
  const layer=vector.layers[def['source-layer']];
  if(!layer||z<(def.minzoom??0))continue;
  for(let j=0;j<layer.length;j++){
   const f=layer.feature(j);
   if(def.filter&&!value(def.filter,f.properties,z,f.type))continue;
   const project=p=>[p.x*size/f.extent*overzoom-dx*size,p.y*size/f.extent*overzoom-dy*size];
   const bounds=f.bbox(),min=project({x:bounds[0],y:bounds[1]}),max=project({x:bounds[2],y:bounds[3]});
   if(max[0]<-18||max[1]<-18||min[0]>274||min[1]>274)continue;
   const parts=f.loadGeometry();
   if(def.type==='fill'&&f.type===3){
    path(ctx,parts,project,true);ctx.fillStyle=def.paint['fill-color'];ctx.fill('evenodd');
    if(def.paint['fill-outline-color']){ctx.strokeStyle=def.paint['fill-outline-color'];ctx.lineWidth=.6;ctx.stroke();}
   }else if(def.type==='line'&&f.type===2){
    const width=value(def.paint['line-width'],f.properties,z,f.type);
    if(width>0){path(ctx,parts,project,false);ctx.strokeStyle=def.paint['line-color'];ctx.lineWidth=width;ctx.stroke();}
   }else if(def.type==='symbol')label(ctx,def,f,parts,project,z,used);
  }
 }
}
export function coastalLayer(L,routing){
 let attribution=design.sources.streets.attribution;
 if(routing)attribution+=' · <a href="https://routing.openstreetmap.de/about.html">FOSSGIS / OSRM</a>';
 const Layer=L.GridLayer.extend({
  createTile(coords,done){
   const c=document.createElement('canvas');c.className='coastal-tile';c.setAttribute('aria-hidden','true');
   const ratio=Math.min(2,window.devicePixelRatio||1);c.width=size*ratio;c.height=size*ratio;
   const v=Math.min(coords.z,vectorLimit), factor=2**(coords.z-v);
   const px=Math.floor(coords.x/factor),py=Math.floor(coords.y/factor);
   getVectorTile(v,px,py)
    .then(tile=>{render(c,tile,coords.z,coords.x-px*factor,coords.y-py*factor,factor,ratio);done(null,c);})
    .catch(error=>done(error,c));
   return c;
  }
 });
 return new Layer({attribution,maxZoom:19,keepBuffer:1,updateWhenIdle:true});
}
