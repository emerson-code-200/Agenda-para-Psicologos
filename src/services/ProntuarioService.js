const mongoose = require("mongoose");
const Prontuario = require("../models/Prontuario");
const Paciente = require("../models/Paciente");
const Psicologo = require("../models/Psicologo");
const { criptografar, descriptografar } = require("../utils/crypto.util");

class ProntuarioService {
  /**
   * Registra uma nova evolução clínica com criptografia dos campos sensíveis (LGPD Art. 11).
   */
  static async criarEvolucao(dados) {
    const pacienteId = dados.pacienteId || dados.paciente;
    const psicologoId = dados.psicologoId || dados.psicologo;

    if (!pacienteId || !psicologoId) {
      const error = new Error("Paciente e psicólogo responsável são obrigatórios.");
      error.statusCode = 400;
      throw error;
    }

    if (!dados.titulo || dados.titulo.trim().length < 3) {
      const error = new Error("O título da evolução clínica deve conter pelo menos 3 caracteres.");
      error.statusCode = 400;
      throw error;
    }

    if (!dados.anotacoes || dados.anotacoes.trim().length === 0) {
      const error = new Error("As anotações clínicas da sessão não podem ficar vazias.");
      error.statusCode = 400;
      throw error;
    }

    // Validação de existência prévia
    const [pacienteExiste, psicologoExiste] = await Promise.all([
      Paciente.findById(pacienteId),
      Psicologo.findById(psicologoId),
    ]);

    if (!pacienteExiste) {
      const error = new Error("Paciente informado não encontrado.");
      error.statusCode = 404;
      throw error;
    }

    if (!psicologoExiste) {
      const error = new Error("Psicólogo informado não encontrado.");
      error.statusCode = 404;
      throw error;
    }

    const novaEvolucao = new Prontuario({
      paciente: pacienteId,
      psicologo: psicologoId,
      agendamento: dados.agendamentoId || dados.agendamento || null,
      dataHora: dados.dataHora ? new Date(dados.dataHora) : new Date(),
      titulo: dados.titulo.trim(),
      anotacoesCriptografadas: criptografar(dados.anotacoes),
      planoTerapeuticoCriptografado: dados.planoTerapeutico
        ? criptografar(dados.planoTerapeutico)
        : "",
      humorPaciente: dados.humorPaciente || "Estável",
      tipoSessao: dados.tipoSessao || "Presencial",
      tags: Array.isArray(dados.tags) ? dados.tags : [],
    });

    const salvo = await novaEvolucao.save();
    return this.formatarRetorno(salvo);
  }

  /**
   * Lista as evoluções clínicas de um determinado paciente com paginação e ordenação cronológica.
   */
  static async listarPorPaciente(pacienteId, { page = 1, limit = 20 } = {}) {
    if (!mongoose.Types.ObjectId.isValid(pacienteId)) {
      const error = new Error("ID do paciente informado é inválido.");
      error.statusCode = 400;
      throw error;
    }

    const filtro = { paciente: pacienteId };
    const paginaNum = Math.max(1, parseInt(page, 10) || 1);
    const limiteNumerico = Math.max(1, Math.min(100, parseInt(limit, 10) || 20));
    const skip = (paginaNum - 1) * limiteNumerico;

    const [total, evolucoes] = await Promise.all([
      Prontuario.countDocuments(filtro),
      Prontuario.find(filtro)
        .populate("psicologo", "nome crp email")
        .sort({ dataHora: -1 })
        .skip(skip)
        .limit(limiteNumerico),
    ]);

    return {
      total,
      pagina: paginaNum,
      limite: limiteNumerico,
      totalPaginas: Math.ceil(total / limiteNumerico),
      dados: evolucoes.map((e) => this.formatarRetorno(e)),
    };
  }

  /**
   * Busca uma evolução específica pelo ID e descriptografa seus registros.
   */
  static async buscarPorId(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      const error = new Error("ID do prontuário informado é inválido.");
      error.statusCode = 400;
      throw error;
    }

    const evolucao = await Prontuario.findById(id)
      .populate("paciente", "nome telefone email cpf")
      .populate("psicologo", "nome crp email");

    if (!evolucao) {
      const error = new Error("Registro de prontuário não encontrado.");
      error.statusCode = 404;
      throw error;
    }

    return this.formatarRetorno(evolucao);
  }

  /**
   * Atualiza uma evolução clínica existente.
   * Regra deontológica: somente o autor (psicólogo que registrou) ou Admin pode alterar.
   */
  static async atualizarEvolucao(id, dados, usuarioContexto = {}) {
    const evolucao = await Prontuario.findById(id);

    if (!evolucao) {
      const error = new Error("Registro de prontuário não encontrado.");
      error.statusCode = 404;
      throw error;
    }

    // Validação de autoria: psicólogo só pode alterar anotação criada por ele mesmo
    if (
      usuarioContexto.perfil === "Psicologo" &&
      usuarioContexto.psicologoId &&
      String(evolucao.psicologo) !== String(usuarioContexto.psicologoId)
    ) {
      const error = new Error(
        "Acesso negado: você só pode alterar registros de evolução clínica de sua própria autoria."
      );
      error.statusCode = 403;
      throw error;
    }

    if (dados.titulo) evolucao.titulo = dados.titulo.trim();
    if (dados.humorPaciente) evolucao.humorPaciente = dados.humorPaciente;
    if (dados.tipoSessao) evolucao.tipoSessao = dados.tipoSessao;
    if (dados.tags && Array.isArray(dados.tags)) evolucao.tags = dados.tags;

    if (dados.anotacoes !== undefined) {
      evolucao.anotacoesCriptografadas = criptografar(dados.anotacoes);
    }

    if (dados.planoTerapeutico !== undefined) {
      evolucao.planoTerapeuticoCriptografado = dados.planoTerapeutico
        ? criptografar(dados.planoTerapeutico)
        : "";
    }

    const salvo = await evolucao.save();
    return this.formatarRetorno(salvo);
  }

  /**
   * Utilitário interno para descriptografar os campos sensíveis antes de entregar a resposta HTTP.
   */
  static formatarRetorno(doc) {
    if (!doc) return null;
    const obj = doc.toObject ? doc.toObject() : { ...doc };

    obj.anotacoes = descriptografar(obj.anotacoesCriptografadas);
    obj.planoTerapeutico = descriptografar(obj.planoTerapeuticoCriptografado);

    // Remove as versões cifradas da carga de resposta final para evitar poluição
    delete obj.anotacoesCriptografadas;
    delete obj.planoTerapeuticoCriptografado;

    return obj;
  }
}

module.exports = ProntuarioService;

