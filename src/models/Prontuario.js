const mongoose = require("mongoose");

const prontuarioSchema = new mongoose.Schema(
  {
    paciente: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Paciente",
      required: [true, "O paciente é obrigatório para registrar a evolução"],
    },
    psicologo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Psicologo",
      required: [true, "O psicólogo responsável é obrigatório"],
    },
    agendamento: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Agendamento",
      default: null,
    },
    dataHora: {
      type: Date,
      default: Date.now,
      required: [true, "A data e hora do atendimento são obrigatórias"],
    },
    titulo: {
      type: String,
      required: [true, "O título do registro de sessão é obrigatório"],
      trim: true,
      minlength: [3, "O título deve ter pelo menos 3 caracteres"],
      maxlength: [150, "O título não pode exceder 150 caracteres"],
    },
    anotacoesCriptografadas: {
      type: String,
      required: [true, "O conteúdo clínico das anotações é obrigatório"],
    },
    planoTerapeuticoCriptografado: {
      type: String,
      default: "",
    },
    humorPaciente: {
      type: String,
      enum: ["Estável", "Ansioso", "Depressivo", "Eufórico", "Irritado", "Em Crise", "Outro"],
      default: "Estável",
    },
    tipoSessao: {
      type: String,
      enum: ["Presencial", "Online"],
      default: "Presencial",
    },
    tags: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

prontuarioSchema.index({ paciente: 1, dataHora: -1 });
prontuarioSchema.index({ psicologo: 1, dataHora: -1 });

module.exports = mongoose.model("Prontuario", prontuarioSchema);

