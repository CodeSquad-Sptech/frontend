const multer = require("multer");
const { Upload } = require("@aws-sdk/lib-storage");
const { DeleteObjectCommand, HeadObjectCommand } = require("@aws-sdk/client-s3");
const s3 = require("../config/s3");
const importacaoModel = require("../models/importacaoModel");
const statusLogger = require("../utils/statusLogger");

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

function chaveDaImportacao(nomeArquivo) {
    return sanitizarNomeArquivo(nomeArquivo);
}

function ehNaoEncontrado(erro) {
    return erro && (
        erro.name === "NotFound" ||
        erro.name === "NoSuchKey" ||
        erro.Code === "NotFound" ||
        erro.Code === "NoSuchKey" ||
        (erro.$metadata && erro.$metadata.httpStatusCode === 404) ||
        (erro.$response && erro.$response.statusCode === 404)
    );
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

    const bucketLimpo = process.env.S3_BUCKET_LIMPO;
    if (!bucketLimpo) {
        console.error("S3_BUCKET_LIMPO não está definido.");
        return res.status(500).send("Bucket de saída não configurado (S3_BUCKET_LIMPO).");
    }
    const bucket = process.env.S3_BUCKET_SUJO || process.env.S3_BUCKET;
    if (!bucket) {
        console.error("S3_BUCKET_SUJO ou S3_BUCKET não está definido no .env");
        return res.status(500).send("Armazenamento não configurado.");
    }

    const base = nomeArquivo.slice(0, -(extensao === "csv" ? 4 : 5));
    const chavesVerificar = [
        { Bucket: bucket, Key: `${base}.csv` },
        { Bucket: bucket, Key: `${base}.xlsx` },
        { Bucket: bucketLimpo, Key: `${base}.xlsx` }
    ];
    try {
        for (const parametros of chavesVerificar) {
            try {
                await s3.send(new HeadObjectCommand(parametros));
                return res.status(409).send("Já existe um arquivo com esse nome. Exclua o anterior ou renomeie.");
            } catch (erro) {
                if (!ehNaoEncontrado(erro)) {
                    throw erro;
                }
            }
        }
    } catch (erro) {
        console.error("Erro ao verificar arquivo existente no S3:", erro);
        return res.status(500).send("Não foi possível verificar se já existe um arquivo com esse nome.");
    }

    try {
        const resultado = await importacaoModel.registrar(
            nomeArquivo,
            req.sessao.idUsuario
        );
        const idImportacao = resultado.insertId;
        await statusLogger.registrarNome(idImportacao, nomeArquivo);

        try {
            await new Upload({
                client: s3,
                params: {
                    Bucket: bucket,
                    Key: nomeArquivo,
                    Body: arquivo.buffer,
                    ContentType: extensao === "csv" ? "text/csv" : TIPO_XLSX,
                    Metadata: {
                        idusuario: String(req.sessao.idUsuario).replace(/[^\x20-\x7E]/g, "_"),
                        idimportacao: String(idImportacao).replace(/[^\x20-\x7E]/g, "_"),
                        nomeoriginal: nomeArquivo.replace(/[^A-Za-z0-9._-]/g, "_")
                    }
                }
            }).done();
        } catch (erro) {
            await statusLogger.registrar(
                idImportacao,
                "UPLOAD",
                "ERRO",
                erro && erro.name ? erro.name : "Erro desconhecido"
            );
            await importacaoModel.remover(idImportacao);
            throw erro;
        }

        await statusLogger.registrar(
            idImportacao,
            "UPLOAD",
            "OK",
            "enviado ao bucket de entrada"
        );
        if (extensao === "xlsx") {
            await statusLogger.registrar(
                idImportacao,
                "XLSX",
                "OK",
                "enviado ja em xlsx"
            );
        }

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
    const bucketLimpo = process.env.S3_BUCKET_LIMPO;
    if (!bucketLimpo) {
        console.error("S3_BUCKET_LIMPO não está definido.");
        return res.status(500).send("Bucket de saída não configurado (S3_BUCKET_LIMPO).");
    }
    const bucket = process.env.S3_BUCKET_SUJO || process.env.S3_BUCKET;
    if (!bucket) {
        console.error("S3_BUCKET_SUJO ou S3_BUCKET não está definido no .env");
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

        const base = nomeArquivo.slice(0, -extensao.length - 1);
        try {
            await s3.send(new DeleteObjectCommand({
                Bucket: bucket,
                Key: `${base}.csv`
            }));
            await s3.send(new DeleteObjectCommand({
                Bucket: bucket,
                Key: `${base}.xlsx`
            }));
            await s3.send(new DeleteObjectCommand({
                Bucket: bucketLimpo,
                Key: `${base}.xlsx`
            }));
        } catch (erro) {
            await statusLogger.registrar(
                idImportacao,
                "EXCLUSAO",
                "ERRO",
                erro && erro.name ? erro.name : "Erro desconhecido"
            );
            console.error("Erro ao excluir objetos da importação:", erro);
            return res.status(500).send("Não foi possível excluir os arquivos da importação.");
        }

        await importacaoModel.removerDadosPorInstituicao(idImportacao, fkInstituicao);
        await statusLogger.registrar(
            idImportacao,
            "EXCLUSAO",
            "OK",
            "arquivo e dados excluidos"
        );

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
