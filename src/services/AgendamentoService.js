const crypto = require("crypto");
const mongoose = require("mongoose");
const Agendamento = require("../models/Agendamento");
const Paciente = require("../models/Paciente");
const Psicologo = require("../models/Psicologo");
const {
  verificarDentroHorarioTrabalho,
  verificarBloqueio,
} = require("./HorarioService");

const INTERVALO_PADRAO_MINUTOS = 10;
const TOLERANCIA_CANCELAMENTO_PADRAO_HORAS = 24;

/**
 * Gera um link único e seguro de videoconferência (Jitsi Meet por padrão)
 * para sessões marcadas como Online quando nenhum link customizado é fornecido.
 */
function gerarLinkTeleconsulta() {
  const baseUrl = (
    process.env.TELECONSULTA_BASE_URL || "https://meet.jit.si"
  ).replace(/\/+$/, "");
  const codigoSala = crypto.randomBytes(8).toString("hex");
  return `${baseUrl}/AgendaPsi-${codigoSala}`;
}

class AgendamentoService {
  /**
   * Verifica se há conflito de horário para o psicólogo, considerando o intervalo mínimo obrigatório.
   * Suporta chamada com objeto ou argumentos posicionais.
   */
  static async verificarConflitoComIntervalo(param1, param2, param3, param4, param5) {
    let psicologoId;
    let dataInicio;
    let dataFim;
    let agendamentoIdIgnorar = null;
    let intervaloMinutos = INTERVALO_PADRAO_MINUTOS;

    if (param1 && typeof param1 === "object" && !(param1 instanceof Date)) {
      psicologoId = param1.psicologoId || param1.psicologo;
      dataInicio = new Date(param1.dataInicio || param1.dataHoraInicio);
      dataFim = new Date(param1.dataFim || param1.dataHoraFim);
      agendamentoIdIgnorar = param1.agendamentoIdIgnorar || param1.ignoreId || null;
      if (param1.intervaloMinutos !== undefined) {
        intervaloMinutos = param1.intervaloMinutos;
      }
    } else {
      psicologoId = param1;
      dataInicio = new Date(param2);
      dataFim = new Date(param3);
      agendamentoIdIgnorar = param4 || null;
      if (param5 !== undefined) {
        intervaloMinutos = param5;
      }
    }

    if (!psicologoId) {
      throw new Error("ID do psicólogo é obrigatório para verificar conflitos.");
    }

    const intervaloMs = intervaloMinutos * 60 * 1000;
    const limiteSuperior = new Date(dataFim.getTime() + intervaloMs);
    const limiteInferior = new Date(dataInicio.getTime() - intervaloMs);

    const filtro = {
      psicologo: psicologoId,
      status: { $ne: "Cancelado" },
      dataHoraInicio: { $lt: limiteSuperior },
      dataHoraFim: { $gt: limiteInferior },
    };

    if (agendamentoIdIgnorar) {
      filtro._id = { $ne: agendamentoIdIgnorar };
    }

    const agendamentoConflitante = await Agendamento.findOne(filtro);
    return Boolean(agendamentoConflitante);
  }

  /**
   * Verifica se o paciente possui outro agendamento no mesmo horário.
   */
  static async verificarConflitoPaciente({ pacienteId, dataInicio, dataFim, agendamentoIdIgnorar = null }) {
    const filtro = {
      paciente: pacienteId,
      status: { $ne: "Cancelado" },
      dataHoraInicio: { $lt: dataFim },
      dataHoraFim: { $gt: dataInicio },
    };

    if (agendamentoIdIgnorar) {
      filtro._id = { $ne: agendamentoIdIgnorar };
    }

    const conflito = await Agendamento.findOne(filtro);
    return Boolean(conflito);
  }

  /**
   * Cria um novo agendamento com validação rigorosa e prevenção de conflitos.
   */
  static async criarAgendamento(dados) {
    const psicologoId = dados.psicologoId || dados.psicologo;
    let pacienteId = dados.pacienteId || dados.paciente;
    const rawInicio = dados.dataInicio || dados.dataHoraInicio;
    const rawFim = dados.dataFim || dados.dataHoraFim;

    const temPacienteIdentificado = pacienteId || dados.pacienteNome || dados.nomePaciente;

    if (!psicologoId || !temPacienteIdentificado || !rawInicio || !rawFim) {
      const error = new Error("Psicólogo, paciente, data/hora de início e término são obrigatórios.");
      error.statusCode = 400;
      throw error;
    }

    let pacNome = dados.pacienteNome || dados.nomePaciente || "";
    let pacTel = dados.pacienteTelefone || dados.telefone || "";
    let pacEmail = dados.pacienteEmail || dados.email || "";

    if (!pacienteId && pacNome) {
      const emailLimpo = pacEmail ? pacEmail.trim().toLowerCase() : undefined;
      let pacienteEncontrado = null;
      if (emailLimpo) {
        pacienteEncontrado = await Paciente.findOne({ email: emailLimpo });
      } else if (pacTel && pacTel !== "Não informado") {
        pacienteEncontrado = await Paciente.findOne({ telefone: pacTel.trim() });
      }

      if (pacienteEncontrado) {
        pacienteId = pacienteEncontrado._id;
        pacNome = pacienteEncontrado.nome;
        pacTel = pacienteEncontrado.telefone;
        pacEmail = pacienteEncontrado.email || "";
      } else {
        const novoPac = await Paciente.create({
          nome: pacNome.trim(),
          telefone: pacTel.trim() || "(00) 00000-0000",
          email: emailLimpo,
        });
        pacienteId = novoPac._id;
      }
    }

    const dataInicio = new Date(rawInicio);
    const dataFim = new Date(rawFim);

    if (isNaN(dataInicio.getTime()) || isNaN(dataFim.getTime())) {
      const error = new Error("Data e horário informados são inválidos.");
      error.statusCode = 400;
      throw error;
    }

    if (dataFim <= dataInicio) {
      const error = new Error("O horário de término deve ser posterior ao horário de início.");
      error.statusCode = 400;
      throw error;
    }

    // Verificação: horário dentro da grade de trabalho do psicólogo
    const { dentro, horarios } = await verificarDentroHorarioTrabalho(psicologoId, dataInicio, dataFim);
    if (!dentro) {
      const error = new Error(
        "Horário fora da grade de atendimento do psicólogo. Verifique os dias e horários disponíveis."
      );
      error.statusCode = 409;
      throw error;
    }

    // Verificação: psicólogo não está em período de bloqueio
    const bloqueio = await verificarBloqueio(psicologoId, dataInicio, dataFim);
    if (bloqueio) {
      const error = new Error(
        `Psicólogo indisponível neste período: ${bloqueio.motivo || "Bloqueio de agenda"}.`
      );
      error.statusCode = 409;
      throw error;
    }

    // Validação de intervalo e conflito para o psicólogo
    const temConflitoPsicologo = await AgendamentoService.verificarConflitoComIntervalo({
      psicologoId,
      dataInicio,
      dataFim,
      intervaloMinutos: dados.intervaloMinutos ?? INTERVALO_PADRAO_MINUTOS,
    });

    if (temConflitoPsicologo) {
      const error = new Error(
        "Horário indisponível: deve haver um intervalo mínimo de 10 minutos entre as consultas do psicólogo."
      );
      error.statusCode = 409;
      throw error;
    }

    // Validação de conflito para o paciente (se informado)
    if (pacienteId) {
      const temConflitoPaciente = await AgendamentoService.verificarConflitoPaciente({
        pacienteId,
        dataInicio,
        dataFim,
      });

      if (temConflitoPaciente) {
        const error = new Error("Paciente já possui um agendamento conflitante neste horário.");
        error.statusCode = 409;
        throw error;
      }
    }

    const tipoSessao = dados.tipoSessao || "Presencial";
    const linkVideo =
      dados.linkVideoconferencia && dados.linkVideoconferencia.trim()
        ? dados.linkVideoconferencia.trim()
        : tipoSessao === "Online"
          ? gerarLinkTeleconsulta()
          : "";

    const novoAgendamento = new Agendamento({
      psicologo: psicologoId,
      paciente: pacienteId || null,
      pacienteNome: pacNome,
      pacienteTelefone: pacTel,
      pacienteEmail: pacEmail,
      dataHoraInicio: dataInicio,
      dataHoraFim: dataFim,
      status: dados.status || "Agendado",
      tipoSessao,
      valorSessao: dados.valorSessao !== undefined ? dados.valorSessao : 0,
      pago: Boolean(dados.pago),
      observacoes: dados.observacoes || "",
      linkVideoconferencia: linkVideo,
      recorrenciaId: dados.recorrenciaId || null,
      recorrenciaFrequencia: dados.recorrenciaFrequencia || "Nenhuma",
      origem: dados.origem || "Interno",
    });

    return await novoAgendamento.save();
  }

  /**
   * Cria uma série de agendamentos recorrentes (Semanal ou Quinzenal).
   * Valida todas as ocorrências contra grade, bloqueios, conflitos e buffer de 10 min.
   */
  static async criarAgendamentoRecorrente(dados) {
    const frequencia = dados.frequencia || dados.recorrenciaFrequencia;
    if (!["Semanal", "Quinzenal"].includes(frequencia)) {
      const error = new Error(
        "Frequência de recorrência inválida. Utilize 'Semanal' ou 'Quinzenal'.",
      );
      error.statusCode = 400;
      throw error;
    }

    const quantidade = parseInt(dados.quantidadeSessoes, 10);
    if (isNaN(quantidade) || quantidade < 2 || quantidade > 52) {
      const error = new Error(
        "A quantidade de sessões recorrentes deve estar entre 2 e 52.",
      );
      error.statusCode = 400;
      throw error;
    }

    const rawInicio = dados.dataInicio || dados.dataHoraInicio;
    const rawFim = dados.dataFim || dados.dataHoraFim;
    const baseInicio = new Date(rawInicio);
    const baseFim = new Date(rawFim);

    if (isNaN(baseInicio.getTime()) || isNaN(baseFim.getTime())) {
      const error = new Error("Data e horário informados são inválidos.");
      error.statusCode = 400;
      throw error;
    }

    if (baseFim <= baseInicio) {
      const error = new Error(
        "O horário de término deve ser posterior ao horário de início.",
      );
      error.statusCode = 400;
      throw error;
    }

    const diasPasso = frequencia === "Semanal" ? 7 : 14;
    const passoMs = diasPasso * 24 * 60 * 60 * 1000;
    const recorrenciaId = crypto.randomUUID
      ? crypto.randomUUID()
      : crypto.randomBytes(16).toString("hex");
    const pularConflitos = Boolean(dados.pularConflitos);

    const agendamentosCriados = [];
    const conflitosIgnorados = [];

    for (let i = 0; i < quantidade; i++) {
      const ocorrenciaInicio = new Date(baseInicio.getTime() + i * passoMs);
      const ocorrenciaFim = new Date(baseFim.getTime() + i * passoMs);

      try {
        const criado = await AgendamentoService.criarAgendamento({
          ...dados,
          dataHoraInicio: ocorrenciaInicio,
          dataHoraFim: ocorrenciaFim,
          dataInicio: ocorrenciaInicio,
          dataFim: ocorrenciaFim,
          recorrenciaId,
          recorrenciaFrequencia: frequencia,
        });
        agendamentosCriados.push(criado);
      } catch (err) {
        if (pularConflitos && err.statusCode === 409) {
          conflitosIgnorados.push({
            sessao: i + 1,
            dataHoraInicio: ocorrenciaInicio.toISOString(),
            motivo: err.message,
          });
        } else {
          throw err;
        }
      }
    }

    return {
      recorrenciaId,
      frequencia,
      totalSolicitado: quantidade,
      totalCriados: agendamentosCriados.length,
      agendamentos: agendamentosCriados,
      conflitosIgnorados,
    };
  }

  /**
   * Lista agendamentos com filtros, paginação e populate.
   */
  static async listarAgendamentos({
    psicologoId,
    pacienteId,
    status,
    dataInicio,
    dataFim,
    page = 1,
    limit = 20,
  } = {}) {
    const filtro = {};

    if (psicologoId && mongoose.Types.ObjectId.isValid(psicologoId)) filtro.psicologo = psicologoId;
    if (pacienteId && mongoose.Types.ObjectId.isValid(pacienteId)) filtro.paciente = pacienteId;
    if (status) filtro.status = status;

    if (dataInicio || dataFim) {
      const range = {};
      if (dataInicio && !isNaN(new Date(dataInicio).getTime())) range.$gte = new Date(dataInicio);
      if (dataFim && !isNaN(new Date(dataFim).getTime())) range.$lte = new Date(dataFim);
      if (Object.keys(range).length > 0) {
        filtro.dataHoraInicio = range;
      }
    }

    const paginaNum = Math.max(1, parseInt(page, 10) || 1);
    const limiteNumerico = Math.max(1, Math.min(1000, parseInt(limit, 10) || 20));
    const skip = (paginaNum - 1) * limiteNumerico;

    const [total, agendamentos] = await Promise.all([
      Agendamento.countDocuments(filtro),
      Agendamento.find(filtro)
        .populate("paciente", "nome telefone email cpf")
        .populate("psicologo", "nome crp email")
        .sort({ dataHoraInicio: 1 })
        .skip(skip)
        .limit(limiteNumerico),
    ]);

    return {
      total,
      pagina: paginaNum,
      limite: limiteNumerico,
      totalPaginas: Math.ceil(total / limiteNumerico),
      dados: agendamentos,
    };
  }

  /**
   * Busca um agendamento específico pelo ID.
   */
  static async buscarPorId(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      const error = new Error("ID de agendamento inválido.");
      error.statusCode = 400;
      throw error;
    }

    const agendamento = await Agendamento.findById(id)
      .populate("paciente", "nome telefone email cpf")
      .populate("psicologo", "nome crp email telefone");

    if (!agendamento) {
      const error = new Error("Agendamento não encontrado.");
      error.statusCode = 404;
      throw error;
    }

    return agendamento;
  }

  /**
   * Atualiza informações ou remarca um agendamento existente.
   */
  static async atualizarAgendamento(id, dados) {
    const agendamento = await this.buscarPorId(id);

    const currentPsicologoId = agendamento.psicologo?._id || agendamento.psicologo;
    const currentPacienteId = agendamento.paciente?._id || agendamento.paciente;

    const psicologoId = dados.psicologoId || dados.psicologo || currentPsicologoId;
    const pacienteId = dados.pacienteId || dados.paciente || currentPacienteId;
    const rawInicio = dados.dataInicio || dados.dataHoraInicio || agendamento.dataHoraInicio;
    const rawFim = dados.dataFim || dados.dataHoraFim || agendamento.dataHoraFim;

    const dataInicio = new Date(rawInicio);
    const dataFim = new Date(rawFim);

    if (isNaN(dataInicio.getTime()) || isNaN(dataFim.getTime())) {
      const error = new Error("Data e horário informados são inválidos.");
      error.statusCode = 400;
      throw error;
    }

    if (dataFim <= dataInicio) {
      const error = new Error("O horário de término deve ser posterior ao horário de início.");
      error.statusCode = 400;
      throw error;
    }

    // Se houve alteração de horários ou profissional, valida conflito e intervalo do psicólogo
    const alterouHorarioOuProfissional =
      dataInicio.getTime() !== agendamento.dataHoraInicio.getTime() ||
      dataFim.getTime() !== agendamento.dataHoraFim.getTime() ||
      String(psicologoId) !== String(currentPsicologoId);

    const alterouPaciente = String(pacienteId) !== String(currentPacienteId);

    if (alterouHorarioOuProfissional) {
      // Verificação: horário dentro da grade de trabalho do psicólogo
      const { dentro } = await verificarDentroHorarioTrabalho(
        psicologoId,
        dataInicio,
        dataFim
      );
      if (!dentro) {
        const error = new Error(
          "Horário fora da grade de atendimento do psicólogo. Verifique os dias e horários disponíveis."
        );
        error.statusCode = 409;
        throw error;
      }

      // Verificação: psicólogo não está em período de bloqueio
      const bloqueio = await verificarBloqueio(psicologoId, dataInicio, dataFim);
      if (bloqueio) {
        const error = new Error(
          `Psicólogo indisponível neste período: ${
            bloqueio.motivo || "Bloqueio de agenda"
          }.`
        );
        error.statusCode = 409;
        throw error;
      }

      const temConflitoPsicologo = await AgendamentoService.verificarConflitoComIntervalo({
        psicologoId,
        dataInicio,
        dataFim,
        agendamentoIdIgnorar: id,
        intervaloMinutos: dados.intervaloMinutos ?? INTERVALO_PADRAO_MINUTOS,
      });

      if (temConflitoPsicologo) {
        const error = new Error(
          "Horário indisponível: deve haver um intervalo mínimo de 10 minutos entre as consultas do psicólogo."
        );
        error.statusCode = 409;
        throw error;
      }
    }

    // Se houve alteração de horário ou troca de paciente, valida conflito de agenda do paciente
    if (pacienteId && (alterouHorarioOuProfissional || alterouPaciente)) {
      const temConflitoPaciente = await AgendamentoService.verificarConflitoPaciente({
        pacienteId,
        dataInicio,
        dataFim,
        agendamentoIdIgnorar: id,
      });

      if (temConflitoPaciente) {
        const error = new Error("Paciente já possui um agendamento conflitante neste horário.");
        error.statusCode = 409;
        throw error;
      }
    }

    agendamento.psicologo = psicologoId;
    agendamento.paciente = pacienteId;
    agendamento.dataHoraInicio = dataInicio;
    agendamento.dataHoraFim = dataFim;

    if (dados.status) agendamento.status = dados.status;
    if (dados.tipoSessao) agendamento.tipoSessao = dados.tipoSessao;
    if (dados.valorSessao !== undefined) agendamento.valorSessao = dados.valorSessao;
    if (dados.pago !== undefined) agendamento.pago = Boolean(dados.pago);
    if (dados.observacoes !== undefined) agendamento.observacoes = dados.observacoes;
    if (dados.linkVideoconferencia !== undefined) {
      agendamento.linkVideoconferencia = dados.linkVideoconferencia;
    } else if (
      agendamento.tipoSessao === "Online" &&
      !agendamento.linkVideoconferencia
    ) {
      // Gera automaticamente link Jitsi se a consulta passou para Online sem link
      agendamento.linkVideoconferencia = gerarLinkTeleconsulta();
    }

    return await agendamento.save();
  }

  /**
   * Cancela uma consulta informando o motivo.
   * Valida a tolerância mínima de antecedência (padrão 24h) quando aplicável,
   * permitindo exceção administrativa (opcoes.ignorarTolerancia = true).
   */
  static async cancelarAgendamento(id, motivo = "", opcoes = {}) {
    const agendamento = await this.buscarPorId(id);

    if (agendamento.status === "Cancelado") {
      const error = new Error("Este agendamento já está cancelado.");
      error.statusCode = 400;
      throw error;
    }

    const toleranciaHoras =
      opcoes.toleranciaHoras !== undefined
        ? Number(opcoes.toleranciaHoras)
        : Number(
            process.env.TOLERANCIA_CANCELAMENTO_HORAS ??
              TOLERANCIA_CANCELAMENTO_PADRAO_HORAS,
          );

    if (
      toleranciaHoras > 0 &&
      !opcoes.ignorarTolerancia &&
      agendamento.dataHoraInicio
    ) {
      const agoraMs = Date.now();
      const inicioMs = new Date(agendamento.dataHoraInicio).getTime();
      const antecedenciaMs = inicioMs - agoraMs;
      const toleranciaMs = toleranciaHoras * 60 * 60 * 1000;

      // Só aplica a regra para consultas futuras cuja antecedência seja menor que a tolerância
      if (antecedenciaMs > 0 && antecedenciaMs < toleranciaMs) {
        const error = new Error(
          `Cancelamento não permitido com menos de ${toleranciaHoras}h de antecedência. Solicite liberação a um administrador.`,
        );
        error.statusCode = 400;
        throw error;
      }
    }

    agendamento.status = "Cancelado";
    agendamento.motivoCancelamento = motivo;
    return await agendamento.save();
  }

  /**
   * Relatório com métricas do período para tomada de decisão gerencial.
   */
  static async obterRelatorio({ dataInicio, dataFim, psicologoId } = {}) {
    const match = {};
    if (psicologoId && mongoose.Types.ObjectId.isValid(psicologoId)) {
      match.psicologo = new mongoose.Types.ObjectId(psicologoId);
    }

    if (dataInicio || dataFim) {
      const range = {};
      if (dataInicio && !isNaN(new Date(dataInicio).getTime())) range.$gte = new Date(dataInicio);
      if (dataFim && !isNaN(new Date(dataFim).getTime())) range.$lte = new Date(dataFim);
      if (Object.keys(range).length > 0) {
        match.dataHoraInicio = range;
      }
    }

    const estatisticas = await Agendamento.aggregate([
      { $match: match },
      {
        $group: {
          _id: "$status",
          quantidade: { $sum: 1 },
          faturamentoTotal: { $sum: "$valorSessao" },
          totalPago: {
            $sum: {
              $cond: [{ $eq: ["$pago", true] }, "$valorSessao", 0],
            },
          },
        },
      },
    ]);

    const totalConsultas = estatisticas.reduce((acc, curr) => acc + curr.quantidade, 0);
    const faturamentoGeral = estatisticas.reduce((acc, curr) => acc + curr.faturamentoTotal, 0);
    const faturamentoRecebido = estatisticas.reduce((acc, curr) => acc + curr.totalPago, 0);

    return {
      totalConsultas,
      faturamentoGeral,
      faturamentoRecebido,
      distribuicaoPorStatus: estatisticas,
    };
  }
}

module.exports = AgendamentoService;
