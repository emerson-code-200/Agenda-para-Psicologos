const express = require("express");
const HorarioController = require("../controllers/horario.controller");
const {
  autenticarToken,
  autorizarPerfis,
} = require("../middlewares/auth.middleware");

const router = express.Router();

// Todas as rotas de grade de horários e bloqueios exigem autenticação
router.use(autenticarToken);

// Bloqueios de agenda (rotas específicas devem vir antes de /:psicologoId)
router.get(
  "/bloqueios",
  autorizarPerfis("Admin", "Psicologo", "Recepcionista"),
  HorarioController.listarBloqueios,
);
router.get(
  "/bloqueios/:psicologoId",
  autorizarPerfis("Admin", "Psicologo", "Recepcionista"),
  HorarioController.listarBloqueios,
);
router.post(
  "/bloqueios",
  autorizarPerfis("Admin", "Psicologo"),
  HorarioController.criarBloqueio,
);
router.delete(
  "/bloqueios/:id",
  autorizarPerfis("Admin", "Psicologo"),
  HorarioController.removerBloqueio,
);

// Grade de horários de trabalho
router.get(
  "/",
  autorizarPerfis("Admin", "Psicologo", "Recepcionista"),
  HorarioController.listarHorarios,
);
router.get(
  "/:psicologoId",
  autorizarPerfis("Admin", "Psicologo", "Recepcionista"),
  HorarioController.listarHorarios,
);
router.post(
  "/",
  autorizarPerfis("Admin", "Psicologo"),
  HorarioController.criarHorario,
);
router.put(
  "/:id",
  autorizarPerfis("Admin", "Psicologo"),
  HorarioController.atualizarHorario,
);
router.delete(
  "/:id",
  autorizarPerfis("Admin", "Psicologo"),
  HorarioController.removerHorario,
);

module.exports = router;
