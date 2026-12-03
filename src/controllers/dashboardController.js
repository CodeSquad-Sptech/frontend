var dashboardModel = require("../models/dashboardModel");
var s3Logger = require("../utils/s3Logger");

function iniciarConsulta(etapa) {
    var idRequisicao = s3Logger.gerarIdRequisicao();
    s3Logger.registrarEvento({
        idRequisicao: idRequisicao,
        etapa: etapa,
        status: "iniciado",
        mensagem: "Consulta iniciada."
    });
    return idRequisicao;
}

function registrarConclusao(idRequisicao, etapa, quantidadeRegistros) {
    s3Logger.registrarEvento({
        idRequisicao: idRequisicao,
        etapa: etapa,
        status: "concluido",
        quantidadeRegistros: quantidadeRegistros,
        mensagem: "Consulta concluída."
    });

    if (quantidadeRegistros === 0) {
        s3Logger.registrarEvento({
            idRequisicao: idRequisicao,
            etapa: etapa,
            status: "sem_resultados",
            quantidadeRegistros: 0,
            mensagem: "Consulta concluída sem resultados."
        });
    }
}

function registrarErro(idRequisicao, etapa, mensagem) {
    s3Logger.registrarEvento({
        idRequisicao: idRequisicao,
        etapa: etapa,
        status: "erro",
        mensagem: mensagem
    });
}

function listarCursos(req, res) {
    var idInstituicao = req.sessao.fkInstituicao;
    var idRequisicao = iniciarConsulta("consulta-cursos");

    dashboardModel.listarCursos(idInstituicao).then(function (resultado) {
        registrarConclusao(idRequisicao, "consulta-cursos", resultado.length);
        res.status(200).json(resultado);
    }).catch(function (erro) {
        registrarErro(idRequisicao, "consulta-cursos", "Erro na comunicação com a API ao consultar cursos.");
        console.log(erro);
        console.log("Houve um erro ao listar os cursos! Erro: ", erro.sqlMessage);
        res.status(500).json(erro.sqlMessage);
    });
}

function buscarEvolucao(req, res) {
    var idInstituicao = req.sessao.fkInstituicao;
    var curso = req.query.curso;
    var idRequisicao = iniciarConsulta("consulta-evolucao");

    dashboardModel.buscarEvolucao(idInstituicao, curso).then(function (resultado) {
        registrarConclusao(idRequisicao, "consulta-evolucao", resultado.length);
        if (resultado.length > 0) {
            res.status(200).json(resultado);
        } else {
            res.status(204).send("Nenhum resultado encontrado!");
        }
    }).catch(function (erro) {
        registrarErro(idRequisicao, "consulta-evolucao", "Erro na comunicação com a API ao consultar a evolução.");
        console.log(erro);
        console.log("Houve um erro ao buscar a evolução! Erro: ", erro.sqlMessage);
        res.status(500).json(erro.sqlMessage);
    });
}

function buscarPerfil(req, res) {
    var idInstituicao = req.sessao.fkInstituicao;
    var curso = req.query.curso;
    var idRequisicao = iniciarConsulta("consulta-perfil");

    dashboardModel.buscarPerfil(idInstituicao, curso).then(function (resultado) {
        var temResultado = resultado.length > 0 && resultado[0].sexo_feminino !== null;
        registrarConclusao(idRequisicao, "consulta-perfil", temResultado ? resultado.length : 0);

        if (resultado.length > 0 && resultado[0].sexo_feminino !== null) {
            res.status(200).json(resultado[0]);
        } else {
            res.status(204).send("Nenhum resultado encontrado!");
        }
    }).catch(function (erro) {
        registrarErro(idRequisicao, "consulta-perfil", "Erro na comunicação com a API ao consultar o perfil.");
        console.log(erro);
        console.log("Houve um erro ao buscar o perfil! Erro: ", erro.sqlMessage);
        res.status(500).json(erro.sqlMessage);
    });
}

module.exports = {
    listarCursos,
    buscarEvolucao,
    buscarPerfil
};