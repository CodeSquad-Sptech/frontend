const { PutObjectCommand } = require("@aws-sdk/client-s3");
const { randomBytes } = require("crypto");
const s3 = require("../config/s3");

function gerarIdRequisicao() {
    return randomBytes(16).toString("hex");
}

function registrarEvento(evento) {
    const bucket = process.env.S3_BUCKET;
    if (!bucket) {
        console.error("S3_BUCKET não está definido; evento não gravado no S3.");
        return;
    }

    const idRequisicao = evento.idRequisicao || gerarIdRequisicao();
    const temImportacao = evento.idImportacao !== undefined && evento.idImportacao !== null;
    const escopo = temImportacao
        ? "importacao-" + evento.idImportacao
        : "dashboard/" + idRequisicao;
    const nomeEvento = evento.idEvento || evento.etapa + "-" + evento.status;
    const registro = {
        idImportacao: temImportacao ? evento.idImportacao : null,
        etapa: evento.etapa,
        status: evento.status,
        dataHora: new Date().toISOString(),
        mensagem: evento.mensagem
    };

    if (evento.nomeArquivo !== undefined) {
        registro.nomeArquivo = String(evento.nomeArquivo)
            .replace(/[\\/\u0000-\u001F\u007F]/g, "_")
            .slice(0, 255);
    }

    if (evento.quantidadeRegistros !== undefined) {
        registro.quantidadeRegistros = evento.quantidadeRegistros;
    }

    if (evento.idRequisicao || !temImportacao) {
        registro.idRequisicao = idRequisicao;
    }

    try {
        const envio = s3.send(new PutObjectCommand({
            Bucket: bucket,
            Key: "logs/" + escopo + "/" + nomeEvento + ".json",
            Body: JSON.stringify(registro),
            ContentType: "application/json; charset=utf-8"
        }));

        Promise.resolve(envio).catch(relatarFalha);
    } catch (erro) {
        relatarFalha(erro);
    }
}

function relatarFalha(erro) {
    console.error(
        "Falha ao registrar evento de log no S3:",
        erro && erro.name ? erro.name : "Erro desconhecido"
    );
}

module.exports = { gerarIdRequisicao, registrarEvento };
