const mongoose = require("mongoose");
const ProntuarioService = require("../../src/services/ProntuarioService");
const Prontuario = require("../../src/models/Prontuario");
const Paciente = require("../../src/models/Paciente");
const Psicologo = require("../../src/models/Psicologo");

describe("ProntuarioService - Sigilo e Regras Clínicas", () => {
  const mockPacienteId = new mongoose.Types.ObjectId().toString();
  const mockPsicologoId = new mongoose.Types.ObjectId().toString();

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("deve rejeitar criação sem paciente ou psicólogo", async () => {
    await expect(
      ProntuarioService.criarEvolucao({ titulo: "Sessão 1", anotacoes: "Notas" })
    ).rejects.toThrow("Paciente e psicólogo responsável são obrigatórios.");
  });

  it("deve rejeitar criação sem título ou sem anotações clínicas", async () => {
    await expect(
      ProntuarioService.criarEvolucao({
        pacienteId: mockPacienteId,
        psicologoId: mockPsicologoId,
        titulo: "Ab",
        anotacoes: "",
      })
    ).rejects.toThrow("O título da evolução clínica deve conter pelo menos 3 caracteres.");
  });

  it("deve criar evolução clínica criptografando as anotações e retornando decifrado", async () => {
    jest.spyOn(Paciente, "findById").mockResolvedValue({ _id: mockPacienteId });
    jest.spyOn(Psicologo, "findById").mockResolvedValue({ _id: mockPsicologoId });

    const dados = {
      pacienteId: mockPacienteId,
      psicologoId: mockPsicologoId,
      titulo: "Sessão 03 - Reestruturação Cognitiva",
      anotacoes: "Paciente apresentou melhora nos sintomas de insônia e ansiedade antecipatória.",
      planoTerapeutico: "Manter registro de pensamentos automáticos disfuncionais (RPD).",
      humorPaciente: "Estável",
    };

    let salvoDoc = null;
    jest.spyOn(Prontuario.prototype, "save").mockImplementation(function () {
      salvoDoc = this;
      return Promise.resolve(this);
    });

    const resultado = await ProntuarioService.criarEvolucao(dados);

    expect(salvoDoc).toBeDefined();
    // No banco de dados, o campo anotacoesCriptografadas NÃO pode estar em texto puro
    expect(salvoDoc.anotacoesCriptografadas).toBeDefined();
    expect(salvoDoc.anotacoesCriptografadas).not.toContain("melhora nos sintomas");
    expect(salvoDoc.anotacoesCriptografadas).toContain(":");

    // Para quem tem acesso legítimo (o serviço), entrega o dado decifrado
    expect(resultado.anotacoes).toBe(dados.anotacoes);
    expect(resultado.planoTerapeutico).toBe(dados.planoTerapeutico);
    expect(resultado.anotacoesCriptografadas).toBeUndefined();
  });

  it("deve impedir psicólogo de editar evolução clínica de autoria de outro colega", async () => {
    const outroPsicologoId = new mongoose.Types.ObjectId().toString();
    const mockEvolucao = {
      _id: new mongoose.Types.ObjectId(),
      psicologo: outroPsicologoId,
      titulo: "Sessão original",
      anotacoesCriptografadas: "iv:tag:ciphertext",
    };

    jest.spyOn(Prontuario, "findById").mockResolvedValue(mockEvolucao);

    await expect(
      ProntuarioService.atualizarEvolucao(
        mockEvolucao._id,
        { titulo: "Tentativa de alteração" },
        { perfil: "Psicologo", psicologoId: mockPsicologoId }
      )
    ).rejects.toThrow("você só pode alterar registros de evolução clínica de sua própria autoria");
  });
});

