const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

test('limpeza só atua durante exportação, preserva conteúdo real e não percorre a página inteira',()=>{
  const source=fs.readFileSync(require.resolve('../src/routes/index.js'),'utf8');
  const start=source.indexOf('function renderPlennaTecExportarExcelV2Assets()');
  const end=source.indexOf('\nrouter.use(',start);
  const html=vm.runInNewContext(source.slice(start,end)+'\nrenderPlennaTecExportarExcelV2Assets()');
  const script=html.match(/<script[^>]*>([\s\S]*?)<\/script>/)[1];
  const element=cls=>({className:cls,style:{setProperty(k,v){this[k]=v},removeProperty(){}},classList:{remove(){}},removeAttribute(){}});
  const page=element(''),overlay=element('loading-overlay'),iframe={style:{setProperty(){}}},events={},timers=[];
  let scans=0;
  const document={readyState:'complete',body:{style:{removeProperty(){}},classList:{add(){},remove(){}}},documentElement:{style:{removeProperty(){}},classList:{remove(){}}},
    addEventListener(name,fn){events['document:'+name]=fn},getElementById:()=>iframe,
    querySelectorAll(sel){
      scans++;
      assert.notEqual(sel,'body *','não deve percorrer todo o DOM');
      if(sel==='[aria-busy="true"]')return [page];
      if(sel==='.loading-overlay')return [overlay];
      return [];
    }};
  const window={location:{pathname:'/lancamentos'},addEventListener(name,fn){events[name]=fn}};
  vm.runInNewContext(script,{document,window,setTimeout(fn){timers.push(fn)}});
  events.pageshow();events.focus();events['document:visibilitychange']();
  assert.equal(scans,0,'abrir a tela e retomar foco não executam limpeza');
  const link={tagName:'A',getAttribute:()=>'/exportar-excel?fornecedor=Teste'};
  events['document:click']({target:{closest:()=>link},preventDefault(){},stopPropagation(){}});
  assert.equal(iframe.src,'/exportar-excel?fornecedor=Teste');
  timers.forEach(fn=>fn());
  assert.equal(page.style.display,undefined);
  assert.equal(page.style.visibility,undefined);
  assert.equal(overlay.style.display,'none');
  const afterExport=scans;events.focus();assert.equal(scans,afterExport,'limpeza termina após download');
});
