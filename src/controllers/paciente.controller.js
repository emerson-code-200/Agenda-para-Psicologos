const PacienteService = require("../services/PacienteService");

class PacienteController {
  static async criar(req, res, next) {
    try {
      const paciente = await PacienteService.criarPaciente(req.body);
      res.status(201).json({
        success: true,
        data: paciente,
      });
    } catch (error) {
      next(error);
    }
  }

  static async listar(req, res, next) {
    try {
      const { busca, status, page, limit } = req.query;
      const resultado = await PacienteService.listarPacientes({ busca, status, page, limit });

      // LGPD: Oculta anotações médicas confidenciais para o perfil de Recepcionista
      if (req.usuario && req.usuario.perfil === "Recepcionista" && Array.isArray(resultado.dados)) {
        resultado.dados = resultado.dados.map((p) => {
          const obj = p.toObject ? p.toObject() : { ...p };
          delete obj.observacoesMedicas;
          return obj;
        });
      }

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
      const paciente = await PacienteService.buscarPorId(req.params.id);
      let data = paciente;

      // LGPD: Oculta anotações médicas confidenciais para o perfil de Recepcionista
      if (req.usuario && req.usuario.perfil === "Recepcionista" && paciente) {
        data = paciente.toObject ? paciente.toObject() : { ...paciente };
        delete data.observacoesMedicas;
      }

      res.status(200).json({
        success: true,
        data,
      });
    } catch (error) {
      next(error);
    }
  }

  static async atualizar(req, res, next) {
    try {
      const paciente = await PacienteService.atualizarPaciente(req.params.id, req.body);
      res.status(200).json({
        success: true,
        data: paciente,
      });
    } catch (error) {
      next(error);
    }
  }

  static async deletar(req, res, next) {
    try {
      const resultado = await PacienteService.deletarPaciente(req.params.id);
      res.status(200).json({
        success: true,
        ...resultado,
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = PacienteController;

