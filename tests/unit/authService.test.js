const mongoose = require("mongoose");
const AuthService = require("../../src/services/AuthService");
const Usuario = require("../../src/models/Usuario");

describe("AuthService - Autenticação e Segurança", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("deve rejeitar registro sem dados essenciais", async () => {
    await expect(
      AuthService.registrarUsuario({ nome: "Admin" })
    ).rejects.toThrow("Nome, e-mail e senha são obrigatórios.");
  });

  it("deve rejeitar registro se o e-mail já estiver cadastrado", async () => {
    jest.spyOn(Usuario, "findOne").mockResolvedValue({ _id: new mongoose.Types.ObjectId() });

    await expect(
      AuthService.registrarUsuario({
        nome: "Admin",
        email: "admin@clinica.com",
        senha: "SenhaForte123!",
      })
    ).rejects.toThrow("Já existe um usuário cadastrado com este e-mail.");
  });

  it("deve registrar usuário com sucesso e gerar JWT", async () => {
    jest.spyOn(Usuario, "findOne").mockResolvedValue(null);

    const mockId = new mongoose.Types.ObjectId();
    const mockSalvo = {
      _id: mockId,
      nome: "Admin Master",
      email: "admin@clinica.com",
      perfil: "Admin",
    };

    jest.spyOn(Usuario.prototype, "save").mockResolvedValue(mockSalvo);

    const res = await AuthService.registrarUsuario({
      nome: "Admin Master",
      email: "admin@clinica.com",
      senha: "SenhaForte123!",
      perfil: "Admin",
    });

    expect(res).toHaveProperty("token");
    expect(res.usuario.email).toBe("admin@clinica.com");
  });

  it("deve falhar login com credenciais inexistentes ou incorretas", async () => {
    const mockQuery = {
      select: jest.fn().mockResolvedValue(null),
    };
    jest.spyOn(Usuario, "findOne").mockReturnValue(mockQuery);

    await expect(
      AuthService.login({ email: "inexistente@clinica.com", senha: "qualquercoisa" })
    ).rejects.toThrow("Credenciais inválidas ou usuário inativo.");
  });

  it("deve realizar login e gerar token quando a senha for válida", async () => {
    const mockUsuario = {
      _id: new mongoose.Types.ObjectId(),
      nome: "Dr. Roberto",
      email: "roberto@psi.com",
      perfil: "Psicologo",
      ativo: true,
      compararSenha: jest.fn().mockResolvedValue(true),
    };

    const mockQuery = {
      select: jest.fn().mockResolvedValue(mockUsuario),
    };
    jest.spyOn(Usuario, "findOne").mockReturnValue(mockQuery);

    const resultado = await AuthService.login({
      email: "roberto@psi.com",
      senha: "SenhaCorreta123!",
    });

    expect(resultado).toHaveProperty("token");
    expect(resultado.usuario.perfil).toBe("Psicologo");
  });
});

