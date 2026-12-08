var express = require("express");
var router = express.Router();
var multer = require("multer");
var nodemailerService = require("../utils/nodemailerService");

var usuarioController = require("../controllers/usuarioController");
var sessoes = require("../config/sessoes");
var extensoesImagem = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp"
};

function validarImagem(req, file, callback) {
    if (!extensoesImagem[file.mimetype]) {
        callback(new Error("Use uma imagem JPG, PNG ou WebP."));
        return;
    }

    callback(null, true);
}

var receberImagem = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 2 * 1024 * 1024, files: 1 },
    fileFilter: validarImagem
});

function exigirSessao(req, res, next) {
    var sessao = sessoes.buscarSessao(req);

    if (!sessao) {
        return res.status(401).send("Entre na sua conta para continuar.");
    }

    req.sessao = sessao.dados;
    next();
}

function exigirAdministrador(req, res, next) {
    if (!req.sessao.administrador) {
        return res.status(403).send("Somente administradores podem alterar os dados da empresa.");
    }

    next();
}

router.post("/cadastrar", function (req, res) {
    usuarioController.cadastrar(req, res);
})

router.post("/autenticar", function (req, res) {
    usuarioController.autenticar(req, res);
});

router.post("/sair", usuarioController.sair);
router.get("/configuracoes", exigirSessao, usuarioController.obterConfiguracoes);
router.put(
    "/configuracoes/perfil",
    exigirSessao,
    receberImagem.single("foto"),
    usuarioController.salvarPerfil
);
router.delete(
    "/configuracoes/perfil",
    exigirSessao,
    usuarioController.removerFotoPerfil
);
router.put(
    "/configuracoes/empresa",
    exigirSessao,
    exigirAdministrador,
    receberImagem.single("logo"),
    usuarioController.salvarEmpresa
);
router.delete(
    "/configuracoes/empresa/logo",
    exigirSessao,
    exigirAdministrador,
    usuarioController.removerLogoEmpresa
);
router.put(
    "/configuracoes/aparencia",
    exigirSessao,
    usuarioController.salvarPreferencias
);

router.post("/configuracoes/codigo", function(req, res) {
    usuarioController.criarCodigo(req, res);
});

router.post("/configuracoes/convidar", async function(req, res) {
    try {
        console.log("routes Enviando convite para:", req.body.emailServer, "com ID da instituição:", req.body.idInstituicaoServer);
        await nodemailerService.enviar(req.body.emailServer, req.body.idInstituicaoServer);
        return res.status(200).json({ mensagem: "Convite enviado com sucesso." });
    } catch (erro) {
        console.error("routes Erro ao enviar convite:", erro);
        return res.status(500).send("Erro ao enviar convite.");
    }
});

router.use(function (erro, req, res, next) {
    if (erro instanceof multer.MulterError && erro.code == "LIMIT_FILE_SIZE") {
        return res.status(400).send("A imagem deve ter no máximo 2 MB.");
    }

    if (erro.message == "Use uma imagem JPG, PNG ou WebP.") {
        return res.status(400).send(erro.message);
    }

    console.error(erro);
    return res.status(500).send("Erro no servidor.");
});

router.patch("/configuracoes/alteracoes", exigirSessao, function (req, res) {
    usuarioController.salvarAlteracoes(req, res);
});

module.exports = router;