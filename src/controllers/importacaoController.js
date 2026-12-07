const multer = require("multer");
const {
    DeleteObjectCommand,
    GetObjectCommand,
    HeadObjectCommand,
    PutObjectCommand
} = require("@aws-sdk/client-s3");
const s3 = require("../config/s3");
const importacaoModel = require("../models/importacaoModel");
const logsModel = require("../models/logsModel");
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

function ehConflito(erro) {
    const status = erro && erro.$metadata && erro.$metadata.httpStatusCode;
    return erro && (
        erro.name === "PreconditionFailed" ||
        erro.name === "ConditionalRequestConflict" ||
        status === 409 ||
        status === 412
    );
}

function metadadosNormalizados(metadados) {
    return Object.keys(metadados || {}).sort().reduce(function (resultado, chave) {
        resultado[chave.toLowerCase()] = metadados[chave];
        return resultado;
    }, {});
}

async function capturarObjeto(bucket, chave) {
    try {
        const objeto = await s3.send(new GetObjectCommand({
            Bucket: bucket,
            Key: chave
        }));
        return {
            Bucket: bucket,
            Key: chave,
            Body: Buffer.from(await objeto.Body.transformToByteArray()),
            ContentType: objeto.ContentType,
            Metadata: metadadosNormalizados(objeto.Metadata)
        };
    } catch (erro) {
        if (ehNaoEncontrado(erro)) {
            return null;
        }
        throw erro;
    }
}

function objetosIguais(primeiro, segundo) {
    return primeiro.Body.equals(segundo.Body) &&
        primeiro.ContentType === segundo.ContentType &&
        JSON.stringify(metadadosNormalizados(primeiro.Metadata)) ===
            JSON.stringify(metadadosNormalizados(segundo.Metadata));
}

async function restaurarObjetos(objetos) {
    for (const objeto of objetos) {
        const atual = await capturarObjeto(objeto.Bucket, objeto.Key);
        if (atual) {
            if (!objetosIguais(objeto, atual)) {
                throw new Error("O objeto mudou durante a compensação.");
            }
            continue;
        }

        const parametros = {
            Bucket: objeto.Bucket,
            Key: objeto.Key,
            Body: objeto.Body,
            IfNoneMatch: "*"
        };
        if (objeto.ContentType) {
            parametros.ContentType = objeto.ContentType;
        }
        if (Object.keys(objeto.Metadata).length > 0) {
            parametros.Metadata = objeto.Metadata;
        }

        try {
            await s3.send(new PutObjectCommand(parametros));
        } catch (erro) {
            if (!ehConflito(erro)) {
                throw erro;
            }
            const restaurado = await capturarObjeto(objeto.Bucket, objeto.Key);
            if (!restaurado || !objetosIguais(objeto, restaurado)) {
                throw new Error("Não foi possível restaurar um objeto removido.");
            }
        }
    }
}

async function restaurarStatus(objeto) {
    if (!objeto) return;

    const parametros = {
        Bucket: objeto.Bucket,
        Key: objeto.Key,
        Body: objeto.Body
    };

    if (objeto.ContentType) {
        parametros.ContentType = objeto.ContentType;
    }

    if (Object.keys(objeto.Metadata).length > 0) {
        parametros.Metadata = objeto.Metadata;
    }

    await s3.send(new PutObjectCommand(parametros));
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
        console.error("[ERRO] S3_BUCKET_LIMPO não está definido.");
        return res.status(500).send("Bucket de saída não configurado (S3_BUCKET_LIMPO).");
    }
    const bucket = process.env.S3_BUCKET_SUJO || process.env.S3_BUCKET;
    if (!bucket) {
        console.error("[ERRO] S3_BUCKET_SUJO ou S3_BUCKET não está definido no .env.");
        return res.status(500).send("Armazenamento não configurado.");
    }

    try {
        const existente = await importacaoModel.buscarPorNomeNaInstituicao(
            nomeArquivo,
            req.sessao.fkInstituicao
        );

        if (existente.length > 0) {
            return res.status(409).send(
                "Já existe uma importação com esse nome nesta instituição."
            );
        }
    } catch (erro) {
        console.error("[ERRO] Falha ao verificar importação existente: " +
            (erro && erro.name ? erro.name : "Erro desconhecido"));
        return res.status(500).send(
            "Não foi possível verificar se já existe uma importação com esse nome."
        );
    }

    try {
        console.info("[INFO] Arquivo recebido: " + nomeArquivo);
        const resultado = await importacaoModel.registrar(
            nomeArquivo,
            req.sessao.idUsuario
        );
        const idImportacao = resultado.insertId;
        await statusLogger.registrarNome(idImportacao, nomeArquivo);

        let uploadConfirmado = false;
        try {
            await s3.send(new PutObjectCommand({
                Bucket: bucket,
                Key: nomeArquivo,
                Body: arquivo.buffer,
                ContentType: extensao === "csv" ? "text/csv" : TIPO_XLSX,
                IfNoneMatch: "*",
                Metadata: {
                    idusuario: String(req.sessao.idUsuario).replace(/[^\x20-\x7E]/g, "_"),
                    idimportacao: String(idImportacao).replace(/[^\x20-\x7E]/g, "_"),
                    nomeoriginal: nomeArquivo.replace(/[^A-Za-z0-9._-]/g, "_")
                }
            }));
            uploadConfirmado = true;
        } catch (erroUpload) {
            let objetoExistente;
            try {
                objetoExistente = await s3.send(new HeadObjectCommand({
                    Bucket: bucket,
                    Key: nomeArquivo
                }));
            } catch (erroVerificacao) {
                if (!ehNaoEncontrado(erroVerificacao)) {
                    await statusLogger.registrar(
                        idImportacao,
                        "UPLOAD",
                        "ERRO",
                        "falha ao confirmar upload: " +
                            (erroVerificacao && erroVerificacao.name
                                ? erroVerificacao.name
                                : "Erro desconhecido")
                    );
                    console.error("[ERRO] Não foi possível confirmar o upload: " + nomeArquivo);
                    return res.status(500).send(
                        "O envio falhou e a importação foi mantida para verificação."
                    );
                }
            }

            const metadadosExistentes = metadadosNormalizados(
                objetoExistente && objetoExistente.Metadata
            );
            const objetoDestaImportacao =
                metadadosExistentes.idimportacao === String(idImportacao);
            uploadConfirmado = objetoDestaImportacao &&
                objetoExistente.ContentLength === arquivo.buffer.length;

            if (objetoDestaImportacao && !uploadConfirmado) {
                try {
                    await s3.send(new DeleteObjectCommand({
                        Bucket: bucket,
                        Key: nomeArquivo
                    }));
                } catch (erroLimpeza) {
                    await statusLogger.registrar(
                        idImportacao,
                        "UPLOAD",
                        "ERRO",
                        "falha ao remover upload incompleto: " +
                            (erroLimpeza && erroLimpeza.name
                                ? erroLimpeza.name
                                : "Erro desconhecido")
                    );
                    console.error("[ERRO] Falha ao limpar upload incompleto: " + nomeArquivo);
                    return res.status(500).send(
                        "O envio falhou e a importação foi mantida para verificação."
                    );
                }
            }

            if (!uploadConfirmado) {
                await statusLogger.registrar(
                    idImportacao,
                    "UPLOAD",
                    "ERRO",
                    erroUpload && erroUpload.name ? erroUpload.name : "Erro desconhecido"
                );
                try {
                    await importacaoModel.remover(idImportacao);
                } catch (erroRemocao) {
                    console.error("[ERRO] Falha ao desfazer registro de upload: " +
                        (erroRemocao && erroRemocao.name
                            ? erroRemocao.name
                            : "Erro desconhecido"));
                    throw erroRemocao;
                }
                throw erroUpload;
            }
        }

        await statusLogger.registrar(
            idImportacao,
            "UPLOAD",
            "OK",
            "enviado ao bucket de entrada"
        );
        try {
            await logsModel.registrarAcao(
                req.sessao.idUsuario,
                "UPLOAD",
                nomeArquivo
            );
        } catch (erroLog) {
            console.error("[ERRO] Falha ao registrar envio no MySQL:", erroLog);
        }
        if (extensao === "xlsx") {
            await statusLogger.registrar(
                idImportacao,
                "XLSX",
                "OK",
                "enviado ja em xlsx"
            );
        }

        console.info("[OK] Arquivo enviado para bucket.sujo: " + nomeArquivo);
        return res.status(201).json({
            mensagem: "Arquivo enviado; aguardando importação no MySQL.",
            id: idImportacao
        });
    } catch (erro) {
        if (ehConflito(erro)) {
            return res.status(409).send("Já existe um arquivo com esse nome. Exclua o anterior ou renomeie.");
        }
        console.error("[ERRO] Falha ao enviar arquivo: " +
            (erro && erro.name ? erro.name : "Erro desconhecido"));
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
        console.error("[ERRO] S3_BUCKET_LIMPO não está definido.");
        return res.status(500).send("Bucket de saída não configurado (S3_BUCKET_LIMPO).");
    }
    const bucket = process.env.S3_BUCKET_SUJO || process.env.S3_BUCKET;
    if (!bucket) {
        console.error("[ERRO] S3_BUCKET_SUJO ou S3_BUCKET não está definido no .env.");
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
        const chaveXlsx = extensao === "xlsx" ? nomeArquivo : `${base}.xlsx`;

        const chavesObjetos = [
            { Bucket: bucket, Key: nomeArquivo },
            { Bucket: bucketLimpo, Key: chaveXlsx },
            { Bucket: bucketLimpo, Key: `Dados/importacao-${idImportacao}.json` }
        ];

        const chaveStatus = `Status/registro-${idImportacao}.json`;
        let objetosSalvos = [];
        let statusSalvo = null;

        try {
            const removida = await importacaoModel.removerDadosPorInstituicao(
                idImportacao,
                fkInstituicao,
                async function () {
                    statusSalvo = await capturarObjeto(bucketLimpo, chaveStatus);

                    if (!statusSalvo) {
                        throw new Error("Registro de status não encontrado.");
                    }

                    const dadosStatus = JSON.parse(statusSalvo.Body.toString("utf8"));
                    dadosStatus.apagado = "✓";

                    await s3.send(new PutObjectCommand({
                        Bucket: bucketLimpo,
                        Key: chaveStatus,
                        Body: JSON.stringify(dadosStatus, null, 2),
                        ContentType: "application/json"
                    }));

                    for (const chaveObjeto of chavesObjetos) {
                        const objeto = await capturarObjeto(
                            chaveObjeto.Bucket,
                            chaveObjeto.Key
                        );

                        if (objeto) {
                            objetosSalvos.push(objeto);
                        }
                    }

                    for (const objeto of objetosSalvos) {
                        await s3.send(new DeleteObjectCommand({
                            Bucket: objeto.Bucket,
                            Key: objeto.Key
                        }));
                    }
                }
            );

            if (!removida) {
                return res.status(404).send("Arquivo não encontrado.");
            }
        } catch (erro) {
            try {
                await restaurarObjetos(objetosSalvos);
                await restaurarStatus(statusSalvo);
            } catch (erroRestauracao) {
                console.error("[ERRO] Falha ao restaurar arquivos ou status:", erroRestauracao);
                return res.status(500).send(
                    "A exclusão falhou e a restauração precisa ser verificada."
                );
            }

            await statusLogger.registrar(
                idImportacao,
                "EXCLUSAO",
                "ERRO",
                erro && erro.name ? erro.name : "Erro desconhecido"
            );

            console.error("[ERRO] Falha ao excluir importação:", erro);
            return res.status(500).send(
                "Não foi possível concluir a exclusão do arquivo e dos dados."
            );
        }

        await statusLogger.registrar(
            idImportacao,
            "EXCLUSAO",
            "OK",
            "arquivo e dados excluidos"
        );

        try {
            await logsModel.registrarAcao(
                req.sessao.idUsuario,
                "DELETE",
                nomeArquivo
            );
        } catch (erroLog) {
            console.error("[ERRO] Falha ao registrar exclusão no MySQL:", erroLog);
        }

        console.info("[OK] Importação excluída: " + nomeArquivo);

        return res.status(200).json({
            mensagem: "Arquivo e dados removidos. As anotações foram preservadas sem vínculo aos cursos excluídos."
        });
    } catch (erro) {
        console.error("[ERRO] Falha ao localizar importação para exclusão: " +
            (erro && erro.name ? erro.name : "Erro desconhecido"));
        return res.status(500).send("Não foi possível concluir a exclusão do arquivo e dos dados.");
    }
}

async function statusImportacaoS3(idImportacao, importacao) {
    const objeto = await capturarObjeto(
        process.env.S3_BUCKET_LIMPO,
        `Status/registro-${idImportacao}.json`
    );

    if (!objeto) return "processando";

    const registro = JSON.parse(objeto.Body.toString("utf8"));

    if (
        registro.conversao === "✓" &&
        registro.logConversaoRegistrado !== true
    ) {
        await logsModel.registrarAcao(
            importacao.fkUsuario,
            "INFO",
            importacao.nomeArquivo + " convertido"
        );

        registro.logConversaoRegistrado = true;

        await s3.send(new PutObjectCommand({
            Bucket: process.env.S3_BUCKET_LIMPO,
            Key: `Status/registro-${idImportacao}.json`,
            Body: JSON.stringify(registro, null, 2),
            ContentType: "application/json"
        }));
    }

    if (registro.importado === "✓") return "enviado";
    if (Number(registro.tentativasMysql || 0) >= 3) return "erro";

    return "processando";
}

async function listar(req, res) {
    try {
        const importacoes = await importacaoModel.listarPorInstituicao(req.sessao.fkInstituicao);
        const importacoesComStatus = await Promise.all(
            importacoes.map(async function (importacao) {
             const status = await statusImportacaoS3(
                Number(importacao.idImportacao),
                importacao
            );
            return Object.assign({}, importacao, { status: status });
                        })
        );
        return res.json(importacoesComStatus);
    } catch (erro) {
        console.error("[ERRO] Falha ao listar importações: " +
            (erro && erro.name ? erro.name : "Erro desconhecido"));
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