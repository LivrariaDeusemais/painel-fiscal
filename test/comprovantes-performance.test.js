const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const express=require('express');
const source=fs.readFileSync(require.resolve('../src/routes/index.js'),'utf8');
function appFor(rows,queries){
  const app=express();
  app.use((req,res,next)=>{req.session=req.headers['x-anon']?{}:{usuario:{id:1,perfil:'ADMIN'}};next();});
  const pool={async query(sql,args=[]){
    queries.push({sql,args});
    if(sql.includes('COUNT(*)'))return {rows:[{total_itens:rows.length,valor_total:rows.length*10}]};
    if(sql.includes('FROM categorias c'))return {rows:[]};
    assert.match(sql,/LIMIT \$\d+ OFFSET \$\d+/);
    const [limit,offset]=args.slice(-2);
    return {rows:rows.slice(offset,offset+limit)};
  }};
  const start=source.indexOf("router.get('/lancamentos', protegerRota");
  const end=source.indexOf("router.get('/exportar-excel'",start);
  const protection=source.slice(source.indexOf('function protegerRota('),source.indexOf('\nfunction somenteAdmin('));
  const helper=source.slice(source.indexOf('function comprovantesCategoriaFilter('),start);
  vm.runInNewContext(protection+helper+source.slice(start,end),{router:app,pool,comprovantesNavigation:require('../src/services/comprovantes-navigation'),
    renderGlobalHeader:()=>'',formatMoneyBR:v=>String(v),escapeHtmlGlobal:v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;')});
  return app;
}
test('Comprovantes limita HTML inicial, mantém totais/filtros e entrega páginas sem duplicação',async t=>{
  const rows=Array.from({length:1134},(_,i)=>({id:1134-i,fornecedor:'Fornecedor <teste>',valor:10})),queries=[];
  const server=appFor(rows,queries).listen(0,'127.0.0.1');
  await new Promise(r=>server.once('listening',r));t.after(()=>new Promise(r=>server.close(r)));
  const base='http://127.0.0.1:'+server.address().port;
  const url='/lancamentos?fornecedor=Teste&categoria_id=5&data_inicio=2026-01-01';
  const html=await (await fetch(base+url)).text();
  assert.equal((html.match(/<tr class="data-row">/g)||[]).length,35);
  assert.match(html,/data-total="1134" data-next="35" data-more="true"/);
  assert.match(html,/Fornecedor &lt;teste>/);
  const editUrl = html.match(/title="Editar" href="([^"]+)"/)[1];
  const filters = new URL(editUrl, base).searchParams.get('retorno_filtros');
  assert.equal(new URLSearchParams(filters).get('fornecedor'), 'Teste');
  assert.equal(new URLSearchParams(filters).get('data_inicio'), '2026-01-01');
  for(const [,script] of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(script);
  const initialQueries=queries.length;
  const page=await (await fetch(base+url+'&parcial=linhas&inicio=35')).json();
  assert.equal((page.linhas.match(/<tr class="data-row">/g)||[]).length,35);
  assert.equal(page.proximo,70);assert.equal(page.temMais,true);
  const nextEdit = page.linhas.match(/title="Editar" href="([^"]+)"/)[1];
  assert.equal(new URL(nextEdit, base).searchParams.get('retorno_filtros'), filters);
  assert.match(page.linhas,/>1099<\/td>/);assert.doesNotMatch(page.linhas,/>1134<\/td>/);
  assert.equal(queries.length-initialQueries,1,'páginas seguintes não repetem categorias/totais');
  assert.deepEqual(Array.from(queries.at(-1).args),['%Teste%','5','2026-01-01',36,35]);
  assert.match(queries.at(-1).sql,/categoria_pai_id/);
  const last=await(await fetch(base+url+'&parcial=linhas&inicio=1120')).json();
  assert.equal(last.proximo,1134);assert.equal(last.temMais,false);
  const noRows=await(await fetch(base+url+'&parcial=linhas&inicio=1134')).json();
  assert.equal(noRows.linhas,'');assert.equal(noRows.temMais,false);
  assert.equal((await fetch(base+url+'&parcial=linhas&inicio=-1')).status,400);
  assert.equal((await fetch(base+url+'&parcial=linhas&inicio=0.5')).status,400);
  const anonymous=await fetch(base+url+'&parcial=linhas',{headers:{'x-anon':'1'},redirect:'manual'});
  assert.equal(anonymous.status,302);assert.equal(anonymous.headers.get('location'),'/login');
});
