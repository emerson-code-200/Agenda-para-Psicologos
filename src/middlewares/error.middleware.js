/**
 * Middleware centralizado de tratamento de erros.
 * Garante respostas consistentes e seguras sem vazamento de detalhes internos em produção.
 */
const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || "Erro interno do servidor.";
  let details = err.details || null;

  // Erro de Validação do Mongoose
  if (err.name === "ValidationError") {
    statusCode = 400;
    message = "Erro de validação dos dados fornecidos.";
    details = Object.values(err.errors).map((e) => e.message);
  }

  // Erro de Cast do Mongoose (ex: ObjectId inválido)
  if (err.name === "CastError") {
    statusCode = 400;
    message = `Formato inválido para o campo '${err.path}'.`;
  }

  // Erro de duplicidade de índice (chave única)
  if (err.code === 11000) {
    statusCode = 409;
    const campo = Object.keys(err.keyPattern || {})[0] || "campo";
    message = `Já existe um registro com este ${campo}.`;
  }

  // Log do erro (estruturado)
  if (statusCode >= 500) {
    console.error(`[ERROR 500] ${req.method} ${req.originalUrl}:`, err);
  }

  res.status(statusCode).json({
    success: false,
    error: {
      message,
      statusCode,
      details,
      ...(process.env.NODE_ENV === "development" && { stack: err.stack }),
    },
  });
};

const notFoundHandler = (req, res) => {
  res.status(404).json({
    success: false,
    error: {
      message: `Rota '${req.method} ${req.originalUrl}' não encontrada.`,
      statusCode: 404,
    },
  });
};

module.exports = { errorHandler, notFoundHandler };

