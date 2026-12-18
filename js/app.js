// Autenticação do cliente via Cloudflare Worker -> API Protheus.
const API_URL = 'https://purple-resonance-193c.raspy-pond-9283.workers.dev';
const LOGIN_ENDPOINT = '/api/b2b/auth/login';
const CHAVE_CLIENTE = 'portalCliente';
const app = document.getElementById('app');
app.innerHTML = `
  <div class="card card-consulta mb-3"><div class="card-body p-4">
    <form id="formLogin" novalidate>
      <div class="mb-3">
        <label for="usuario" class="form-label fw-semibold">Usuário</label>
        <input id="usuario" name="usuario" type="text" class="form-control form-control-lg" autocomplete="username" maxlength="100" required aria-describedby="usuarioErro">
        <div id="usuarioErro" class="invalid-feedback">Informe o usuário.</div>
      </div>
      <div class="mb-3">
        <label for="senha" class="form-label fw-semibold">Senha</label>
        <div class="input-group has-validation">
          <input id="senha" name="senha" type="password" class="form-control form-control-lg" autocomplete="current-password" required aria-describedby="senhaErro">
          <button type="button" class="btn btn-outline-secondary" id="alternarSenha" aria-label="Mostrar senha" aria-pressed="false"><i class="bi bi-eye" aria-hidden="true"></i></button>
          <div id="senhaErro" class="invalid-feedback">Informe a senha.</div>
        </div>
      </div>
      <button id="btnEntrar" type="submit" class="btn btn-primary btn-lg w-100 fw-semibold"><span id="textoEntrar">Entrar</span></button>
    </form>
  </div></div>`;
const form = document.getElementById('formLogin');
const usuarioInput = document.getElementById('usuario');
const senhaInput = document.getElementById('senha');
const botao = document.getElementById('btnEntrar');
const alternarSenha = document.getElementById('alternarSenha');
let enviando = false;
function validarCampos() {
  const usuarioOk = usuarioInput.value.trim().length > 0;
  const senhaOk = senhaInput.value.length > 0;
  usuarioInput.classList.toggle('is-invalid', !usuarioOk);
  senhaInput.classList.toggle('is-invalid', !senhaOk);
  if (!usuarioOk) usuarioInput.focus();
  else if (!senhaOk) senhaInput.focus();
  return usuarioOk && senhaOk;
}
for (const campo of [usuarioInput, senhaInput]) {
  campo.addEventListener('input', () => campo.classList.remove('is-invalid'));
}
alternarSenha.addEventListener('click', (event) => {
  if (enviando) return;
  const mostrar = senhaInput.type === 'password';
  senhaInput.type = mostrar ? 'text' : 'password';
  event.currentTarget.setAttribute('aria-pressed', String(mostrar));
  event.currentTarget.setAttribute('aria-label', mostrar ? 'Ocultar senha' : 'Mostrar senha');
  event.currentTarget.querySelector('i').className = mostrar ? 'bi bi-eye-slash' : 'bi bi-eye';
});
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (enviando || !validarCampos()) return;
  enviando = true;
  const usuario = usuarioInput.value.trim();
  const senha = senhaInput.value;
  for (const controle of [botao, usuarioInput, senhaInput, alternarSenha]) controle.disabled = true;
  document.getElementById('textoEntrar').textContent = 'Autenticando...';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  let mensagemErro = null;
  try {
    const resposta = await fetch(`${API_URL}${LOGIN_ENDPOINT}`, {
      method: 'POST', mode: 'cors', credentials: 'include',
      headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
      signal: controller.signal, body: JSON.stringify({ usuario, senha })
    });
    let dados = null;
    try { dados = await resposta.json(); } catch (_) {}
    if (!resposta.ok) {
      if (resposta.status === 401 || resposta.status === 403) throw new Error('Usuário ou senha inválidos.');
      if (resposta.status === 429) throw new Error('Muitas tentativas. Aguarde e tente novamente.');
      throw new Error('Não foi possível autenticar. Tente novamente.');
    }
    if (!dados || dados.authenticated !== true) throw new Error('Resposta de autenticação inesperada. Verifique o contrato da API.');
    // Preserva o contrato encontrado no Worker de 07/12; armazenamento é apenas de exibição.
    const codigoCliente = typeof dados.cliente === 'string' ? dados.cliente : '';
    if (!codigoCliente) throw new Error('Resposta de autenticação sem identificação do cliente.');
    sessionStorage.setItem(CHAVE_CLIENTE, JSON.stringify({
      id: codigoCliente,
      name: usuario.slice(0, 100),
      layout: dados.layout
    }));
    senhaInput.value = '';
    window.location.assign('pedidos.html');
  } catch (erro) {
    mensagemErro = erro.name === 'AbortError' ? 'Tempo de resposta excedido. Tente novamente.' : erro instanceof TypeError ? 'Não foi possível conectar ao serviço de autenticação.' : erro.message;
  } finally {
    clearTimeout(timeout);
    enviando = false;
    for (const controle of [botao, usuarioInput, senhaInput, alternarSenha]) controle.disabled = false;
    document.getElementById('textoEntrar').textContent = 'Entrar';
  }
  if (mensagemErro) await PortalModal.abrir({ tipo:'erro', titulo:'Falha na autenticação', texto:mensagemErro });
});
