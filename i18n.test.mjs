import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseLocale,tr,applyLanguage} from './docs/i18n.mjs';

test('honors browser preference order, language regions and English fallback',()=>{
 assert.equal(chooseLocale(['de-DE','es-MX','en-US']),'es');
 assert.equal(chooseLocale(['pt-PT','es']),'pt-BR');
 assert.equal(chooseLocale(['EN_US','pt-BR']),'en');
 assert.equal(chooseLocale('es'),'es');
 assert.equal(chooseLocale(['de-DE']),'en');
 assert.equal(chooseLocale(),'en');
});
test('localizes fixed labels and interpolates data without translating it',()=>{
 assert.equal(tr('Ver detalhes da missão',{},'en'),'View mission details');
 assert.equal(tr('Definir destino',{},'es'),'Fijar destino');
 assert.equal(tr('Uma missão para {person}',{person:'Outra'},'en'),'A mission for Outra');
 assert.equal(tr('Para {person}',{person:'Gustavo'},'pt-BR'),'Para Gustavo');
 assert.equal(tr('Texto {person} não catalogado',{person:'x'},'en'),'Texto {person} não catalogado');
 assert.equal(tr(' A rota termina na via, a {gap} m do pino em linha reta.',{gap:69},'es'),' La ruta termina en la vía, a 69 m del marcador en línea recta.');
});
test('applies static localization without rewriting marked user data or values',()=>{
 const nodes=[
  {nodeValue:'  Definir destino  ',parentElement:{closest:()=>null}},
  {nodeValue:'Outra',parentElement:{closest:()=>true}},
 ];
 const input={values:{placeholder:'Apelido',value:'Outra'},closest:()=>null,
  hasAttribute(k){return Object.hasOwn(this.values,k);},
  getAttribute(k){return this.values[k];},
  setAttribute(k,v){this.values[k]=v;}
 };
 let offset=0;
 const fakeDocument={nodeType:9,documentElement:{lang:'pt-BR'},createTreeWalker:()=>({nextNode:()=>nodes[offset++]}),querySelectorAll:()=>[input]};
 applyLanguage(fakeDocument,'en');
 assert.equal(fakeDocument.documentElement.lang,'en');
 assert.equal(nodes[0].nodeValue,'  Set destination  ');
 assert.equal(nodes[1].nodeValue,'Outra');
 assert.equal(input.values.placeholder,'Nickname');
 assert.equal(input.values.value,'Outra');
});

test('driving preview localizes instructions while preserving road names',async()=>{
 const {describeStep}=await import('./docs/gps.mjs');
 const en=text=>tr(text,{},'en');
 assert.equal(describeStep({type:'depart',name:'Travessa da Passagem'},en),'Start on Travessa da Passagem');
 assert.equal(describeStep({type:'turn',modifier:'left',name:'Rua do Sol'},en),'Turn left · Rua do Sol');
 assert.match(tr('A rota termina na via, a {distance} m do pino em linha reta.',{distance:69},'en'),/69 m/);
});
