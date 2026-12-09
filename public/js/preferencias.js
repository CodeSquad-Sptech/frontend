const configuracoes_preferenciais = {
    administradores: "evolua_administradores"
};

function atualizarIconesTema(tema) {
    const iconeMenu = document.querySelector("[data-icone-menu]");
    const iconeNotificacao = document.querySelector("[data-icone-notificacao]");

    if (iconeMenu) {
        iconeMenu.src = tema == "escuro" ? "img/menuBranco.png" : "img/menuPreto.png";
    }

    if (iconeNotificacao) {
        iconeNotificacao.src = tema == "escuro" ? "img/sinoBranco.png" : "img/sinoPreto.png";
    }
}

function chaveConfiguracao() {
    return "evolua_config_" + (sessionStorage.ID_USUARIO || "anonimo");
}

function restaurarPreferenciasSalvas() {
    try {
        const salvo = JSON.parse(localStorage.getItem(chaveConfiguracao()) || "{}");

        if (salvo.fotoPerfil) sessionStorage.FOTO_PERFIL = salvo.fotoPerfil;
        if (salvo.tema) sessionStorage.TEMA = salvo.tema;
        if (salvo.tamanhoFonte) sessionStorage.TAMANHO_FONTE = salvo.tamanhoFonte;
    } catch (erro) {
        console.error("Erro ao ler configurações salvas:", erro);
    }
}

restaurarPreferenciasSalvas();

function aplicarPreferencias() {
    const nomeEmpresa = sessionStorage.NOME_EMPRESA || "EVOLUA";
    const fotoPerfil = sessionStorage.FOTO_PERFIL &&
        sessionStorage.FOTO_PERFIL != "perfil_padrao.png"
        ? sessionStorage.FOTO_PERFIL
        : "img/usuarioSemFoto.png";
    const tema = sessionStorage.TEMA ||
        (sessionStorage.MODO_ESCURO == "true" || sessionStorage.MODO_ESCURO == "1"
            ? "escuro"
            : "claro");
    const tamanhoFonte = sessionStorage.TAMANHO_FONTE || "media";
    const administrador =
        sessionStorage.ADMINISTRADOR == "1" ||
        sessionStorage.ADMINISTRADOR == "true";

    const nomeNaBarra = document.querySelector("[data-nome-empresa]");
    const logoNaBarra = document.querySelector("[data-logo-empresa]");
    const logoEvoluaNaBarra = document.querySelector(".logo-evolua");
    const fotoNaBarra = document.querySelector("[data-foto-perfil]");

    if (nomeNaBarra) {
        nomeNaBarra.textContent = nomeEmpresa;
    }

    if (logoNaBarra) {
        const logoEmpresa = sessionStorage.LOGO_EMPRESA || "";
        logoNaBarra.hidden = !logoEmpresa;
        if (logoEvoluaNaBarra) {
            logoEvoluaNaBarra.hidden = Boolean(logoEmpresa);
        }
        if (logoEmpresa) {
            logoNaBarra.src = logoEmpresa;
        } else {
            logoNaBarra.removeAttribute("src");
        }
    }

    if (fotoNaBarra) {
        fotoNaBarra.src = fotoPerfil;
    }

    document.body.dataset.tema = tema;
    document.body.dataset.fonte = tamanhoFonte;
    document.body.dataset.administrador = administrador ? "true" : "false";
    atualizarIconesTema(tema);

    if (window.Chart) {
        Chart.defaults.color = tema == "escuro" ? "#D0D5DD" : "#667085";
        Chart.defaults.borderColor = tema == "escuro" ? "#475467" : "#E3E6ED";
    }
}

let sincronizandoInstituicao = false;

function sincronizarInstituicao() {
    const token = sessionStorage.getItem("evolua_token");
    if (!token || sincronizandoInstituicao) {
        return;
    }

    sincronizandoInstituicao = true;
    fetch("/usuarios/configuracoes")
        .then(function (resposta) {
            if (!resposta.ok) {
                throw new Error("Não foi possível atualizar os dados da instituição.");
            }
            return resposta.json();
        })
        .then(function (configuracoes) {
            if (sessionStorage.getItem("evolua_token") !== token) return;
            sessionStorage.NOME_EMPRESA = configuracoes.nomeInstituicao || "EVOLUA";
            sessionStorage.LOGO_EMPRESA = configuracoes.logoInstituicao || "";
            aplicarPreferencias();
        })
        .catch(function (erro) {
            console.error(erro);
        })
        .finally(function () {
            sincronizandoInstituicao = false;
        });
}

aplicarPreferencias();
sincronizarInstituicao();
window.addEventListener("pageshow", sincronizarInstituicao);
document.addEventListener("visibilitychange", function () {
    if (document.visibilityState == "visible") {
        sincronizarInstituicao();
    }
});
