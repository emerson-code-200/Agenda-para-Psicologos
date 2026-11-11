const express = require("express");
const authRoutes = require("./auth.routes");
const pacienteRoutes = require("./paciente.routes");
const psicologoRoutes = require("./psicologo.routes");
const agendamentoRoutes = require("./agendamento.routes");
const prontuarioRoutes = require("./prontuario.routes");

const router = express.Router();

router.use("/auth", authRoutes);
router.use("/pacientes", pacienteRoutes);
router.use("/psicologos", psicologoRoutes);
router.use("/agendamentos", agendamentoRoutes);
router.use("/prontuarios", prontuarioRoutes);

module.exports = router;
