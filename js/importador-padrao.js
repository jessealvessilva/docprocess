// Regras de negócio do modelo DEFAULT. Sem dependências de DOM ou SheetJS.
export const COLUNAS_PADRAO = Object.freeze([
    'EAN', 'QTD', 'OLHO', 'PACIENTE', 'REFERENCIA', 'PRODUTO'
]);

const COLUNAS_OBRIGATORIAS = ['EAN', 'QTD'];
// X e Y são reservadas à base auxiliar de consulta (índices iniciados em zero).
const COLUNAS_AUXILIARES = new Set([23, 24]);

function texto(valor) {
    return String(valor ?? '').trim();
}

function possuiDadosPedido(linha) {
    return linha.some((celula, indice) =>
        !COLUNAS_AUXILIARES.has(indice) && texto(celula) !== ''
    );
}

function normalizarCabecalho(valor) {
    return texto(valor)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase();
}

function converterQuantidade(valor) {
    if (typeof valor === 'number') {
        return Number.isFinite(valor) && valor > 0 ? valor : null;
    }

    let numero = texto(valor);
    // Aceita decimal simples e agrupamento brasileiro ou internacional.
    if (/^\d{1,3}(\.\d{3})+,\d+$/.test(numero)) {
        numero = numero.replace(/\./g, '').replace(',', '.');
    } else if (/^\d{1,3}(,\d{3})+\.\d+$/.test(numero)) {
        numero = numero.replace(/,/g, '');
    } else if (/^\d+([.,]\d+)?$/.test(numero)) {
        numero = numero.replace(',', '.');
    } else {
        return null;
    }

    const quantidade = Number(numero);
    return Number.isFinite(quantidade) && quantidade > 0 ? quantidade : null;
}

function obterEAN(formatado, bruto) {
    // Mantém zeros à esquerda quando a célula tem máscara ou foi digitada como texto.
    const exibido = texto(formatado);
    if (typeof bruto === 'number' && Number.isSafeInteger(bruto) && bruto >= 0) {
        // Evita transformar um código numérico em notação científica.
        return /^\d+$/.test(exibido) ? exibido : String(bruto);
    }
    return exibido;
}

/**
 * Recebe a matriz da primeira aba, com cabeçalhos na primeira linha.
 * linhasBrutas é opcional: preserva os números originais (especialmente QTD).
 * Retorna itens válidos e inconsistências; o consumidor deve bloquear o envio
 * enquanto houver qualquer erro.
 */
export function interpretarLinhasPadrao(linhas, linhasBrutas = linhas) {
    const erros = [];
    const itens = new Map();

    if (!Array.isArray(linhas) || !linhas.length || linhas.every(
        linha => !possuiDadosPedido(linha)
    )) {
        return { itens: [], erros: ['A planilha está vazia.'] };
    }

    const cabecalho = linhas[0].map(normalizarCabecalho);
    const indices = new Map();

    for (let i = 0; i < cabecalho.length; i++) {
        if (COLUNAS_AUXILIARES.has(i)) continue;
        const coluna = cabecalho[i];
        if (!coluna) continue;

        if (!COLUNAS_PADRAO.includes(coluna)) {
            erros.push(`Coluna não prevista no modelo DEFAULT: "${coluna}".`);
        } else if (indices.has(coluna)) {
            erros.push(`Coluna "${coluna}" duplicada no cabeçalho.`);
        } else {
            indices.set(coluna, i);
        }
    }

    for (const coluna of COLUNAS_OBRIGATORIAS) {
        if (!indices.has(coluna)) {
            erros.push(`Coluna obrigatória "${coluna}" não encontrada.`);
        }
    }

    if (erros.length) return { itens: [], erros };

    for (let i = 1; i < linhas.length; i++) {
        const linha = linhas[i];
        if (!possuiDadosPedido(linha)) continue;

        const bruto = linhasBrutas[i] ?? linha;
        const numeroLinha = i + 1;
        const ler = coluna => texto(linha[indices.get(coluna)]);
        const ean = obterEAN(linha[indices.get('EAN')], bruto[indices.get('EAN')]);
        const quantidade = converterQuantidade(bruto[indices.get('QTD')]);
        const olho = ler('OLHO');
        const paciente = ler('PACIENTE');
        const referencia = ler('REFERENCIA');
        const produto = ler('PRODUTO');

        let valida = true;

        if (linha.some((celula, indice) =>
            !COLUNAS_AUXILIARES.has(indice) && !cabecalho[indice] && texto(celula) !== ''
        )) {
            erros.push(`Linha ${numeroLinha}: há dados em uma coluna sem cabeçalho.`);
            valida = false;
        }

        if (!ean) {
            erros.push(`Linha ${numeroLinha}: EAN não informado.`);
            valida = false;
        }

        if (quantidade === null) {
            erros.push(`Linha ${numeroLinha}: QTD inválida. Informe um número maior que zero.`);
            valida = false;
        }

        if (!valida) continue;

        // JSON evita colisões causadas por delimitadores presentes nos textos.
        const chave = JSON.stringify([ean, olho, paciente, referencia]);
        const existente = itens.get(chave);

        if (existente) {
            const total = existente.quantidade + quantidade;
            if (!Number.isFinite(total)) {
                erros.push(`Linha ${numeroLinha}: quantidade consolidada fora do limite numérico.`);
                continue;
            }
            existente.quantidade = total;
            // PRODUTO é informativo e não faz parte da chave de consolidação.
            if (!existente.produto && produto) existente.produto = produto;
        } else {
            itens.set(chave, { ean, quantidade, olho, paciente, referencia, produto });
        }
    }

    if (!itens.size && !erros.length) {
        erros.push('A planilha não contém itens para importar.');
    }

    return { itens: Array.from(itens.values()), erros };
}

export const importadorPadrao = Object.freeze({
    modelo: 'DEFAULT',
    colunas: COLUNAS_PADRAO,
    interpretar: interpretarLinhasPadrao
});
