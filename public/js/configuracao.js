const campoFoto = document.getElementById("fotoPerfil");
const opcoesFoto = document.getElementById("opcoesFoto");
const opcaoEnviarFoto = document.getElementById("opcaoEnviarFoto");
const formularioPerfil = document.getElementById("formPerfil");
const formularioEmpresa = document.getElementById("formEmpresa");
const botaoSalvarEmpresa = formularioEmpresa.querySelector('button[type="submit"]');
const campoNomeEmpresa = document.getElementById("nomeEmpresa");
const campoLogoEmpresa = document.getElementById("logoEmpresa");
const previsualizacaoLogoEmpresa = document.getElementById("previsualizacaoLogoEmpresa");
const logoEmpresaEnviada = document.getElementById("logoEmpresaEnviada");
const botaoRemoverLogoEmpresa = document.getElementById("removerLogoEmpresa");
const fotoPerfilEnviada = document.getElementById("fotoPerfilEnviada");
const previsualizacaoFotoPerfil = document.getElementById("previsualizacaoFotoPerfil");
const botaoRemoverFotoPerfil = document.getElementById("removerFotoPerfil");
const cartaoAdministradores = document.getElementById("cartaoAdm");
const campoTamanhoFonte = document.getElementById("tamanhoFonte");
const campoTema = document.getElementById("tema");
const formularioAparencia = document.getElementById("formAparencia");
const formularioInformacoesPessoais = document.getElementById("formInformacoesPessoais");
const formularioAdministrador = document.getElementById("formAdministrador");
const listaAdministradores = document.getElementById("listaAdministradores");
const mensagemPerfil = document.getElementById("mensagemPerfil");
const mensagemAparencia = document.getElementById("mensagemAparencia");
const mensagemPessoal = document.getElementById("mensagemPessoal");
const mensagemEmpresa = document.getElementById("mensagemEmpresa");
const mensagemAdministrador = document.getElementById("mensagemAdministrador");
const campoEmailAdministrador = document.getElementById("emailAdministrador");
const nomeUsuario = document.getElementById("nomeUsuario");
const emailUsuario = document.getElementById("emailUsuario");
const senhaUsuario = document.getElementById("senhaUsuario");
const botaoSalvarPerfil = document.getElementById("botaoSalvarPerfil");
const cartaoAdm = document.getElementById("cartaoAdm");
const formUser = document.getElementById("formUsuario");
const campoEmailUsuario = document.getElementById("emailUsuarioCadastro");
const mensagemUsuario = document.getElementById("mensagemUsuario");
const usuarioAdministrador =
    sessionStorage.ADMINISTRADOR == "1" ||
    sessionStorage.ADMINISTRADOR == "true";
const TAMANHO_MAXIMO_FOTO = 2 * 1024 * 1024;
const TAMANHO_MAXIMO_LOGO = 2 * 1024 * 1024;
let fotoSelecionada = sessionStorage.FOTO_PERFIL || "img/usuarioSemFoto.png";
let arquivoFotoSelecionado = null;
let logoEmpresaSelecionada = null;
let logoPreviewTemporaria = "";
let fotoPreviewTemporaria = "";
let fotoPerfilPersonalizada = false;
let salvandoFoto = false;
let removendoFotoPerfil = false;
let removendoLogoEmpresa = false;
const temporizadoresMensagem = new WeakMap();

function mostrarMensagemConfiguracao(elemento, mensagem) {
    const temporizador = temporizadoresMensagem.get(elemento);
    if (temporizador) {
        clearTimeout(temporizador);
        temporizadoresMensagem.delete(elemento);
    }

    elemento.textContent = mensagem;
    elemento.hidden = !mensagem;
}

const alterarSenhaPerfil = document.getElementById("alterarSenhaPerfil");
nomeUsuario.value = sessionStorage.NOME_USUARIO || "";
emailUsuario.value = sessionStorage.EMAIL_USUARIO || "";
alterarSenhaPerfil.addEventListener("change", function () {
    senhaUsuario.value = "";
    senhaUsuario.disabled = !alterarSenhaPerfil.checked;
    senhaUsuario.required = alterarSenhaPerfil.checked;
    if (alterarSenhaPerfil.checked) senhaUsuario.focus();
});

function salvarAlteracoes(evento) {
    evento.preventDefault();
    mostrarMensagemConfiguracao(mensagemPessoal, "");

    const nome = nomeUsuario.value.trim();
    const email = emailUsuario.value.trim();
    const senha = alterarSenhaPerfil.checked ? senhaUsuario.value : "";
    const id = sessionStorage.ID_USUARIO || null;

    if (id === null) {
        mostrarMensagemConfiguracao(
            mensagemPessoal,
            "Não foi possível identificar o usuário. Usuario invalido."
        );
        return;
    }

    if ((!nome || nome === sessionStorage.NOME_USUARIO) && (!email || email === sessionStorage.EMAIL_USUARIO) && !senha) {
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
            senhaServer: senha || null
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
                if (nome) sessionStorage.NOME_USUARIO = nome;
                if (email) sessionStorage.EMAIL_USUARIO = email;
                nomeUsuario.value = sessionStorage.NOME_USUARIO;
                emailUsuario.value = sessionStorage.EMAIL_USUARIO;
                alterarSenhaPerfil.checked = false;
                senhaUsuario.disabled = true;
                senhaUsuario.required = false;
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

function mostrarMensagemTemporaria(elemento, mensagem) {
    mostrarMensagemConfiguracao(elemento, mensagem);
    temporizadoresMensagem.set(elemento, setTimeout(function () {
        elemento.textContent = "";
        elemento.hidden = true;
        temporizadoresMensagem.delete(elemento);
    }, 3000));
}

function configurarAcessoConfiguracoes() {
    cartaoAdministradores.hidden = !usuarioAdministrador;
}

function mostrarFotoSelecionada(foto) {
    const botoesFoto = opcoesFoto.querySelectorAll("[data-foto]");

    for (let indice = 0; indice < botoesFoto.length; indice++) {
        const selecionada = botoesFoto[indice].dataset.foto == foto;
        botoesFoto[indice].setAttribute("aria-pressed", selecionada);
    }

    const fotoEnviadaSelecionada = foto == "foto-enviada" ||
        Boolean(arquivoFotoSelecionado) ||
        (fotoPerfilPersonalizada && foto == sessionStorage.FOTO_PERFIL);
    opcaoEnviarFoto.classList.toggle("selecionada", fotoEnviadaSelecionada);
}

function atualizarTemaSelecionado() {
    const tema = campoTema.value;

    document.body.dataset.tema = tema;
    atualizarIconesTema(tema);
}

function carregarCamposConfiguracao(configuracoes) {
    sessionStorage.NOME_EMPRESA = configuracoes.nomeInstituicao || "EVOLUA";
    sessionStorage.LOGO_EMPRESA = configuracoes.logoInstituicao || "";
    sessionStorage.FOTO_PERFIL = configuracoes.fotoPerfil || "img/usuarioSemFoto.png";
    sessionStorage.TEMA = configuracoes.tema || "claro";
    sessionStorage.TAMANHO_FONTE = configuracoes.tamanhoFonte || "media";

    campoNomeEmpresa.value = sessionStorage.NOME_EMPRESA;
    mostrarPrevisualizacaoLogo(sessionStorage.LOGO_EMPRESA);
    campoTema.value = sessionStorage.TEMA;
    campoTamanhoFonte.value = sessionStorage.TAMANHO_FONTE;
    fotoSelecionada = sessionStorage.FOTO_PERFIL;
    fotoPerfilPersonalizada = Boolean(configuracoes.fotoPerfilPersonalizada);
    mostrarPrevisualizacaoFotoPerfil(
        sessionStorage.FOTO_PERFIL,
        fotoPerfilPersonalizada
    );
    mostrarFotoSelecionada(fotoSelecionada);
    aplicarPreferencias();
}

function mostrarPrevisualizacaoLogo(url) {
    if (logoPreviewTemporaria) {
        URL.revokeObjectURL(logoPreviewTemporaria);
        logoPreviewTemporaria = "";
    }

    logoEmpresaEnviada.hidden = !url;

    if (url) {
        previsualizacaoLogoEmpresa.src = url;
    } else {
        previsualizacaoLogoEmpresa.removeAttribute("src");
    }
}

function mostrarPrevisualizacaoFotoPerfil(url, mostrar) {
    fotoPerfilEnviada.hidden = !mostrar;

    if (mostrar && url) {
        previsualizacaoFotoPerfil.src = url;
    } else {
        previsualizacaoFotoPerfil.removeAttribute("src");
    }
}

function liberarFotoPreviewTemporaria() {
    if (fotoPreviewTemporaria) {
        URL.revokeObjectURL(fotoPreviewTemporaria);
        fotoPreviewTemporaria = "";
    }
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
                logoInstituicao: sessionStorage.LOGO_EMPRESA,
                fotoPerfil: sessionStorage.FOTO_PERFIL,
                fotoPerfilPersonalizada: fotoPerfilPersonalizada,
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
        liberarFotoPreviewTemporaria();
        campoFoto.value = "";
        mostrarPrevisualizacaoFotoPerfil(
            sessionStorage.FOTO_PERFIL,
            fotoPerfilPersonalizada
        );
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
        mostrarMensagemConfiguracao(mensagemPerfil, "A imagem deve ter no máximo 2 MB.");
        campoFoto.value = "";
        restaurarFotoSalvaSeNecessario();
        return;
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(arquivo.type)) {
        mostrarMensagemConfiguracao(mensagemPerfil, "Use uma imagem JPG, PNG ou WebP.");
        campoFoto.value = "";
        restaurarFotoSalvaSeNecessario();
        return;
    }

    arquivoFotoSelecionado = arquivo;
    fotoSelecionada = null;
    liberarFotoPreviewTemporaria();
    fotoPreviewTemporaria = URL.createObjectURL(arquivo);
    mostrarPrevisualizacaoFotoPerfil(fotoPreviewTemporaria, true);
    mostrarFotoSelecionada("foto-enviada");
    mostrarMensagemConfiguracao(mensagemPerfil, "Salve a nova foto de perfil.");
}

function restaurarFotoSalvaSeNecessario() {
    if (arquivoFotoSelecionado) {
        arquivoFotoSelecionado = null;
        liberarFotoPreviewTemporaria();
        fotoSelecionada = sessionStorage.FOTO_PERFIL || "img/usuarioSemFoto.png";
        mostrarPrevisualizacaoFotoPerfil(
            fotoSelecionada,
            fotoPerfilPersonalizada
        );
        mostrarFotoSelecionada(fotoSelecionada);
    }
}

function escolherLogoEmpresa() {
    const arquivo = campoLogoEmpresa.files[0];
    mostrarMensagemConfiguracao(mensagemEmpresa, "");

    if (!arquivo) {
        logoEmpresaSelecionada = null;
        mostrarPrevisualizacaoLogo(sessionStorage.LOGO_EMPRESA || "");
        return;
    }

    if (arquivo.size > TAMANHO_MAXIMO_LOGO) {
        mostrarMensagemConfiguracao(mensagemEmpresa, "A logo deve ter no máximo 2 MB.");
        campoLogoEmpresa.value = "";
        logoEmpresaSelecionada = null;
        mostrarPrevisualizacaoLogo(sessionStorage.LOGO_EMPRESA || "");
        return;
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(arquivo.type)) {
        mostrarMensagemConfiguracao(mensagemEmpresa, "Use uma imagem JPG, PNG ou WebP.");
        campoLogoEmpresa.value = "";
        logoEmpresaSelecionada = null;
        mostrarPrevisualizacaoLogo(sessionStorage.LOGO_EMPRESA || "");
        return;
    }

    logoEmpresaSelecionada = arquivo;
    const urlTemporaria = URL.createObjectURL(arquivo);
    mostrarPrevisualizacaoLogo(urlTemporaria);
    logoPreviewTemporaria = urlTemporaria;
    mostrarMensagemConfiguracao(mensagemEmpresa, "Salve a nova foto institucional.");
}

function salvarEmpresa(evento) {
    evento.preventDefault();
    if (removendoLogoEmpresa) {
        return;
    }
    mostrarMensagemConfiguracao(mensagemEmpresa, "");

    const nome = campoNomeEmpresa.value.trim();
    if (!nome || nome.length > 45) {
        mostrarMensagemConfiguracao(mensagemEmpresa, "Informe um nome de empresa com até 45 caracteres.");
        return;
    }

    const logoFoiSelecionada = Boolean(logoEmpresaSelecionada);
    const dados = new FormData();
    dados.append("nomeInstituicao", nome);
    if (logoEmpresaSelecionada) {
        dados.append("logo", logoEmpresaSelecionada);
    }

    botaoSalvarEmpresa.disabled = true;
    botaoRemoverLogoEmpresa.disabled = true;
    fetch("/usuarios/configuracoes/empresa", {
        method: "PUT",
        body: dados
    })
        .then(function (resposta) {
            if (!resposta.ok) {
                return resposta.text().then(function (mensagem) {
                    throw new Error(mensagem || "Não foi possível salvar os dados da empresa.");
                });
            }
            return resposta.json();
        })
        .then(function (resultado) {
            sessionStorage.NOME_EMPRESA = resultado.nomeInstituicao;
            sessionStorage.LOGO_EMPRESA = resultado.logoInstituicao || "";
            campoNomeEmpresa.value = resultado.nomeInstituicao;
            logoEmpresaSelecionada = null;
            campoLogoEmpresa.value = "";
            mostrarPrevisualizacaoLogo(sessionStorage.LOGO_EMPRESA);
            aplicarPreferencias();
            if (logoFoiSelecionada) {
                mostrarMensagemTemporaria(mensagemEmpresa, "Concluído!");
            } else {
                mostrarMensagemConfiguracao(
                    mensagemEmpresa,
                    resultado.aviso || "Dados da empresa salvos."
                );
            }
        })
        .catch(function (erro) {
            console.error(erro);
            mostrarMensagemConfiguracao(mensagemEmpresa, erro.message);
        })
        .finally(function () {
            botaoSalvarEmpresa.disabled = false;
            botaoRemoverLogoEmpresa.disabled = false;
        });
}

function removerLogoEmpresa() {
    mostrarMensagemConfiguracao(mensagemEmpresa, "");

    if (logoEmpresaSelecionada) {
        logoEmpresaSelecionada = null;
        campoLogoEmpresa.value = "";
        mostrarPrevisualizacaoLogo(sessionStorage.LOGO_EMPRESA || "");
        mostrarMensagemConfiguracao(mensagemEmpresa, "Seleção da nova logo removida.");
        return;
    }

    if (!sessionStorage.LOGO_EMPRESA || removendoLogoEmpresa) {
        return;
    }

    removendoLogoEmpresa = true;
    botaoRemoverLogoEmpresa.disabled = true;
    botaoSalvarEmpresa.disabled = true;
    fetch("/usuarios/configuracoes/empresa/logo", { method: "DELETE" })
        .then(function (resposta) {
            if (!resposta.ok) {
                return resposta.text().then(function (mensagem) {
                    throw new Error(mensagem || "Não foi possível remover a logo da empresa.");
                });
            }
            return resposta.json();
        })
        .then(function (resultado) {
            sessionStorage.NOME_EMPRESA = resultado.nomeInstituicao || "EVOLUA";
            sessionStorage.LOGO_EMPRESA = "";
            campoNomeEmpresa.value = sessionStorage.NOME_EMPRESA;
            mostrarPrevisualizacaoLogo("");
            aplicarPreferencias();
            mostrarMensagemConfiguracao(mensagemEmpresa, "Logo da empresa removida.");
        })
        .catch(function (erro) {
            console.error(erro);
            mostrarMensagemConfiguracao(mensagemEmpresa, erro.message);
        })
        .finally(function () {
            removendoLogoEmpresa = false;
            botaoRemoverLogoEmpresa.disabled = false;
            botaoSalvarEmpresa.disabled = false;
        });
}

function enviarPerfilSelecionado(foto, arquivoSelecionado) {
    if (salvandoFoto || removendoFotoPerfil) {
        return;
    }

    salvandoFoto = true;
    botaoSalvarPerfil.disabled = true;
    botaoRemoverFotoPerfil.disabled = true;
    const dados = new FormData();
    if (arquivoSelecionado) {
        dados.append("foto", arquivoSelecionado);
    } else {
        dados.append("fotoPerfil", foto);
    }

    fetch("/usuarios/configuracoes/perfil", {
        method: "PUT",
        body: dados
    })
        .then(function (resposta) {
            if (!resposta.ok) {
                return resposta.text().then(function (mensagem) {
                    throw new Error(mensagem || "Não foi possível salvar o perfil.");
                });
            }
            return resposta.json();
        })
        .then(function (resultado) {
            sessionStorage.FOTO_PERFIL = resultado.fotoPerfil;
            fotoSelecionada = resultado.fotoPerfil;
            arquivoFotoSelecionado = null;
            liberarFotoPreviewTemporaria();
            fotoPerfilPersonalizada = Boolean(resultado.fotoPerfilPersonalizada);
            campoFoto.value = "";
            mostrarPrevisualizacaoFotoPerfil(
                resultado.fotoPerfil,
                fotoPerfilPersonalizada
            );
            mostrarFotoSelecionada(fotoSelecionada);
            aplicarPreferencias();

            let mensagem = "Concluído!";
            let mensagemTemporaria = true;
            try {
                gravarConfiguracaoSalva({ fotoPerfil: resultado.fotoPerfil });
            } catch (erro) {
                console.error("Não foi possível atualizar as preferências locais:", erro);
                mensagem = "Foto salva no servidor, mas não nas preferências locais.";
                mensagemTemporaria = false;
            }
            if (mensagemTemporaria) {
                mostrarMensagemTemporaria(mensagemPerfil, mensagem);
            } else {
                mostrarMensagemConfiguracao(mensagemPerfil, mensagem);
            }
        })
        .catch(function (erro) {
            console.error(erro);
            mostrarMensagemConfiguracao(mensagemPerfil, erro.message);
        })
        .finally(function () {
            salvandoFoto = false;
            botaoSalvarPerfil.disabled = false;
            botaoRemoverFotoPerfil.disabled = false;
        });
}

function removerFotoPerfil() {
    mostrarMensagemConfiguracao(mensagemPerfil, "");

    if (arquivoFotoSelecionado) {
        restaurarFotoSalvaSeNecessario();
        mostrarMensagemConfiguracao(mensagemPerfil, "Seleção da nova foto removida.");
        return;
    }

    if (!fotoPerfilPersonalizada || removendoFotoPerfil || salvandoFoto) {
        return;
    }

    removendoFotoPerfil = true;
    botaoRemoverFotoPerfil.disabled = true;
    botaoSalvarPerfil.disabled = true;
    fetch("/usuarios/configuracoes/perfil", { method: "DELETE" })
        .then(function (resposta) {
            if (!resposta.ok) {
                return resposta.text().then(function (mensagem) {
                    throw new Error(mensagem || "Não foi possível remover a foto de perfil.");
                });
            }
            return resposta.json();
        })
        .then(function (resultado) {
            sessionStorage.FOTO_PERFIL = resultado.fotoPerfil;
            fotoSelecionada = resultado.fotoPerfil;
            fotoPerfilPersonalizada = false;
            campoFoto.value = "";
            mostrarPrevisualizacaoFotoPerfil("", false);
            mostrarFotoSelecionada(fotoSelecionada);
            aplicarPreferencias();

            let mensagem = "Foto de perfil removida.";
            try {
                gravarConfiguracaoSalva({ fotoPerfil: resultado.fotoPerfil });
            } catch (erro) {
                console.error("Não foi possível atualizar as preferências locais:", erro);
                mensagem = "Foto removida no servidor, mas não nas preferências locais.";
            }
            mostrarMensagemConfiguracao(mensagemPerfil, mensagem);
        })
        .catch(function (erro) {
            console.error(erro);
            mostrarMensagemConfiguracao(mensagemPerfil, erro.message);
        })
        .finally(function () {
            removendoFotoPerfil = false;
            botaoRemoverFotoPerfil.disabled = false;
            botaoSalvarPerfil.disabled = false;
        });
}

function salvarFotoPerfil(evento) {
    evento.preventDefault();
    mostrarMensagemConfiguracao(mensagemPerfil, "");
    enviarPerfilSelecionado(fotoSelecionada, arquivoFotoSelecionado);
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

const rotaAdministradores = "/usuarios/configuracoes/administradores";

async function carregarUsuariosDisponiveis() {
    const botao = formularioAdministrador.querySelector('button[type="submit"]');
    campoEmailAdministrador.disabled = true;
    botao.disabled = true;
    try {
        const resposta = await fetch(rotaAdministradores + "/disponiveis");
        if (!resposta.ok) throw new Error(await resposta.text());
        const usuarios = await resposta.json();
        const vazio = usuarios.length === 0;
        campoEmailAdministrador.replaceChildren(new Option(
            vazio ? "Nenhum usuário disponível" : "Selecione um usuário", ""
        ));
        for (const usuario of usuarios) {
            campoEmailAdministrador.add(new Option(usuario.nome + " (" + usuario.email + ")", usuario.email));
        }
        campoEmailAdministrador.disabled = vazio;
        botao.disabled = vazio;
    } catch (erro) {
        campoEmailAdministrador.replaceChildren(new Option("Falha ao carregar usuários", ""));
        console.warn("[Evolua] Falha ao listar usuários disponíveis.", erro.message);
    }
}

async function mostrarAdministradores() {
    const opcoesCarregadas = carregarUsuariosDisponiveis();
    try {
        const resposta = await fetch(rotaAdministradores);
        if (!resposta.ok) throw new Error(await resposta.text());
        renderizarAdministradores(await resposta.json());
    } catch (erro) {
        mostrarMensagemConfiguracao(mensagemAdministrador, erro.message);
        console.warn("[Evolua] Falha ao listar administradores.", erro.message);
    }
    await opcoesCarregadas;
}

function renderizarAdministradores(administradores) {
    listaAdministradores.replaceChildren();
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
        botaoRemover.dataset.id = administrador.idUsuario;
        botaoRemover.disabled = String(administrador.idUsuario) === sessionStorage.ID_USUARIO;
        item.append(nome, email, botaoRemover);
        listaAdministradores.appendChild(item);
    }
}

async function alterarCargoAdministrador(url, opcoes) {
    try {
        const resposta = await fetch(url, opcoes);
        const mensagem = await resposta.text();
        if (!resposta.ok) throw new Error(mensagem);
        mostrarMensagemConfiguracao(mensagemAdministrador, mensagem);
        console.info("[Evolua]", mensagem);
        await mostrarAdministradores();
        return true;
    } catch (erro) {
        mostrarMensagemConfiguracao(mensagemAdministrador, erro.message);
        console.warn("[Evolua]", erro.message);
        return false;
    }
}

function clicarNaListaDeAdministradores(evento) {
    const botao = evento.target.closest(".botao-remover");
    if (botao && !botao.disabled) {
        alterarCargoAdministrador(rotaAdministradores + "/" + botao.dataset.id, { method: "DELETE" });
    }
}

async function adicionarAdministrador(evento) {
    evento.preventDefault();
    const sucesso = await alterarCargoAdministrador(rotaAdministradores, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: campoEmailAdministrador.value.trim() })
    });
    if (sucesso) formularioAdministrador.reset();
}

function adicionarUsuario(evento) {
    console.log("adicionarUsuario");
    evento.preventDefault();

    mostrarMensagemConfiguracao(mensagemUsuario, "Aguarde...");
    if (!usuarioAdministrador) {
        return;
    }
    console.log("Enviando convite para:", campoEmailUsuario.value.trim());
    fetch("/usuarios/configuracoes/convidar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            emailServer: campoEmailUsuario.value.trim(),
            idInstituicaoServer: sessionStorage.ID_INSTITUICAO
        })
    })
        .then(function (resposta) {
            if (!resposta.ok) {
                return resposta.text().then(function (texto) {
                    throw new Error(texto || "Não foi possível enviar o convite.");
                });
            }
        })
        .then(function () {
            console.log("Convite enviado com sucesso para:", campoEmailUsuario.value.trim());
            mostrarMensagemConfiguracao(mensagemUsuario, "Convite enviado com sucesso!");
            formUser.reset();
        })
        .catch(function (erro) {
            console.error("Não foi possível enviar o convite:", erro);
            mostrarMensagemConfiguracao(
                mensagemUsuario,
                erro.message || "Não foi possível enviar o convite."
            );
        });
}

function mostrarAdm() {
    if (!usuarioAdministrador) {
        cartaoAdm.style.display = "none";
    }
}

opcoesFoto.addEventListener("click", clicarNasOpcoesDeFoto);
campoFoto.addEventListener("change", escolherFoto);
campoLogoEmpresa.addEventListener("change", escolherLogoEmpresa);
campoTema.addEventListener("change", atualizarTemaSelecionado);
formularioPerfil.addEventListener("submit", salvarFotoPerfil);
formularioEmpresa.addEventListener("submit", salvarEmpresa);
botaoRemoverFotoPerfil.addEventListener("click", removerFotoPerfil);
botaoRemoverLogoEmpresa.addEventListener("click", removerLogoEmpresa);
formularioAparencia.addEventListener("submit", salvarAparencia);
formularioInformacoesPessoais.addEventListener("submit", salvarAlteracoes);
listaAdministradores.addEventListener("click", clicarNaListaDeAdministradores);
formularioAdministrador.addEventListener("submit", adicionarAdministrador);
formUser.addEventListener("submit", adicionarUsuario);
configurarAcessoConfiguracoes();
if (usuarioAdministrador) {
    mostrarAdministradores();
}
carregarConfiguracoes();
mostrarAdm();