// Modal compartilhado pelas páginas. Conteúdo externo somente como texto.
const PortalModal = (() => {
  const el = document.getElementById('portalModal');
  const modal = bootstrap.Modal.getOrCreateInstance(el);
  const titulo = document.getElementById('portalModalTitulo');
  const mensagem = document.getElementById('portalModalMensagem');
  const icone = document.getElementById('portalModalIcone');
  const numeroBox = document.getElementById('portalModalNumeroBox');
  const numeroEl = document.getElementById('portalModalNumero');
  const cancelar = document.getElementById('portalModalCancelar');
  const ok = document.getElementById('portalModalOk');
  const estilos = {
    sucesso: 'bi-check-circle text-success', erro: 'bi-x-circle text-danger',
    aviso: 'bi-exclamation-triangle text-warning', confirmacao: 'bi-question-circle text-primary'
  };
  let fila = Promise.resolve();
  function abrir(opcoes) {
    const tarefa = () => new Promise(resolve => {
      const { tipo = 'aviso', texto, numero, confirmar = false } = opcoes;
      const focoAnterior = document.activeElement;
      let aceito = false;
      titulo.textContent = opcoes.titulo || 'Atenção';
      mensagem.textContent = texto;
      icone.className = 'bi result-icon ' + estilos[tipo];
      numeroBox.hidden = numero == null;
      numeroEl.textContent = numero == null ? '' : String(numero);
      cancelar.hidden = !confirmar;
      ok.textContent = confirmar ? 'Confirmar' : 'OK';
      const aceitar = () => { aceito = true; modal.hide(); };
      const aoMostrar = () => ok.focus();
      ok.addEventListener('click', aceitar);
      el.addEventListener('shown.bs.modal', aoMostrar, { once: true });
      el.addEventListener('hidden.bs.modal', () => {
        ok.removeEventListener('click', aceitar);
        el.removeEventListener('shown.bs.modal', aoMostrar);
        if (focoAnterior?.isConnected && !focoAnterior.disabled) focoAnterior.focus();
        resolve(aceito);
      }, { once: true });
      modal.show();
    });
    const resultado = fila.then(tarefa);
    fila = resultado.catch(() => {});
    return resultado;
  }
  return { abrir };
})();
