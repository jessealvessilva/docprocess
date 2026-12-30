// Fachada de importação: operações comuns a todos os modelos de planilha.
// A biblioteca SheetJS (XLSX) deve ser carregada pela página.
import { importadorPadrao } from './importador-padrao.js';
import { importadorCustomizado } from './importador-customizado.js?v=20261230-03';

const modelos = new Map([
    ['1', importadorPadrao],
    [importadorPadrao.modelo, importadorPadrao],
    ['2', importadorCustomizado],
    [importadorCustomizado.modelo, importadorCustomizado]
]);

const EXTENSOES = new Set(['xlsx', 'xls', 'csv']);
const MAX_BYTES = 10 * 1024 * 1024;

function obterModelo(nome) {
    const modelo = modelos.get(String(nome ?? '').trim().toUpperCase());
    if (!modelo) throw new Error('Modelo de importação não suportado.');
    return modelo;
}

function validarArquivo(arquivo) {
    if (!arquivo || typeof arquivo.arrayBuffer !== 'function' || !arquivo.name) {
        throw new Error('Selecione uma planilha para importar.');
    }

    if (arquivo.size === 0) throw new Error('O arquivo está vazio.');

    if (arquivo.size > MAX_BYTES) {
        throw new Error('O arquivo ultrapassa o limite de 10 MB.');
    }

    const extensao = arquivo.name.split('.').pop().toLowerCase();
    if (!EXTENSOES.has(extensao)) {
        throw new Error('Formato não suportado. Utilize XLSX, XLS ou CSV.');
    }
    return extensao;
}

function verificarBiblioteca(xlsx) {
    if (!xlsx?.read || !xlsx?.utils?.sheet_to_json) {
        throw new Error('Biblioteca SheetJS (XLSX) não carregada.');
    }
}

/**
 * Importa a primeira aba e delega a interpretação ao modelo escolhido.
 * Não modifica a interface, não envia pedidos e não chama o Worker.
 */
export async function importarPlanilha(arquivo, nomeModelo = 'DEFAULT', xlsx = globalThis.XLSX) {
    const resultado = {
        arquivo: arquivo?.name ?? null,
        modelo: String(nomeModelo ?? '').trim().toUpperCase(),
        itens: [],
        erros: []
    };

    try {
        const modelo = obterModelo(nomeModelo);
        validarArquivo(arquivo);
        verificarBiblioteca(xlsx);

        const buffer = await arquivo.arrayBuffer();
        // raw:true impede que códigos de um CSV sejam convertidos em números.
        const workbook = xlsx.read(buffer, { type: 'array', raw: true });
        const nomeAba = workbook.SheetNames?.[0];
        if (!nomeAba) throw new Error('A planilha não possui nenhuma aba.');

        const aba = workbook.Sheets[nomeAba];
        if (!aba?.['!ref']) throw new Error('A planilha está vazia.');

        // A primeira linha é o cabeçalho; preservar linhas vazias garante
        // que a numeração das inconsistências corresponda ao arquivo.
        const range = xlsx.utils.decode_range(aba['!ref']);
        if (range.e.r >= 100000 || range.e.c >= 100) {
            throw new Error('A planilha excede o limite de 100.000 linhas ou 100 colunas.');
        }
        range.s = { r: 0, c: 0 };
        const opcoes = { header: 1, defval: '', blankrows: true, range };

        const linhas = xlsx.utils.sheet_to_json(aba, { ...opcoes, raw: false });
        const linhasBrutas = xlsx.utils.sheet_to_json(aba, { ...opcoes, raw: true });

        return { ...resultado, ...modelo.interpretar(linhas, linhasBrutas) };
    } catch (erro) {
        resultado.erros.push(erro instanceof Error ? erro.message : 'Não foi possível importar o arquivo.');
        return resultado;
    }
}

/**
 * Disponibiliza o modelo XLSX vazio para preenchimento.
 * Chamar a partir de um botão da página, após carregar SheetJS.
 */
export function baixarModeloPlanilha(nomeModelo = 'DEFAULT', xlsx = globalThis.XLSX) {
    const modelo = obterModelo(nomeModelo);
    verificarBiblioteca(xlsx);

    const aba = xlsx.utils.aoa_to_sheet([Array.from(modelo.colunas)]);
    aba['!cols'] = modelo.colunas.map(coluna => ({ wch: Math.max(coluna.length + 6, 20) }));

    const workbook = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(workbook, aba, modelo.modelo);
    xlsx.writeFile(workbook, `modelo-${modelo.modelo.toLowerCase()}.xlsx`);
}
