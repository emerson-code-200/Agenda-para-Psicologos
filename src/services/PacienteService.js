const mongoose = require("mongoose");
const Paciente = require("../models/Paciente");

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

class PacienteService {
  static async criarPaciente(dados) {
    if (!dados.nome || !dados.telefone) {
      const error = new Error("Nome e telefone são obrigatórios para cadastrar um paciente.");
      error.statusCode = 400;
      throw error;
    }

    if (dados.cpf) {
      const cpfLimpo = dados.cpf.replace(/\D/g, "");
      const pacienteExistente = await Paciente.findOne({ cpf: cpfLimpo });
      if (pacienteExistente) {
        const error = new Error("Já existe um paciente cadastrado com este CPF.");
        error.statusCode = 409;
        throw error;
      }
      dados.cpf = cpfLimpo;
    }

    const novoPaciente = new Paciente(dados);
    return await novoPaciente.save();
  }

  static async listarPacientes({ busca, status, page = 1, limit = 20 } = {}) {
    const filtro = {};

    if (status) {
      filtro.status = status;
    }

    if (busca && typeof busca === "string" && busca.trim()) {
      const regex = new RegExp(escapeRegex(busca.trim()), "i");
      filtro.$or = [{ nome: regex }, { email: regex }, { cpf: regex }, { telefone: regex }];
    }

    const paginaNum = Math.max(1, parseInt(page, 10) || 1);
    const limiteNumerico = Math.max(1, Math.min(100, parseInt(limit, 10) || 20));
    const skip = (paginaNum - 1) * limiteNumerico;

    const [total, pacientes] = await Promise.all([
      Paciente.countDocuments(filtro),
      Paciente.find(filtro).sort({ nome: 1 }).skip(skip).limit(limiteNumerico),
    ]);

    return {
      total,
      pagina: paginaNum,
      limite: limiteNumerico,
      totalPaginas: Math.ceil(total / limiteNumerico),
      dados: pacientes,
    };
  }

  static async buscarPorId(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      const error = new Error("ID de paciente inválido.");
      error.statusCode = 400;
      throw error;
    }

    const paciente = await Paciente.findById(id);
    if (!paciente) {
      const error = new Error("Paciente não encontrado.");
      error.statusCode = 404;
      throw error;
    }

    return paciente;
  }

  static async atualizarPaciente(id, dados) {
    const paciente = await this.buscarPorId(id);

    if (dados.cpf) {
      const cpfLimpo = dados.cpf.replace(/\D/g, "");
      const outroPacienteComCpf = await Paciente.findOne({
        cpf: cpfLimpo,
        _id: { $ne: id },
      });
      if (outroPacienteComCpf) {
        const error = new Error("Já existe outro paciente cadastrado com este CPF.");
        error.statusCode = 409;
        throw error;
      }
      dados.cpf = cpfLimpo;
    }

    Object.assign(paciente, dados);
    return await paciente.save();
  }

  static async deletarPaciente(id) {
    const paciente = await this.buscarPorId(id);
    // Soft delete: muda status para Arquivado
    paciente.status = "Arquivado";
    await paciente.save();
    return { message: "Paciente arquivado com sucesso.", id };
  }
}

module.exports = PacienteService;
