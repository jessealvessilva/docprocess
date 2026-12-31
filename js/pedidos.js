// Importação de pedidos: página independente.
const VERSAO_PEDIDOS = "20261231-01";
// Habilitar após homologar o novo contrato no Worker e no Protheus.
const ENVIO_LAYOUT_HABILITADO = true;
// Layout 2: homologar o envio sem OLHO e PACIENTE no Protheus.
const ENVIO_CUSTOMIZADO_HABILITADO = true;
console.info("[Miniportal] pedidos.js versão " + VERSAO_PEDIDOS);
const API_URL = 'https://purple-resonance-193c.raspy-pond-9283.workers.dev';
const PEDIDOS_TIMEOUT_MS = 180000;
const PEDIDOS_ENDPOINT = '/api/b2b/pedidos';
const LOGOUT_ENDPOINT = '/api/b2b/auth/logout';
const CHAVE_CLIENTE = 'portalCliente';
let enviandoPedido = false, lendoPlanilha = false, saindo = false, confirmando = false;
let versaoImportacao = 0;
const novaImportacao = () => ({ arquivo:null, itens:[], erros:[], processada:false, resultadoEnvio:null, envioIncerto:false });
const estado = { cliente:null, importacao:novaImportacao() };
try { estado.cliente = JSON.parse(sessionStorage.getItem(CHAVE_CLIENTE) || 'null'); } catch (_) {}
// Layout local: orienta a importacao, mas nao autoriza operacoes no back-end.
const layoutCliente = typeof estado.cliente?.layout === 'string' && estado.cliente.layout.trim()
  ? estado.cliente.layout.trim()
  : null;
if (estado.cliente) console.info('[LAYOUT] Modelo do cliente:', layoutCliente);
// Apenas navegação: autorização real no Worker/Protheus.
if (!estado.cliente) window.location.replace('index.html');
const envioPermitido = () => ENVIO_LAYOUT_HABILITADO && (layoutCliente === '1' || (layoutCliente === '2' && ENVIO_CUSTOMIZADO_HABILITADO));
const ocupado = () => enviandoPedido || lendoPlanilha || saindo || confirmando;
function escapeHtml(valor) {
  return String(valor ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;');
}
function formatarQuantidade(valor) { return new Intl.NumberFormat('pt-BR',{maximumFractionDigits:4}).format(valor); }
function render() {
  const app = document.getElementById('app');
  const subtitulo = document.getElementById('subtitulo');
  if (subtitulo) subtitulo.textContent = estado.cliente?.name ? `Importação de pedido — ${estado.cliente.name}` : 'Importe uma planilha conforme o layout do cliente';
  app.innerHTML = telaImportacao();
  bindTelaImportacao();
}
function telaImportacao() {
  const imp = estado.importacao;
  const bloqueado = ocupado() ? 'disabled' : '';
  const podeGerar = envioPermitido() && imp.processada && imp.itens.length > 0 && !imp.erros.length && !imp.envioIncerto && !ocupado();
  const progresso = enviandoPedido ? 'Gerando pedido de venda no Protheus. Aguarde a confirmação.' : lendoPlanilha ? 'Lendo e validando a planilha...' : saindo ? 'Encerrando a sessão...' : '';
  return `
    <div class="card card-consulta mb-3"><div class="card-body p-4" aria-busy="${!!progresso}">
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-3">
        <div><h5 class="mb-1 fw-bold">Importar pedido</h5><div class="text-muted small">Selecione uma planilha conforme o layout do cliente.</div></div>
        <div class="portal-actions d-flex align-items-center flex-wrap gap-2">
          ${imp.arquivo ? `<button class="btn btn-outline-primary" id="btnNovaPlanilha" ${bloqueado}><i class="bi bi-arrow-repeat me-1" aria-hidden="true"></i> Selecionar outra planilha</button>` : ''}
          <button class="btn btn-success" id="btnGerarPedido" ${podeGerar ? '' : 'disabled'}><i class="bi bi-check2-circle me-1" aria-hidden="true"></i> ${enviandoPedido ? 'Enviando...' : 'Gerar pedido'}</button>
          <button class="btn btn-outline-secondary" id="btnSair" ${bloqueado}><i class="bi bi-box-arrow-right me-1" aria-hidden="true"></i> Sair</button>
        </div>
      </div>
      ${progresso ? `<div class="border rounded-3 p-3 mb-3" role="status" aria-live="polite"><div class="small fw-semibold mb-2">${progresso}</div><div class="progress portal-progress" role="progressbar" aria-label="Processamento em andamento"><div class="progress-bar progress-bar-striped progress-bar-animated"></div></div></div>` : ''}
      ${layoutCliente === '1' ? `<div class="alert alert-light border small"><div class="fw-semibold mb-1">Formato esperado — Padrão</div><div>EAN | QTD | OLHO | PACIENTE | REFERENCIA | PRODUTO</div><div class="text-muted">EAN e QTD são obrigatórios. A consolidação considera EAN, OLHO, PACIENTE e REFERENCIA.</div></div>` : layoutCliente === '2' ? `<div class="alert alert-light border small"><div class="fw-semibold mb-1">Formato esperado — Customizado</div><div>Documento de compras | Nº EAN/UPC | Qtd.do pedido</div><div class="text-muted">Colunas A, H e I obrigatórias. A consolidação será realizada no Protheus.</div></div>` : `<div class="alert alert-warning small">Layout ${layoutCliente ? escapeHtml(layoutCliente) : 'não informado'} ainda não disponível para importação.</div>`}
      ${layoutCliente === '2' && !ENVIO_CUSTOMIZADO_HABILITADO ? '<div class="alert alert-info small">Homologação do layout customizado: importação disponível. Envio ao Protheus desabilitado.</div>' : ''}
      ${!ENVIO_LAYOUT_HABILITADO ? '<div class="alert alert-info small">Homologação da importação: a geração de pedidos está indisponível até a adequação do back-end.</div>' : ''}
      <div class="mb-3">
        <label for="arquivoPlanilha" class="form-label fw-semibold">Arquivo da planilha</label>
        <input class="form-control" type="file" id="arquivoPlanilha" accept=".xlsx,.xls,.csv" ${bloqueado}>
        <div class="form-text">Formatos aceitos: XLSX, XLS e CSV. Tamanho máximo: 10 MB. Selecione apenas um arquivo por vez.</div>
      </div>
      ${imp.arquivo ? `<div class="border rounded-3 p-2 small mb-3">Arquivo selecionado: <strong>${escapeHtml(imp.arquivo)}</strong></div>` : ''}
      ${imp.processada ? renderResultadoImportacao() : `<div class="border rounded-3 text-center text-muted py-4"><i class="bi bi-file-earmark-spreadsheet fs-1 d-block mb-2" aria-hidden="true"></i>A pré-visualização dos produtos aparecerá aqui.</div>`}
    </div></div>`;
}
function renderResultadoImportacao() {
  const imp = estado.importacao;
  const resumo = `<div class="row g-2 mb-3"><div class="col-6"><div class="border rounded-3 p-3 h-100"><div class="text-muted small">${layoutCliente === '2' ? 'Itens importados' : 'Itens após consolidação'}</div><div class="fs-4 fw-bold">${imp.itens.length}</div></div></div><div class="col-6"><div class="border rounded-3 p-3 h-100"><div class="text-muted small">Inconsistências</div><div class="fs-4 fw-bold ${imp.erros.length ? 'text-danger' : 'text-success'}">${imp.erros.length}</div>${imp.erros.length ? `<button class="btn btn-sm btn-outline-danger mt-2" id="btnDetalhes" ${ocupado()?'disabled':''}>Ver detalhes</button>` : ''}</div></div></div>`;
  const tabela = imp.itens.length ? `<div class="table-responsive tabela-itens-scroll mb-3" role="region" aria-label="Itens importados da planilha" tabindex="0"><table class="table table-sm table-striped table-hover align-middle mb-0"><thead class="table-light"><tr><th>EAN</th><th class="text-end">QTD</th>${layoutCliente === '2' ? '' : '<th>OLHO</th><th>PACIENTE</th>'}<th>REFERENCIA</th><th>PRODUTO</th></tr></thead><tbody>${imp.itens.map(item=>`<tr><td class="fw-semibold">${escapeHtml(item.ean)}</td><td class="text-end">${formatarQuantidade(item.quantidade)}</td>${layoutCliente === '2' ? '' : `<td>${escapeHtml(item.olho)}</td><td>${escapeHtml(item.paciente)}</td>`}<td>${escapeHtml(item.referencia)}</td><td>${escapeHtml(item.produto)}</td></tr>`).join('')}</tbody></table></div>` : '';
  // Resultados em modal; acesso posterior aos detalhes, sem repetir alertas na página.
  const detalhes = imp.resultadoEnvio || imp.envioIncerto ? `<button class="btn btn-sm btn-outline-secondary" id="btnResultado" ${ocupado()?'disabled':''}>Consultar resultado do envio</button>` : '';
  return resumo + tabela + detalhes;
}
function bindTelaImportacao() {
  document.getElementById('btnSair')?.addEventListener('click', sair);
  document.getElementById('arquivoPlanilha')?.addEventListener('change', async e => {
    if (ocupado()) return;
    const arquivos = e.target.files;
    if (!arquivos?.length) return;
    if (arquivos.length !== 1) {
      await PortalModal.abrir({tipo:'erro',titulo:'Arquivo inválido',texto:'Selecione apenas uma planilha por vez.'});
      return;
    }
    const arquivo = arquivos[0];
    if (await autorizarNovaImportacao()) await processarPlanilha(arquivo);
    else render();
  });
  document.getElementById('btnNovaPlanilha')?.addEventListener('click', limparImportacao);
  document.getElementById('btnGerarPedido')?.addEventListener('click', gerarPedido);
  document.getElementById('btnDetalhes')?.addEventListener('click', mostrarResultadoImportacao);
  document.getElementById('btnResultado')?.addEventListener('click', mostrarResultadoPedido);
}
async function confirmar(titulo, texto) {
  if (ocupado()) return false;
  confirmando = true;
  render();
  try { return await PortalModal.abrir({tipo:'confirmacao',titulo,texto,confirmar:true}); }
  finally { confirmando = false; render(); }
}
async function autorizarNovaImportacao() {
  if (ocupado()) return false;
  if (!estado.importacao.envioIncerto) return true;
  return confirmar('Resultado anterior não confirmado','Antes de enviar uma nova planilha, confira se o pedido anterior foi registrado no Protheus para evitar duplicidade. Deseja continuar?');
}
async function limparImportacao() {
  if (!(await autorizarNovaImportacao())) return;
  versaoImportacao++;
  estado.importacao = novaImportacao();
  render();
  document.getElementById('arquivoPlanilha')?.focus();
}
function mostrarResultadoImportacao() {
  const imp = estado.importacao;
  const erros = imp.erros;
  return PortalModal.abrir(erros.length ? {tipo:'erro',titulo:'Inconsistências na planilha',texto:erros.join('\n')} : {tipo:'sucesso',titulo:'Planilha importada',texto:`Planilha lida sem inconsistências. ${imp.itens.length} item(ns) ${layoutCliente === '2' ? 'importado(s), sem consolidação' : 'após consolidação'}.`});
}
async function processarPlanilha(arquivo) {
  if (ocupado()) return;
  const versaoAtual = ++versaoImportacao;
  lendoPlanilha = true;
  estado.importacao = {...novaImportacao(),arquivo:arquivo.name};
  render();
  try {
    if (!layoutCliente) throw new Error('Layout do cliente não informado. Entre novamente ou consulte o suporte.');
    const { importarPlanilha } = await import('./importador.js?v=20261230-03');
    const resultado = await importarPlanilha(arquivo, layoutCliente, globalThis.XLSX);
    if (versaoAtual !== versaoImportacao) return;
    if (!resultado.itens.length && !resultado.erros.length) resultado.erros.push('Nenhum produto válido foi encontrado na planilha.');
    estado.importacao = {...novaImportacao(),arquivo:arquivo.name,itens:resultado.itens,erros:resultado.erros,processada:true};
  } catch (err) {
    if (versaoAtual !== versaoImportacao) return;
    estado.importacao = {...novaImportacao(),arquivo:arquivo.name,erros:[err.message || 'Não foi possível ler a planilha.'],processada:true};
  } finally {
    lendoPlanilha = false;
    render();
  }
  await mostrarResultadoImportacao();
}
// Contrato do Controller: success indica processamento; itens[].success indica gravação.
function normalizarReferencia(valor) {
  return String(valor ?? '').trim();
}
function interpretarRetornoPedido(status, ok, dados, itensEnviados) {
  const invalido = motivo => new Error(motivo + ' (HTTP ' + status + ').');
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
    throw invalido('O serviço retornou um JSON inesperado');
  }
  const mensagem = typeof dados.message === 'string' ? dados.message.trim() : '';
  // Rejeição explícita anterior à gravação. Não interpretar erros de infraestrutura
  // ou respostas contraditórias como garantia de que nada foi gravado.
  if (dados.success === false && mensagem &&
      (ok || status === 400 || status === 422) &&
      (dados.itens === undefined || (Array.isArray(dados.itens) && !dados.itens.length))) {
    return { tipo: 'validacao', mensagem, itens: [] };
  }
  if (!ok) {
    const detalhe = mensagem || (typeof dados.erro === 'string' ? dados.erro : '');
    throw invalido('Falha na inclusão dos pedidos' + (detalhe ? ': ' + detalhe : ''));
  }
  if (dados.success !== true || !mensagem || !Array.isArray(dados.itens) || !dados.itens.length) {
    throw invalido('O retorno não corresponde ao contrato de pedidos');
  }
  // Validar toda a resposta antes de remover qualquer item. Cada referência enviada
  // deve aparecer exatamente uma vez, inclusive referência vazia, quando utilizada.
  const esperadas = new Set(itensEnviados.map(item => normalizarReferencia(item.referencia)));
  const recebidas = new Set();
  const itens = dados.itens.map(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item) ||
        typeof item.referencia !== 'string' || typeof item.pedido !== 'string' ||
        typeof item.success !== 'boolean' || typeof item.message !== 'string' || !item.message.trim()) {
      throw invalido('Resultado individual inválido');
    }
    const referencia = normalizarReferencia(item.referencia);
    const pedido = item.pedido.trim();
    if (!esperadas.has(referencia) || recebidas.has(referencia)) {
      throw invalido('Referência inesperada ou repetida no retorno');
    }
    if (item.success ? !pedido : !!pedido) {
      throw invalido('Resultado individual incompatível com o número do pedido');
    }
    recebidas.add(referencia);
    return { referencia, pedido, success: item.success, message: item.message.trim() };
  });
  if (recebidas.size !== esperadas.size) {
    throw invalido('O serviço não retornou todas as referências enviadas');
  }
  const gravados = itens.filter(item => item.success).length;
  const tipo = gravados === itens.length ? 'total' : gravados ? 'parcial' : 'falha';
  return { tipo, mensagem, itens };
}
function aplicarResultadoPedido(imp, resultado) {
  imp.resultadoEnvio = resultado;
  if (resultado.tipo === 'validacao') return;
  const referenciasGravadas = new Set(resultado.itens.filter(item => item.success).map(item => item.referencia));
  imp.itens = imp.itens.filter(item => !referenciasGravadas.has(normalizarReferencia(item.referencia)));
}
function mostrarResultadoPedido() {
  const imp = estado.importacao;
  if (imp.envioIncerto) {
    return PortalModal.abrir({tipo:'aviso',titulo:'Resultado dos pedidos não confirmado',texto:imp.erroEnvio || 'Verifique no Protheus antes de enviar novamente.'});
  }
  const resultado = imp.resultadoEnvio;
  if (!resultado) return;
  if (resultado.tipo === 'validacao') {
    return PortalModal.abrir({tipo:'erro',titulo:'Não foi possível processar os pedidos',texto:resultado.mensagem});
  }
  const gravados = resultado.itens.filter(item => item.success).length;
  const naoGravados = resultado.itens.length - gravados;
  const texto = [
    resultado.mensagem,
    `Pedidos: ${resultado.itens.length} | Gravados: ${gravados} | Não gravados: ${naoGravados}`,
    ...resultado.itens.map(item => {
      const referencia = item.referencia || '(sem referência)';
      return item.success
        ? `${referencia} — Gravado: ${item.pedido}. ${item.message}`
        : `${referencia} — Não gravado. ${item.message}`;
    })
  ].join('\n\n');
  const apresentacao = {
    total: {tipo:'sucesso',titulo:'Pedidos gravados com sucesso'},
    parcial: {tipo:'aviso',titulo:'Processamento concluído parcialmente'},
    falha: {tipo:'erro',titulo:'Nenhum pedido foi gravado'}
  }[resultado.tipo];
  return PortalModal.abrir({...apresentacao,texto});
}
async function gerarPedido() {
  if (!envioPermitido()) return;
  // O layout é apenas uma declaração do front-end; a validação é feita no Protheus.
  const imp=estado.importacao;
  if (ocupado() || imp.envioIncerto || !imp.processada || !imp.itens.length || imp.erros.length) return;
  if (!layoutCliente || !imp.itens.every(item=>typeof item.ean==='string' && item.ean.trim() && Number.isFinite(item.quantidade) && item.quantidade>0 && (layoutCliente !== '2' || (typeof item.referencia === 'string' && item.referencia.trim())))) {
    await PortalModal.abrir({tipo:'erro',titulo:'Pedido inválido',texto:'Confira o layout, o EAN, a quantidade e os campos obrigatórios dos itens.'}); return;
  }
  if (!(await confirmar('Confirmar inclusão do pedido','Confirma o envio do pedido ao Protheus?'))) return;
  if (ocupado() || imp !== estado.importacao || imp.envioIncerto) return;
  enviandoPedido=true; imp.erroEnvio=null; imp.resultadoEnvio=null; render();
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),PEDIDOS_TIMEOUT_MS);
  let sessaoInvalida=false;
  try {
    const resposta=await fetch(`${API_URL}${PEDIDOS_ENDPOINT}`,{
      method:'POST',mode:'cors',credentials:'include',headers:{'Content-Type':'application/json'},cache:'no-store',signal:controller.signal,
      body:JSON.stringify({
        layout: layoutCliente,
        itens: imp.itens.map(({ean,quantidade,olho,paciente,referencia,produto})=>
          layoutCliente === '2'
            ? {ean, quantidade, referencia, produto}
            : {ean, quantidade, olho, paciente, referencia, produto}
        )
      })
    });
    if (resposta.status===401) {
      sessaoInvalida=true;
      sessionStorage.removeItem(CHAVE_CLIENTE);
      throw new Error('Sessão não autorizada. Entre novamente.');
    }
    if (resposta.status === 504 || resposta.status === 524) {
      throw new Error('Tempo de resposta do serviço excedido (HTTP '+resposta.status+').');
    }
    let dados;
    try { dados = await resposta.json(); }
    catch (erroLeitura) { if (erroLeitura.name === 'AbortError') throw erroLeitura; throw new Error('O serviço não retornou um JSON legível (HTTP '+resposta.status+').'); }
    const resultado = interpretarRetornoPedido(resposta.status, resposta.ok, dados, imp.itens);
    aplicarResultadoPedido(imp, resultado);
  } catch (erro) {
    // Nunca repetir automaticamente: o ERP pode ter gravado antes da falha.
    imp.envioIncerto=true;
    imp.erroEnvio='Não foi possível confirmar o resultado. Verifique no Protheus antes de enviar novamente. '+(erro.name==='AbortError'?'Tempo de resposta excedido.':erro.message);
  } finally {
    clearTimeout(timeout);
    enviandoPedido=false;
    render();
  }
  await mostrarResultadoPedido();
  // No sucesso total, todos os itens foram removidos. O último resultado permanece
  // consultável até selecionar outra planilha; em falhas, somente os pendentes ficam.
  if (sessaoInvalida) window.location.replace('index.html');
}
async function sair() {
  if (ocupado()) return;
  saindo=true; render();
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),20000);
  let erroLogout=null;
  try {
    const resposta=await fetch(`${API_URL}${LOGOUT_ENDPOINT}`,{method:'POST',mode:'cors',credentials:'include',cache:'no-store',signal:controller.signal});
    if (!resposta.ok) throw new Error('Não foi possível encerrar a sessão. Tente novamente.');
    sessionStorage.removeItem(CHAVE_CLIENTE);
    window.location.replace('index.html');
  } catch (erro) {
    erroLogout=erro.name==='AbortError'?'Tempo de resposta excedido ao sair. Tente novamente.':erro instanceof TypeError?'Não foi possível conectar ao serviço. Tente sair novamente.':erro.message;
  } finally { clearTimeout(timeout); saindo=false; render(); }
  if (erroLogout) await PortalModal.abrir({tipo:'erro',titulo:'Falha ao sair',texto:erroLogout});
}
if (estado.cliente) render();
