const rateLimit = require("express-rate-limit");

const isTest = process.env.NODE_ENV === "test";

const apiLimiter = isTest
  ? (req, res, next) => next()
  : rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 300,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        error: {
          message: "Limite de requisições excedido. Tente novamente em alguns minutos.",
          statusCode: 429,
        },
      },
    });

const agendamentoLimiter = isTest
  ? (req, res, next) => next()
  : rateLimit({
      windowMs: 60 * 1000,
      max: 60,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        error: {
          message: "Muitas operações de agendamento. Por favor, aguarde.",
          statusCode: 429,
        },
      },
    });

module.exports = { apiLimiter, agendamentoLimiter };
