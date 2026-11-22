/**
 * ============================================================
 * PASTA: tests/integration/
 * ARQUIVO: api.test.js
 * ============================================================
 * TESTES DE INTEGRAÇÃO DA API - AGENDA PSI
 * ============================================================
 */

process.env.NODE_ENV = "test";
const request = require("supertest");
const jwt = require("jsonwebtoken");
const app = require("../../src/app");
const AuthService = require("../../src/services/AuthService");
const Usuario = require("../../src/models/Usuario");
const PacienteService = require("../../src/services/PacienteService");
const ProntuarioService = require("../../src/services/ProntuarioService");

jest.mock("../../src/services/AuthService");
jest.mock("../../src/models/Usuario");
jest.mock("../../src/services/PacienteService");
jest.mock("../../src/services/ProntuarioService");

describe("API Integration Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("GET /health", () => {
    it("deve retornar 200 e status healthy", async () => {
      const res = await request(app).get("/health");
      expect(res.statusCode).toBe(200);
      expect(res.body).toHaveProperty("status", "healthy");
      expect(res.body).toHaveProperty("uptime");
      expect(res.body).toHaveProperty("timestamp");
    });
  });

  describe("POST /api/auth/register", () => {
    it("deve registrar usuário com sucesso e retornar 201", async () => {
      const mockResponse = {
        usuario: {
          id: "60d5ecb8b5c9c22b1c8e4011",
          nome: "Psicólogo Teste",
          email: "teste@psi.com",
          perfil: "Psicologo",
        },
        token: "fake-jwt-token",
      };

      if (AuthService.registrarUsuario) {
        AuthService.registrarUsuario.mockResolvedValue(mockResponse);
      }
      if (AuthService.register) {
        AuthService.register.mockResolvedValue(mockResponse);
      }

      const res = await request(app).post("/api/auth/register").send({
        nome: "Psicólogo Teste",
        email: "teste@psi.com",
        senha: "SenhaSegura123!",
        perfil: "Psicologo",
      });

      expect(res.statusCode).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.token).toBe("fake-jwt-token");
      expect(res.body.usuario.email).toBe("teste@psi.com");
    });
  });

  describe("POST /api/auth/login", () => {
    it("deve fazer login e retornar status 200", async () => {
      AuthService.login.mockResolvedValue({
        usuario: {
          id: "60d5ecb8b5c9c22b1c8e4011",
          nome: "Psicólogo Teste",
          email: "teste@psi.com",
          perfil: "Psicologo",
        },
        token: "fake-jwt-token-login",
      });

      const res = await request(app).post("/api/auth/login").send({
        email: "teste@psi.com",
        senha: "SenhaSegura123!",
      });

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.token).toBe("fake-jwt-token-login");
    });
  });

  describe("GET /api/auth/me", () => {
    it("deve rejeitar acesso sem token (401)", async () => {
      const res = await request(app).get("/api/auth/me");
      expect(res.statusCode).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it("deve retornar perfil do usuário quando autenticado (200)", async () => {
      const secret =
        process.env.JWT_SECRET || "chave-secreta-padrao-agenda-psicologia-2026";
      const token = jwt.sign(
        {
          id: "60d5ecb8b5c9c22b1c8e4011",
          email: "teste@psi.com",
          perfil: "Psicologo",
        },
        secret,
      );

      const mockQuery = {
        select: jest.fn().mockResolvedValue({
          _id: "60d5ecb8b5c9c22b1c8e4011",
          nome: "Psicólogo Teste",
          email: "teste@psi.com",
          perfil: "Psicologo",
        }),
      };
      Usuario.findById.mockReturnValue(mockQuery);

      const res = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${token}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.usuario.email).toBe("teste@psi.com");
    });
  });

  describe("Controle de Acesso RBAC e Proteção de Rotas", () => {
    const secret =
      process.env.JWT_SECRET || "chave-secreta-padrao-agenda-psicologia-2026";

    const tokenRecepcionista = jwt.sign(
      { id: "recep123", email: "recep@psi.com", perfil: "Recepcionista" },
      secret
    );
    const tokenAdmin = jwt.sign(
      { id: "admin123", email: "admin@psi.com", perfil: "Admin" },
      secret
    );

    it("deve rejeitar acesso a /api/pacientes sem token (401)", async () => {
      const res = await request(app).get("/api/pacientes");
      expect(res.statusCode).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it("deve rejeitar acesso a /api/agendamentos sem token (401)", async () => {
      const res = await request(app).get("/api/agendamentos");
      expect(res.statusCode).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it("deve rejeitar criação de psicólogo por recepcionista com 403 Forbidden", async () => {
      const res = await request(app)
        .post("/api/psicologos")
        .set("Authorization", `Bearer ${tokenRecepcionista}`)
        .send({ nome: "Novo Psi" });

      expect(res.statusCode).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.error.message).toContain("Acesso proibido");
    });

    it("deve rejeitar relatório financeiro para recepcionista com 403 Forbidden", async () => {
      const res = await request(app)
        .get("/api/agendamentos/relatorio")
        .set("Authorization", `Bearer ${tokenRecepcionista}`);

      expect(res.statusCode).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it("LGPD: deve ocultar observações médicas confidenciais ao listar pacientes para recepcionista", async () => {
      PacienteService.listarPacientes.mockResolvedValue({
        total: 1,
        pagina: 1,
        limite: 20,
        totalPaginas: 1,
        dados: [
          {
            _id: "60d5ecb8b5c9c22b1c8e4099",
            nome: "Paciente Confidencial",
            telefone: "11999999999",
            cpf: "12345678900",
            observacoesMedicas: "DIAGNÓSTICO SIGILOSO: Transtorno Depressivo Maior",
          },
        ],
      });

      const res = await request(app)
        .get("/api/pacientes")
        .set("Authorization", `Bearer ${tokenRecepcionista}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.dados[0].nome).toBe("Paciente Confidencial");
      expect(res.body.dados[0].observacoesMedicas).toBeUndefined();
    });

    it("LGPD / Sigilo Clínico: deve bloquear acesso de recepcionista ao prontuário com 403 Forbidden", async () => {
      const res = await request(app)
        .get("/api/prontuarios/paciente/60d5ecb8b5c9c22b1c8e4099")
        .set("Authorization", `Bearer ${tokenRecepcionista}`);

      expect(res.statusCode).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.error.message).toContain("Acesso proibido");
    });

    it("LGPD / Sigilo Clínico: deve autorizar psicólogo a consultar prontuário clínico (200 OK)", async () => {
      const tokenPsicologo = jwt.sign(
        { id: "psi123", email: "psi@psi.com", perfil: "Psicologo", psicologoId: "psi_rec_1" },
        secret
      );

      ProntuarioService.listarPorPaciente.mockResolvedValue({
        total: 1,
        pagina: 1,
        limite: 20,
        totalPaginas: 1,
        dados: [
          {
            _id: "pront123",
            titulo: "Evolução Sessão 1",
            anotacoes: "Anotações clínicas decifradas",
          },
        ],
      });

      const res = await request(app)
        .get("/api/prontuarios/paciente/60d5ecb8b5c9c22b1c8e4099")
        .set("Authorization", `Bearer ${tokenPsicologo}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.dados[0].titulo).toBe("Evolução Sessão 1");
    });
  });

  describe("Rotas não encontradas (404)", () => {
    it("deve retornar 404 para rota inexistente", async () => {
      const res = await request(app).get("/api/rota-inexistente-123");
      expect(res.statusCode).toBe(404);
      expect(res.body.success).toBe(false);
    });
  });
});
