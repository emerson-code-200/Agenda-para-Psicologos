const crypto = require("node:crypto");
if (!global.crypto) {
  global.crypto = crypto;
}
require("dotenv").config();
const app = require("./src/app");
const { connectDB, disconnectDB } = require("./src/config/db");

const PORT = process.env.PORT || 3000;

let server;

const startServer = async () => {
  try {
    await connectDB();

    server = app.listen(PORT, () => {
      console.log(`Servidor rodando em http://localhost:${PORT}`);
      console.log(`Ambiente: ${process.env.NODE_ENV || "development"}`);
    });
  } catch (error) {
    console.error("Falha ao inicializar o servidor:", error.message);
    process.exit(1);
  }
};

// Graceful Shutdown
const gracefulShutdown = async (signal) => {
  console.log(
    `\nSinal ${signal} recebido. Encerrando servidor graciosamente...`,
  );

  if (server) {
    server.close(async () => {
      console.log("Servidor HTTP fechado.");
      await disconnectDB();
      process.exit(0);
    });
  } else {
    await disconnectDB();
    process.exit(0);
  }

  // Se demorar mais de 10s, força o encerramento
  setTimeout(() => {
    console.error("Encerramento forçado após timeout.");
    process.exit(1);
  }, 10000);
};

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

process.on("uncaughtException", (err) => {
  console.error("Exceção não tratada:", err);
  process.exit(1);
});

process.on("unhandledRejection", (reason) => {
  console.error("Rejeição de Promise não tratada:", reason);
});

if (process.env.NODE_ENV !== "test") {
  startServer();
}

module.exports = { app, startServer };
