const PsicologoService = require("../services/PsicologoService");

class PsicologoController {
  static async criar(req, res, next) {
    try {
      const psicologo = await PsicologoService.criarPsicologo(req.body);
      res.status(201).json({
        success: true,
        data: psicologo,
      });
    } catch (error) {
      next(error);
    }
  }

  static async listar(req, res, next) {
    try {
      const { busca, status, page, limit } = req.query;
      const resultado = await PsicologoService.listarPsicologos({ busca, status, page, limit });
      res.status(200).json({
        success: true,
        ...resultado,
      });
    } catch (error) {
      next(error);
    }
  }

  static async buscarPorId(req, res, next) {
    try {
      const psicologo = await PsicologoService.buscarPorId(req.params.id);
      res.status(200).json({
        success: true,
        data: psicologo,
      });
    } catch (error) {
      next(error);
    }
  }

  static async atualizar(req, res, next) {
    try {
      const psicologo = await PsicologoService.atualizarPsicologo(req.params.id, req.body);
      res.status(200).json({
        success: true,
        data: psicologo,
      });
    } catch (error) {
      next(error);
    }
  }

  static async desativar(req, res, next) {
    try {
      const resultado = await PsicologoService.desativarPsicologo(req.params.id);
      res.status(200).json({
        success: true,
        ...resultado,
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = PsicologoController;

