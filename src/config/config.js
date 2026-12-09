const mysql = require("mysql2");

// CONEXÃO DO BANCO MYSQL SERVER
var mySqlConfig = {
    host:     process.env.DB_HOST,
    database: process.env.DB_DATABASE,
    user:     process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    port:     process.env.DB_PORT,
    charset:  "utf8mb4",
    multipleStatements: true,
};

const pool = mysql.createPool(mySqlConfig);

function executar(instrucao, parametros = []) {
    if (
        process.env.AMBIENTE_PROCESSO !== "producao" &&
        process.env.AMBIENTE_PROCESSO !== "desenvolvimento"
    ) {
        return Promise.reject(new Error("AMBIENTE NÃO CONFIGURADO EM .env"));
    }

    return new Promise(function (resolve, reject) {
                pool.query(instrucao, parametros, function (erro, resultados) {
            if (erro) {
                return reject(erro);
            }

            resolve(resultados);
        });
    });
}

function executarTransacao(operacao) {
    return new Promise(function (resolve, reject) {
        pool.getConnection(function (erro, conexao) {
            if (erro) {
                return reject(erro);
            }

            conexao.beginTransaction(function (erroTransacao) {
                if (erroTransacao) {
                    conexao.release();
                    return reject(erroTransacao);
                }

                function executarNaTransacao(instrucao, parametros = []) {
                    return new Promise(function (resolveConsulta, rejectConsulta) {
                        conexao.query(instrucao, parametros, function (erroConsulta, resultados) {
                            if (erroConsulta) {
                                return rejectConsulta(erroConsulta);
                            }
                            resolveConsulta(resultados);
                        });
                    });
                }

                Promise.resolve()
                    .then(function () {
                        return operacao(executarNaTransacao);
                    })
                    .then(function (resultado) {
                        conexao.commit(function (erroCommit) {
                            if (erroCommit) {
                                return conexao.rollback(function (erroRollback) {
                                    conexao.release();
                                    reject(erroRollback || erroCommit);
                                });
                            }
                            conexao.release();
                            resolve(resultado);
                        });
                    })
                    .catch(function (erroOperacao) {
                        conexao.rollback(function (erroRollback) {
                            conexao.release();
                            reject(erroRollback || erroOperacao);
                        });
                    });
            });
        });
    });
}

module.exports = { encerrar: () => pool.promise().end(),
    executar,
    executarTransacao
};