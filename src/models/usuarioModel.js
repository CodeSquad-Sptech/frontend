const senhas = require("../utils/senhas");
const { randomInt } = require("node:crypto");
const database = require("../config/config");

function autenticar(email, senha) {
    const instrucaoSql = `
        SELECT
            u.idUsuario,
            u.nome,
            u.email,
            u.senha,
            u.fkInstituicao,
            u.fkCargo,
            CASE WHEN ca.nome = 'Administrador' THEN 1 ELSE 0 END AS administrador,
            i.nome AS nomeInstituicao,
            i.logo AS logoInstituicao,
            c.fotoPerfil,
            c.tamanhoFonte,
            c.modoEscuro
        FROM usuario u
        JOIN instituicao i ON i.idInstituicao = u.fkInstituicao
        LEFT JOIN configuracao c ON c.fkUsuario = u.idUsuario 
        JOIN cargo ca ON ca.idCargo = u.fkCargo
        WHERE u.email = ?
          AND u.ativo = 1
          AND i.ativo = 1;
    `;

    return database.executar(instrucaoSql, [email]).then(async function ([usuario]) {
        if (!usuario || typeof senha !== "string" || !(await senhas.conferir(senha, usuario.senha))) return [];
        if (!senhas.formato.test(usuario.senha)) {
            await migrarSenha(usuario);
        }
        delete usuario.senha;
        return [usuario];
    });
}

async function migrarSenha(usuario) {
    const hash = await senhas.gerarHash(usuario.senha);
    return database.executar(
        "UPDATE usuario SET senha = ? WHERE idUsuario = ? AND BINARY senha = BINARY ?",
        [hash, usuario.idUsuario, usuario.senha]
    );
}

async function cadastrar(nome, email, senha, codigo) {
    const hash = await senhas.gerarHash(senha);
    return database.executarTransacao(async function (executar) {
        const consumo = await executar(
            "UPDATE codigos SET ativo = 0 WHERE codigo = ? AND ativo = 1 AND expiraEm > CURRENT_TIMESTAMP",
            [codigo]
        );
        if (consumo.affectedRows !== 1) return null;
        const usuario = await executar(
            "INSERT INTO usuario (nome, email, senha, ativo, fkInstituicao, fkCargo) SELECT ?, ?, ?, 1, fkInstituicao, 2 FROM codigos WHERE codigo = ?",
            [nome, email, hash, codigo]
        );
        await executar("INSERT INTO configuracao (fkUsuario) VALUES (?)", [usuario.insertId]);
        return usuario;
    });
}

function obterConfiguracoes(idUsuario) {
    const instrucaoSql = `
        SELECT
            c.fotoPerfil,
            c.tamanhoFonte,
            c.modoEscuro,
            i.nome AS nomeInstituicao,
            i.logo AS logoInstituicao
        FROM usuario u
        JOIN instituicao i ON i.idInstituicao = u.fkInstituicao
        LEFT JOIN configuracao c ON c.fkUsuario = u.idUsuario
        WHERE u.idUsuario = ?;
    `;

    return database.executar(instrucaoSql, [idUsuario]);
}

function salvarPerfil(idUsuario, fotoPerfil) {
    return database.executar(
        `INSERT INTO configuracao (fkUsuario, fotoPerfil)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE fotoPerfil = VALUES(fotoPerfil);`,
        [idUsuario, fotoPerfil]
    );
}

function salvarEmpresa(idUsuario, nomeInstituicao, logoInstituicao) {
    const instrucaoSql = `
        UPDATE instituicao i
        JOIN usuario u ON u.fkInstituicao = i.idInstituicao
        SET i.nome = ?, i.logo = ?
        WHERE u.idUsuario = ?;
    `;

    return database.executar(
        instrucaoSql,
        [nomeInstituicao, logoInstituicao, idUsuario]
    );
}

function salvarPreferencias(idUsuario, tema, tamanhoFonte) {
    const modoEscuro = tema == "escuro" ? 1 : 0;
    const tamanhosFonte = {
        pequena: 14,
        media: 16,
        grande: 20
    };
    const instrucaoSql = `
        INSERT INTO configuracao (fkUsuario, modoEscuro, tamanhoFonte)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE modoEscuro = VALUES(modoEscuro),
                                tamanhoFonte = VALUES(tamanhoFonte);
    `;

    return database.executar(
        instrucaoSql,
        [idUsuario, modoEscuro, tamanhosFonte[tamanhoFonte]]
    );
}

async function atualizarDados(id, nome, email, senha) {
    const instrucaoSql = `
        UPDATE usuario
        SET nome = COALESCE(?, nome),
            email = COALESCE(?, email),
            senha = COALESCE(?, senha)
        WHERE idUsuario = ?;
    `;

    return database.executar(
        instrucaoSql,
        [nome, email, senha ? await senhas.gerarHash(senha) : null, id]
    );
}

async function criarCodigo(sessao) {
    const caracteres = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    const codigo = Array.from({ length: 10 }, () => caracteres[randomInt(caracteres.length)]).join("");
    const resultado = await database.executar(
        "INSERT INTO codigos (codigo, fkInstituicao) SELECT ?, u.fkInstituicao FROM usuario u JOIN cargo c ON c.idCargo = u.fkCargo JOIN instituicao i ON i.idInstituicao = u.fkInstituicao WHERE u.idUsuario = ? AND i.idInstituicao = ? AND u.ativo = 1 AND i.ativo = 1 AND c.nome = 'Administrador'",
        [codigo, sessao.idUsuario, sessao.fkInstituicao]
    );
    return resultado.affectedRows === 1 ? codigo : null;
}

function listarUsuariosDisponiveis(instituicao) {
    return database.executar(
        "SELECT u.nome, u.email FROM usuario u JOIN cargo c ON c.idCargo = u.fkCargo WHERE u.fkInstituicao = ? AND u.ativo = 1 AND c.nome <> 'Administrador' ORDER BY u.nome, u.email",
        [instituicao]
    );
}

function listarAdministradores(instituicao) {
    return database.executar(
        "SELECT u.idUsuario, u.nome, u.email FROM usuario u JOIN cargo c ON c.idCargo = u.fkCargo WHERE u.fkInstituicao = ? AND u.ativo = 1 AND c.nome = 'Administrador' ORDER BY u.nome, u.idUsuario",
        [instituicao]
    );
}

function alterarAdministrador(sessao, identificador, promover) {
    return database.executarTransacao(async function (executar) {
        // Serializa mudanças de cargo da mesma instituição, inclusive remoções simultâneas.
        await executar("SELECT idInstituicao FROM instituicao WHERE idInstituicao = ? FOR UPDATE", [sessao.fkInstituicao]);
        const administradores = await executar(
            "SELECT u.idUsuario FROM usuario u JOIN cargo c ON u.fkCargo = c.idCargo WHERE u.fkInstituicao = ? AND u.ativo = 1 AND c.nome = 'Administrador'",
            [sessao.fkInstituicao]
        );
        if (!administradores.some(u => u.idUsuario === sessao.idUsuario)) return {status: 403, mensagem: "Permissão administrativa necessária."};
        const campo = promover ? "email" : "idUsuario";
        const [usuario] = await executar(
            "SELECT idUsuario FROM usuario WHERE fkInstituicao = ? AND ativo = 1 AND " + campo + " = ? FOR UPDATE",
            [sessao.fkInstituicao, identificador]
        );
        if (!usuario) return {status: 404, mensagem: "Conta ativa não encontrada nesta instituição."};
        if (!promover && usuario.idUsuario === sessao.idUsuario) return {status: 409, mensagem: "Você não pode remover sua própria permissão."};
        const jaAdministrador = administradores.some(u => u.idUsuario === usuario.idUsuario);
        if (jaAdministrador === promover) return {status: 409, mensagem: promover ? "Essa conta já é administradora." : "Essa conta já deixou de ser administradora."};
        const [cargo] = await executar("SELECT idCargo FROM cargo WHERE nome = ?", [promover ? "Administrador" : "Usuário"]);
        if (!cargo) throw new Error("Cargo não configurado.");
        await executar("UPDATE usuario SET fkCargo = ? WHERE idUsuario = ?", [cargo.idCargo, usuario.idUsuario]);
        return {status: 200, idUsuario: usuario.idUsuario, mensagem: promover ? "Administrador adicionado." : "Cargo alterado para Usuário."};
    });
}

module.exports = {
    listarAdministradores,
    listarUsuariosDisponiveis,
    alterarAdministrador,
    autenticar,
    migrarSenha,
    cadastrar,
    obterConfiguracoes,
    salvarPerfil,
    salvarEmpresa,
    salvarPreferencias,
    atualizarDados,
    criarCodigo
};
