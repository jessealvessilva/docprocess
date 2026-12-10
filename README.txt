MINIPORTAL — REESTRUTURAÇÃO FUNCIONAL E VISUAL

Publicação: copie index.html, pedidos.html e o conteúdo das pastas js, css e img para os mesmos caminhos na raiz do GitHub Pages. Preserve outros arquivos existentes no seu repositório. Não substitua o Worker nem os fontes TLPP.

Base recuperada: index.html e pedidos.html (24/11), app(1).js (24/11), pedidos(3).js (29/11), Worker (07/12, somente consulta). Os fontes foram reconstruídos a partir do texto recuperado; não foi possível obter os arquivos originais em bytes. Compare com os arquivos efetivamente publicados antes de substituir.

O contrato existente de login (authenticated:true, cliente) e de pedido (sucesso:true, numero:string) foi mantido. O logout usa POST /api/b2b/auth/logout com credentials:include. A barra é indeterminada, pois a API não fornece percentual de progresso. A confirmação de pedido depende de número válido; em falha ambígua, não há reenvio automático. A proteção na interface não substitui idempotência no servidor.

Validação local: verificação sintática de JavaScript, referências locais em HTML e simulação de requisições para consolidação, bloqueio dos botões, sucesso com número, erro 502 e logout. Não foi realizado teste com Protheus/Worker real nem renderização em navegador.

Homologação recomendada:
- Login válido, inválido, campos obrigatórios e mostrar/ocultar senha.
- Importação XLSX, XLS, CSV, arquivo maior que 10 MB, cabeçalho inválido e SKU repetido.
- Confirmar e cancelar inclusão; durante envio, conferir bloqueio de todos os controles.
- Conferir que o número na modal corresponde ao pedido no ERP.
- Simular falha de comunicação e verificar o bloqueio de reenvio da importação atual.
- Selecionar outra planilha e testar logout, inclusive falha de logout.
- Verificar layout em desktop e celular.
