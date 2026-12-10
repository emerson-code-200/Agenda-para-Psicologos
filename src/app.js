const path = require("path");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const mongoose = require("mongoose");
const swaggerUi = require("swagger-ui-express");
const swaggerDocument = require("./docs/swagger.json");
const routes = require("./routes");
const { connectDB } = require("./config/db");
const { apiLimiter } = require("./middlewares/rateLimiter.middleware");
const {
  errorHandler,
  notFoundHandler,
} = require("./middlewares/error.middleware");

const app = express();

// Necessário atrás de proxies reversos (como a Vercel) para rate-limit e IPs reais
app.set("trust proxy", 1);

// Proteção avançada de cabeçalhos HTTP com Helmet (CSP, HSTS, noSniff, frameguard)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          "'unsafe-inline'",
          "https://cdn.jsdelivr.net",
          "https://cdn.tailwindcss.com",
        ],
        styleSrc: [
          "'self'",
          "'unsafe-inline'",
          "https://cdn.jsdelivr.net",
          "https://fonts.googleapis.com",
        ],
        fontSrc: [
          "'self'",
          "data:",
          "https://fonts.gstatic.com",
          "https://cdn.jsdelivr.net",
        ],
        connectSrc: ["'self'", "https://cdn.jsdelivr.net"],
        imgSrc: ["'self'", "data:", "https:"],
        objectSrc: ["'none'"],
      },
    },
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true,
    },
    frameguard: {
      action: "deny",
    },
    noSniff: true,
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  }),
);

// Suporte a CORS (restrito via CORS_ORIGIN em produção quando configurado)
const corsOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(",").map((o) => o.trim()).filter(Boolean)
  : true;
app.use(
  cors({
    origin: corsOrigins,
    credentials: true,
  }),
);

// Proteção contra payload excessivo (DoS)
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: true, limit: "10kb" }));

// Servir arquivos estáticos do frontend
app.use(express.static(path.join(__dirname, "../public")));

// Documentação Interativa Swagger / OpenAPI
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// Rate Limiting global para a API
app.use("/api", apiLimiter);

// Garante conexão com o banco em ambientes serverless antes das rotas da API
app.use("/api", async (req, res, next) => {
  try {
    if (process.env.NODE_ENV !== "test" && mongoose.connection.readyState !== 1) {
      await connectDB();
    }
    next();
  } catch (error) {
    next(error);
  }
});

// Endpoint de Health Check para observabilidade e balanceadores de carga
app.get("/health", async (req, res) => {
  if (process.env.NODE_ENV !== "test" && mongoose.connection.readyState !== 1) {
    try {
      await connectDB();
    } catch (_) {
      // status será refletido abaixo
    }
  }

  const dbStatus =
    mongoose.connection.readyState === 1 ? "connected" : "disconnected";
  const isHealthy = dbStatus === "connected" || process.env.NODE_ENV === "test";

  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? "healthy" : "unhealthy",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    database: dbStatus,
  });
});

// Rotas da API
app.use("/api", routes);

// Middleware de rota não encontrada (404)
app.use(notFoundHandler);

// Middleware centralizado de tratamento de erros
app.use(errorHandler);

module.exports = app;
