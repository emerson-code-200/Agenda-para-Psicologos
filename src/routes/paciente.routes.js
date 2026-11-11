const express = require("express");
const PacienteController = require("../controllers/paciente.controller");
const { autenticarToken, autorizarPerfis } = require("../middlewares/auth.middleware");

const router = express.Router();

// Todas as rotas de pacientes exigem autenticação
router.use(autenticarToken);

// Listagem e detalhes permitidos para equipe autorizada
router.get("/", autorizarPerfis("Admin", "Psicologo", "Recepcionista"), PacienteController.listar);
router.get("/:id", autorizarPerfis("Admin", "Psicologo", "Recepcionista"), PacienteController.buscarPorId);

// Criação e atualização de cadastro de pacientes
router.post("/", autorizarPerfis("Admin", "Psicologo", "Recepcionista"), PacienteController.criar);
router.put("/:id", autorizarPerfis("Admin", "Psicologo", "Recepcionista"), PacienteController.atualizar);

// Arquivamento / exclusão restrito a Admin e Psicólogo
router.delete("/:id", autorizarPerfis("Admin", "Psicologo"), PacienteController.deletar);

module.exports = router;

