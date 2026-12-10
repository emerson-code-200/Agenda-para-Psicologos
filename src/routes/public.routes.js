const express = require("express");
const PublicController = require("../controllers/public.controller");
const { agendamentoLimiter } = require("../middlewares/rateLimiter.middleware");

const router = express.Router();

// Rotas públicas do Portal de Auto-Agendamento do Paciente (sem autenticação)
router.get("/psicologos", PublicController.listarPsicologos);
router.get("/disponibilidade", PublicController.consultarDisponibilidade);
router.post("/agendar", agendamentoLimiter, PublicController.preAgendar);

module.exports = router;
