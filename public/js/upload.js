const areaEnvioArquivo = document.getElementById("areaEnvioArquivo");
const botaoEscolherArquivo = document.getElementById("botaoEscolherArquivo");
const arquivoUpload = document.getElementById("arquivoUpload");
const mensagemUpload = document.getElementById("mensagemUpload");
const listaArquivos = document.getElementById("listaArquivos");
const usuarioAdministrador =
    sessionStorage.ADMINISTRADOR == "1" ||
    sessionStorage.ADMINISTRADOR == "true";
const INTERVALO_ATUALIZACAO_STATUS = 10000;
let timerAtualizacaoStatus = null;
let temImportacoesPendentes = false;
let carregandoArquivos = false;
let recarregarArquivosDepois = false;

function mostrarMensagem(mensagem, erro = false) {
    mensagemUpload.textContent = mensagem;
    mensagemUpload.dataset.erro = erro ? "true" : "false";
}

function sessaoExpirada(resposta) {
    if (resposta.status === 401) {
        window.location.href = "./login.html";
        return true;
    }

    return false;
}

function formatarData(valor) {
    if (!valor) {
        return "";
    }

    const data = new Date(valor);
    return Number.isNaN(data.getTime())
        ? String(valor)
        : data.toLocaleDateString("pt-BR");
}

function escaparHtml(valor) {
    const elemento = document.createElement("span");
    elemento.textContent = valor == null ? "" : String(valor);
    return elemento.innerHTML;
}

async function carregarArquivos() {
    if (carregandoArquivos) {
        recarregarArquivosDepois = true;
        return;
    }

    carregandoArquivos = true;
    if (timerAtualizacaoStatus) {
        clearTimeout(timerAtualizacaoStatus);
        timerAtualizacaoStatus = null;
    }

    try {
        const resposta = await fetch("/importacoes");
        if (sessaoExpirada(resposta)) {
            temImportacoesPendentes = false;
            return;
        }

        if (!resposta.ok) {
            throw new Error("Não foi possível carregar os arquivos.");
        }

        const arquivos = await resposta.json();
        if (arquivos.length === 0) {
            temImportacoesPendentes = false;
            listaArquivos.innerHTML = "<p>Nenhum arquivo enviado.</p>";
            return;
        }

        temImportacoesPendentes = arquivos.some(function (arquivo) {
            return arquivo.statusMysql !== "concluido" && arquivo.statusMysql !== "falha";
        });
        listaArquivos.innerHTML = arquivos.map(function (arquivo) {
            const tipoArquivo = arquivo.nomeArquivo.toLowerCase().endsWith(".csv") ? "CSV" : "XLS";
            const idImportacao = Number(arquivo.idImportacao);
            const statusMysql = ["concluido", "falha", "processando"].includes(arquivo.statusMysql)
                ? arquivo.statusMysql
                : "aguardando";
            const rotulosStatus = {
                concluido: "Concluído",
                falha: "Falha no MySQL",
                processando: "Processando no MySQL",
                aguardando: "Aguardando MySQL"
            };
            const botaoExcluir = usuarioAdministrador && Number.isSafeInteger(idImportacao) && idImportacao > 0
                ? `<button class="botao-excluir-arquivo" type="button" data-id-importacao="${idImportacao}" aria-label="Apagar arquivo do bucket" title="Apagar arquivo do bucket"><img src="img/lixeira.png" alt="" /></button>`
                : "";
            return `
                <div class="arquivo">
                    <div class="icone-arquivo">${tipoArquivo}</div>
                    <div class="informacoes">
                        <strong>${escaparHtml(arquivo.nomeArquivo)}</strong>
                        <span>${escaparHtml(formatarData(arquivo.dataImportacao))}</span>
                        <span>Enviado por ${escaparHtml(arquivo.enviadoPor)}</span>
                    </div>
                    <div class="acoes-arquivo">
                        <span class="status status-${statusMysql}">${rotulosStatus[statusMysql]}</span>
                        ${botaoExcluir}
                    </div>
                </div>
            `;
        }).join("");
    } catch (erro) {
        listaArquivos.innerHTML = "<p>Não foi possível carregar os arquivos.</p>";
        temImportacoesPendentes = true;
        console.error(erro);
    } finally {
        carregandoArquivos = false;
        if (recarregarArquivosDepois) {
            recarregarArquivosDepois = false;
            carregarArquivos();
            return;
        }
        agendarAtualizacaoStatus();
    }
}

function agendarAtualizacaoStatus() {
    if (timerAtualizacaoStatus) {
        clearTimeout(timerAtualizacaoStatus);
        timerAtualizacaoStatus = null;
    }

    if (!temImportacoesPendentes || document.hidden) {
        return;
    }

    timerAtualizacaoStatus = window.setTimeout(function () {
        timerAtualizacaoStatus = null;
        carregarArquivos();
    }, INTERVALO_ATUALIZACAO_STATUS);
}

document.addEventListener("visibilitychange", function () {
    if (!document.hidden && temImportacoesPendentes) {
        carregarArquivos();
    }
});

listaArquivos.addEventListener("click", async function (evento) {
    const botao = evento.target.closest(".botao-excluir-arquivo");
    if (!botao || !usuarioAdministrador) {
        return;
    }

    const arquivo = botao.closest(".arquivo");
    const nomeArquivo = arquivo.querySelector(".informacoes strong").textContent;
    if (!window.confirm(`Apagar "${nomeArquivo}" do bucket e remover seus dados da dashboard? As anotações serão preservadas sem vínculo ao curso.`)) {
        return;
    }

    botao.disabled = true;
    try {
        const resposta = await fetch("/importacoes/" + encodeURIComponent(botao.dataset.idImportacao), {
            method: "DELETE"
        });

        if (sessaoExpirada(resposta)) {
            return;
        }

        const texto = await resposta.text();
        let resultado = null;
        try {
            resultado = JSON.parse(texto);
        } catch (erro) {
            resultado = null;
        }

        if (!resposta.ok) {
            throw new Error(
                resultado && resultado.mensagem
                    ? resultado.mensagem
                    : texto || "Não foi possível apagar o arquivo do bucket."
            );
        }

        arquivo.remove();
        if (!listaArquivos.querySelector(".arquivo")) {
            listaArquivos.innerHTML = "<p>Nenhum arquivo enviado.</p>";
        }
        mostrarMensagem(resultado && resultado.mensagem
            ? resultado.mensagem
            : "Arquivo removido do bucket.");
    } catch (erro) {
        mostrarMensagem(erro.message || "Não foi possível apagar o arquivo do bucket.", true);
        botao.disabled = false;
    }
});

async function enviarArquivo(arquivo) {
    if (!arquivo) {
        return;
    }

    const nomeArquivo = arquivo.name.toLowerCase();
    if (!nomeArquivo.endsWith(".xlsx") && !nomeArquivo.endsWith(".csv")) {
        mostrarMensagem("Formato não aceito. Envie um arquivo .xlsx ou .csv.", true);
        return;
    }

    if (arquivo.size > 10 * 1024 * 1024) {
        mostrarMensagem("O arquivo passa de 10 MB.", true);
        return;
    }

    const dados = new FormData();
    dados.append("arquivo", arquivo);

    botaoEscolherArquivo.disabled = true;
    mostrarMensagem("Enviando arquivo...");

    try {
        const resposta = await fetch("/importacoes", {
            method: "POST",
            body: dados
        });

        if (sessaoExpirada(resposta)) {
            return;
        }

        const texto = await resposta.text();
        let resultado = null;
        try {
            resultado = JSON.parse(texto);
        } catch (erro) {
            resultado = null;
        }

        if (!resposta.ok) {
            throw new Error(resultado && resultado.mensagem ? resultado.mensagem : texto);
        }

        mostrarMensagem(resultado.mensagem || "Arquivo enviado; aguardando importação no MySQL.");
        await carregarArquivos();
    } catch (erro) {
        mostrarMensagem(erro.message || "Não foi possível enviar o arquivo.", true);
    } finally {
        botaoEscolherArquivo.disabled = false;
        arquivoUpload.value = "";
    }
}

window.addEventListener("dragover", function (evento) {
    evento.preventDefault();
});

window.addEventListener("drop", function (evento) {
    evento.preventDefault();
});

if (usuarioAdministrador) {
    botaoEscolherArquivo.addEventListener("click", function () {
        arquivoUpload.click();
    });

    arquivoUpload.addEventListener("change", function () {
        enviarArquivo(arquivoUpload.files[0]);
    });

    ["dragenter", "dragover"].forEach(function (eventoNome) {
        areaEnvioArquivo.addEventListener(eventoNome, function (evento) {
            evento.preventDefault();
            areaEnvioArquivo.classList.add("arrastando");
        });
    });

    ["dragleave", "drop"].forEach(function (eventoNome) {
        areaEnvioArquivo.addEventListener(eventoNome, function (evento) {
            evento.preventDefault();
            areaEnvioArquivo.classList.remove("arrastando");
        });
    });

    areaEnvioArquivo.addEventListener("drop", function (evento) {
        const arquivos = evento.dataTransfer.files;
        if (!arquivos || arquivos.length === 0) {
            mostrarMensagem("Nenhum arquivo foi recebido. Tente arrastar de novo.", true);
            return;
        }

        if (arquivos.length > 1) {
            mostrarMensagem("Envie um arquivo por vez.", true);
            return;
        }

        enviarArquivo(arquivos[0]);
    });
}

carregarArquivos();
