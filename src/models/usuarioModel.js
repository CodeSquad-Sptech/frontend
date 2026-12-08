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
        WHERE u.email = ?;
    `;

    return database.executar(instrucaoSql, [email]).then(function (usuarios) {
        const usuario = usuarios.find(function (item) {
            return senha === item.senha;
        });

        if (!usuario) {
            return [];
        }

        delete usuario.senha;
        return [usuario];
    });
}

function buscarInstituicaoPorCodigo(codigo) {
    const instrucaoSql = `
        SELECT fkInstituicao AS idInstituicao
        from codigos where codigo = ? and ativo = 1;
    `;

    return database.executar(instrucaoSql, [codigo]);
}

function cadastrar(nome, email, senha, idInstituicao, codigo) {
    const instrucaoSql = `
        INSERT INTO usuario (
            nome,
            email,
            senha,
            ativo,
            fkInstituicao,
            fkCargo
        )
        VALUES (?, ?, ?, 1, ?, 2);
    `;

    return database.executar(
        instrucaoSql,
        [nome, email, senha, idInstituicao, codigo]
    ).then(function (resultado) {
        return criarConfiguracao(resultado.insertId, null)
            .then(function () {
                return resultado;
            });
    }).then(function (resultado) {
        const instrucaoSqlCodigo = `
            update codigos set ativo = 0 where codigo = ?;
        `;
        return database.executar(instrucaoSqlCodigo, [codigo]);
    });
};

function criarConfiguracao(idUsuario, fotoPerfil) {
    const instrucaoSql = `
        INSERT INTO configuracao (fkUsuario, fotoPerfil)
        VALUES (?, ?);
    `;

    return database.executar(
        instrucaoSql,
        [idUsuario, fotoPerfil]
    );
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

function atualizarDados(id, nome, email, senha) {
    const instrucaoSql = `
        UPDATE usuario
        SET nome = COALESCE(?, nome),
            email = COALESCE(?, email),
            senha = COALESCE(?, senha)
        WHERE idUsuario = ?;
    `;

    return database.executar(
        instrucaoSql,
        [nome, email, senha, id]
    );
}

function criarCodigo(idInstituicao, codigo) {
    const instrucaoSql = `
        INSERT INTO codigos (codigo, fkInstituicao)
        VALUES (?, ?);
    `;
    return database.executar(
        instrucaoSql,
        [codigo, idInstituicao]
    );
}

module.exports = {
    autenticar,
    buscarInstituicaoPorCodigo,
    cadastrar,
    criarConfiguracao,
    obterConfiguracoes,
    salvarPerfil,
    salvarEmpresa,
    salvarPreferencias,
    atualizarDados,
    criarCodigo
};
