function registrarNoTerminal(etapa, mensagem) {
    const agora = new Date();
    const doisDigitos = function (valor) {
        return String(valor).padStart(2, "0");
    };
    const dataHora = [
        doisDigitos(agora.getDate()),
        doisDigitos(agora.getMonth() + 1),
        agora.getFullYear()
    ].join("/") + " " + [
        doisDigitos(agora.getHours()),
        doisDigitos(agora.getMinutes()),
        doisDigitos(agora.getSeconds())
    ].join(":");
    const detalhe = String(mensagem).replace(/[\r\n]+/g, " ");

    console.log(`${dataHora} - ${etapa}: ${detalhe}`);
}

module.exports = { registrarNoTerminal };
