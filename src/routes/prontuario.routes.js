const express = require("express");
const ProntuarioController = require("../controllers/prontuario.controller");
const { autenticarToken, autorizarPerfis } = require("../middlewares/auth.middleware");

const router = express.Router();

// Todas as rotas de prontuário e anotações clínicas exigem autenticação
router.use(autenticarToken);

// LGPD & Resolução CFP: Sigilo profissional absoluto.
// Apenas Psicólogos e Administradores possuem autorização; Recepcionista é terminantemente bloqueada (403 Forbidden).
router.use(autorizarPerfis("Admin", "Psicologo"));

router.post("/", ProntuarioController.criar);
router.get("/paciente/:pacienteId", ProntuarioController.listarPorPaciente);
router.get("/:id", ProntuarioController.buscarPorId);
router.put("/:id", ProntuarioController.atualizar);

module.exports = router;

