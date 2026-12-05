var dashboardModel = require("../models/dashboardModel");

function iniciarConsulta(etapa) {
    console.info("dashboard: " + etapa + " iniciada");
}

function registrarConclusao(etapa, quantidadeRegistros) {
    console.info("dashboard: " + etapa + " concluida (" + quantidadeRegistros + " registros)");

    if (quantidadeRegistros === 0) {
        console.info("dashboard: " + etapa + " concluida sem resultados");
    }
}

function registrarErro(etapa) {
    console.error("dashboard: " + etapa + " falhou");
}

async function listarCursos(req, res) {
    var idInstituicao = req.sessao.fkInstituicao;
    iniciarConsulta("consulta-cursos");

    try {
        var resultado = await dashboardModel.listarCursos(idInstituicao);
        registrarConclusao("consulta-cursos", resultado.length);
        return res.status(200).json(resultado);
    } catch (erro) {
        registrarErro("consulta-cursos");
        console.log(erro);
        console.log("Houve um erro ao listar os cursos! Erro: ", erro.sqlMessage);
        return res.status(500).json(erro.sqlMessage);
    }
}

async function buscarEvolucao(req, res) {
    var idInstituicao = req.sessao.fkInstituicao;
    var curso = req.query.curso;
    iniciarConsulta("consulta-evolucao");

    try {
        var resultado = await dashboardModel.buscarEvolucao(idInstituicao, curso);
        registrarConclusao("consulta-evolucao", resultado.length);
        if (resultado.length > 0) {
            return res.status(200).json(resultado);
        } else {
            return res.status(204).send("Nenhum resultado encontrado!");
        }
    } catch (erro) {
        registrarErro("consulta-evolucao");
        console.log(erro);
        console.log("Houve um erro ao buscar a evolução! Erro: ", erro.sqlMessage);
        return res.status(500).json(erro.sqlMessage);
    }
}

async function buscarPerfil(req, res) {
    var idInstituicao = req.sessao.fkInstituicao;
    var curso = req.query.curso;
    iniciarConsulta("consulta-perfil");

    try {
        var resultado = await dashboardModel.buscarPerfil(idInstituicao, curso);
        var temResultado = resultado.length > 0 && resultado[0].sexo_feminino !== null;
        registrarConclusao("consulta-perfil", temResultado ? resultado.length : 0);

        if (resultado.length > 0 && resultado[0].sexo_feminino !== null) {
            return res.status(200).json(resultado[0]);
        } else {
            return res.status(204).send("Nenhum resultado encontrado!");
        }
    } catch (erro) {
        registrarErro("consulta-perfil");
        console.log(erro);
        console.log("Houve um erro ao buscar o perfil! Erro: ", erro.sqlMessage);
        return res.status(500).json(erro.sqlMessage);
    }
}

module.exports = {
    listarCursos,
    buscarEvolucao,
    buscarPerfil
};
