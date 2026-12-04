var dashboardModel = require("../models/dashboardModel");
var s3Logger = require("../utils/s3Logger");

async function iniciarConsulta(etapa) {
    var idRequisicao = s3Logger.gerarIdRequisicao();
    await s3Logger.registrarEvento({
        idRequisicao: idRequisicao,
        etapa: etapa,
        status: "iniciado",
        mensagem: "Consulta iniciada."
    });
    return idRequisicao;
}

async function registrarConclusao(idRequisicao, etapa, quantidadeRegistros) {
    await s3Logger.registrarEvento({
        idRequisicao: idRequisicao,
        etapa: etapa,
        status: "concluido",
        quantidadeRegistros: quantidadeRegistros,
        mensagem: "Consulta concluída."
    });

    if (quantidadeRegistros === 0) {
        await s3Logger.registrarEvento({
            idRequisicao: idRequisicao,
            etapa: etapa,
            status: "sem_resultados",
            quantidadeRegistros: 0,
            mensagem: "Consulta concluída sem resultados."
        });
    }
}

async function registrarErro(idRequisicao, etapa, mensagem) {
    await s3Logger.registrarEvento({
        idRequisicao: idRequisicao,
        etapa: etapa,
        status: "erro",
        mensagem: mensagem
    });
}

async function listarCursos(req, res) {
    var idInstituicao = req.sessao.fkInstituicao;
    var idRequisicao = await iniciarConsulta("consulta-cursos");

    try {
        var resultado = await dashboardModel.listarCursos(idInstituicao);
        await registrarConclusao(idRequisicao, "consulta-cursos", resultado.length);
        return res.status(200).json(resultado);
    } catch (erro) {
        await registrarErro(idRequisicao, "consulta-cursos", "Erro na comunicação com a API ao consultar cursos.");
        console.log(erro);
        console.log("Houve um erro ao listar os cursos! Erro: ", erro.sqlMessage);
        return res.status(500).json(erro.sqlMessage);
    }
}

async function buscarEvolucao(req, res) {
    var idInstituicao = req.sessao.fkInstituicao;
    var curso = req.query.curso;
    var idRequisicao = await iniciarConsulta("consulta-evolucao");

    try {
        var resultado = await dashboardModel.buscarEvolucao(idInstituicao, curso);
        await registrarConclusao(idRequisicao, "consulta-evolucao", resultado.length);
        if (resultado.length > 0) {
            return res.status(200).json(resultado);
        } else {
            return res.status(204).send("Nenhum resultado encontrado!");
        }
    } catch (erro) {
        await registrarErro(idRequisicao, "consulta-evolucao", "Erro na comunicação com a API ao consultar a evolução.");
        console.log(erro);
        console.log("Houve um erro ao buscar a evolução! Erro: ", erro.sqlMessage);
        return res.status(500).json(erro.sqlMessage);
    }
}

async function buscarPerfil(req, res) {
    var idInstituicao = req.sessao.fkInstituicao;
    var curso = req.query.curso;
    var idRequisicao = await iniciarConsulta("consulta-perfil");

    try {
        var resultado = await dashboardModel.buscarPerfil(idInstituicao, curso);
        var temResultado = resultado.length > 0 && resultado[0].sexo_feminino !== null;
        await registrarConclusao(idRequisicao, "consulta-perfil", temResultado ? resultado.length : 0);

        if (resultado.length > 0 && resultado[0].sexo_feminino !== null) {
            return res.status(200).json(resultado[0]);
        } else {
            return res.status(204).send("Nenhum resultado encontrado!");
        }
    } catch (erro) {
        await registrarErro(idRequisicao, "consulta-perfil", "Erro na comunicação com a API ao consultar o perfil.");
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
