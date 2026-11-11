const express = require("express");
const PsicologoController = require("../controllers/psicologo.controller");
const { autenticarToken, autorizarPerfis } = require("../middlewares/auth.middleware");

const router = express.Router();

// Todas as rotas de psicólogos exigem autenticação prévia
router.use(autenticarToken);

// Leitura permitida para todos os perfis autenticados
router.get("/", PsicologoController.listar);
router.get("/:id", PsicologoController.buscarPorId);

// Ações administrativas restritas a Admin
router.post("/", autorizarPerfis("Admin"), PsicologoController.criar);
router.put("/:id", autorizarPerfis("Admin"), PsicologoController.atualizar);
router.patch("/:id/desativar", autorizarPerfis("Admin"), PsicologoController.desativar);

module.exports = router;

