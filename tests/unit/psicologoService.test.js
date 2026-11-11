const mongoose = require("mongoose");
const PsicologoService = require("../../src/services/PsicologoService");
const Psicologo = require("../../src/models/Psicologo");

describe("PsicologoService - Regras de Negócio", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("deve rejeitar cadastro sem campos obrigatórios", async () => {
    await expect(
      PsicologoService.criarPsicologo({ nome: "Dr. João" })
    ).rejects.toThrow("Nome, CRP, e-mail e telefone são obrigatórios para cadastrar um psicólogo.");
  });

  it("deve rejeitar cadastro quando CRP já existir", async () => {
    jest.spyOn(Psicologo, "findOne").mockImplementation((query) => {
      if (query.crp) return Promise.resolve({ _id: new mongoose.Types.ObjectId() });
      return Promise.resolve(null);
    });

    await expect(
      PsicologoService.criarPsicologo({
        nome: "Dra. Ana",
        crp: "06/12345",
        email: "ana@psi.com",
        telefone: "11977776666",
      })
    ).rejects.toThrow("Já existe um psicólogo cadastrado com este CRP.");
  });

  it("deve rejeitar cadastro quando e-mail já existir", async () => {
    jest.spyOn(Psicologo, "findOne").mockImplementation((query) => {
      if (query.email) return Promise.resolve({ _id: new mongoose.Types.ObjectId() });
      return Promise.resolve(null);
    });

    await expect(
      PsicologoService.criarPsicologo({
        nome: "Dra. Ana",
        crp: "06/12345",
        email: "ana@psi.com",
        telefone: "11977776666",
      })
    ).rejects.toThrow("Já existe um psicólogo cadastrado com este e-mail.");
  });

  it("deve criar psicólogo com sucesso", async () => {
    jest.spyOn(Psicologo, "findOne").mockResolvedValue(null);

    const mockSalvo = {
      _id: new mongoose.Types.ObjectId(),
      nome: "Dr. Lucas Ramos",
      crp: "06/99999",
      email: "lucas@psi.com",
      telefone: "11988889999",
      intervaloMinutos: 10,
      status: "Ativo",
    };

    jest.spyOn(Psicologo.prototype, "save").mockResolvedValue(mockSalvo);

    const psicologo = await PsicologoService.criarPsicologo({
      nome: "Dr. Lucas Ramos",
      crp: "06/99999",
      email: "lucas@psi.com",
      telefone: "11988889999",
    });

    expect(psicologo).toBeDefined();
    expect(psicologo.crp).toBe("06/99999");
  });

  it("deve listar psicólogos com busca e paginação", async () => {
    jest.spyOn(Psicologo, "countDocuments").mockResolvedValue(1);
    const mockFind = {
      sort: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      limit: jest.fn().mockResolvedValue([{ nome: "Dr. Roberto" }]),
    };
    jest.spyOn(Psicologo, "find").mockReturnValue(mockFind);

    const resultado = await PsicologoService.listarPsicologos({ busca: "Roberto", page: 1, limit: 10 });
    expect(resultado.total).toBe(1);
    expect(resultado.dados).toHaveLength(1);
  });

  it("deve desativar psicólogo com sucesso", async () => {
    const validId = new mongoose.Types.ObjectId().toString();
    const mockPsicologo = {
      _id: validId,
      status: "Ativo",
      save: jest.fn().mockResolvedValue(true),
    };

    jest.spyOn(PsicologoService, "buscarPorId").mockResolvedValue(mockPsicologo);

    const resultado = await PsicologoService.desativarPsicologo(validId);
    expect(mockPsicologo.status).toBe("Inativo");
    expect(resultado.message).toContain("desativado com sucesso");
  });
});
