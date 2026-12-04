// const ambiente_processo = "producao";
 const ambiente_processo = "desenvolvimento";

const fs = require("fs");
const http = require("http");
const net = require("net");
const path = require("path");
const caminho_env = ambiente_processo === "producao" ? ".env" : ".env.dev";
const arquivo_env = path.resolve(
    __dirname,
    fs.existsSync(path.resolve(__dirname, caminho_env)) ? caminho_env : ".env"
);

const configuracao_env = require("dotenv").config({ path: arquivo_env });
if (configuracao_env.error) {
    throw configuracao_env.error;
}

const PORTA_APP = process.env.APP_PORT;
const HOST_APP = process.env.APP_HOST;
const variaveisAusentes = ["APP_PORT", "APP_HOST", "AMBIENTE_PROCESSO"]
    .filter(function (variavel) {
        return !process.env[variavel];
    });

if (variaveisAusentes.length > 0) {
    throw new Error("Variáveis obrigatórias ausentes: " + variaveisAusentes.join(", "));
}

function requisitarMetadata(caminho, metodo, cabecalhos) {
    return new Promise(function (resolve, reject) {
        let temporizador;
        function rejeitar(erro) {
            clearTimeout(temporizador);
            reject(erro);
        }

        const requisicao = http.request({
            hostname: "169.254.169.254",
            path: caminho,
            method: metodo,
            headers: cabecalhos,
            timeout: 1000
        }, function (resposta) {
            let corpo = "";
            resposta.setEncoding("utf8");
            resposta.on("data", function (trecho) {
                corpo += trecho;
            });
            resposta.on("end", function () {
                clearTimeout(temporizador);
                if (resposta.statusCode !== 200) {
                    return reject(new Error("IMDSv2 respondeu com status " + resposta.statusCode));
                }
                resolve(corpo.trim());
            });
        });

        requisicao.on("timeout", function () {
            requisicao.destroy(new Error("Timeout ao consultar IMDSv2"));
        });
        requisicao.on("error", rejeitar);
        temporizador = setTimeout(function () {
            requisicao.destroy(new Error("Timeout ao consultar IMDSv2"));
        }, 1000);
        requisicao.end();
    });
}

async function obterIpPublico() {
    const token = await requisitarMetadata(
        "/latest/api/token",
        "PUT",
        { "X-aws-ec2-metadata-token-ttl-seconds": "60" }
    );
    const ipPublico = await requisitarMetadata(
        "/latest/meta-data/public-ipv4",
        "GET",
        { "X-aws-ec2-metadata-token": token }
    );

    if (!net.isIPv4(ipPublico)) {
        throw new Error("IMDSv2 retornou um IPv4 inválido");
    }

    return ipPublico;
}

const express = require("express");
const cors = require("cors");
const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, "public")));
app.use(cors());

const usuarioRouter = require("./src/routes/usuarios");
const dashboardRouter = require("./src/routes/dashboard");
const logsRouter = require("./src/routes/logs.js");
const importacoesRouter = require("./src/routes/importacoes");
const anotacoesRouter = require("./src/routes/anotacoes");

app.use("/importacoes", importacoesRouter);
app.use("/anotacoes", anotacoesRouter);
app.use("/usuarios", usuarioRouter);
app.use("/dashboard", dashboardRouter); 
app.use("/logs", logsRouter);

app.listen(PORTA_APP, async function () {
    let ipPublico;
    try {
        ipPublico = await obterIpPublico();
    } catch (erro) {
        console.warn(
            "Não foi possível consultar o IP público via IMDSv2; usando APP_HOST/localhost:",
            erro.message
        );
        ipPublico = HOST_APP || "localhost";
    }

    console.log(`
     ##   ##  ######   #####             ####       ##     ######     ##              ##  ##    ####    ######  
    ##   ##  ##       ##  ##            ## ##     ####      ##      ####             ##  ##     ##         ##  
    ##   ##  ##       ##  ##            ##  ##   ##  ##     ##     ##  ##            ##  ##     ##        ##   
    ## # ##  ####     #####    ######   ##  ##   ######     ##     ######   ######   ##  ##     ##       ##    
    #######  ##       ##  ##            ##  ##   ##  ##     ##     ##  ##            ##  ##     ##      ##     
    ### ###  ##       ##  ##            ## ##    ##  ##     ##     ##  ##             ####      ##     ##      
    ##   ##  ######   #####             ####     ##  ##     ##     ##  ##              ##      ####    ######  
     
    ---------------------------------------------------
     Servidor: http://${ipPublico}:${PORTA_APP}
     Ambiente: ${process.env.AMBIENTE_PROCESSO}
    ---------------------------------------------------
 `);
});
