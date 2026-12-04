const multer = require("multer");
const { Upload } = require("@aws-sdk/lib-storage");
const { DeleteObjectCommand } = require("@aws-sdk/client-s3");
const s3 = require("../config/s3");
const importacaoModel = require("../models/importacaoModel");
const s3Logger = require("../utils/s3Logger");

const TAMANHO_MAXIMO = 10 * 1024 * 1024; // 10 MB
const TIPO_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const receber = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: TAMANHO_MAXIMO, files: 1 },
    fileFilter: function (req, file, callback) {
        const nomeArquivo = file.originalname.toLowerCase();
        callback(null, nomeArquivo.endsWith(".xlsx") || nomeArquivo.endsWith(".csv"));
    }
}).single("arquivo");

function sanitizarNomeArquivo(nomeOriginal) {
    const nome = String(nomeOriginal);
    const extensao = nome.toLowerCase().endsWith(".csv")
        ? nome.slice(-4)
        : nome.toLowerCase().endsWith(".xlsx")
            ? nome.slice(-5)
            : "";
    const nomeBase = extensao ? nome.slice(0, -extensao.length) : nome;
    const nomeBaseSanitizado = nomeBase
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^A-Za-z0-9._-]/g, "_")
        .replace(/_+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 255 - extensao.length);

    return (nomeBaseSanitizado || "arquivo") + extensao;
}

function chaveDaImportacao(fkInstituicao, idImportacao, nomeArquivo) {
    return fkInstituicao + "/" + idImportacao + "/" + nomeArquivo;
}

async function enviar(req, res) {
    const arquivo = req.file;
    const nomeArquivo = arquivo ? sanitizarNomeArquivo(arquivo.originalname) : "";
    const extensao = arquivo && arquivo.originalname.toLowerCase().endsWith(".csv")
        ? "csv"
        : "xlsx";

    if (!arquivo) {
        return res.status(400).send("Envie um arquivo .xlsx ou .csv de até 10 MB.");
    }

    if (extensao === "xlsx" && arquivo.buffer.subarray(0, 2).toString() !== "PK") {
        return res.status(400).send("Envie um arquivo .xlsx ou .csv de até 10 MB.");
    }

    if (extensao === "csv") {
        const inicio = arquivo.buffer.subarray(0, 1024);
        if (inicio.includes(0x00)) {
            return res.status(400).send("O CSV precisa ser um arquivo de texto.");
        }
    }

    if (!process.env.S3_BUCKET) {
        console.error("S3_BUCKET não está definido no .env");
        return res.status(500).send("Armazenamento não configurado.");
    }

    try {
        const resultado = await importacaoModel.registrar(
            nomeArquivo,
            req.sessao.idUsuario
        );
        const idImportacao = resultado.insertId;

        try {
            await s3Logger.registrarEvento({
                idImportacao: idImportacao,
                nomeArquivo: nomeArquivo,
                etapa: "upload",
                status: "iniciado",
                mensagem: "Upload iniciado."
            });

            await new Upload({
                client: s3,
                params: {
                    Bucket: process.env.S3_BUCKET,
                    Key: chaveDaImportacao(req.sessao.fkInstituicao, idImportacao, nomeArquivo),
                    Body: arquivo.buffer,
                    ContentType: extensao === "csv" ? "text/csv" : TIPO_XLSX
                }
            }).done();
        } catch (erro) {
            await s3Logger.registrarEvento({
                idImportacao: idImportacao,
                nomeArquivo: nomeArquivo,
                etapa: "upload",
                status: "falha",
                mensagem: "Falha no envio do arquivo ao S3."
            });
            await importacaoModel.remover(idImportacao);
            throw erro;
        }

        await s3Logger.registrarEvento({
            idImportacao: idImportacao,
            nomeArquivo: nomeArquivo,
            etapa: "upload",
            status: "concluido",
            mensagem: "Upload concluído."
        });

        return res.status(201).json({ mensagem: "Arquivo enviado.", id: idImportacao });
    } catch (erro) {
        console.error("Erro ao enviar para o S3:", erro);
        return res.status(500).send("Não foi possível enviar o arquivo.");
    }
}

async function excluirArquivo(req, res) {
    const idImportacao = Number(req.params.id);
    if (!Number.isSafeInteger(idImportacao) || idImportacao <= 0) {
        return res.status(400).send("Identificador inválido.");
    }

    const fkInstituicao = req.sessao.fkInstituicao;
    if (!process.env.S3_BUCKET) {
        console.error("S3_BUCKET não está definido no .env");
        return res.status(500).send("Armazenamento não configurado.");
    }

    try {
        const importacoes = await importacaoModel.buscarPorInstituicao(
            idImportacao,
            fkInstituicao
        );
        if (importacoes.length === 0) {
            return res.status(404).send("Arquivo não encontrado.");
        }

        const nomeArquivo = importacoes[0].nomeArquivo;
        if (typeof nomeArquivo !== "string" || nomeArquivo.length === 0) {
            return res.status(409).send("Não foi possível identificar o nome do arquivo.");
        }

        const nomeMinusculo = nomeArquivo.toLowerCase();
        const extensao = nomeMinusculo.endsWith(".csv")
            ? "csv"
            : nomeMinusculo.endsWith(".xlsx")
                ? "xlsx"
                : null;
        if (!extensao) {
            return res.status(409).send("Não foi possível identificar o formato do arquivo.");
        }

        const chaves = [
            chaveDaImportacao(fkInstituicao, idImportacao, nomeArquivo),
            fkInstituicao + "/importacao-" + idImportacao + "." + extensao
        ];
        for (const chave of new Set(chaves)) {
            await s3.send(new DeleteObjectCommand({
                Bucket: process.env.S3_BUCKET,
                Key: chave
            }));
        }

        await importacaoModel.removerDadosPorInstituicao(idImportacao, fkInstituicao);

        return res.status(200).json({
            mensagem: "Arquivo e dados removidos. As anotações foram preservadas sem vínculo aos cursos excluídos."
        });
    } catch (erro) {
        console.error("Erro ao excluir arquivo e dados da importação:", erro);
        return res.status(500).send("Não foi possível concluir a exclusão do arquivo e dos dados.");
    }
}

async function listar(req, res) {
    try {
        const importacoes = await importacaoModel.listarPorInstituicao(req.sessao.fkInstituicao);
        return res.json(importacoes);
    } catch (erro) {
        console.error("Erro ao listar importações:", erro);
        return res.status(500).send("Não foi possível listar os arquivos.");
    }
}

module.exports = {
    receber,
    enviar,
    excluirArquivo,
    listar,
    chaveDaImportacao,
    sanitizarNomeArquivo
};
