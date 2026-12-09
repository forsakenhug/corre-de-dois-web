const paths=Object.freeze({
 coffee:'<path d="M5 8h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5V8Zm12 1h2a2 2 0 0 1 0 4h-2M3 21h17M9 3l1 2m4-2 1 2"/>',
 errand:'<path d="m12 8-2.4-3a1.8 1.8 0 0 1 2.7-2.3 1.8 1.8 0 0 1 2.5 2.6L12 8Zm0 0 9 5.5v2.2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-2.2L12 8Z"/>',
 surprise:'<rect x="4" y="10" width="16" height="11" rx="1.4"/><path d="M12 10v11M3 10h18v-3H3v3Zm9-3C8 7 7 6 7 4.8 7 2.5 11 3 12 7Zm0 0c4 0 5-1 5-2.2C17 2.5 13 3 12 7Z"/>',
 other:'<path d="M12 2.8a6 6 0 0 1 6 6c0 4.5-6 9.2-6 9.2S6 13.3 6 8.8a6 6 0 0 1 6-6Z"/><circle cx="12" cy="8.8" r="1.8"/><path d="M6 20.5h12"/>',
 star:'<path d="M12 2.8l2.4 5.8 6.4.5-4.9 4.1 1.5 6.4-5.4-3.5-5.4 3.5L8 13.2l-4.9-4.1 6.4-.5L12 2.8Z"/>',
 direction:'<path d="M12 3 20 20l-8-4-8 4 8-17Z" fill="currentColor" stroke="none"/>',
 heart:'<path d="M12 20 4.3 12A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 7.7 5L12 20Z" fill="currentColor" stroke="none"/>'
});
export const categoryNames=Object.freeze({coffee:'Café e comida',errand:'Resolver algo',surprise:'Surpresa',other:'Outra'});
export function glyph(kind){
 const mark=Object.hasOwn(paths,kind)?paths[kind]:paths.other;
 return '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+mark+'</svg>';
}
export function userMissions(saved){
 return Array.isArray(saved)?saved.filter(m=>m&&typeof m.id==='string'&&!m.demo):[];
}
