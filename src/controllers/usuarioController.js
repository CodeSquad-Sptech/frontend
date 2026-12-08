const usuarioModel = require("../models/usuarioModel");
const logsModel = require("../models/logsModel");
const path = require("path");
const fs = require("fs");
const { DeleteObjectCommand, PutObjectCommand } = require("@aws-sdk/client-s3");
const s3 = require("../config/s3");
const sessoes = require("../config/sessoes");
const FOTOS_PREDEFINIDAS = [
  "img/pessoa1.png",
  "img/pessoa2.png",
  "img/pessoa3.png",
  "img/usuarioSemFoto.png"
];
const crypto = require("crypto");
const CARACTERES = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

function removerLogoAnterior(logo) {
  const correspondencia = /^\/uploads\/empresa\/([a-f0-9-]+\.(jpg|png|webp))$/i.exec(logo || "");

  if (!correspondencia) {
    return;
  }

  const caminho = path.join(__dirname, "../../public/uploads/empresa", correspondencia[1]);
  fs.unlink(caminho, function (erro) {
    if (erro && erro.code != "ENOENT") {
      console.error("Não foi possível remover a logo substituída:", erro);
    }
  });
}

function obterChaveLogoS3(logo, idInstituicao) {
  const bucket = process.env.S3_BUCKET_FOTO;
  const regiao = process.env.AWS_REGION || "us-east-1";
  if (!bucket) {
    return null;
  }

  const prefixos = [
    `https://s3.${regiao}.amazonaws.com/${bucket}/`,
    `https://${bucket}.s3.${regiao}.amazonaws.com/`
  ];
  let nomeObjeto = "";
  if (typeof logo == "string") {
    for (const prefixo of prefixos) {
      if (logo.startsWith(prefixo)) {
        nomeObjeto = logo.slice(prefixo.length);
        break;
      }
    }
  }

  if (!/^(instituicoes\/[^/]+\/logo\/)?[a-f0-9-]+\.(jpg|png|webp)$/.test(nomeObjeto)) {
    return null;
  }

  return nomeObjeto.startsWith("instituicoes/")
    ? nomeObjeto
    : `instituicoes/${idInstituicao}/logo/${nomeObjeto}`;
}

async function removerFotoPerfilS3Anterior(fotoPerfil) {
    const bucket = process.env.S3_BUCKET_FOTO;
    const regiao = process.env.AWS_REGION || "us-east-1";
    if (!bucket || typeof fotoPerfil != "string") {
      return true;
    }

    const prefixos = [
      `https://s3.${regiao}.amazonaws.com/${bucket}/`,
      `https://${bucket}.s3.${regiao}.amazonaws.com/`
    ];
    let chave = "";
    for (const prefixo of prefixos) {
      if (fotoPerfil.startsWith(prefixo)) {
        chave = fotoPerfil.slice(prefixo.length);
        break;
      }
    }

    if (!/^usuarios\/[^/]+\/perfil\/[a-f0-9-]+\.(jpg|png|webp)$/.test(chave)) {
      return true;
    }

    try {
      await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: chave }));
      return true;
    } catch (erro) {
      console.error("Não foi possível remover a foto anterior do S3:", erro);
      return false;
    }
}

async function removerLogoS3Anterior(logo, idInstituicao) {
  const chave = obterChaveLogoS3(logo, idInstituicao);
  if (!chave) {
    return true;
  }

  try {
    await s3.send(new DeleteObjectCommand({
      Bucket: process.env.S3_BUCKET_FOTO,
      Key: chave
    }));
    return true;
  } catch (erro) {
    console.error("Não foi possível remover a logo anterior do S3:", erro);
    return false;
  }
}

function converterTamanhoFonte(tamanhoFonte) {
  if (tamanhoFonte <= 14) {
    return "pequena";
  }

  if (tamanhoFonte <= 16) {
    return "media";
  }

  return "grande";
}

function obterExtensaoImagem(arquivo) {
  if (!arquivo || !Buffer.isBuffer(arquivo.buffer)) {
    return null;
  }

  const buffer = arquivo.buffer;

  if (
    arquivo.mimetype == "image/jpeg" &&
    buffer.length >= 3 &&
    buffer[0] == 0xff &&
    buffer[1] == 0xd8 &&
    buffer[2] == 0xff
  ) {
    return ".jpg";
  }

  if (
    arquivo.mimetype == "image/png" &&
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  ) {
    return ".png";
  }

  if (
    arquivo.mimetype == "image/webp" &&
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) == "RIFF" &&
    buffer.toString("ascii", 8, 12) == "WEBP"
  ) {
    return ".webp";
  }

  return null;
}

function autenticar(req, res) {
  const email = req.body.emailServer;
  const senha = req.body.senhaServer;

  if (!email || !senha) {
    return res.status(400).send("Dados inválidos.");
  }

  usuarioModel
    .autenticar(email, senha)
    .then(function (usuarios) {
      if (usuarios.length !== 1) {
        return res.status(403).send("Login inválido.");
      }

      const usuario = usuarios[0];
      const token = sessoes.criarSessao(usuario);
      const modoEscuro = usuario.modoEscuro == 1;

      return res.json({
        token: token,
        id: usuario.idUsuario,
        email: usuario.email,
        nome: usuario.nome,
        administrador: usuario.administrador,
        nomeInstituicao: usuario.nomeInstituicao,
        logoInstituicao: imagemParaDataUrl(usuario.logoInstituicao),
        fotoPerfil: imagemParaDataUrl(usuario.fotoPerfil) || "img/usuarioSemFoto.png",
        modoEscuro: modoEscuro,
        tema: modoEscuro ? "escuro" : "claro",
        tamanhoFonte: converterTamanhoFonte(usuario.tamanhoFonte || 16),
        fkInstituicao: usuario.fkInstituicao
      });
    })
    .catch(function (erro) {
      console.error(erro);
      return res.status(500).send("Erro no servidor.");
    });
}

function obterConfiguracoes(req, res) {
  usuarioModel
    .obterConfiguracoes(req.sessao.idUsuario)
    .then(function (resultado) {
      if (resultado.length == 0) {
        return res.status(404).send("Usuário não encontrado.");
      }

      return res.json({
        nomeInstituicao: resultado[0].nomeInstituicao,
        logoInstituicao: imagemParaDataUrl(resultado[0].logoInstituicao),
        fotoPerfil: imagemParaDataUrl(resultado[0].fotoPerfil) || "img/usuarioSemFoto.png",
        fotoPerfilPersonalizada: fotoPerfilPersonalizada(resultado[0].fotoPerfil),
        modoEscuro: resultado[0].modoEscuro == 1,
        tema: resultado[0].modoEscuro == 1 ? "escuro" : "claro",
        tamanhoFonte: converterTamanhoFonte(resultado[0].tamanhoFonte || 16)
      });
    })
    .catch(function (erro) {
      console.error(erro);
      return res.status(500).send("Não foi possível carregar as configurações.");
    });
}

function salvarPreferencias(req, res) {
  const tema = req.body.tema;
  const tamanhoFonte = req.body.tamanhoFonte;
  const temasValidos = ["claro", "escuro"];
  const tamanhosValidos = ["pequena", "media", "grande"];

  if (!temasValidos.includes(tema) || !tamanhosValidos.includes(tamanhoFonte)) {
    return res.status(400).send("Escolha um tema e um tamanho de fonte válidos.");
  }

  usuarioModel
    .salvarPreferencias(req.sessao.idUsuario, tema, tamanhoFonte)
    .then(function () {
      return res.json({
        tema: tema,
        modoEscuro: tema == "escuro",
        tamanhoFonte: tamanhoFonte
      });
    })
    .catch(function (erro) {
      console.error(erro);
      return res.status(500).send("Não foi possível salvar as configurações.");
    });
}

function imagemParaDataUrl(imagem) {
  if (!imagem || !Buffer.isBuffer(imagem)) return "";

  let tipo = "image/png";

  if (imagem[0] == 0xff && imagem[1] == 0xd8) {
    tipo = "image/jpeg";
  } else if (
    imagem.toString("ascii", 0, 4) == "RIFF" &&
    imagem.toString("ascii", 8, 12) == "WEBP"
  ) {
    tipo = "image/webp";
  }

  return `data:${tipo};base64,${imagem.toString("base64")}`;
}

function fotoPerfilPersonalizada(imagem) {
  if (!Buffer.isBuffer(imagem)) {
    return false;
  }

  return FOTOS_PREDEFINIDAS.every(function (foto) {
    const caminho = path.join(__dirname, "../../public", foto);
    return !imagem.equals(fs.readFileSync(caminho));
  });
}

async function registrarAcaoFoto(idUsuario, nivel, mensagem) {
  try {
    await logsModel.registrarAcao(idUsuario, nivel, mensagem);
  } catch (erro) {
    console.error("[ERRO] Falha ao registrar alteração de foto no MySQL:", erro);
  }
}

async function salvarPerfil(req, res) {
  try {
    let fotoPerfil;

    if (req.file) {
      if (!obterExtensaoImagem(req.file)) {
        return res.status(400).send("Use uma imagem JPG, PNG ou WebP.");
      }

      fotoPerfil = req.file.buffer;
    } else {
      const caminhoFoto = req.body.fotoPerfil;

      if (!FOTOS_PREDEFINIDAS.includes(caminhoFoto)) {
        return res.status(400).send("Confira a foto de perfil selecionada.");
      }

      fotoPerfil = require("fs").readFileSync(
        path.join(__dirname, "../../public", caminhoFoto)
      );
    }

    await usuarioModel.salvarPerfil(req.sessao.idUsuario, fotoPerfil);
    if (req.file) {
      await registrarAcaoFoto(req.sessao.idUsuario, "UPLOAD", "Foto de perfil");
    }

    return res.json({
      fotoPerfil: imagemParaDataUrl(fotoPerfil),
      fotoPerfilPersonalizada: fotoPerfilPersonalizada(fotoPerfil)
    });
  } catch (erro) {
    console.error(erro);
    return res.status(500).send("Não foi possível salvar a foto de perfil.");
  }
}

async function removerFotoPerfil(req, res) {
  try {
    await usuarioModel.salvarPerfil(req.sessao.idUsuario, null);
    await registrarAcaoFoto(req.sessao.idUsuario, "DELETE", "Foto de perfil");
    return res.json({
      fotoPerfil: "img/usuarioSemFoto.png",
      fotoPerfilPersonalizada: false
    });
  } catch (erro) {
    console.error(erro);
    return res.status(500).send("Não foi possível remover a foto de perfil.");
  }
}

async function salvarEmpresa(req, res) {
  const nomeInstituicao = typeof req.body.nomeInstituicao == "string"
    ? req.body.nomeInstituicao.trim()
    : "";

  if (!nomeInstituicao || nomeInstituicao.length > 45) {
    return res.status(400).send("Informe um nome de empresa com até 45 caracteres.");
  }

  try {
    const configuracoes = await usuarioModel.obterConfiguracoes(
      req.sessao.idUsuario
    );

    if (configuracoes.length == 0) {
      return res.status(404).send("Usuário não encontrado.");
    }

    let logoInstituicao = configuracoes[0].logoInstituicao || null;

    if (req.file) {
      if (!obterExtensaoImagem(req.file)) {
        return res.status(400).send("Use uma imagem JPG, PNG ou WebP.");
      }

      logoInstituicao = req.file.buffer;
    }

    await usuarioModel.salvarEmpresa(
      req.sessao.idUsuario,
      nomeInstituicao,
      logoInstituicao
    );
    if (req.file) {
      await registrarAcaoFoto(
        req.sessao.idUsuario,
        "UPLOAD",
        "Foto institucional"
      );
    }

    return res.json({
      nomeInstituicao: nomeInstituicao,
      logoInstituicao: imagemParaDataUrl(logoInstituicao)
    });
  } catch (erro) {
    console.error(erro);
    return res.status(500).send("Não foi possível salvar os dados da empresa.");
  }
}

async function removerLogoEmpresa(req, res) {
  try {
    const configuracoes = await usuarioModel.obterConfiguracoes(
      req.sessao.idUsuario
    );

    if (configuracoes.length == 0) {
      return res.status(404).send("Usuário não encontrado.");
    }

    const nomeInstituicao = configuracoes[0].nomeInstituicao;
    const logoInstituicao = configuracoes[0].logoInstituicao;
    await usuarioModel.salvarEmpresa(
      req.sessao.idUsuario,
      nomeInstituicao,
      null
    );
    if (logoInstituicao) {
      await registrarAcaoFoto(
        req.sessao.idUsuario,
        "DELETE",
        "Foto institucional"
      );
    }

    return res.json({
      nomeInstituicao: nomeInstituicao,
      logoInstituicao: ""
    });
  } catch (erro) {
    console.error(erro);
    return res.status(500).send("Não foi possível remover a logo da empresa.");
  }
}

function sair(req, res) {
  const sessao = sessoes.buscarSessao(req);

  if (sessao) {
    sessoes.encerrarSessao(sessao.token);
  }

  return res.status(204).end();
}

function cadastrar(req, res) {
  const nome = req.body.nomeServer;
  const email = req.body.emailServer;
  const senha = req.body.senhaServer;
  const confirmacaoSenha = req.body.confirmacaoSenhaServer;
  const codigo = req.body.codigoServer;

  if (!nome || !email || !senha || !confirmacaoSenha || !codigo) {
    return res.status(400).send("Dados inválidos.");
  }

  if (senha != confirmacaoSenha) {
    return res.status(400).send("As senhas não são iguais.");
  }

  usuarioModel
    .buscarInstituicaoPorCodigo(codigo)
    .then(function (instituicoes) {
      if (instituicoes.length == 0) {
        res.status(400).send("O código de acesso fornecido é inválido.");
        return null;
      }

      return usuarioModel.cadastrar(
        nome,
        email,
        senha,
        instituicoes[0].idInstituicao,
        codigo
      );
    })
    .then(function (resultadoCadastro) {
      if (!resultadoCadastro) {
        return null;
      }
        return logsModel.registrarAcao(
          resultadoCadastro.insertId,
          "CADASTRO",
          "Cadastro realizado"
        ).catch(function (erro) {
          console.error("Não foi possível registrar o cadastro:", erro);
        }).then(function () {
          return res.status(201).json({ mensagem: "Cadastro realizado!" });
        });
      })
    .catch(function (erro) {
      console.error(erro);
      if (!res.headersSent) {
        return res.status(500).send("Erro no servidor.");
      }
    });
}

function salvarAlteracoes(req, res) {
  const nome = req.body.nomeServer ? req.body.nomeServer : null;
  const email = req.body.emailServer ? req.body.emailServer : null;
  const senha = req.body.senhaServer ? req.body.senhaServer : null;
  const id = req.body.idServer ? req.body.idServer : null;

    usuarioModel
      .atualizarDados(id, nome, email, senha)
      .then(function () {
        return res.json({ mensagem: "Alterações salvas com sucesso!" });
      })
      .catch(function (erro) {
        console.error(erro);
        return res.status(500).send("Não foi possível salvar as alterações.");
      });
}

function salvarAlteracoes(req, res) {
  const nome = req.body.nomeServer ? req.body.nomeServer : null;
  const email = req.body.emailServer ? req.body.emailServer : null;
  const senha = req.body.senhaServer ? req.body.senhaServer : null;
  const id = req.body.idServer ? req.body.idServer : null;

    usuarioModel
      .atualizarDados(id, nome, email, senha)
      .then(function () {
        return res.json({ mensagem: "Alterações salvas com sucesso!" });
      })
      .catch(function (erro) {
        console.error(erro);
        return res.status(500).send("Não foi possível salvar as alterações.");
      });
}

function criarCodigo(req, res) {
  const idInstituicao = req.body.idInstituicaoServer ? req.body.idInstituicaoServer : null;
  console.log("Criando código para a instituição com ID:", idInstituicao);

  if (!idInstituicao) {
    return res.status(400).send("ID da instituição não fornecido.");
  }

  let codigo = "";
  let tamanho = 10;

  for (let i = 0; i < tamanho; i++) {
    codigo += CARACTERES[crypto.randomInt(0, CARACTERES.length)];
  }

  usuarioModel
    .criarCodigo(idInstituicao, codigo)
    .then(function () {
      return res.json({ mensagem: "Código criado com sucesso!", codigo: codigo });
    })
    .catch(function (erro) {
      console.error(erro);
      return res.status(500).send("Não foi possível criar o código.");
    });
}

module.exports = {
  autenticar,
  obterConfiguracoes,
  salvarPerfil,
  removerFotoPerfil,
  salvarEmpresa,
  removerLogoEmpresa,
  salvarPreferencias,
  sair,
  cadastrar,
  salvarAlteracoes,
  criarCodigo
}
