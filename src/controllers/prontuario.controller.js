const ProntuarioService = require("../services/ProntuarioService");

class ProntuarioController {
  static async criar(req, res, next) {
    try {
      const payload = { ...req.body };

      // Se for psicólogo autenticado com vínculo, atribui automaticamente o psicologoId
      if (req.usuario && req.usuario.perfil === "Psicologo" && req.usuario.psicologoId) {
        payload.psicologoId = req.usuario.psicologoId;
      }

      const evolucao = await ProntuarioService.criarEvolucao(payload);
      res.status(201).json({
        success: true,
        data: evolucao,
      });
    } catch (error) {
      next(error);
    }
  }

  static async listarPorPaciente(req, res, next) {
    try {
      const { pacienteId } = req.params;
      const { page, limit } = req.query;

      const resultado = await ProntuarioService.listarPorPaciente(pacienteId, { page, limit });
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
      const evolucao = await ProntuarioService.buscarPorId(req.params.id);
      res.status(200).json({
        success: true,
        data: evolucao,
      });
    } catch (error) {
      next(error);
    }
  }

  static async atualizar(req, res, next) {
    try {
      const evolucao = await ProntuarioService.atualizarEvolucao(
        req.params.id,
        req.body,
        req.usuario
      );
      res.status(200).json({
        success: true,
        data: evolucao,
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = ProntuarioController;

