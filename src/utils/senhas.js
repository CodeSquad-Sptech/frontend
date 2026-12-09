const { randomBytes, scrypt, timingSafeEqual } = require("node:crypto");
const derivar = require("node:util").promisify(scrypt);
const formato = /^scrypt-v1\$([0-9a-f]{32})\$([0-9a-f]{128})$/;
const parametros = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

async function gerarHash(senha) {
    const sal = randomBytes(16).toString("hex");
    const chave = await derivar(senha, sal, 64, parametros);
    return ["scrypt-v1", sal, chave.toString("hex")].join("$");
}

async function conferir(senha, armazenada) {
    const partes = formato.exec(armazenada);
    if (!partes) return senha === armazenada;
    const chave = await derivar(senha, partes[1], 64, parametros);
    return timingSafeEqual(chave, Buffer.from(partes[2], "hex"));
}

module.exports = { gerarHash, conferir, formato };
