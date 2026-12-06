const mongoose = require("mongoose");
const Psicologo = require("../models/Psicologo");

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

class PsicologoService {
  static async criarPsicologo(dados) {
    if (!dados.nome || !dados.crp || !dados.email || !dados.telefone) {
      const error = new Error(
        "Nome, CRP, e-mail e telefone são obrigatórios para cadastrar um psicólogo.",
      );
      error.statusCode = 400;
      throw error;
    }

    const crpLimpo = dados.crp.trim();
    const emailLimpo = dados.email.trim().toLowerCase();

    const [existenteCrp, existenteEmail] = await Promise.all([
      Psicologo.findOne({ crp: crpLimpo }),
      Psicologo.findOne({ email: emailLimpo }),
    ]);

    if (existenteCrp) {
      const error = new Error(
        "Já existe um psicólogo cadastrado com este CRP.",
      );
      error.statusCode = 409;
      throw error;
    }

    if (existenteEmail) {
      const error = new Error(
        "Já existe um psicólogo cadastrado com este e-mail.",
      );
      error.statusCode = 409;
      throw error;
    }

    const novoPsicologo = new Psicologo({
      ...dados,
      crp: crpLimpo,
      email: emailLimpo,
    });

    return await novoPsicologo.save();
  }

  static async listarPsicologos({ busca, status, page = 1, limit = 20 } = {}) {
    const filtro = {};

    if (status) {
      filtro.status = status;
    }

    if (busca && typeof busca === "string" && busca.trim()) {
      const regex = new RegExp(escapeRegex(busca.trim()), "i");
      filtro.$or = [
        { nome: regex },
        { crp: regex },
        { email: regex },
        { especialidades: regex },
      ];
    }

    const paginaNum = Math.max(1, parseInt(page, 10) || 1);
    const limiteNumerico = Math.max(1, Math.min(100, parseInt(limit, 10) || 20));
    const skip = (paginaNum - 1) * limiteNumerico;

    const [total, psicologos] = await Promise.all([
      Psicologo.countDocuments(filtro),
      Psicologo.find(filtro).sort({ nome: 1 }).skip(skip).limit(limiteNumerico),
    ]);

    return {
      total,
      pagina: paginaNum,
      limite: limiteNumerico,
      totalPaginas: Math.ceil(total / limiteNumerico),
      dados: psicologos,
    };
  }

  static async buscarPorId(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      const error = new Error("ID de psicólogo inválido.");
      error.statusCode = 400;
      throw error;
    }

    const psicologo = await Psicologo.findById(id);
    if (!psicologo) {
      const error = new Error("Psicólogo não encontrado.");
      error.statusCode = 404;
      throw error;
    }

    return psicologo;
  }

  static async atualizarPsicologo(id, dados) {
    const psicologo = await this.buscarPorId(id);

    if (dados.crp) {
      const crpLimpo = dados.crp.trim();
      const outroComCrp = await Psicologo.findOne({
        crp: crpLimpo,
        _id: { $ne: id },
      });
      if (outroComCrp) {
        const error = new Error(
          "Já existe outro psicólogo cadastrado com este CRP.",
        );
        error.statusCode = 409;
        throw error;
      }
      dados.crp = crpLimpo;
    }

    if (dados.email) {
      const emailLimpo = dados.email.trim().toLowerCase();
      const outroComEmail = await Psicologo.findOne({
        email: emailLimpo,
        _id: { $ne: id },
      });
      if (outroComEmail) {
        const error = new Error(
          "Já existe outro psicólogo cadastrado com este e-mail.",
        );
        error.statusCode = 409;
        throw error;
      }
      dados.email = emailLimpo;
    }

    Object.assign(psicologo, dados);
    return await psicologo.save();
  }

  static async desativarPsicologo(id) {
    const psicologo = await this.buscarPorId(id);
    psicologo.status = "Inativo";
    await psicologo.save();
    return { message: "Psicólogo desativado com sucesso.", id };
  }
}

module.exports = PsicologoService;
