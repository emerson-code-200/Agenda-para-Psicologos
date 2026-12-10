const express = require("express");
const AgendamentoController = require("../controllers/agendamento.controller");
const { autenticarToken, autorizarPerfis } = require("../middlewares/auth.middleware");
const { agendamentoLimiter } = require("../middlewares/rateLimiter.middleware");

const router = express.Router();

// Todas as rotas de agendamento exigem autenticação
router.use(autenticarToken);

// Relatórios gerenciais e métricas financeiras (Admin e Psicólogos)
router.get("/relatorio", autorizarPerfis("Admin", "Psicologo"), AgendamentoController.relatorio);

// Disparo manual/auditoria de lembretes automáticos (Admin)
router.post(
  "/lembretes/disparar",
  autorizarPerfis("Admin"),
  AgendamentoController.dispararLembretes
);

// Criação, recorrência, listagem e detalhe de agendamento
router.post(
  "/recorrente",
  agendamentoLimiter,
  autorizarPerfis("Admin", "Psicologo", "Recepcionista"),
  AgendamentoController.criarRecorrente
);
router.post(
  "/",
  agendamentoLimiter,
  autorizarPerfis("Admin", "Psicologo", "Recepcionista"),
  AgendamentoController.criar
);
router.get("/", autorizarPerfis("Admin", "Psicologo", "Recepcionista"), AgendamentoController.listar);
router.get("/:id", autorizarPerfis("Admin", "Psicologo", "Recepcionista"), AgendamentoController.buscarPorId);

// Atualização e cancelamento de agendamento
router.put(
  "/:id",
  agendamentoLimiter,
  autorizarPerfis("Admin", "Psicologo", "Recepcionista"),
  AgendamentoController.atualizar
);
router.patch(
  "/:id/cancelar",
  autorizarPerfis("Admin", "Psicologo", "Recepcionista"),
  AgendamentoController.cancelar
);

module.exports = router;

