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
    const base = process.env.APP_URL?.trim() || `http://${process.env.APP_HOST}:${process.env.APP_PORT}`;
    const link = new URL(base);
    if (!["http:", "https:"].includes(link.protocol) || ["0.0.0.0", "[::]", "undefined"].includes(link.hostname)) {
        throw new Error("Configure APP_URL com o endereço público do Evolua.");
    }
    link.pathname = link.pathname.replace(/\/+$/, "") + "/cadastro.html";
    link.search = "";
    link.hash = "";
    link.searchParams.set("code", codigo);
    await transporter.sendMail({
        from: process.env.EMAIL,
        to: email,
        subject: "Convite para o Evolua",
        text: "Você foi convidado a se cadastrar no Evolua. Acesse " + link
    });
}

module.exports = { enviar };
