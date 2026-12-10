const AgendamentoService = require("../services/AgendamentoService");
const LembreteService = require("../services/LembreteService");

class AgendamentoController {
  static async criar(req, res, next) {
    try {
      const agendamento = await AgendamentoService.criarAgendamento(req.body);
      res.status(201).json({
        success: true,
        data: agendamento,
      });
    } catch (error) {
      next(error);
    }
  }

  static async criarRecorrente(req, res, next) {
    try {
      const resultado = await AgendamentoService.criarAgendamentoRecorrente(
        req.body,
      );
      res.status(201).json({
        success: true,
        data: resultado,
      });
    } catch (error) {
      next(error);
    }
  }

  static async listar(req, res, next) {
    try {
      let { psicologoId, pacienteId, status, dataInicio, dataFim, page, limit } = req.query;

      // Segregação por perfil: se o usuário logado for Psicólogo com psicologoId vinculado, limita à sua própria agenda
      if (req.usuario && req.usuario.perfil === "Psicologo" && req.usuario.psicologoId) {
        psicologoId = req.usuario.psicologoId;
      }

      const resultado = await AgendamentoService.listarAgendamentos({
        psicologoId,
        pacienteId,
        status,
        dataInicio,
        dataFim,
        page,
        limit,
      });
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
      const agendamento = await AgendamentoService.buscarPorId(req.params.id);
      res.status(200).json({
        success: true,
        data: agendamento,
      });
    } catch (error) {
      next(error);
    }
  }

  static async atualizar(req, res, next) {
    try {
      const agendamento = await AgendamentoService.atualizarAgendamento(req.params.id, req.body);
      res.status(200).json({
        success: true,
        data: agendamento,
      });
    } catch (error) {
      next(error);
    }
  }

  static async cancelar(req, res, next) {
    try {
      const { motivo, forcar } = req.body || {};
      const ignorarTolerancia =
        req.usuario?.perfil === "Admin" && Boolean(forcar);
      const agendamento = await AgendamentoService.cancelarAgendamento(
        req.params.id,
        motivo,
        { ignorarTolerancia },
      );
      res.status(200).json({
        success: true,
        message: "Agendamento cancelado com sucesso.",
        data: agendamento,
      });
    } catch (error) {
      next(error);
    }
  }

  static async relatorio(req, res, next) {
    try {
      let { dataInicio, dataFim, psicologoId } = req.query;

      if (req.usuario && req.usuario.perfil === "Psicologo" && req.usuario.psicologoId) {
        psicologoId = req.usuario.psicologoId;
      }

      const relatorio = await AgendamentoService.obterRelatorio({
        dataInicio,
        dataFim,
        psicologoId,
      });
      res.status(200).json({
        success: true,
        data: relatorio,
      });
    } catch (error) {
      next(error);
    }
  }

  static async dispararLembretes(req, res, next) {
    try {
      const resultado = await LembreteService.processarLembretesPendentes();
      res.status(200).json({
        success: true,
        data: resultado,
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = AgendamentoController;

