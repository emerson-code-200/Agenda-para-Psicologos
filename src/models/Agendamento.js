const mongoose = require("mongoose");

const agendamentoSchema = new mongoose.Schema(
  {
    psicologo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Psicologo",
      required: [true, "O psicólogo é obrigatório para o agendamento"],
    },
    paciente: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Paciente",
      required: false,
    },
    pacienteNome: {
      type: String,
      trim: true,
      default: "",
    },
    pacienteTelefone: {
      type: String,
      trim: true,
      default: "",
    },
    pacienteEmail: {
      type: String,
      trim: true,
      default: "",
    },
    dataHoraInicio: {
      type: Date,
      required: [
        true,
        "A data e horário de início da consulta são obrigatórios",
      ],
    },
    dataHoraFim: {
      type: Date,
      required: [
        true,
        "A data e horário de término da consulta são obrigatórios",
      ],
    },
    status: {
      type: String,
      enum: ["Agendado", "Confirmado", "Realizado", "Cancelado", "Faltou"],
      default: "Agendado",
    },
    tipoSessao: {
      type: String,
      enum: ["Presencial", "Online"],
      default: "Presencial",
    },
    valorSessao: {
      type: Number,
      default: 0,
      min: [0, "O valor da sessão não pode ser negativo"],
    },
    pago: {
      type: Boolean,
      default: false,
    },
    observacoes: {
      type: String,
      default: "",
      trim: true,
    },
    motivoCancelamento: {
      type: String,
      default: "",
      trim: true,
    },
    linkVideoconferencia: {
      type: String,
      default: "",
      trim: true,
    },
    recorrenciaId: {
      type: String,
      default: null,
      index: true,
    },
    recorrenciaFrequencia: {
      type: String,
      enum: ["Nenhuma", "Semanal", "Quinzenal"],
      default: "Nenhuma",
    },
    lembrete24hEnviado: {
      type: Boolean,
      default: false,
    },
    lembrete2hEnviado: {
      type: Boolean,
      default: false,
    },
    origem: {
      type: String,
      enum: ["Interno", "PortalPaciente"],
      default: "Interno",
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

agendamentoSchema.virtual("pacienteId").get(function () {
  return this.paciente;
});

agendamentoSchema.virtual("psicologoId").get(function () {
  return this.psicologo;
});

agendamentoSchema.virtual("dataInicio").get(function () {
  return this.dataHoraInicio;
});

agendamentoSchema.virtual("dataFim").get(function () {
  return this.dataHoraFim;
});

agendamentoSchema.index({ psicologo: 1, dataHoraInicio: 1, dataHoraFim: 1, status: 1 });
agendamentoSchema.index({ paciente: 1, dataHoraInicio: 1, dataHoraFim: 1, status: 1 });
agendamentoSchema.index({ status: 1, dataHoraInicio: 1 });

module.exports = mongoose.model("Agendamento", agendamentoSchema);
