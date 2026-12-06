const HorarioTrabalho = require("../models/HorarioTrabalho");
const BloqueioAgenda = require("../models/BloqueioAgenda");
const Psicologo = require("../models/Psicologo");

// ============================================================
// HELPERS INTERNOS
// ============================================================

/**
 * Converte string "HH:MM" em minutos desde meia-noite.
 */
function horaParaMinutos(hora) {
  const [h, m] = hora.split(":").map(Number);
  return h * 60 + m;
}

/**
 * Verifica se um intervalo [inicio, fim] está dentro do horário de trabalho
 * do psicólogo para aquele dia da semana.
 * @param {ObjectId} psicologoId
 * @param {Date} dataHoraInicio - UTC
 * @param {Date} dataHoraFim    - UTC
 * @returns {{ dentro: boolean, horarios: Array }}
 */
async function verificarDentroHorarioTrabalho(
  psicologoId,
  dataHoraInicio,
  dataHoraFim
) {
  // Dia da semana e hora/minuto baseados no UTC
  const diaSemana = dataHoraInicio.getUTCDay();
  const inicioMin =
    dataHoraInicio.getUTCHours() * 60 + dataHoraInicio.getUTCMinutes();
  const diffMin = Math.round(
    (dataHoraFim.getTime() - dataHoraInicio.getTime()) / 60000
  );
  const fimMin = inicioMin + diffMin;

  const horarios = await HorarioTrabalho.find({
    psicologo: psicologoId,
    diasSemana: diaSemana,
    ativo: true,
  }).lean();

  if (!horarios.length) {
    // Sem grade definida → permissivo (compatibilidade retroativa)
    return { dentro: true, horarios: [] };
  }

  const encaixa = horarios.some((h) => {
    const gradeInicio = horaParaMinutos(h.horaInicio);
    const gradeFim = horaParaMinutos(h.horaFim);
    return inicioMin >= gradeInicio && fimMin <= gradeFim;
  });

  return { dentro: encaixa, horarios };
}

/**
 * Verifica se o intervalo [dataHoraInicio, dataHoraFim] colide com
 * algum bloqueio ativo do psicólogo.
 */
async function verificarBloqueio(psicologoId, dataHoraInicio, dataHoraFim) {
  const bloqueio = await BloqueioAgenda.findOne({
    psicologo: psicologoId,
    dataInicio: { $lt: dataHoraFim },
    dataFim: { $gt: dataHoraInicio },
  }).lean();

  return bloqueio || null;
}

// ============================================================
// SERVIÇOS DE HORÁRIO DE TRABALHO
// ============================================================

/**
 * Lista todos os horários de trabalho de um psicólogo.
 */
async function listarHorarios(psicologoId) {
  return HorarioTrabalho.find({ psicologo: psicologoId }).sort({
    diasSemana: 1,
    horaInicio: 1,
  });
}

/**
 * Cria um novo bloco de horário de trabalho.
 * Valida que horaFim > horaInicio e que o psicólogo existe.
 */
async function criarHorario(dados) {
  const { psicologoId, diasSemana, horaInicio, horaFim } = dados;

  const psico = await Psicologo.findById(psicologoId);
  if (!psico) {
    const err = new Error("Psicólogo não encontrado.");
    err.statusCode = 404;
    throw err;
  }

  if (horaParaMinutos(horaFim) <= horaParaMinutos(horaInicio)) {
    const err = new Error("Hora de fim deve ser posterior à hora de início.");
    err.statusCode = 400;
    throw err;
  }

  const horario = await HorarioTrabalho.create({
    psicologo: psicologoId,
    diasSemana,
    horaInicio,
    horaFim,
  });

  return horario;
}

/**
 * Atualiza um bloco de horário de trabalho existente.
 */
async function atualizarHorario(horarioId, psicologoId, dados) {
  const { diasSemana, horaInicio, horaFim, ativo } = dados;

  const horario = await HorarioTrabalho.findOne({
    _id: horarioId,
    psicologo: psicologoId,
  });

  if (!horario) {
    const err = new Error("Horário não encontrado ou não pertence ao psicólogo.");
    err.statusCode = 404;
    throw err;
  }

  const novoInicio = horaInicio || horario.horaInicio;
  const novoFim = horaFim || horario.horaFim;

  if (horaParaMinutos(novoFim) <= horaParaMinutos(novoInicio)) {
    const err = new Error("Hora de fim deve ser posterior à hora de início.");
    err.statusCode = 400;
    throw err;
  }

  if (diasSemana !== undefined) horario.diasSemana = diasSemana;
  if (horaInicio !== undefined) horario.horaInicio = novoInicio;
  if (horaFim !== undefined) horario.horaFim = novoFim;
  if (ativo !== undefined) horario.ativo = ativo;

  return horario.save();
}

/**
 * Remove um horário de trabalho (hard delete — não afeta agendamentos).
 */
async function removerHorario(horarioId, psicologoId) {
  const horario = await HorarioTrabalho.findOneAndDelete({
    _id: horarioId,
    psicologo: psicologoId,
  });

  if (!horario) {
    const err = new Error("Horário não encontrado ou não pertence ao psicólogo.");
    err.statusCode = 404;
    throw err;
  }

  return { mensagem: "Horário removido com sucesso." };
}

// ============================================================
// SERVIÇOS DE BLOQUEIO DE AGENDA
// ============================================================

/**
 * Lista bloqueios de um psicólogo (opcionalmente filtrados por data).
 */
async function listarBloqueios(psicologoId, { de, ate } = {}) {
  const filtro = { psicologo: psicologoId };

  if (de || ate) {
    const range = {};
    if (de && !isNaN(new Date(de).getTime())) range.$gte = new Date(de);
    if (ate && !isNaN(new Date(ate).getTime())) range.$lte = new Date(ate);
    if (Object.keys(range).length > 0) {
      filtro.dataInicio = range;
    }
  }

  return BloqueioAgenda.find(filtro).sort({ dataInicio: 1 });
}

/**
 * Cria um bloqueio de agenda para um psicólogo.
 * Verifica se o psicólogo existe e se dataFim > dataInicio.
 */
async function criarBloqueio(dados, usuarioId) {
  const { psicologoId, dataInicio, dataFim, motivo } = dados;

  const psico = await Psicologo.findById(psicologoId);
  if (!psico) {
    const err = new Error("Psicólogo não encontrado.");
    err.statusCode = 404;
    throw err;
  }

  const inicio = new Date(dataInicio);
  const fim = new Date(dataFim);

  if (fim <= inicio) {
    const err = new Error("Data de fim deve ser posterior à data de início.");
    err.statusCode = 400;
    throw err;
  }

  const bloqueio = await BloqueioAgenda.create({
    psicologo: psicologoId,
    dataInicio: inicio,
    dataFim: fim,
    motivo: motivo || "Indisponibilidade",
    criadoPor: usuarioId,
  });

  return bloqueio;
}

/**
 * Remove um bloqueio de agenda.
 */
async function removerBloqueio(bloqueioId) {
  const bloqueio = await BloqueioAgenda.findByIdAndDelete(bloqueioId);

  if (!bloqueio) {
    const err = new Error("Bloqueio não encontrado.");
    err.statusCode = 404;
    throw err;
  }

  return { mensagem: "Bloqueio removido com sucesso." };
}

// ============================================================
// EXPORTS — incluindo helpers para AgendamentoService usar
// ============================================================

module.exports = {
  // Helpers (usados por AgendamentoService)
  verificarDentroHorarioTrabalho,
  verificarBloqueio,
  // Horários de trabalho
  listarHorarios,
  criarHorario,
  atualizarHorario,
  removerHorario,
  // Bloqueios
  listarBloqueios,
  criarBloqueio,
  removerBloqueio,
};

