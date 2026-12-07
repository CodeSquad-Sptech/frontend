const usuarioModel = require("../models/usuarioModel");
const logsModel = require("../models/logsModel");
const path = require("path");
const crypto = require("crypto");
const fs = require("fs");
const { DeleteObjectCommand, PutObjectCommand } = require("@aws-sdk/client-s3");
const s3 = require("../config/s3");
const sessoes = require("../config/sessoes");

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
        logoInstituicao: usuario.logoInstituicao || "",
        fotoPerfil: usuario.fotoPerfil && usuario.fotoPerfil != "perfil_padrao.png"
          ? usuario.fotoPerfil
          : "img/usuarioSemFoto.png",
        modoEscuro: modoEscuro,
        tema: modoEscuro ? "escuro" : "claro",
        tamanhoFonte: converterTamanhoFonte(usuario.tamanhoFonte || 16)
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
        logoInstituicao: resultado[0].logoInstituicao || "",
        fotoPerfil: resultado[0].fotoPerfil && resultado[0].fotoPerfil != "perfil_padrao.png"
          ? resultado[0].fotoPerfil
          : "img/usuarioSemFoto.png",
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

async function salvarPerfil(req, res) {
  const bucket = process.env.S3_BUCKET_FOTO;
  const regiao = process.env.AWS_REGION || "us-east-1";
  const prefixosUrlS3 = bucket ? [
    `https://s3.${regiao}.amazonaws.com/${bucket}/usuarios/${req.sessao.idUsuario}/perfil/`,
    `https://${bucket}.s3.${regiao}.amazonaws.com/usuarios/${req.sessao.idUsuario}/perfil/`
  ] : [];
  const fotosDisponiveis = [
    "img/pessoa1.png",
    "img/pessoa2.png",
    "img/pessoa3.png",
    "img/usuarioSemFoto.png"
  ];

  if (!req.file) {
    const fotoPerfil = req.body.fotoPerfil;
    let chaveS3 = "";
    if (typeof fotoPerfil == "string") {
      for (const prefixo of prefixosUrlS3) {
        if (fotoPerfil.startsWith(prefixo)) {
          chaveS3 = fotoPerfil.slice(prefixo.length);
          break;
        }
      }
    }
    const fotoValida = fotosDisponiveis.includes(fotoPerfil) ||
      /^\/uploads\/perfil\/[a-f0-9-]+\.(jpg|png|webp)$/.test(fotoPerfil || "") ||
      /^[a-f0-9-]+\.(jpg|png|webp)$/.test(chaveS3);

    if (!fotoValida) {
      return res.status(400).send("Confira a foto de perfil selecionada.");
    }

    try {
      const configuracoes = await usuarioModel.obterConfiguracoes(req.sessao.idUsuario);
      const fotoAnterior = configuracoes.length ? configuracoes[0].fotoPerfil : null;
      await usuarioModel.salvarPerfil(req.sessao.idUsuario, fotoPerfil);
      if (fotoAnterior && fotoAnterior != fotoPerfil) {
        await removerFotoPerfilS3Anterior(fotoAnterior);
      }
      return res.json({ fotoPerfil: fotoPerfil });
    } catch (erro) {
      console.error(erro);
      return res.status(500).send("Não foi possível salvar a foto de perfil.");
    }
  }

  const extensao = obterExtensaoImagem(req.file);
  if (!extensao) {
    return res.status(400).send("Use uma imagem JPG, PNG ou WebP.");
  }

  if (!bucket) {
    console.error("S3_BUCKET_FOTO não está definido.");
    return res.status(500).send("Bucket de fotos de perfil não configurado.");
  }

  const chave = `usuarios/${req.sessao.idUsuario}/perfil/${crypto.randomUUID()}${extensao}`;
  const url = `https://${bucket}.s3.${regiao}.amazonaws.com/${chave}`;

  try {
    const configuracoes = await usuarioModel.obterConfiguracoes(req.sessao.idUsuario);
    const fotoAnterior = configuracoes.length ? configuracoes[0].fotoPerfil : null;
    await s3.send(new PutObjectCommand({
      Bucket: bucket,
      Key: chave,
      Body: req.file.buffer,
      ContentType: req.file.mimetype
    }));

    try {
      await usuarioModel.salvarPerfil(req.sessao.idUsuario, url);
    } catch (erro) {
      try {
        await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: chave }));
      } catch (erroRemocao) {
        console.error("Não foi possível remover a foto enviada após falha no banco:", erroRemocao);
      }
      throw erro;
    }

    if (fotoAnterior && fotoAnterior != url) {
      await removerFotoPerfilS3Anterior(fotoAnterior);
    }

    return res.json({ fotoPerfil: url });
  } catch (erro) {
    console.error(erro);
    return res.status(500).send("Não foi possível enviar a foto de perfil.");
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
    const configuracoes = await usuarioModel.obterConfiguracoes(req.sessao.idUsuario);
    if (configuracoes.length == 0) {
      return res.status(404).send("Usuário não encontrado.");
    }

    const logoAnterior = configuracoes[0].logoInstituicao || null;
    let logoInstituicao = logoAnterior;
    let chaveNova = null;
    const bucket = process.env.S3_BUCKET_FOTO;
    const regiao = process.env.AWS_REGION || "us-east-1";

    if (req.file) {
      const extensao = obterExtensaoImagem(req.file);
      if (!extensao) {
        return res.status(400).send("Use uma imagem JPG, PNG ou WebP.");
      }

      if (!bucket) {
        console.error("S3_BUCKET_FOTO não está definido.");
        return res.status(500).send("Bucket de fotos não configurado.");
      }

      const idInstituicao = req.sessao.fkInstituicao;
      chaveNova = `instituicoes/${idInstituicao}/logo/${crypto.randomUUID()}${extensao}`;
      logoInstituicao = `https://${bucket}.s3.${regiao}.amazonaws.com/${chaveNova}`;

      await s3.send(new PutObjectCommand({
        Bucket: bucket,
        Key: chaveNova,
        Body: req.file.buffer,
        ContentType: req.file.mimetype
      }));
    }

    try {
      await usuarioModel.salvarEmpresa(
        req.sessao.idUsuario,
        nomeInstituicao,
        logoInstituicao
      );
    } catch (erro) {
      if (chaveNova) {
        try {
          await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: chaveNova }));
        } catch (erroRemocao) {
          console.error("Não foi possível remover a logo enviada após falha no banco:", erroRemocao);
        }
      }
      throw erro;
    }

    let aviso = "";
    if (req.file) {
      removerLogoAnterior(logoAnterior);
      if (!(await removerLogoS3Anterior(logoAnterior, req.sessao.fkInstituicao))) {
        aviso = "Logo atualizada, mas não foi possível remover a versão anterior do S3.";
      }
    }

    return res.json({
      nomeInstituicao: nomeInstituicao,
      logoInstituicao: logoInstituicao || "",
      aviso: aviso
    });
  } catch (erro) {
    console.error(erro);
    return res.status(500).send("Não foi possível salvar os dados da empresa.");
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
        instituicoes[0].idInstituicao
      );
    })
    .then(function (resultadoCadastro) {
      if (!resultadoCadastro) {
        return null;
      }

      /* return criarConfiguracao(resultadoCadastro.insertId, "img/usuarioSemFoto.png"); */
      /* return (function (resultadoConfiguracao) {
        if (!resultadoConfiguracao) {
          return;
        }
 */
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

module.exports = {
  autenticar,
  obterConfiguracoes,
  salvarPerfil,
  salvarEmpresa,
  salvarPreferencias,
  sair,
  cadastrar
};
