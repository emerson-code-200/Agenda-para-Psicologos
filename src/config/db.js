const mongoose = require("mongoose");

const connectDB = async (uri) => {
  const mongoUri = uri || process.env.MONGO_URI;

  if (!mongoUri) {
    throw new Error("MONGO_URI não está definida nas variáveis de ambiente.");
  }

  try {
    const conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 5000,
      autoIndex: process.env.NODE_ENV !== "production",
    });
    console.log(`Conectado ao MongoDB: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    console.error("Erro ao conectar ao MongoDB:", error.message);
    throw error;
  }
};

const disconnectDB = async () => {
  try {
    await mongoose.connection.close();
    console.log("Conexão com MongoDB encerrada com sucesso.");
  } catch (error) {
    console.error("Erro ao encerrar conexão com MongoDB:", error.message);
  }
};

module.exports = { connectDB, disconnectDB };
