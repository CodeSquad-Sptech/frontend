const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });
const database = require("../src/config/config");
const { migrarSenha } = require("../src/models/usuarioModel");
const { formato } = require("../src/utils/senhas");

async function migrar() {
    let ultimoId = 0;
    let total = 0;
    while (true) {
        const usuarios = await database.executar(
            "SELECT idUsuario, senha FROM usuario WHERE idUsuario > ? ORDER BY idUsuario LIMIT 100",
            [ultimoId]
        );
        if (!usuarios.length) break;
        for (const usuario of usuarios) {
            if (!formato.test(usuario.senha)) {
                const resultado = await migrarSenha(usuario);
                total += resultado.affectedRows;
            }
            ultimoId = usuario.idUsuario;
        }
    }
    console.info("Senhas antigas convertidas:", total);
}

migrar().catch(erro => {
    console.error("Falha na migração:", erro.code || erro.name);
    process.exitCode = 1;
}).finally(() => database.encerrar());
