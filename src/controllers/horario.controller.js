const HorarioService = require("../services/HorarioService");

/**
 * Controller para gerenciamento de Grade de Horários de Trabalho e Bloqueios de Agenda.
 * Garante segregação de acesso: psicólogos gerenciam apenas sua própria grade/bloqueios,
 * enquanto administradores podem gerenciar qualquer profissional.
 */
class HorarioController {
  // ============================================================
  // GRADE DE HORÁRIOS DE TRABALHO
  // ============================================================

  static async listarHorarios(req, res, next) {
    try {
      const psicologoId =
        req.params.psicologoId ||
        req.query.psicologoId ||
        req.usuario?.psicologoId;

      if (!psicologoId) {
        return res.status(400).json({
          success: false,
          error: {
            message: "ID do psicólogo é obrigatório para listar horários.",
            statusCode: 400,
          },
        });
      }

      const horarios = await HorarioService.listarHorarios(psicologoId);
      res.status(200).json({
        success: true,
        dados: horarios,
      });
    } catch (error) {
      next(error);
    }
  }

  static async criarHorario(req, res, next) {
    try {
      const payload = { ...req.body };

      // Psicólogo autenticado só pode criar horários para si mesmo
      if (
        req.usuario &&
        req.usuario.perfil === "Psicologo" &&
        req.usuario.psicologoId
      ) {
        payload.psicologoId = req.usuario.psicologoId;
      }

      const horario = await HorarioService.criarHorario(payload);
      res.status(201).json({
        success: true,
        data: horario,
      });
    } catch (error) {
      next(error);
    }
  }

  static async atualizarHorario(req, res, next) {
    try {
      const psicologoId =
        req.usuario?.perfil === "Psicologo" && req.usuario?.psicologoId
          ? req.usuario.psicologoId
          : req.body.psicologoId || req.query.psicologoId;

      const horario = await HorarioService.atualizarHorario(
        req.params.id,
        psicologoId,
        req.body,
      );
      res.status(200).json({
        success: true,
        data: horario,
      });
    } catch (error) {
      next(error);
    }
  }

  static async removerHorario(req, res, next) {
    try {
      const psicologoId =
        req.usuario?.perfil === "Psicologo" && req.usuario?.psicologoId
          ? req.usuario.psicologoId
          : req.query.psicologoId || req.body?.psicologoId;

      const resultado = await HorarioService.removerHorario(
        req.params.id,
        psicologoId,
      );
      res.status(200).json({
        success: true,
        ...resultado,
      });
    } catch (error) {
      next(error);
    }
  }

  // ============================================================
  // BLOQUEIOS DE AGENDA (FÉRIAS, FERIADOS, INDISPONIBILIDADE)
  // ============================================================

  static async listarBloqueios(req, res, next) {
    try {
      const psicologoId =
        req.params.psicologoId ||
        req.query.psicologoId ||
        req.usuario?.psicologoId;

      if (!psicologoId) {
        return res.status(400).json({
          success: false,
          error: {
            message: "ID do psicólogo é obrigatório para listar bloqueios.",
            statusCode: 400,
          },
        });
      }

      const { de, ate } = req.query;
      const bloqueios = await HorarioService.listarBloqueios(psicologoId, {
        de,
        ate,
      });
      res.status(200).json({
        success: true,
        dados: bloqueios,
      });
    } catch (error) {
      next(error);
    }
  }

  static async criarBloqueio(req, res, next) {
    try {
      const payload = { ...req.body };

      // Psicólogo autenticado só pode bloquear sua própria agenda
      if (
        req.usuario &&
        req.usuario.perfil === "Psicologo" &&
        req.usuario.psicologoId
      ) {
        payload.psicologoId = req.usuario.psicologoId;
      }

      const bloqueio = await HorarioService.criarBloqueio(
        payload,
        req.usuario?.id,
      );
      res.status(201).json({
        success: true,
        data: bloqueio,
      });
    } catch (error) {
      next(error);
    }
  }

  static async removerBloqueio(req, res, next) {
    try {
      const resultado = await HorarioService.removerBloqueio(
        req.params.id,
        req.usuario,
      );
      res.status(200).json({
        success: true,
        ...resultado,
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = HorarioController;
