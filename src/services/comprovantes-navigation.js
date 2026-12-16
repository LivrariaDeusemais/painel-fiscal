const filtros = ['fornecedor', 'cnpj_cpf', 'codigo_pagamento', 'numero_documento', 'categoria_id', 'tipo_pagamento', 'data_inicio', 'data_fim'];

function serializar(query = {}) {
  const params = new URLSearchParams();
  for (const key of filtros) {
    const value = query[key];
    if (typeof value === 'string' && value) params.set(key, value);
  }
  return params.toString();
}

function normalizar(value) {
  if (typeof value !== 'string') return '';
  return serializar(Object.fromEntries(new URLSearchParams(value)));
}

function voltar(value) {
  const query = normalizar(value);
  return '/lancamentos' + (query ? '?' + query : '');
}

module.exports = { serializar, normalizar, voltar };
