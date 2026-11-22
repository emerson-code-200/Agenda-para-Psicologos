const mongoose = require("mongoose");

/**
 * BloqueioAgenda — Registra períodos em que o psicólogo NÃO atende.
 * Exemplos: férias, feriados, consulta particular, reunião.
 * Um bloqueio impede novos agendamentos dentro do intervalo dataInicio-dataFim.
 */
const BloqueioAgendaSchema = new mongoose.Schema(
  {
    psicologo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Psicologo",
      required: [true, "Psicólogo é obrigatório."],
      index: true,
    },
    dataInicio: {
      type: Date,
      required: [true, "Data de início do bloqueio é obrigatória."],
    },
    dataFim: {
      type: Date,
      required: [true, "Data de fim do bloqueio é obrigatória."],
    },
    motivo: {
      type: String,
      trim: true,
      maxlength: [200, "Motivo não pode exceder 200 caracteres."],
      default: "Indisponibilidade",
    },
    // Criado por quem bloqueou (Admin ou o próprio Psicologo)
    criadoPor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Usuario",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Validação: dataFim deve ser DEPOIS de dataInicio
BloqueioAgendaSchema.pre("validate", function (next) {
  if (this.dataFim && this.dataInicio && this.dataFim <= this.dataInicio) {
    this.invalidate(
      "dataFim",
      "Data de fim deve ser posterior à data de início."
    );
  }
  next();
});

// Índice composto para consultas de conflito (busca por psicólogo em intervalo)
BloqueioAgendaSchema.index({ psicologo: 1, dataInicio: 1, dataFim: 1 });

module.exports = mongoose.model("BloqueioAgenda", BloqueioAgendaSchema);

