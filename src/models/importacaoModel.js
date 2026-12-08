const database = require("../config/config");

function registrar(nomeArquivo, idUsuario) {
    const instrucaoSql = `
        INSERT INTO importacao (nomeArquivo, dataImportacao, fkUsuario)
        VALUES (?, CURDATE(), ?);
    `;
    return database.executar(instrucaoSql, [nomeArquivo, idUsuario]);
}

function buscarPorNomeNaInstituicao(nomeArquivo, fkInstituicao) {
    const instrucaoSql = `
        SELECT i.idImportacao
        FROM importacao i
        JOIN usuario u ON u.idUsuario = i.fkUsuario
        WHERE i.nomeArquivo = ?
        AND u.fkInstituicao = ?
        LIMIT 1;
    `;
    return database.executar(instrucaoSql, [nomeArquivo, fkInstituicao]);
}

function remover(idImportacao) {
    const instrucaoSql = `DELETE FROM importacao WHERE idImportacao = ?;`;
    return database.executar(instrucaoSql, [idImportacao]);
}

function buscarPorInstituicao(idImportacao, fkInstituicao) {
    const instrucaoSql = `
        SELECT i.idImportacao, i.nomeArquivo
        FROM importacao i
        JOIN usuario u ON u.idUsuario = i.fkUsuario
        WHERE i.idImportacao = ? AND u.fkInstituicao = ?
        LIMIT 1;
    `;
    return database.executar(instrucaoSql, [idImportacao, fkInstituicao]);
}

function removerDadosPorInstituicao(idImportacao, fkInstituicao, antesDeConfirmar) {
    return database.executarTransacao(async function (executar) {
        const importacoes = await executar(`
            SELECT i.idImportacao
            FROM importacao i
            JOIN usuario u ON u.idUsuario = i.fkUsuario
            WHERE i.idImportacao = ? AND u.fkInstituicao = ?
            FOR UPDATE;
        `, [idImportacao, fkInstituicao]);

        if (importacoes.length === 0) {
            return false;
        }

        const cursosExcluidos = await executar(`
            SELECT
                c.idInfoCurso,
                c.nomeCurso,
                c.ano,
                c.tipoGrauAcademico,
                c.tipoModalidadeEnsino,
                c.tipoNivelAcademico
            FROM info_curso c
            WHERE c.fkImportacao = ?;
        `, [idImportacao]);

        for (const curso of cursosExcluidos) {
            const cursosEquivalentes = await executar(`
                SELECT c.idInfoCurso
                FROM info_curso c
                JOIN importacao i ON i.idImportacao = c.fkImportacao
                JOIN usuario u ON u.idUsuario = i.fkUsuario
                WHERE u.fkInstituicao = ?
                AND c.nomeCurso = ?
                AND c.ano = ?
                AND c.tipoGrauAcademico = ?
                AND c.tipoModalidadeEnsino = ?
                AND c.tipoNivelAcademico = ?
                AND c.idInfoCurso <> ?
                ORDER BY c.idInfoCurso
                LIMIT 1;
            `, [
                fkInstituicao,
                curso.nomeCurso,
                curso.ano,
                curso.tipoGrauAcademico,
                curso.tipoModalidadeEnsino,
                curso.tipoNivelAcademico,
                curso.idInfoCurso
            ]);

        if (cursosEquivalentes.length > 0) {
            await executar(`
                UPDATE anotacao
                SET fkInfoCurso = ?
                WHERE fkInfoCurso = ?;
            `, [
                cursosEquivalentes[0].idInfoCurso,
                curso.idInfoCurso
            ]);
        } else {
            await executar(`
                DELETE FROM anotacao
                WHERE fkInfoCurso = ?;
            `, [curso.idInfoCurso]);
        }
    }

        await executar(`
            DELETE idade, raca, sexo, turno, outros, rede
            FROM info_matriculas m
            JOIN info_curso c ON c.idInfoCurso = m.fkInfoCurso
            LEFT JOIN quantidade_matriculas_idade idade
                ON idade.fkInfoMatriculas = m.idInfoMatriculas
            LEFT JOIN quantidade_matriculas_raca raca
                ON raca.fkInfoMatriculas = m.idInfoMatriculas
            LEFT JOIN quantidade_matriculas_sexo sexo
                ON sexo.fkInfoMatriculas = m.idInfoMatriculas
            LEFT JOIN quantidade_matriculas_turno turno
                ON turno.fkInfoMatriculas = m.idInfoMatriculas
            LEFT JOIN quantidade_matriculas_outros outros
                ON outros.fkInfoMatriculas = m.idInfoMatriculas
            LEFT JOIN quantidade_matriculas_rede rede
                ON rede.fkInfoMatriculas = m.idInfoMatriculas
            WHERE c.fkImportacao = ?;
        `, [idImportacao]);

        await executar(`
            DELETE idade, outros, raca, sexo, turno, rede
            FROM info_concluintes concluintes
            JOIN info_curso c ON c.idInfoCurso = concluintes.fkInfoCurso
            LEFT JOIN quantidade_concluintes_idade idade
                ON idade.fkInfoConcluintes = concluintes.idInfoConcluintes
            LEFT JOIN quantidade_concluintes_outros outros
                ON outros.fkInfoConcluintes = concluintes.idInfoConcluintes
            LEFT JOIN quantidade_concluintes_raca raca
                ON raca.fkInfoConcluintes = concluintes.idInfoConcluintes
            LEFT JOIN quantidade_concluintes_sexo sexo
                ON sexo.fkInfoConcluintes = concluintes.idInfoConcluintes
            LEFT JOIN quantidade_concluintes_turno turno
                ON turno.fkInfoConcluintes = concluintes.idInfoConcluintes
            LEFT JOIN quantidade_concluintes_rede rede
                ON rede.fkInfoConcluintes = concluintes.idInfoConcluintes
            WHERE c.fkImportacao = ?;
        `, [idImportacao]);

        await executar(`
            DELETE m
            FROM info_matriculas m
            JOIN info_curso c ON c.idInfoCurso = m.fkInfoCurso
            WHERE c.fkImportacao = ?;
        `, [idImportacao]);

        await executar(`
            DELETE concluintes
            FROM info_concluintes concluintes
            JOIN info_curso c ON c.idInfoCurso = concluintes.fkInfoCurso
            WHERE c.fkImportacao = ?;
        `, [idImportacao]);

        await executar("DELETE FROM info_curso WHERE fkImportacao = ?;", [idImportacao]);
        await executar(`
            DELETE i
            FROM importacao i
            JOIN usuario u ON u.idUsuario = i.fkUsuario
            WHERE i.idImportacao = ? AND u.fkInstituicao = ?;
        `, [idImportacao, fkInstituicao]);

        if (antesDeConfirmar) {
            await antesDeConfirmar();
        }

        return true;
    });
}

function listarPorInstituicao(fkInstituicao) {
    const instrucaoSql = `
        SELECT i.idImportacao, i.nomeArquivo, i.dataImportacao,
        i.fkUsuario, u.nome AS enviadoPor,
        CASE
            WHEN EXISTS (
                SELECT 1
                FROM info_curso c
                WHERE c.fkImportacao = i.idImportacao
            ) THEN 'enviado'
            ELSE 'processando'
        END AS status
        FROM importacao i
        JOIN usuario u ON u.idUsuario = i.fkUsuario
        WHERE u.fkInstituicao = ?
        ORDER BY i.idImportacao DESC
        LIMIT 20;
    `;
    return database.executar(instrucaoSql, [fkInstituicao]);
}

module.exports = {
    registrar,
    remover,
    buscarPorInstituicao,
    buscarPorNomeNaInstituicao,
    removerDadosPorInstituicao,
    listarPorInstituicao
};