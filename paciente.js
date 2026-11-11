// MongoDB Playground
// Use Ctrl+Space inside a snippet or a string literal to trigger completions.

// The current database to use.
use("agenda_psicologos");

use("agenda_psicologos");

db.getCollection("psicologos").insertOne({
  nome: "Ana Souza",
  email: "ana.souza@email.com",
  telefone: "(11) 91234-5678",
  crp: "06/123456",
  especialidades: ["Ansiedade", "Depressão"],
  valorConsulta: 180.0,
  duracaoConsultaMinutos: 50,
  ativo: true,
  criadoEm: new Date(),
});
