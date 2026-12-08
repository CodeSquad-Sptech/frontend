require("dotenv").config();
const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 587,
  secure: false,
  auth: {
    user: process.env.EMAIL,
    pass: process.env.SENHA_EMAIL,
  },
});

async function enviar(email, idInstituicao) {
  console.log("Enviando convite para:", email, "com ID da instituição:", idInstituicao);
  try {
    const linkCadastro = await criarCodigo(idInstituicao);

    await transporter.sendMail({
      from: process.env.EMAIL,
      to: email,
      subject: "Você foi convidado a se cadastrar na plataforma Evolua",
      text: "Olá! Você foi convidado a se cadastrar na plataforma Evolua. Clique no link para se cadastrar: " + linkCadastro,
    });
    console.log("E-mail enviado");
  } catch (erro) {
    console.error("Falha ao enviar:", erro.message);
    throw erro;
  }
}

async function criarCodigo(idInstituicao) {
  if (!idInstituicao) {
    throw new Error("ID da instituição é obrigatório.");
  }

  const endereco = `http://${process.env.APP_HOST}:${process.env.APP_PORT}`;
  const resposta = await fetch(endereco + "/usuarios/configuracoes/codigo", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ idInstituicaoServer: idInstituicao })
  });

  if (!resposta.ok) {
    const erro = await resposta.text();
    throw new Error(erro || "Erro ao criar código.");
  }

  const dados = await resposta.json();
  if (!dados.codigo) {
    throw new Error("A resposta do servidor não contém o código de cadastro.");
  }

  return endereco + "/cadastro.html?code=" + encodeURIComponent(dados.codigo);
}

module.exports = { enviar };