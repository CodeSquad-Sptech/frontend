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
const usuarioModel = require("../models/usuarioModel");
const statusLogger = require("../utils/statusLogger");

const TAMANHO_MAXIMO = 10 * 1024 * 1024; // 10 MB
const TIPO_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const PREFIXO_ARQUIVO_PENDENTE =
    process.env.PREFIXO_ARQUIVO_PENDENTE || "PENDENTE -";
const PREFIXO_ARQUIVO_FINALIZADO = "FINALIZADO -";

function registrarFalhaUpload(mensagem) {
    statusLogger.registrarNoTerminal("UPLOAD", "Falha: " + mensagem);
}

function descricaoErro(erro) {
    const nome = erro && erro.name ? erro.name : "Erro desconhecido";
    const mensagem = erro && erro.message ? erro.message : "";
    return mensagem ? `${nome}: ${mensagem}` : nome;
}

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

function sanitizarNomeInstituicao(nomeInstituicao) {
    return String(nomeInstituicao)
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^A-Za-z0-9._-]/g, "_")
        .replace(/_+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 45) || "instituicao";
}

function chaveArquivoPendente(nomeInstituicao, nomeArquivo) {
    return `${PREFIXO_ARQUIVO_PENDENTE} ${sanitizarNomeInstituicao(nomeInstituicao)} - ${nomeArquivo}`;
}

function chaveArquivoFinalizado(nomeInstituicao, nomeArquivo) {
    return `${PREFIXO_ARQUIVO_FINALIZADO} ${sanitizarNomeInstituicao(nomeInstituicao)} - ${nomeArquivo}`;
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

async function enviar(req, res) {
    const arquivo = req.file;
    const nomeArquivo = arquivo ? sanitizarNomeArquivo(arquivo.originalname) : "";
    const extensao = arquivo && arquivo.originalname.toLowerCase().endsWith(".csv")
        ? "csv"
        : "xlsx";

    if (!arquivo) {
        registrarFalhaUpload("nenhum arquivo .xlsx ou .csv válido foi recebido.");
        return res.status(400).send("Envie um arquivo .xlsx ou .csv de até 10 MB.");
    }

    if (extensao === "xlsx" && arquivo.buffer.subarray(0, 2).toString() !== "PK") {
        registrarFalhaUpload("o conteúdo recebido não é um XLSX válido.");
        return res.status(400).send("Envie um arquivo .xlsx ou .csv de até 10 MB.");
    }

    if (extensao === "csv") {
        const inicio = arquivo.buffer.subarray(0, 1024);
        if (inicio.includes(0x00)) {
            registrarFalhaUpload("o CSV contém bytes nulos e não é um arquivo de texto.");
            return res.status(400).send("O CSV precisa ser um arquivo de texto.");
        }
    }

    const bucket = process.env.S3_BUCKET_SUJO || process.env.S3_BUCKET;
    if (!bucket) {
        registrarFalhaUpload("S3_BUCKET_SUJO ou S3_BUCKET não está configurado.");
        return res.status(500).send("Armazenamento não configurado.");
    }

    try {
        const existente = await importacaoModel.buscarPorNomeNaInstituicao(
            nomeArquivo,
            req.sessao.fkInstituicao
        );

        if (existente.length > 0) {
            registrarFalhaUpload(`já existe uma importação chamada ${nomeArquivo} nesta instituição.`);
            return res.status(409).send(
                "Já existe uma importação com esse nome nesta instituição."
            );
        }
    } catch (erro) {
        registrarFalhaUpload(
            "não foi possível verificar importações existentes: " +
                descricaoErro(erro)
        );
        return res.status(500).send(
            "Não foi possível verificar se já existe uma importação com esse nome."
        );
    }

    try {
        const configuracoes = await usuarioModel.obterConfiguracoes(req.sessao.idUsuario);
        const nomeInstituicao = configuracoes[0] && configuracoes[0].nomeInstituicao;
        if (!nomeInstituicao) {
            throw new Error("Não foi possível determinar o nome da instituição.");
        }
        const chaveS3 = chaveArquivoPendente(nomeInstituicao, nomeArquivo);
        const resultado = await importacaoModel.registrar(
            nomeArquivo,
            req.sessao.idUsuario
        );
        const idImportacao = resultado.insertId;

        let uploadConfirmado = false;
        try {
            await s3.send(new PutObjectCommand({
                Bucket: bucket,
                Key: chaveS3,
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
                    Key: chaveS3
                }));
            } catch (erroVerificacao) {
                if (!ehNaoEncontrado(erroVerificacao)) {
                    registrarFalhaUpload(
                        `não foi possível confirmar o envio de ${nomeArquivo}: ` +
                            descricaoErro(erroVerificacao)
                    );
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
                        Key: chaveS3
                    }));
                } catch (erroLimpeza) {
                    registrarFalhaUpload(
                        `não foi possível remover o envio incompleto de ${nomeArquivo}: ` +
                            descricaoErro(erroLimpeza)
                    );
                    return res.status(500).send(
                        "O envio falhou e a importação foi mantida para verificação."
                    );
                }
            }

            if (!uploadConfirmado) {
                try {
                    await importacaoModel.remover(idImportacao);
                } catch (erroRemocao) {
                    throw erroRemocao;
                }
                throw erroUpload;
            }
        }

        statusLogger.registrarNoTerminal("UPLOAD", `Arquivo chegou: ${nomeArquivo}`);
        try {
            await logsModel.registrarAcao(
                req.sessao.idUsuario,
                "UPLOAD",
                nomeArquivo
            );
        } catch (erroLog) {
            registrarFalhaUpload(
                "falha ao registrar a ação no MySQL: " +
                    descricaoErro(erroLog)
            );
        }
        return res.status(201).json({
            mensagem: "Arquivo enviado; aguardando importação no MySQL.",
            id: idImportacao
        });
    } catch (erro) {
        if (ehConflito(erro)) {
            registrarFalhaUpload(
                `já existe um objeto chamado ${nomeArquivo} no bucket de entrada.`
            );
            return res.status(409).send("Já existe um arquivo com esse nome. Exclua o anterior ou renomeie.");
        }
        registrarFalhaUpload(
            "não foi possível concluir o envio de " + nomeArquivo + ": " +
                descricaoErro(erro)
        );
        return res.status(500).send("Não foi possível enviar o arquivo.");
    }
}

async function excluirArquivo(req, res) {
    const idImportacao = Number(req.params.id);
    if (!Number.isSafeInteger(idImportacao) || idImportacao <= 0) {
        return res.status(400).send("Identificador inválido.");
    }

    const fkInstituicao = req.sessao.fkInstituicao;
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

        const configuracoes = await usuarioModel.obterConfiguracoes(req.sessao.idUsuario);
        const nomeInstituicao = configuracoes[0] && configuracoes[0].nomeInstituicao;
        if (!nomeInstituicao) {
            return res.status(409).send("Não foi possível identificar a instituição do arquivo.");
        }

        const base = nomeArquivo.slice(0, -extensao.length - 1);
        const chaveOriginal = chaveArquivoPendente(nomeInstituicao, nomeArquivo);
        const chaveXlsx = chaveArquivoPendente(
            nomeInstituicao,
            extensao === "xlsx" ? nomeArquivo : `${base}.xlsx`
        );
        const chaveXlsxFinalizado = chaveArquivoFinalizado(
            nomeInstituicao,
            extensao === "xlsx" ? nomeArquivo : `${base}.xlsx`
);

        const chavesObjetos = Array.from(new Set([chaveOriginal, chaveXlsx, chaveXlsxFinalizado]))
            .map(function (chave) {
                return { Bucket: bucket, Key: chave };
            });

        let objetosSalvos = [];
        try {
            const removida = await importacaoModel.removerDadosPorInstituicao(
                idImportacao,
                fkInstituicao,
                async function () {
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
            } catch (erroRestauracao) {
                console.error("[ERRO] Falha ao restaurar arquivos ou status:", erroRestauracao);
                return res.status(500).send(
                    "A exclusão falhou e a restauração precisa ser verificada."
                );
            }

            console.error("[ERRO] Falha ao excluir importação:", erro);
            return res.status(500).send(
                "Não foi possível concluir a exclusão do arquivo e dos dados."
            );
        }

        try {
            await logsModel.registrarAcao(
                req.sessao.idUsuario,
                "DELETE",
                nomeArquivo
            );
        } catch (erroLog) {
            console.error("[ERRO] Falha ao registrar exclusão no MySQL:", erroLog);
        }

        for (const objeto of objetosSalvos) {
    statusLogger.registrarNoTerminal("S3", `Removido: ${objeto.Key}`);
}
if (objetosSalvos.length === 0) {
    statusLogger.registrarNoTerminal("S3", `Nenhum objeto encontrado para ${nomeArquivo}`);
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

async function listar(req, res) {
    try {
        const importacoes = await importacaoModel.listarPorInstituicao(req.sessao.fkInstituicao);
        return res.json(importacoes);
    } catch (erro) {
        console.error("[ERRO] Falha ao listar importações: " +
            (erro && erro.name ? erro.name : "Erro desconhecido"));
        return res.status(500).send("Não foi possível listar os arquivos.");
    }
}

module.exports = {
    receber,
    enviar,
    registrarFalhaUpload,
    excluirArquivo,
    listar,
    chaveDaImportacao,
    sanitizarNomeArquivo
};