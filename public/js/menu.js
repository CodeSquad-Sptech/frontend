const botaoMenu = document.getElementById("botaoMenu");
const menuLateral = document.getElementById("menuLateral");
const fundoMenu = document.getElementById("fundoMenu");
const botaoSair = document.getElementById("botaoSair");

function fecharMenu() {
    menuLateral.hidden = true;
    fundoMenu.hidden = true;
    botaoMenu.setAttribute("aria-expanded", "false");
    botaoMenu.setAttribute("aria-label", "Abrir menu");
}

function alternarMenu() {
    const menuAberto = !menuLateral.hidden;

    menuLateral.hidden = menuAberto;
    fundoMenu.hidden = menuAberto;
    botaoMenu.setAttribute("aria-expanded", String(!menuAberto));
    botaoMenu.setAttribute("aria-label", menuAberto ? "Abrir menu" : "Fechar menu");
}

function fecharMenuComEscape(evento) {
    if (evento.key == "Escape") {
        fecharMenu();
    }
}

const tokenDaPagina = sessionStorage.getItem("evolua_token");

function verificarContaDaPagina() {
    const tokenAtual = sessionStorage.getItem("evolua_token");
    if (!tokenAtual) window.location.replace("./login.html");
    else if (tokenAtual !== tokenDaPagina) window.location.reload();
}

window.addEventListener("pageshow", verificarContaDaPagina);

function sairDaConta() {
    const token = sessionStorage.getItem("evolua_token");
    sessionStorage.clear();
    if (token) {
        fetch("/usuarios/sair", {
            method: "POST",
            headers: { Authorization: "Bearer " + token },
            keepalive: true
        }).catch(function () {
            console.warn("[Evolua] Sessão local encerrada. Servidor indisponível.");
        });
    }
    window.location.replace("./login.html");
}

botaoMenu.addEventListener("click", alternarMenu);
fundoMenu.addEventListener("click", fecharMenu);
document.addEventListener("keydown", fecharMenuComEscape);
menuLateral.querySelectorAll("a").forEach(function (link) {
    link.addEventListener("click", fecharMenu);
});
botaoSair.addEventListener("click", sairDaConta);