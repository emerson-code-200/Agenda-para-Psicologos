const mongoose = require("mongoose");
const PacienteService = require("../../src/services/PacienteService");
const Paciente = require("../../src/models/Paciente");

describe("PacienteService - Regras de Negócio", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("deve rejeitar cadastro sem nome ou telefone", async () => {
    await expect(
      PacienteService.criarPaciente({ email: "paciente@email.com" })
    ).rejects.toThrow("Nome e telefone são obrigatórios para cadastrar um paciente.");
  });

  it("deve rejeitar cadastro quando CPF já existir", async () => {
    jest.spyOn(Paciente, "findOne").mockResolvedValue({ _id: new mongoose.Types.ObjectId() });

    await expect(
      PacienteService.criarPaciente({
        nome: "Maria Silva",
        telefone: "11988887777",
        cpf: "123.456.789-00",
      })
    ).rejects.toThrow("Já existe um paciente cadastrado com este CPF.");
  });

  it("deve cadastrar paciente com sucesso limpando máscara de CPF", async () => {
    jest.spyOn(Paciente, "findOne").mockResolvedValue(null);

    const mockSalvo = {
      _id: new mongoose.Types.ObjectId(),
      nome: "Carlos Eduardo",
      telefone: "11999998888",
      cpf: "12345678900",
      status: "Ativo",
    };

    jest.spyOn(Paciente.prototype, "save").mockResolvedValue(mockSalvo);

    const paciente = await PacienteService.criarPaciente({
      nome: "Carlos Eduardo",
      telefone: "11999998888",
      cpf: "123.456.789-00",
    });

    expect(paciente).toBeDefined();
    expect(paciente.cpf).toBe("12345678900");
  });

  it("deve lançar erro 400 ao buscar por ID inválido", async () => {
    await expect(PacienteService.buscarPorId("id-invalido")).rejects.toThrow(
      "ID de paciente inválido."
    );
  });

  it("deve lançar erro 404 ao buscar paciente inexistente", async () => {
    const validId = new mongoose.Types.ObjectId().toString();
    jest.spyOn(Paciente, "findById").mockResolvedValue(null);

    await expect(PacienteService.buscarPorId(validId)).rejects.toThrow(
      "Paciente não encontrado."
    );
  });

  it("deve listar pacientes com paginação e busca por termo", async () => {
    jest.spyOn(Paciente, "countDocuments").mockResolvedValue(1);
    const mockFind = {
      sort: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      limit: jest.fn().mockResolvedValue([{ nome: "Ana Paula" }]),
    };
    jest.spyOn(Paciente, "find").mockReturnValue(mockFind);

    const resultado = await PacienteService.listarPacientes({ busca: "Ana", page: 1, limit: 10 });
    expect(resultado.total).toBe(1);
    expect(resultado.dados).toHaveLength(1);
    expect(resultado.pagina).toBe(1);
  });

  it("deve escapar caracteres especiais na busca sem quebrar RegExp", async () => {
    jest.spyOn(Paciente, "countDocuments").mockResolvedValue(0);
    const mockFind = {
      sort: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      limit: jest.fn().mockResolvedValue([]),
    };
    jest.spyOn(Paciente, "find").mockReturnValue(mockFind);

    // Caracteres como ( [ + que causariam SyntaxError sem o escapeRegex
    await expect(
      PacienteService.listarPacientes({ busca: "(11) [teste]+", page: 1, limit: 10 })
    ).resolves.not.toThrow();
  });

  it("deve atualizar dados do paciente com sucesso", async () => {
    const validId = new mongoose.Types.ObjectId().toString();
    const mockPaciente = {
      _id: validId,
      nome: "Maria Original",
      save: jest.fn().mockResolvedValue({ _id: validId, nome: "Maria Atualizada" }),
    };

    jest.spyOn(PacienteService, "buscarPorId").mockResolvedValue(mockPaciente);
    jest.spyOn(Paciente, "findOne").mockResolvedValue(null);

    const atualizado = await PacienteService.atualizarPaciente(validId, { nome: "Maria Atualizada" });
    expect(mockPaciente.save).toHaveBeenCalled();
    expect(atualizado.nome).toBe("Maria Atualizada");
  });

  it("deve arquivar paciente (soft delete)", async () => {
    const validId = new mongoose.Types.ObjectId().toString();
    const mockPaciente = {
      _id: validId,
      status: "Ativo",
      save: jest.fn().mockResolvedValue(true),
    };

    jest.spyOn(PacienteService, "buscarPorId").mockResolvedValue(mockPaciente);

    const resultado = await PacienteService.deletarPaciente(validId);
    expect(mockPaciente.status).toBe("Arquivado");
    expect(resultado.message).toContain("arquivado com sucesso");
  });
});
