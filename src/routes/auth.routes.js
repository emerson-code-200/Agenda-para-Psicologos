const express = require("express");
const AuthController = require("../controllers/auth.controller");
const { autenticarToken } = require("../middlewares/auth.middleware");

const router = express.Router();

router.post("/register", AuthController.registrar);
router.post("/login", AuthController.login);
router.get("/me", autenticarToken, AuthController.me);

module.exports = router;

