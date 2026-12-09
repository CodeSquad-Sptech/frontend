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

async function enviar(email, codigo) {
    const endereco = (process.env.APP_URL?.trim() ||
        `http://${process.env.APP_HOST}:${process.env.APP_PORT}`).replace(/\/+$/, "");
    const link = endereco + "/cadastro.html?code=" + encodeURIComponent(codigo);
    await transporter.sendMail({
        from: process.env.EMAIL,
        to: email,
        subject: "Convite para o Evolua",
        text: "Você foi convidado a se cadastrar no Evolua. Acesse " + link
    });
}

module.exports = { enviar };
