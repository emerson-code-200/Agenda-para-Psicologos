const jwt = require("jsonwebtoken");
const Usuario = require("../models/Usuario");

const getJwtSecret = () => process.env.JWT_SECRET || "chave-secreta-padrao-agenda-psicologia-2026";
const getJwtExpiresIn = () => process.env.JWT_EXPIRES_IN || "8h";

class AuthService {
  static gerarToken(usuario) {
    return jwt.sign(
      {
        id: usuario._id,
        email: usuario.email,
        perfil: usuario.perfil,
        psicologoId: usuario.psicologoId || null,
      },
      getJwtSecret(),
      { expiresIn: getJwtExpiresIn() }
    );
  }

  static async registrarUsuario(dados) {
    if (!dados.nome || !dados.email || !dados.senha) {
      const error = new Error("Nome, e-mail e senha são obrigatórios.");
      error.statusCode = 400;
      throw error;
    }

    const emailLimpo = dados.email.trim().toLowerCase();
    const usuarioExistente = await Usuario.findOne({ email: emailLimpo });
    if (usuarioExistente) {
      const error = new Error("Já existe um usuário cadastrado com este e-mail.");
      error.statusCode = 409;
      throw error;
    }

    const novoUsuario = new Usuario({
      ...dados,
      email: emailLimpo,
    });

    const salvo = await novoUsuario.save();
    const token = this.gerarToken(salvo);

    return {
      usuario: {
        id: salvo._id,
        nome: salvo.nome,
        email: salvo.email,
        perfil: salvo.perfil,
      },
      token,
    };
  }

  static async login({ email, senha }) {
    if (!email || !senha) {
      const error = new Error("E-mail e senha são obrigatórios.");
      error.statusCode = 400;
      throw error;
    }

    const emailLimpo = email.trim().toLowerCase();
    const usuario = await Usuario.findOne({ email: emailLimpo }).select("+senha");

    if (!usuario || !usuario.ativo) {
      const error = new Error("Credenciais inválidas ou usuário inativo.");
      error.statusCode = 401;
      throw error;
    }

    const senhaCorreta = await usuario.compararSenha(senha);
    if (!senhaCorreta) {
      const error = new Error("Credenciais inválidas.");
      error.statusCode = 401;
      throw error;
    }

    const token = this.gerarToken(usuario);

    return {
      usuario: {
        id: usuario._id,
        nome: usuario.nome,
        email: usuario.email,
        perfil: usuario.perfil,
        psicologoId: usuario.psicologoId,
      },
      token,
    };
  }
}

module.exports = AuthService;
