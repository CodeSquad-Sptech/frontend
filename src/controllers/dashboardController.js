var dashboardModel = require("../models/dashboardModel");

function registrarErro(etapa, erro) {
    const tipo = erro && erro.name ? erro.name : "Erro desconhecido";
    console.error("[ERRO] Dashboard " + etapa + ": " + tipo);
}

async function listarCursos(req, res) {
    var idInstituicao = req.sessao.fkInstituicao;
    try {
        var resultado = await dashboardModel.listarCursos(idInstituicao);
        return res.status(200).json(resultado);
    } catch (erro) {
        registrarErro("consulta-cursos", erro);
        return res.status(500).json("Não foi possível listar os cursos.");
    }
}

async function buscarEvolucao(req, res) {
    var idInstituicao = req.sessao.fkInstituicao;
    var curso = req.query.curso;
    try {
        var resultado = await dashboardModel.buscarEvolucao(idInstituicao, curso);
        if (resultado.length > 0) {
            return res.status(200).json(resultado);
        } else {
            return res.status(204).send("Nenhum resultado encontrado!");
        }
    } catch (erro) {
        registrarErro("consulta-evolucao", erro);
        return res.status(500).json("Não foi possível buscar a evolução.");
    }
}

async function buscarPerfil(req, res) {
    var idInstituicao = req.sessao.fkInstituicao;
    var curso = req.query.curso;
    try {
        var resultado = await dashboardModel.buscarPerfil(idInstituicao, curso);
        var temResultado = resultado.length > 0 && resultado[0].sexo_feminino !== null;

        if (resultado.length > 0 && resultado[0].sexo_feminino !== null) {
            return res.status(200).json(resultado[0]);
        } else {
            return res.status(204).send("Nenhum resultado encontrado!");
        }
    } catch (erro) {
        registrarErro("consulta-perfil", erro);
        return res.status(500).json("Não foi possível buscar o perfil.");
    }
}

module.exports = {
    listarCursos,
    buscarEvolucao,
    buscarPerfil
};
