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

const usuarioModel = require("../models/usuarioModel");
const rotaAdministradores = "/configuracoes/administradores";
router.get(rotaAdministradores + "/disponiveis", exigirSessao, exigirAdministrador, async function (req, res, next) {
    try {
        res.json(await usuarioModel.listarUsuariosDisponiveis(req.sessao.fkInstituicao));
    } catch (erro) { next(erro); }
});

router.get(rotaAdministradores, exigirSessao, exigirAdministrador, async function (req, res, next) {
    try {
        res.json(await usuarioModel.listarAdministradores(req.sessao.fkInstituicao));
    } catch (erro) { next(erro); }
});

async function alterarCargo(req, res, next) {
    try {
        const promover = req.method === "POST";
        const identificador = promover ? req.body.email : Number(req.params.id);
        if (promover ? typeof identificador !== "string" || !identificador.trim() : !Number.isSafeInteger(identificador)) {
            return res.status(400).send("Identificação da conta inválida.");
        }
        const resultado = await usuarioModel.alterarAdministrador(req.sessao, identificador, promover);
        if (resultado.idUsuario) sessoes.invalidarUsuario(resultado.idUsuario);
        res.status(resultado.status).send(resultado.mensagem);
    } catch (erro) { next(erro); }
}
router.post(rotaAdministradores, exigirSessao, exigirAdministrador, alterarCargo);
router.delete(rotaAdministradores + "/:id", exigirSessao, exigirAdministrador, alterarCargo);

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

router.post("/configuracoes/codigo", exigirSessao, exigirAdministrador, function(req, res) {
    usuarioController.criarCodigo(req, res);
});

router.post("/configuracoes/convidar", exigirSessao, exigirAdministrador, async function(req, res) {
    if (!process.env.EMAIL?.trim() || !process.env.SENHA_EMAIL?.trim()) {
        return res.status(503).send("Envio de convites indisponível. Configure EMAIL e SENHA_EMAIL no servidor e reinicie a aplicação.");
    }
    try {
        const email = req.body.emailServer;
        if (typeof email !== "string" || !/^[^\s@,;<>]+@[^\s@,;<>]+$/.test(email)) {
            return res.status(400).send("Informe um endereço de e-mail válido.");
        }
        const codigo = await usuarioModel.criarCodigo(req.sessao);
        if (!codigo) return res.status(403).send("Permissão administrativa necessária.");
        await nodemailerService.enviar(email, codigo);
        return res.status(200).json({ mensagem: "Convite enviado com sucesso." });
    } catch (erro) {
        console.error("[Convite] Falha no envio:", erro.code || erro.name);
        if (erro.code === "EAUTH") {
            return res.status(502).send("O Gmail recusou a autenticação do remetente. Confira a conta e a senha de aplicativo no servidor.");
        }
        return res.status(500).send("Não foi possível concluir o convite. Consulte o terminal do servidor.");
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