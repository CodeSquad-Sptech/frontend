const crypto = require("crypto");

const sessoes = new Map();
const DURACAO_SESSAO = 8 * 60 * 60 * 1000;

function criarSessao(usuario) {
    const token = crypto.randomBytes(32).toString("hex");
    sessoes.set(token, {
        idUsuario: usuario.idUsuario,
        fkInstituicao: usuario.fkInstituicao,
        administrador: usuario.administrador == 1,
        expiraEm: Date.now() + DURACAO_SESSAO
    });
    return token;
}

function buscarSessao(req) {
    const autorizacao = req.headers.authorization || "";
    const token = autorizacao.startsWith("Bearer ")
        ? autorizacao.substring(7)
        : null;

    if (!token) return null;

    const sessao = sessoes.get(token);

    if (sessao && sessao.expiraEm > Date.now()) {
        return { token: token, dados: sessao };
    }

    sessoes.delete(token);
    return null;
}

function encerrarSessao(token) {
    sessoes.delete(token);
}

module.exports = {
    invalidarUsuario(idUsuario) {
        for (const [token, sessao] of sessoes) {
            if (sessao.idUsuario === idUsuario) sessoes.delete(token);
        }
    },
    criarSessao,
    buscarSessao,
    encerrarSessao,
    DURACAO_SESSAO
};