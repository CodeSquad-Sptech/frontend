const database = require("../config/config");

function CriarLog(nivel, mensagem) {
    const instrucaoSql = `
        INSERT INTO logs (empresa, funcionario, nivel, mensagem, dataHora)
        VALUES (?, ?, ?, ?, NOW());
    `;
    return database.executar(instrucaoSql, ["Evolua", "Sistema", nivel, mensagem]);
}

function registrarAcao(idUsuario, nivel, mensagem) {
    const instrucaoSql = `
        INSERT INTO logs (empresa, funcionario, nivel, mensagem, dataHora)
        SELECT 'Evolua', nome, ?, ?, CURDATE()
        FROM usuario
        WHERE idUsuario = ?;
    `;
    return database.executar(instrucaoSql, [
        nivel,
        mensagem.substring(0, 100),
        idUsuario
    ]);
}

module.exports = {
    CriarLog,
    registrarAcao
};