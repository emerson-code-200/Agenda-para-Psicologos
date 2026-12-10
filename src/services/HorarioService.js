const mongoose = require("mongoose");
const HorarioTrabalho = require("../models/HorarioTrabalho");
const BloqueioAgenda = require("../models/BloqueioAgenda");
const Psicologo = require("../models/Psicologo");
const Agendamento = require("../models/Agendamento");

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

  const filtro = { _id: horarioId };
  if (psicologoId) {
    filtro.psicologo = psicologoId;
  }

  const horario = await HorarioTrabalho.findOne(filtro);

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
  const filtro = { _id: horarioId };
  if (psicologoId) {
    filtro.psicologo = psicologoId;
  }

  const horario = await HorarioTrabalho.findOneAndDelete(filtro);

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
async function removerBloqueio(bloqueioId, usuarioContexto = null) {
  const filtro = { _id: bloqueioId };
  if (
    usuarioContexto &&
    usuarioContexto.perfil === "Psicologo" &&
    usuarioContexto.psicologoId
  ) {
    filtro.psicologo = usuarioContexto.psicologoId;
  }

  const bloqueio = await BloqueioAgenda.findOneAndDelete(filtro);

  if (!bloqueio) {
    const err = new Error("Bloqueio não encontrado.");
    err.statusCode = 404;
    throw err;
  }

  return { mensagem: "Bloqueio removido com sucesso." };
}

/**
 * Calcula os horários livres (slots) de um psicólogo em uma data específica (YYYY-MM-DD em UTC).
 * Respeita:
 * - Grade de HorarioTrabalho (ou padrão 08:00-18:00 caso nenhuma grade esteja cadastrada)
 * - Bloqueios de agenda (BloqueioAgenda)
 * - Consultas já agendadas + intervalo mínimo obrigatório (buffer de 10 min por padrão)
 */
async function calcularSlotsDisponiveis({
  psicologoId,
  data,
  duracaoMinutos = 50,
  intervaloMinutos = null,
}) {
  if (!psicologoId || !mongoose.Types.ObjectId.isValid(psicologoId)) {
    const err = new Error("ID do psicólogo inválido.");
    err.statusCode = 400;
    throw err;
  }

  const psicologo = await Psicologo.findById(psicologoId).lean();
  if (!psicologo || psicologo.status !== "Ativo") {
    const err = new Error("Psicólogo não encontrado ou inativo.");
    err.statusCode = 404;
    throw err;
  }

  const dataBase = new Date(`${data}T00:00:00.000Z`);
  if (!data || isNaN(dataBase.getTime())) {
    const err = new Error("Data inválida. Utilize o formato YYYY-MM-DD.");
    err.statusCode = 400;
    throw err;
  }

  const diaSemana = dataBase.getUTCDay();
  const inicioDia = new Date(dataBase);
  const fimDia = new Date(dataBase.getTime() + 24 * 60 * 60 * 1000);
  const bufferMin =
    intervaloMinutos !== null && intervaloMinutos !== undefined
      ? Number(intervaloMinutos)
      : (psicologo.intervaloMinutos ?? 10);
  const duracao = Math.max(15, Math.min(240, Number(duracaoMinutos) || 50));

  // Busca todos os horários ativos do psicólogo para saber se ele tem grade personalizada
  const todosHorarios = await HorarioTrabalho.find({
    psicologo: psicologoId,
    ativo: true,
  }).lean();

  let turnosDoDia;
  if (todosHorarios.length === 0) {
    // Sem grade cadastrada: expediente padrão comercial (08:00 às 18:00 UTC)
    turnosDoDia = [{ horaInicio: "08:00", horaFim: "18:00" }];
  } else {
    turnosDoDia = todosHorarios.filter((h) => h.diasSemana.includes(diaSemana));
  }

  if (turnosDoDia.length === 0) {
    return [];
  }

  // Busca bloqueios e agendamentos ativos no dia
  const [bloqueios, agendamentos] = await Promise.all([
    BloqueioAgenda.find({
      psicologo: psicologoId,
      dataInicio: { $lt: fimDia },
      dataFim: { $gt: inicioDia },
    }).lean(),
    Agendamento.find({
      psicologo: psicologoId,
      status: { $ne: "Cancelado" },
      dataHoraInicio: { $lt: fimDia },
      dataHoraFim: { $gt: inicioDia },
    }).lean(),
  ]);

  const bufferMs = bufferMin * 60 * 1000;
  const passoMin = duracao + bufferMin;
  const slots = [];
  const agora = Date.now();

  for (const turno of turnosDoDia) {
    const inicioMin = horaParaMinutos(turno.horaInicio);
    const fimMin = horaParaMinutos(turno.horaFim);

    for (let cursor = inicioMin; cursor + duracao <= fimMin; cursor += passoMin) {
      const slotInicio = new Date(inicioDia.getTime() + cursor * 60 * 1000);
      const slotFim = new Date(slotInicio.getTime() + duracao * 60 * 1000);

      // Ignora horários que já passaram
      if (slotInicio.getTime() <= agora) continue;

      // Verifica colisão com bloqueios de agenda
      const colideBloqueio = bloqueios.some(
        (b) =>
          new Date(b.dataInicio) < slotFim && new Date(b.dataFim) > slotInicio,
      );
      if (colideBloqueio) continue;

      // Verifica colisão com agendamentos + buffer mínimo obrigatório
      const colideAgendamento = agendamentos.some((ag) => {
        const agInicio = new Date(ag.dataHoraInicio).getTime();
        const agFim = new Date(ag.dataHoraFim).getTime();
        return (
          agInicio < slotFim.getTime() + bufferMs &&
          agFim > slotInicio.getTime() - bufferMs
        );
      });
      if (colideAgendamento) continue;

      slots.push({
        inicio: slotInicio.toISOString(),
        fim: slotFim.toISOString(),
        horaLabel: `${String(Math.floor(cursor / 60)).padStart(2, "0")}:${String(cursor % 60).padStart(2, "0")}`,
      });
    }
  }

  return slots;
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
  // Bloqueios e Disponibilidade
  listarBloqueios,
  criarBloqueio,
  removerBloqueio,
  calcularSlotsDisponiveis,
};

