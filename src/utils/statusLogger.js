const fs = require("fs");
const path = require("path");

function idValido(idImportacao) {
    return Number.isSafeInteger(idImportacao) && idImportacao > 0;
}

function sanitizarDetalhe(detalhe) {
    return String(detalhe == null ? "" : detalhe)
        .replace(/[|\r\n]/g, " ")
        .slice(0, 150);
}

function caminhoStatus(idImportacao) {
    const diretorio = process.env.STATUS_DIR || "/dados/status";
    return path.join(diretorio, String(idImportacao) + ".log");
}

function relatarFalha(erro) {
    const causa = erro && erro.name ? erro.name : "Erro desconhecido";
    console.error("Falha ao gravar status: " + String(causa).replace(/[\r\n]/g, " ").slice(0, 120));
}

async function registrarNome(idImportacao, nomeArquivo) {
    if (!idValido(idImportacao)) {
        return;
    }

    try {
        const arquivo = caminhoStatus(idImportacao);
        await fs.promises.mkdir(path.dirname(arquivo), { recursive: true });
        const arquivoAntigo = `${arquivo}.${Math.floor(Date.now() / 1000)}.old`;
        try {
            await fs.promises.rename(arquivo, arquivoAntigo);
        } catch (erro) {
            if (!erro || erro.code !== "ENOENT") {
                relatarFalha(erro);
            }
        }
        const timestamp = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
        const detalhe = sanitizarDetalhe(nomeArquivo);
        await fs.promises.appendFile(arquivo, `${timestamp}|ARQUIVO|INFO|${detalhe}\n`);
    } catch (erro) {
        relatarFalha(erro);
    }
}

async function registrar(idImportacao, etapa, status, detalhe) {
    if (!idValido(idImportacao)) {
        return;
    }

    try {
        const timestamp = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
        await fs.promises.appendFile(
            caminhoStatus(idImportacao),
            `${timestamp}|${etapa}|${status}|${sanitizarDetalhe(detalhe)}\n`
        );
    } catch (erro) {
        relatarFalha(erro);
    }
}

module.exports = { registrarNome, registrar };
