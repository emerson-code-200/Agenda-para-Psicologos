const jwt = require("jsonwebtoken");

const getJwtSecret = () => process.env.JWT_SECRET || "chave-secreta-padrao-agenda-psicologia-2026";

const autenticarToken = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      error: {
        message: "Acesso não autorizado: token de autenticação não fornecido.",
        statusCode: 401,
      },
    });
  }

  const token = authHeader.split(" ")[1];

  try {
    const payload = jwt.verify(token, getJwtSecret());
    req.usuario = payload;
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      error: {
        message: "Token de autenticação inválido ou expirado.",
        statusCode: 401,
      },
    });
  }
};

const autorizarPerfis = (...perfisPermitidos) => {
  return (req, res, next) => {
    if (!req.usuario || !perfisPermitidos.includes(req.usuario.perfil)) {
      return res.status(403).json({
        success: false,
        error: {
          message: "Acesso proibido: seu perfil não possui permissão para esta ação.",
          statusCode: 403,
        },
      });
    }
    next();
  };
};

module.exports = { autenticarToken, autorizarPerfis };
