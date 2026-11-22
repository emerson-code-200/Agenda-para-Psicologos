const mongoose = require("mongoose");

/**
 * HorarioTrabalho — Define a grade de horários de trabalho de cada psicólogo.
 * Um psicólogo pode ter múltiplos blocos (ex.: seg/qua 9-12h e ter/qui 14-18h).
 */
const HorarioTrabalhoSchema = new mongoose.Schema(
  {
    psicologo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Psicologo",
      required: [true, "Psicólogo é obrigatório."],
      index: true,
    },
    // 0=Domingo, 1=Segunda, ..., 6=Sábado (padrão JS Date.getDay())
    diasSemana: {
      type: [Number],
      required: [true, "Pelo menos um dia da semana é obrigatório."],
      validate: {
        validator: (arr) =>
          arr.length > 0 && arr.every((d) => d >= 0 && d <= 6),
        message: "diasSemana deve conter valores entre 0 (Dom) e 6 (Sáb).",
      },
    },
    // Formato "HH:MM" em horário LOCAL do psicólogo (UTC armazenado via offsets)
    horaInicio: {
      type: String,
      required: [true, "Hora de início é obrigatória."],
      match: [/^\d{2}:\d{2}$/, "Formato deve ser HH:MM."],
    },
    horaFim: {
      type: String,
      required: [true, "Hora de fim é obrigatória."],
      match: [/^\d{2}:\d{2}$/, "Formato deve ser HH:MM."],
    },
    ativo: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Índice composto para busca rápida por psicólogo + dia
HorarioTrabalhoSchema.index({ psicologo: 1, diasSemana: 1, ativo: 1 });

module.exports = mongoose.model("HorarioTrabalho", HorarioTrabalhoSchema);

