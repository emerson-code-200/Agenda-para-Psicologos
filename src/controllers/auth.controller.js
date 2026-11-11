const AuthService = require("../services/AuthService");
const Usuario = require("../models/Usuario");

class AuthController {
  static async registrar(req, res, next) {
    try {
      const resultado = await AuthService.registrarUsuario(req.body);
      res.status(201).json({
        success: true,
        ...resultado,
      });
    } catch (error) {
      next(error);
    }
  }

  static async login(req, res, next) {
    try {
      const { email, senha } = req.body;
      const resultado = await AuthService.login({ email, senha });
      res.status(200).json({
        success: true,
        ...resultado,
      });
    } catch (error) {
      next(error);
    }
  }

  static async me(req, res, next) {
    try {
      const usuario = await Usuario.findById(req.usuario.id).select("-senha");
      if (!usuario) {
        return res.status(404).json({
          success: false,
          error: {
            message: "Usuário não encontrado.",
            statusCode: 404,
          },
        });
      }
      res.status(200).json({
        success: true,
        usuario,
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = AuthController;
