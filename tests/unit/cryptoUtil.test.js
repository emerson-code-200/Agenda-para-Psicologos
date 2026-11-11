const { criptografar, descriptografar } = require("../../src/utils/crypto.util");

describe("Utilitário de Criptografia AES-256-GCM (LGPD / Saúde Mental)", () => {
  it("deve criptografar e descriptografar um texto sensível preservando integridade", () => {
    const textoOriginal =
      "Paciente relatou ideação suicida prévia sem planejamento atual. Humor deprimido.";

    const cifrado = criptografar(textoOriginal);

    expect(cifrado).toBeDefined();
    expect(cifrado).not.toBe(textoOriginal);
    expect(cifrado.split(":")).toHaveLength(3); // iv : authTag : ciphertext

    const decifrado = descriptografar(cifrado);
    expect(decifrado).toBe(textoOriginal);
  });

  it("deve rejeitar/lançar erro quando o texto cifrado sofrer adulteração (tampering)", () => {
    const textoOriginal = "Anotação sigilosa de evolução psicoterápica.";
    const cifrado = criptografar(textoOriginal);

    const partes = cifrado.split(":");
    // Adultera um caractere do ciphertext
    const ciphertextAdulterado =
      partes[2].slice(0, -2) + (partes[2].slice(-2) === "aa" ? "bb" : "aa");
    const payloadAdulterado = `${partes[0]}:${partes[1]}:${ciphertextAdulterado}`;

    expect(() => {
      descriptografar(payloadAdulterado);
    }).toThrow();
  });

  it("deve tratar entradas vazias ou nulas com segurança", () => {
    expect(criptografar("")).toBe("");
    expect(criptografar(null)).toBe("");
    expect(descriptografar("")).toBe("");
    expect(descriptografar(null)).toBe("");
  });
});

