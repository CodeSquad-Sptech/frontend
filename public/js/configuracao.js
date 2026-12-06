const campoFoto = document.getElementById("fotoPerfil");
const opcoesFoto = document.getElementById("opcoesFoto");
const opcaoEnviarFoto = document.getElementById("opcaoEnviarFoto");
const formularioPerfilEmpresa = document.getElementById("formPerfilEmpresa");
const campoNomeEmpresa = document.getElementById("nomeEmpresa");
const campoTamanhoFonte = document.getElementById("tamanhoFonte");
const campoTema = document.getElementById("tema");
const formularioAparencia = document.getElementById("formAparencia");
const formularioInformacoesPessoais = document.getElementById("formInformacoesPessoais");
const formularioAdministrador = document.getElementById("formAdministrador");
const listaAdministradores = document.getElementById("listaAdministradores");
const mensagemPerfil = document.getElementById("mensagemPerfil");
const mensagemAparencia = document.getElementById("mensagemAparencia");
const mensagemPessoal = document.getElementById("mensagemPessoal");
const mensagemAdministrador = document.getElementById("mensagemAdministrador");
const campoNomeAdministrador = document.getElementById("nomeAdministrador");
const campoEmailAdministrador = document.getElementById("emailAdministrador");
const nomeUsuario = document.getElementById("nomeUsuario");
const emailUsuario = document.getElementById("emailUsuario");
const senhaUsuario = document.getElementById("senhaUsuario");
const botaoSalvarPerfil = document.getElementById("botaoSalvarPerfil");
const cartaoAdm = document.getElementById("cartaoAdm");
const usuarioAdministrador =
    sessionStorage.ADMINISTRADOR == "1" ||
    sessionStorage.ADMINISTRADOR == "true";
const TAMANHO_MAXIMO_FOTO = 1024 * 1024; // 1 MB (a foto vira texto no localStorage)
let fotoSelecionada = sessionStorage.FOTO_PERFIL || "img/usuarioSemFoto.png";
let arquivoFotoSelecionado = null;

function mostrarMensagemConfiguracao(elemento, mensagem) {
    elemento.textContent = mensagem;
    elemento.hidden = !mensagem;
}

function salvarAlteracoes(evento) {
    evento.preventDefault();
    mostrarMensagemConfiguracao(mensagemPessoal, "");

    const nome = nomeUsuario.value.trim();
    const email = emailUsuario.value.trim();
    const senha = senhaUsuario.value;
    const id = sessionStorage.ID_USUARIO || null;

    if (id === null) {
        mostrarMensagemConfiguracao(
            mensagemPessoal,
            "Não foi possível identificar o usuário. Usuario invalido."
        );
        return;
    }

    if (!nome && !email && !senha) {
        mostrarMensagemConfiguracao(
            mensagemPessoal,
            "Preencha ao menos um campo para salvar as alterações."
        );
        return;
    }

    fetch("/usuarios/configuracoes/alteracoes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            nomeServer: nome || null,
            emailServer: email || null,
            senhaServer: senha || null,
            idServer: id
        })
    })
    .then(function (resposta) {
        mensagemPessoal.textContent = "";
        if (!resposta.ok) {
            mostrarMensagemConfiguracao(
                mensagemPessoal,
                "Não foi possível salvar as alterações."
            );
        } else {
            mostrarMensagemConfiguracao(
                mensagemPessoal,
                "Alterações salvas com sucesso!"
            );
            nomeUsuario.value = "";
            emailUsuario.value = "";
            senhaUsuario.value = "";
        }
    })
    .catch(function (erro) {
        console.error(erro);
        mostrarMensagemConfiguracao(
            mensagemPessoal,
            "Erro ao salvar alterações."
        );
    });
}

function configurarAcessoConfiguracoes() {
    if (usuarioAdministrador) {
        return;
    }

    const cartaoAdministradores = formularioAdministrador.closest(".cartao-configuracao");
    cartaoAdministradores.classList.add("somente-leitura");
    cartaoAdministradores.setAttribute("aria-disabled", "true");
    cartaoAdministradores.querySelectorAll("button, input, select").forEach(function (campo) {
        campo.disabled = true;
    });
}

function mostrarFotoSelecionada(foto) {
    const botoesFoto = opcoesFoto.querySelectorAll("[data-foto]");
    let fotoEncontrada = false;

    for (let indice = 0; indice < botoesFoto.length; indice++) {
        const selecionada = botoesFoto[indice].dataset.foto == foto;
        botoesFoto[indice].setAttribute("aria-pressed", selecionada);

        if (selecionada) {
            fotoEncontrada = true;
        }
    }

    opcaoEnviarFoto.classList.toggle("selecionada", foto && !fotoEncontrada);
}

function atualizarTemaSelecionado() {
    const tema = campoTema.value;

    document.body.dataset.tema = tema;
    atualizarIconesTema(tema);
}

function carregarCamposConfiguracao(configuracoes) {
    sessionStorage.NOME_EMPRESA = configuracoes.nomeInstituicao || "EVOLUA";
    sessionStorage.FOTO_PERFIL = configuracoes.fotoPerfil || "img/usuarioSemFoto.png";
    sessionStorage.TEMA = configuracoes.tema || "claro";
    sessionStorage.TAMANHO_FONTE = configuracoes.tamanhoFonte || "media";

    campoNomeEmpresa.value = sessionStorage.NOME_EMPRESA;
    campoTema.value = sessionStorage.TEMA;
    campoTamanhoFonte.value = sessionStorage.TAMANHO_FONTE;
    fotoSelecionada = sessionStorage.FOTO_PERFIL;
    mostrarFotoSelecionada(fotoSelecionada);
    aplicarPreferencias();
}

// ---------- Configurações salvas no navegador (localStorage, por usuário) ----------

function lerConfiguracaoSalva() {
    try {
        return JSON.parse(localStorage.getItem(chaveConfiguracao()) || "{}");
    } catch (erro) {
        return {};
    }
}

function gravarConfiguracaoSalva(novos) {
    const atual = lerConfiguracaoSalva();
    localStorage.setItem(chaveConfiguracao(), JSON.stringify(Object.assign(atual, novos)));
}

function carregarConfiguracoes() {
    fetch("/usuarios/configuracoes")
        .then(function (resposta) {
            if (!resposta.ok) {
                throw new Error("Não foi possível carregar as configurações.");
            }
            return resposta.json();
        })
        .then(function (configuracoes) {
            carregarCamposConfiguracao(configuracoes);
        })
        .catch(function (erro) {
            console.error(erro);
            carregarCamposConfiguracao({
                nomeInstituicao: sessionStorage.NOME_EMPRESA,
                fotoPerfil: sessionStorage.FOTO_PERFIL,
                tema: sessionStorage.TEMA,
                tamanhoFonte: sessionStorage.TAMANHO_FONTE
            });
        });
}

function clicarNasOpcoesDeFoto(evento) {
    const botaoFoto = evento.target.closest("[data-foto]");

    if (botaoFoto) {
        fotoSelecionada = botaoFoto.dataset.foto;
        arquivoFotoSelecionado = null;
        campoFoto.value = "";
        mostrarFotoSelecionada(fotoSelecionada);
        mostrarMensagemConfiguracao(mensagemPerfil, "");
    }
}

function escolherFoto() {
    const arquivo = campoFoto.files[0];
    mostrarMensagemConfiguracao(mensagemPerfil, "");

    if (!arquivo) {
        return;
    }

    if (arquivo.size > TAMANHO_MAXIMO_FOTO) {
        mostrarMensagemConfiguracao(mensagemPerfil, "A imagem deve ter no máximo 1 MB.");
        campoFoto.value = "";
        return;
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(arquivo.type)) {
        mostrarMensagemConfiguracao(mensagemPerfil, "Use uma imagem JPG, PNG ou WebP.");
        campoFoto.value = "";
        return;
    }

    arquivoFotoSelecionado = arquivo;
    fotoSelecionada = null;
    mostrarFotoSelecionada("foto-enviada");
}

function salvarPerfilEmpresa(evento) {
    evento.preventDefault();

    mostrarMensagemConfiguracao(mensagemPerfil, "");

    const nome = campoNomeEmpresa.value.trim() || "EVOLUA";

    function concluir(foto) {
        const arquivoSelecionado = arquivoFotoSelecionado;
        try {
            gravarConfiguracaoSalva({ nomeEmpresa: nome, fotoPerfil: foto });
        } catch (erro) {
            console.error("Erro ao salvar perfil:", erro);
            mostrarMensagemConfiguracao(
                mensagemPerfil,
                "Não foi possível salvar. Tente uma imagem menor."
            );
            return;
        }

        sessionStorage.NOME_EMPRESA = nome;
        sessionStorage.FOTO_PERFIL = foto;
        fotoSelecionada = foto;
        arquivoFotoSelecionado = null;
        campoFoto.value = "";
        mostrarFotoSelecionada(foto);
        campoNomeEmpresa.value = nome;
        aplicarPreferencias();

        const dados = new FormData();
        dados.append("nomeInstituicao", nome);
        dados.append("fotoPerfil", foto);
        if (arquivoSelecionado) {
            dados.delete("fotoPerfil");
            dados.append("foto", arquivoSelecionado);
        }

        fetch("/usuarios/configuracoes/perfil", {
            method: "PUT",
            body: dados
        })
            .then(function (resposta) {
                if (!resposta.ok) {
                    throw new Error("Não foi possível salvar o perfil.");
                }
                return resposta.json();
            })
            .then(function (resultado) {
                sessionStorage.NOME_EMPRESA = resultado.nomeInstituicao;
                sessionStorage.FOTO_PERFIL = resultado.fotoPerfil;
                mostrarMensagemConfiguracao(mensagemPerfil, "Perfil salvo.");
            })
            .catch(function (erro) {
                console.error(erro);
                mostrarMensagemConfiguracao(mensagemPerfil, erro.message);
            });
    }

    if (arquivoFotoSelecionado) {
        const leitor = new FileReader();

        leitor.onload = function () {
            concluir(leitor.result);
        };
        leitor.onerror = function () {
            mostrarMensagemConfiguracao(mensagemPerfil, "Não foi possível ler a imagem.");
        };
        leitor.readAsDataURL(arquivoFotoSelecionado);
    } else {
        concluir(fotoSelecionada);
    }
}

function salvarAparencia(evento) {
    evento.preventDefault();

    mostrarMensagemConfiguracao(mensagemAparencia, "");

    try {
        gravarConfiguracaoSalva({
            tema: campoTema.value,
            tamanhoFonte: campoTamanhoFonte.value
        });
    } catch (erro) {
        console.error("Erro ao salvar a aparência:", erro);
        mostrarMensagemConfiguracao(mensagemAparencia, "Não foi possível salvar a aparência.");
        return;
    }

    sessionStorage.TEMA = campoTema.value;
    sessionStorage.MODO_ESCURO = campoTema.value == "escuro";
    sessionStorage.TAMANHO_FONTE = campoTamanhoFonte.value;
    aplicarPreferencias();

    fetch("/usuarios/configuracoes/aparencia", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            tema: campoTema.value,
            tamanhoFonte: campoTamanhoFonte.value
        })
    })
        .then(function (resposta) {
            if (!resposta.ok) {
                throw new Error("Não foi possível salvar a aparência.");
            }
            return resposta.json();
        })
        .then(function () {
            mostrarMensagemConfiguracao(mensagemAparencia, "Aparência salva.");
        })
        .catch(function (erro) {
            console.error(erro);
            mostrarMensagemConfiguracao(mensagemAparencia, erro.message);
        });
}

// ---------- Administradores (localStorage) ----------

function carregarAdministradores() {
    const dados = localStorage.getItem(configuracoes_preferenciais.administradores);
    return dados ? JSON.parse(dados) : [];
}

function salvarAdministradores(administradores) {
    localStorage.setItem(
        configuracoes_preferenciais.administradores,
        JSON.stringify(administradores)
    );
    mostrarAdministradores();
}

function mostrarAdministradores() {
    listaAdministradores.innerHTML = "";
    const administradores = carregarAdministradores();

    for (let indice = 0; indice < administradores.length; indice++) {
        const administrador = administradores[indice];
        const item = document.createElement("li");
        const nome = document.createElement("strong");
        const email = document.createElement("span");
        const botaoRemover = document.createElement("button");

        item.className = "administrador-item";
        nome.textContent = administrador.nome;
        email.textContent = administrador.email;
        botaoRemover.type = "button";
        botaoRemover.className = "botao-remover";
        botaoRemover.textContent = "Remover";
        botaoRemover.dataset.indice = indice;
        botaoRemover.disabled = !usuarioAdministrador;
        item.append(nome, email, botaoRemover);
        listaAdministradores.appendChild(item);
    }
}

function clicarNaListaDeAdministradores(evento) {
    const botao = evento.target.closest(".botao-remover");

    if (botao) {
        const administradores = carregarAdministradores();
        administradores.splice(Number(botao.dataset.indice), 1);
        salvarAdministradores(administradores);
    }
}

function emailJaCadastrado(administradores, email) {
    for (let indice = 0; indice < administradores.length; indice++) {
        if (administradores[indice].email == email) {
            return true;
        }
    }

    return false;
}

function adicionarAdministrador(evento) {
    evento.preventDefault();

    if (!usuarioAdministrador) {
        return;
    }

    const nome = campoNomeAdministrador.value.trim();
    const email = campoEmailAdministrador.value.trim().toLowerCase();
    const administradores = carregarAdministradores();

    if (emailJaCadastrado(administradores, email)) {
        mostrarMensagemConfiguracao(mensagemAdministrador, "Esse e-mail já está na lista.");
        return;
    }

    administradores.push({ nome: nome, email: email });
    salvarAdministradores(administradores);
    formularioAdministrador.reset();
    mostrarMensagemConfiguracao(
        mensagemAdministrador,
        "Administrador adicionado somente neste navegador."
    );
}

function mostrarAdm() {
    if (usuarioAdministrador) {
        cartaoAdm.style.display = "block";
    } else {
        cartaoAdm.style.display = "none";
    }
}

opcoesFoto.addEventListener("click", clicarNasOpcoesDeFoto);
campoFoto.addEventListener("change", escolherFoto);
campoTema.addEventListener("change", atualizarTemaSelecionado);
formularioPerfilEmpresa.addEventListener("submit", salvarPerfilEmpresa);
formularioAparencia.addEventListener("submit", salvarAparencia);
formularioInformacoesPessoais.addEventListener("submit", salvarAlteracoes);
listaAdministradores.addEventListener("click", clicarNaListaDeAdministradores);
formularioAdministrador.addEventListener("submit", adicionarAdministrador);
configurarAcessoConfiguracoes();
mostrarAdministradores();
carregarConfiguracoes();
mostrarAdm();