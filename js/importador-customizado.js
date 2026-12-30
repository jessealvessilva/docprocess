// Layout 2 (Techno): uma linha de origem corresponde a um item de envio.
// A consolidação e o agrupamento por referência são exclusivos do Protheus.
export const COLUNAS_CUSTOMIZADO = Object.freeze([
    'Documento de compras', 'Item', 'Data do documento', 'Material',
    'a ser fornecido (valor', 'Texto breve', 'Valor da matriz',
    'Nº EAN/UPC', 'Qtd.do pedido'
]);

const texto = valor => String(valor ?? '').trim();
const normalizar = valor => texto(valor).normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');

function codigo(formatado, bruto) {
    const exibido = texto(formatado);
    if (typeof bruto === 'number') {
        if (!Number.isSafeInteger(bruto) || bruto < 0) return '';
        return /^\d+$/.test(exibido) ? exibido : String(bruto);
    }
    return texto(bruto);
}

function converterQuantidade(valor) {
    if (typeof valor === 'number') return Number.isFinite(valor) && valor > 0 ? valor : null;
    let numero = texto(valor);
    if (/^\d{1,3}(\.\d{3})+,\d+$/.test(numero)) {
        numero = numero.replace(/\./g, '').replace(',', '.');
    } else if (/^\d{1,3}(,\d{3})+\.\d+$/.test(numero)) {
        numero = numero.replace(/,/g, '');
    } else if (/^\d+([.,]\d+)?$/.test(numero)) {
        numero = numero.replace(',', '.');
    } else return null;
    const qtd = Number(numero);
    return Number.isFinite(qtd) && qtd > 0 ? qtd : null;
}

export function interpretarLinhasCustomizado(linhas, linhasBrutas = linhas) {
    const itens = [], erros = [];
    if (!Array.isArray(linhas) || !linhas.length) return { itens, erros: ['A planilha está vazia.'] };
    const cabecalho = linhas[0].map(normalizar);
    for (const [indice, nome] of [[0, COLUNAS_CUSTOMIZADO[0]], [7, COLUNAS_CUSTOMIZADO[7]], [8, COLUNAS_CUSTOMIZADO[8]]]) {
        if (cabecalho[indice] !== normalizar(nome)) {
            erros.push(`Coluna ${String.fromCharCode(65 + indice)}: cabeçalho esperado "${nome}".`);
        }
    }
    const temProduto = cabecalho[5] === normalizar(COLUNAS_CUSTOMIZADO[5]);
    if (erros.length) return { itens, erros };

    for (let i = 1; i < linhas.length; i++) {
        const linha = linhas[i], bruto = linhasBrutas[i] ?? linha;
        if (!linha.slice(0, 9).some(celula => texto(celula))) continue;
        const referencia = codigo(linha[0], bruto[0]);
        const ean = codigo(linha[7], bruto[7]);
        const quantidade = converterQuantidade(bruto[8]);
        const produto = temProduto ? texto(linha[5]) : '';
        const inicioErros = erros.length;
        if (!referencia) erros.push(`Linha ${i + 1}: Documento de compras não informado ou inválido.`);
        if (!/^\d+$/.test(ean)) erros.push(`Linha ${i + 1}: EAN/UPC não informado ou inválido.`);
        if (quantidade === null) erros.push(`Linha ${i + 1}: quantidade inválida. Informe um número maior que zero.`);
        if (erros.length !== inicioErros) continue;

        // Não sumarizar, filtrar duplicatas nem agrupar itens.
        itens.push({ ean, quantidade, referencia, produto });
    }
    if (!itens.length && !erros.length) erros.push('A planilha não contém itens para importar.');
    return { itens, erros };
}

export const importadorCustomizado = Object.freeze({
    modelo: 'CUSTOMIZADO',
    colunas: COLUNAS_CUSTOMIZADO,
    interpretar: interpretarLinhasCustomizado
});
