const crypto = require("crypto");

const ALGORITMO = "aes-256-gcm";
const IV_LENGTH = 12; // 96 bits recomendado para GCM

/**
 * Obtém ou deriva a chave de 32 bytes (256 bits) para criptografolrmfia.
 */
function getChaveCriptografia() {
  const chaveEnv = process.env.ENCRYPTION_KEY;
  if (chaveEnv) {
    if (chaveEnv.length === 64) {
      // Chave em hex de 32 bytes (64 chars hex)
      return Buffer.from(chaveEnv, "hex");
    }
    // Caso seja uma string qualquer, deriva 32 bytes com SHA-256
    return crypto.createHash("sha256").update(chaveEnv).digest();
  }
  // Chave padrão para desenvolvimento e testes
  return crypto
    .createHash("sha256")
    .update("chave-segura-padrao-agenda-psi-lgpd-2026")
    .digest();
}

/**
 * Criptografa um texto confidencial usando AES-256-GCM.
 * Retorna string no formato: iv:authTag:conteudoCriptografado (em hexadecimal)
 *
 * @param {string} texto
 * @returns {string}
 */
function criptografar(texto) {
  if (!texto || typeof texto !== "string") {
    return "";
  }

  const chave = getChaveCriptografia();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITMO, chave, iv);

  let criptografado = cipher.update(texto, "utf8", "hex");
  criptografado += cipher.final("hex");

  const authTag = cipher.getAuthTag();

  return `${iv.toString("hex")}:${authTag.toString("hex")}:${criptografado}`;
}

/**
 * Descriptografa uma string gerada pela função criptografar.
 *
 * @param {string} dadoCriptografado
 * @returns {string}
 */
function descriptografar(dadoCriptografado) {
  if (!dadoCriptografado || typeof dadoCriptografado !== "string") {
    return "";
  }

  const partes = dadoCriptografado.split(":");
  if (partes.length !== 3) {
    // Se não estiver no formato esperado (ex: texto antigo não criptografado), retorna como está
    return dadoCriptografado;
  }

  const [ivHex, authTagHex, textoCriptografadoHex] = partes;
  const chave = getChaveCriptografia();

  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");

  const decipher = crypto.createDecipheriv(ALGORITMO, chave, iv);
  decipher.setAuthTag(authTag);

  let decifrado = decipher.update(textoCriptografadoHex, "hex", "utf8");
  decifrado += decipher.final("utf8");

  return decifrado;
}

module.exports = {
  criptografar,
  descriptografar,
};

