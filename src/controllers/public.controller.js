const Psicologo = require("../models/Psicologo");
const HorarioService = require("../services/HorarioService");
const AgendamentoService = require("../services/AgendamentoService");

/**
 * Controller público para o Portal de Auto-Agendamento do Paciente.
 * Expõe apenas informações públicas seguras (LGPD) e submete pré-agendamentos
 * sujeitos à validação completa de conflitos, grade e intervalo mínimo de 10 min.
 */
class PublicController {
  /**
   * Lista psicólogos ativos (somente campos públicos: nome, CRP, especialidades).
   */
  static async listarPsicologos(req, res, next) {
    try {
      const psicologos = await Psicologo.find({ status: "Ativo" })
        .select("nome crp especialidades intervaloMinutos")
        .sort({ nome: 1 })
        .lean();

      res.status(200).json({
        success: true,
        dados: psicologos,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Retorna os horários vagos de um psicólogo em uma data (YYYY-MM-DD).
   */
  static async consultarDisponibilidade(req, res, next) {
    try {
      const { psicologoId, data, duracao } = req.query;
      const slots = await HorarioService.calcularSlotsDisponiveis({
        psicologoId,
        data,
        duracaoMinutos: duracao ? Number(duracao) : 50,
      });

      res.status(200).json({
        success: true,
        data,
        psicologoId,
        slots,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Realiza o pré-agendamento público de um paciente (status inicial "Agendado").
   */
  static async preAgendar(req, res, next) {
    try {
      const {
        psicologoId,
        pacienteNome,
        pacienteTelefone,
        pacienteEmail,
        dataHoraInicio,
        dataHoraFim,
        tipoSessao,
        observacoes,
      } = req.body || {};

      if (!pacienteNome || !pacienteTelefone) {
        return res.status(400).json({
          success: false,
          error: {
            message:
              "Nome completo e telefone são obrigatórios para o pré-agendamento.",
            statusCode: 400,
          },
        });
      }

      const agendamento = await AgendamentoService.criarAgendamento({
        psicologoId,
        pacienteNome,
        pacienteTelefone,
        pacienteEmail,
        dataHoraInicio,
        dataHoraFim,
        tipoSessao: tipoSessao === "Online" ? "Online" : "Presencial",
        observacoes: observacoes || "Pré-agendamento via Portal do Paciente",
        status: "Agendado",
        origem: "PortalPaciente",
      });

      res.status(201).json({
        success: true,
        message:
          "Pré-agendamento realizado com sucesso! Nossa equipe confirmará sua consulta em breve.",
        data: {
          id: agendamento._id,
          dataHoraInicio: agendamento.dataHoraInicio,
          dataHoraFim: agendamento.dataHoraFim,
          tipoSessao: agendamento.tipoSessao,
          status: agendamento.status,
          linkVideoconferencia: agendamento.linkVideoconferencia || "",
        },
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = PublicController;
