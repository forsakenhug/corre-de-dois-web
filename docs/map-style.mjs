const streetClasses=['motorway','trunk','primary','secondary','tertiary'];
const localClasses=['minor','service','residential','living_street'];
const value=(name,...stops)=>['interpolate',['linear'],['zoom'],...stops];
const area=(id,source,color,filter)=>({id,type:'fill',source:'streets','source-layer':source,paint:{'fill-color':color},...(filter?{filter}:{})});
const lane=(id,classList,color,width)=>({
 id,type:'line',source:'streets','source-layer':'transportation',
 filter:['all',['in',['get','class'],['literal',classList]],['!=',['get','brunnel'],'tunnel'],['match',['geometry-type'],['MultiLineString','LineString'],true,false]],
 layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':color,'line-width':width}
});
const textName=['coalesce',['get','name:latin'],['get','name']];
const streetLabel={
 id:'street-names',type:'symbol',source:'streets','source-layer':'transportation_name',minzoom:15,
 layout:{'symbol-placement':'line','text-field':textName,'text-font':['Noto Sans Bold'],'text-size':value('',15,10,18,13),'symbol-spacing':280},
 paint:{'text-color':'#20324f','text-halo-color':'#dbeeff','text-halo-width':1.1}
};
export function makeCoastalMap(){
 return {
  version:8,name:'Corre de Dois – Litoral',sources:{
   streets:{type:'vector',url:'https://tiles.openfreemap.org/planet',attribution:'<a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">© OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>'}
  },
  glyphs:'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  layers:[
   {id:'land',type:'background',paint:{'background-color':'#647dab'}},
   area('city-blocks','landuse','#6e86b5',['in',['get','class'],['literal',['residential','commercial','retail','industrial']]]),
   area('greenery','landcover','#87a975',['in',['get','class'],['literal',['wood','grass','farmland']]]),
   area('parks','park','#8bb85c'),
   area('ocean','water','#10aac8',['!=',['get','brunnel'],'tunnel']),
   {id:'streams',type:'line',source:'streets','source-layer':'waterway',minzoom:11,paint:{'line-color':'#10aac8','line-width':value('',11,.7,17,3)}},
   {...area('buildings','building','#8fa5d0'),minzoom:14.5,paint:{'fill-color':'#8fa5d0','fill-outline-color':'#7794c5'}},
   lane('walkways',['path','track'],'#afc2e1',value('',13,0,17,1.4)),
   lane('local-stroke',localClasses,'#6c87b5',value('',11,.65,15,3.3,18,9)),
   lane('local-streets',localClasses,'#e3eeff',value('',11,.35,15,2.35,18,7.5)),
   lane('arterial-stroke',streetClasses,'#657daa',value('',9,1,13,2.8,16,7,19,19)),
   lane('arterial-streets',streetClasses,'#fff1bb',value('',9,.7,13,1.75,16,4.7,19,15)),
   streetLabel,
   {id:'place-names',type:'symbol',source:'streets','source-layer':'place',minzoom:8,
    filter:['in',['get','class'],['literal',['city','town','village','suburb','neighbourhood','quarter']]],
    layout:{'text-field':textName,'text-font':['Noto Sans Bold'],'text-transform':'uppercase','text-letter-spacing':.14,'text-size':value('',9,11,16,14),'text-max-width':12},
    paint:{'text-color':'#f1f6ff','text-halo-color':'#354f79','text-halo-width':1.65}}
  ]
 };
}
