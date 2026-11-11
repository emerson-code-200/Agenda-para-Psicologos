const mongoose = require("mongoose");

const psicologoSchema = new mongoose.Schema(
  {
    nome: {
      type: String,
      required: [true, "O nome do psicólogo é obrigatório"],
      trim: true,
      minlength: [2, "O nome deve ter pelo menos 2 caracteres"],
      maxlength: [120, "O nome não pode exceder 120 caracteres"],
    },
    crp: {
      type: String,
      required: [true, "O número do CRP é obrigatório"],
      unique: true,
      trim: true,
    },
    email: {
      type: String,
      required: [true, "O e-mail é obrigatório"],
      unique: true,
      lowercase: true,
      trim: true,
    },
    telefone: {
      type: String,
      required: [true, "O telefone de contato é obrigatório"],
      trim: true,
    },
    especialidades: {
      type: [String],
      default: [],
    },
    intervaloMinutos: {
      type: Number,
      default: 10,
      min: [0, "O intervalo mínimo não pode ser negativo"],
    },
    status: {
      type: String,
      enum: ["Ativo", "Inativo"],
      default: "Ativo",
    },
  },
  {
    timestamps: true,
  },
);

psicologoSchema.index({ status: 1 });

module.exports = mongoose.model("Psicologo", psicologoSchema);
