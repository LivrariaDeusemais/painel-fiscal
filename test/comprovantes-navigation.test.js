const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const navigation=require('../src/services/comprovantes-navigation');

test('retorno conserva somente filtros de consulta, sem estado global ou destinos externos',()=>{
  const query={fornecedor:'Amazon & Filhos',data_inicio:'2026-11-01',data_fim:'2026-11-30',categoria_id:'5',tipo_pagamento:'DOP',cnpj_cpf:'123',numero_documento:'NF 1',codigo_pagamento:'X',parcial:'linhas',inicio:'35',layout:'executivo'};
  const filters=navigation.serializar(query),url=new URL(navigation.voltar(filters),'https://local.test');
  assert.equal(url.pathname,'/lancamentos');
  for(const key of ['fornecedor','data_inicio','data_fim','categoria_id','tipo_pagamento','cnpj_cpf','numero_documento','codigo_pagamento'])assert.equal(url.searchParams.get(key),query[key]);
  for(const key of ['parcial','inicio','layout'])assert.equal(url.searchParams.has(key),false);
  for(const value of ['https://external.test','//external.test','/administracao',undefined,['fornecedor=Amazon']])assert.equal(navigation.voltar(value),'/lancamentos');
  assert.equal(navigation.voltar(''),'/lancamentos');
  assert.equal(navigation.serializar({fornecedor:['A','B']}),'');
});

test('editar mantém filtros em Cancelar, formulário e redirect após Atualizar',async()=>{
  const source=fs.readFileSync(require.resolve('../src/routes/index.js'),'utf8');
  const start=source.indexOf("router.get('/editar/:id'");
  const end=source.indexOf("router.get('/download/pdf/:id'",start);
  const routes={},updates=[];
  const lancamento={id:1018,fornecedor:'Amazon',valor:'271.80',tipo_pagamento:'DOP',categoria_id:1};
  const escapeHtmlGlobal=v=>String(v).replace(/&/g,'&amp;').replace(/"/g,'&quot;');
  vm.runInNewContext(source.slice(start,end),{
    router:{get(path,fn){routes.get=fn},post(path,mw,fn){routes.post=fn}},
    upload:{fields:()=>()=>{}},comprovantesNavigation:navigation,escapeHtmlGlobal,
    getCategoriasOptions:async()=>'',renderGlobalHeader:()=>'',renderTipoDocumentoOptions:()=>'',formatValorInputBR:v=>v,
    parseMoneyBR:v=>Number(v),pool:{async query(sql,args){if(sql.includes('UPDATE lancamentos'))updates.push(args);return {rows:[lancamento]}}}
  });
  const filters=navigation.serializar({fornecedor:'amazon',data_inicio:'2026-11-01',data_fim:'2026-11-30'});
  let html,redirect;
  const res={send(value){html=value},redirect(value){redirect=value}};
  await routes.get({params:{id:'1018'},query:{retorno_filtros:filters}},res);
  assert.match(html,/name="retorno_filtros"/);
  assert.ok(html.includes('value="'+escapeHtmlGlobal(filters)+'"'));
  assert.ok(html.includes('href="'+escapeHtmlGlobal(navigation.voltar(filters))+'"'));
  assert.ok(html.includes('editar_lancamento_id=1018&retorno_filtros='+encodeURIComponent(filters)));
  await routes.post({params:{id:'1018'},body:{...lancamento,retorno_filtros:filters}},res);
  assert.equal(updates.length,1);assert.equal(redirect,navigation.voltar(filters));
  await routes.get({params:{id:'1018'},query:{}},res);
  assert.match(html,/href="\/lancamentos"/);
  await routes.post({params:{id:'1018'},body:lancamento},res);
  assert.equal(redirect,'/lancamentos');
});
