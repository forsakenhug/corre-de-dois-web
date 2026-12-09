export const mapMinZoom=4;
export const mapMaxZoom=19;
export const mapZoomStep=.25;
export const clampZoom=z=>Math.max(mapMinZoom,Math.min(mapMaxZoom,Math.round(z/mapZoomStep)*mapZoomStep));
export function mapOptions(reducedMotion,immersive=false){
 return {
  minZoom:mapMinZoom,maxZoom:mapMaxZoom,zoomSnap:mapZoomStep,zoomDelta:.5,
  wheelPxPerZoomLevel:125,wheelDebounceTime:28,scrollWheelZoom:immersive,
  touchZoom:true,bounceAtZoomLimits:false,keyboardPanDelta:56,
  zoomAnimation:!reducedMotion,fadeAnimation:!reducedMotion,markerZoomAnimation:!reducedMotion
 };
}
export function setZoomRail(map,slider,output,locale,tr=text=>text){
 let raf=0;
 function sync(){
  if(raf)return;
  const z=map.getZoom();
  slider.value=z;
  slider.setAttribute('aria-valuetext',tr('Nível {zoom}',{zoom:z.toLocaleString(locale)}));
  output.textContent=z.toLocaleString(locale);
 }
 slider.min=mapMinZoom;slider.max=mapMaxZoom;slider.step=mapZoomStep;
 slider.addEventListener('input',()=>{
  if(raf)return;
  raf=requestAnimationFrame(()=>{
   const target=clampZoom(Number(slider.value));
   if(target!==map.getZoom())map.setZoom(target,{animate:false});
   raf=0;sync();
  });
 });
 map.on('zoomend',sync);
 sync();
}
