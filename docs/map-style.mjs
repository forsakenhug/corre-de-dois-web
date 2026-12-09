const street=['minor','residential','living_street','unclassified'];
const collector=['tertiary','secondary'];
const highway=['motorway','trunk','primary'];
const zoom=(...stops)=>['interpolate',['linear'],['zoom'],...stops];
const feature=(key,classes)=>['in',['get',key],['literal',classes]];
const area=(id,source,color,filter,extra={})=>({
 id,type:'fill',source:'streets','source-layer':source,paint:{'fill-color':color},...(filter?{filter}:{}),...extra
});
const transportation=(id,classes,color,width,structure='ground',minzoom=0,dash)=>{
 const filter=['all',feature('class',classes)];
 if(structure==='bridge')filter.push(['==',['get','brunnel'],'bridge']);
 else filter.push(['!=',['get','brunnel'],'tunnel'],['!=',['get','brunnel'],'bridge']);
 return {id,type:'line',source:'streets','source-layer':'transportation',minzoom,filter,
  paint:{'line-color':color,'line-width':width,...(dash?{'line-dasharray':dash}:{})}};
};
function roads(structure){
 const f=(name,classes,color,width,at)=>transportation(structure+'-'+name,classes,color,width,structure,at);
 return [
  f('service',['service'],'#98aebc',zoom(15,0,19,4),14),
  f('street-casing',street,'#516b81',zoom(11,0,15,4.3,18,12),11),
  f('street',street,'#c8d4dc',zoom(11,0,15,2.85,18,9),11),
  f('collector-casing',collector,'#465f78',zoom(9,.6,14,4,18,15),8),
  f('collector',collector,'#e2dfca',zoom(9,.4,14,2.55,18,11.5),8),
  f('highway-casing',highway,'#324b67',zoom(7,.8,13,4.2,18,22),6),
  f('highway',highway,'#f7dc9c',zoom(7,.5,13,2.55,18,17),6),
  f('median',highway,'#fff4c6',zoom(14,0,17,.85,19,1.3),15)
 ];
}
const symbol=(id,source,color,halo,minzoom,filter)=>({
 id,type:'symbol',source:'streets','source-layer':source,minzoom,filter,paint:{'text-color':color,'text-halo-color':halo}
});
export const sea='#24728c';
export function makeCoastalMap(){
 return {
  sources:{streets:{url:'https://tiles.openfreemap.org/planet',attribution:'<a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">© OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>'}},
  layers:[
   {id:'land',type:'background',paint:{'background-color':'#899aa6'}},
   area('urban','landuse','#8c9fae',feature('class',['residential','commercial','retail'])),
   area('industry','landuse','#a39998',feature('class',['industrial','railway','quarry'])),
   area('wood','landcover','#527e68',feature('class',['wood','forest','scrub'])),
   area('field','landcover','#82a07e',feature('class',['grass','farmland'])),
   area('sand','landcover','#c9b69a',feature('class',['sand'])),
   area('parks','park','#658e74'),
   area('water','water',sea,['!=',['get','brunnel'],'tunnel']),
   {id:'streams',type:'line','source-layer':'waterway',minzoom:11,paint:{'line-color':'#377f94','line-width':zoom(11,.7,17,3)}},
   {...area('buildings','building','#a9bac7'),minzoom:14,paint:{'fill-color':'#a9bac7','fill-outline-color':'#8396a7'}},
   transportation('footpaths',['path','track'],'#b7c6b4',zoom(14,.45,18,1.4),'ground',14,[2,2]),
   ...roads('ground'),
   transportation('rail',['rail'],'#526570',zoom(12,.5,18,1.8),'ground',12,[3,2]),
   ...roads('bridge'),
   symbol('water-names','water_name','#d3edf0','#24657e',10),
   symbol('place-names','place','#f3f5f2','#42586c',8,feature('class',['city','town','suburb','neighbourhood','quarter','village'])),
   symbol('street-names','transportation_name','#263f53','#e1ebee',15)
  ]
 };
}
