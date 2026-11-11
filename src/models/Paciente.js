const mongoose = require("mongoose");

const pacienteSchema = new mongoose.Schema(
  {
    nome: {
      type: String,
      required: [true, "O nome do paciente é obrigatório"],
      trim: true,
      minlength: [2, "O nome deve ter pelo menos 2 caracteres"],
      maxlength: [120, "O nome não pode exceder 120 caracteres"],
    },
    cpf: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
    },
    telefone: {
      type: String,
      required: [true, "O telefone de contato é obrigatório"],
      trim: true,
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
    },
    dataNascimento: {
      type: Date,
    },
    observacoesMedicas: {
      type: String,
      default: "",
      trim: true,
    },
    status: {
      type: String,
      enum: ["Ativo", "Inativo", "Arquivado"],
      default: "Ativo",
    },
  },
  {
    timestamps: true,
  }
);

pacienteSchema.index({ nome: 1 });
pacienteSchema.index({ status: 1 });

module.exports = mongoose.model("Paciente", pacienteSchema);

