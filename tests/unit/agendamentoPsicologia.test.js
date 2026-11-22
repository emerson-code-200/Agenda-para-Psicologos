const mongoose = require("mongoose");
const AgendamentoService = require("../../src/services/AgendamentoService");
const Agendamento = require("../../src/models/Agendamento");

jest.mock("../../src/services/HorarioService", () => ({
  verificarDentroHorarioTrabalho: jest.fn().mockResolvedValue({ dentro: true }),
  verificarBloqueio: jest.fn().mockResolvedValue(null),
}));

describe("Módulo de Agendamento Psicologia - Prevenção de Conflitos e Intervalo", () => {
  const mockPsicologoId = new mongoose.Types.ObjectId().toString();
  const mockPacienteId = new mongoose.Types.ObjectId().toString();

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("deve rejeitar agendamento que respeita o horário mas viola o intervalo mínimo obrigatório (10 min)", async () => {
    // Consulta existente: 14:00 às 14:50. Com intervalo de 10 min, o psicólogo só está livre às 15:00.
    // Tentativa de agendamento às 14:55:
    const dadosDuranteIntervalo = {
      psicologoId: mockPsicologoId,
      pacienteId: mockPacienteId,
      dataInicio: new Date("2026-11-10T14:55:00.000Z"),
      dataFim: new Date("2026-11-10T15:45:00.000Z"),
    };

    jest
      .spyOn(AgendamentoService, "verificarConflitoComIntervalo")
      .mockResolvedValue(true);

    await expect(
      AgendamentoService.criarAgendamento(dadosDuranteIntervalo)
    ).rejects.toThrow(
      "Horário indisponível: deve haver um intervalo mínimo de 10 minutos entre as consultas do psicólogo."
    );
  });

  it("deve rejeitar agendamento com horário de término anterior ou igual ao início", async () => {
    const dadosInvalidos = {
      psicologoId: mockPsicologoId,
      pacienteId: mockPacienteId,
      dataInicio: new Date("2026-11-10T15:00:00.000Z"),
      dataFim: new Date("2026-11-10T14:50:00.000Z"),
    };

    await expect(
      AgendamentoService.criarAgendamento(dadosInvalidos)
    ).rejects.toThrow(
      "O horário de término deve ser posterior ao horário de início."
    );
  });

  it("deve rejeitar agendamento sem dados obrigatórios", async () => {
    await expect(
      AgendamentoService.criarAgendamento({})
    ).rejects.toThrow(
      "Psicólogo, paciente, data/hora de início e término são obrigatórios."
    );
  });

  it("deve rejeitar quando o paciente possui conflito de horário", async () => {
    const dados = {
      psicologoId: mockPsicologoId,
      pacienteId: mockPacienteId,
      dataInicio: new Date("2026-11-10T16:00:00.000Z"),
      dataFim: new Date("2026-11-10T16:50:00.000Z"),
    };

    jest
      .spyOn(AgendamentoService, "verificarConflitoComIntervalo")
      .mockResolvedValue(false);
    jest
      .spyOn(AgendamentoService, "verificarConflitoPaciente")
      .mockResolvedValue(true);

    await expect(
      AgendamentoService.criarAgendamento(dados)
    ).rejects.toThrow(
      "Paciente já possui um agendamento conflitante neste horário."
    );
  });

  it("deve criar agendamento com sucesso quando não há conflito nem violação de intervalo", async () => {
    const dados = {
      psicologoId: mockPsicologoId,
      pacienteId: mockPacienteId,
      dataInicio: new Date("2026-11-10T16:00:00.000Z"),
      dataFim: new Date("2026-11-10T16:50:00.000Z"),
      valorSessao: 180,
    };

    jest
      .spyOn(AgendamentoService, "verificarConflitoComIntervalo")
      .mockResolvedValue(false);
    jest
      .spyOn(AgendamentoService, "verificarConflitoPaciente")
      .mockResolvedValue(false);

    const mockAgendamentoSalvo = {
      _id: new mongoose.Types.ObjectId(),
      ...dados,
      status: "Agendado",
      pago: false,
    };

    jest
      .spyOn(Agendamento.prototype, "save")
      .mockResolvedValue(mockAgendamentoSalvo);

    const resultado = await AgendamentoService.criarAgendamento(dados);

    expect(resultado).toBeDefined();
    expect(resultado.status).toBe("Agendado");
    expect(resultado.valorSessao).toBe(180);
  });

  it("deve detectar conflito de intervalo usando query no banco em verificarConflitoComIntervalo", async () => {
    const findOneSpy = jest
      .spyOn(Agendamento, "findOne")
      .mockResolvedValue({ _id: new mongoose.Types.ObjectId() });

    const conflito = await AgendamentoService.verificarConflitoComIntervalo({
      psicologoId: mockPsicologoId,
      dataInicio: new Date("2026-11-10T14:55:00.000Z"),
      dataFim: new Date("2026-11-10T15:45:00.000Z"),
    });

    expect(conflito).toBe(true);
    expect(findOneSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        psicologo: mockPsicologoId,
        status: { $ne: "Cancelado" },
      })
    );
  });

  it("deve cancelar agendamento e registrar motivo de cancelamento", async () => {
    const mockId = new mongoose.Types.ObjectId().toString();
    const mockAgendamento = {
      _id: mockId,
      status: "Agendado",
      motivoCancelamento: "",
      save: jest.fn().mockResolvedValue(true),
    };

    jest.spyOn(AgendamentoService, "buscarPorId").mockResolvedValue(mockAgendamento);

    const resultado = await AgendamentoService.cancelarAgendamento(mockId, "Imprevisto pessoal do paciente");
    expect(mockAgendamento.status).toBe("Cancelado");
    expect(mockAgendamento.motivoCancelamento).toBe("Imprevisto pessoal do paciente");
    expect(mockAgendamento.save).toHaveBeenCalled();
  });

  it("deve rejeitar cancelamento de consulta que já se encontra cancelada", async () => {
    const mockId = new mongoose.Types.ObjectId().toString();
    const mockAgendamentoCancelado = {
      _id: mockId,
      status: "Cancelado",
    };

    jest.spyOn(AgendamentoService, "buscarPorId").mockResolvedValue(mockAgendamentoCancelado);

    await expect(
      AgendamentoService.cancelarAgendamento(mockId, "Tentando cancelar de novo")
    ).rejects.toThrow("Este agendamento já está cancelado.");
  });

  it("deve validar conflito do novo paciente ao atualizar agendamento trocando apenas o paciente", async () => {
    const mockId = new mongoose.Types.ObjectId().toString();
    const mockPacienteAntigoId = new mongoose.Types.ObjectId().toString();
    const mockNovoPacienteId = new mongoose.Types.ObjectId().toString();

    const agendamentoExistente = {
      _id: mockId,
      psicologo: mockPsicologoId,
      paciente: mockPacienteAntigoId,
      dataHoraInicio: new Date("2026-11-10T14:00:00.000Z"),
      dataHoraFim: new Date("2026-11-10T14:50:00.000Z"),
      status: "Agendado",
      save: jest.fn().mockResolvedValue(true),
    };

    jest.spyOn(AgendamentoService, "buscarPorId").mockResolvedValue(agendamentoExistente);
    jest.spyOn(AgendamentoService, "verificarConflitoPaciente").mockResolvedValue(true);

    await expect(
      AgendamentoService.atualizarAgendamento(mockId, {
        pacienteId: mockNovoPacienteId,
      })
    ).rejects.toThrow("Paciente já possui um agendamento conflitante neste horário.");
  });

  it("deve calcular relatório consolidado com métricas financeiras", async () => {
    const mockAgregacao = [
      { _id: "Realizado", quantidade: 5, faturamentoTotal: 1000, totalPago: 1000 },
      { _id: "Agendado", quantidade: 3, faturamentoTotal: 600, totalPago: 0 },
    ];

    jest.spyOn(Agendamento, "aggregate").mockResolvedValue(mockAgregacao);

    const relatorio = await AgendamentoService.obterRelatorio();
    expect(relatorio.totalConsultas).toBe(8);
    expect(relatorio.faturamentoGeral).toBe(1600);
    expect(relatorio.faturamentoRecebido).toBe(1000);
  });

  it("deve remarcar agendamento via drag-and-drop atualizando dataHoraInicio e dataHoraFim", async () => {
    const mockId = new mongoose.Types.ObjectId().toString();
    const agendamentoExistente = {
      _id: mockId,
      psicologo: mockPsicologoId,
      paciente: mockPacienteId,
      dataHoraInicio: new Date("2026-11-10T14:00:00.000Z"),
      dataHoraFim: new Date("2026-11-10T14:50:00.000Z"),
      status: "Agendado",
      save: jest.fn().mockImplementation(function () {
        return Promise.resolve(this);
      }),
    };

    jest.spyOn(AgendamentoService, "buscarPorId").mockResolvedValue(agendamentoExistente);
    jest.spyOn(AgendamentoService, "verificarConflitoComIntervalo").mockResolvedValue(false);
    jest.spyOn(AgendamentoService, "verificarConflitoPaciente").mockResolvedValue(false);

    const novoInicio = new Date("2026-11-11T10:00:00.000Z");
    const novoFim = new Date("2026-11-11T10:50:00.000Z");

    const resultado = await AgendamentoService.atualizarAgendamento(mockId, {
      dataHoraInicio: novoInicio,
      dataHoraFim: novoFim,
    });

    expect(resultado.dataHoraInicio).toEqual(novoInicio);
    expect(resultado.dataHoraFim).toEqual(novoFim);
    expect(agendamentoExistente.save).toHaveBeenCalled();
  });

  it("deve rejeitar remarcação via drag-and-drop quando violar intervalo de 10 min", async () => {
    const mockId = new mongoose.Types.ObjectId().toString();
    const agendamentoExistente = {
      _id: mockId,
      psicologo: mockPsicologoId,
      paciente: mockPacienteId,
      dataHoraInicio: new Date("2026-11-10T14:00:00.000Z"),
      dataHoraFim: new Date("2026-11-10T14:50:00.000Z"),
      status: "Agendado",
      save: jest.fn().mockResolvedValue(true),
    };

    jest.spyOn(AgendamentoService, "buscarPorId").mockResolvedValue(agendamentoExistente);
    jest.spyOn(AgendamentoService, "verificarConflitoComIntervalo").mockResolvedValue(true);

    await expect(
      AgendamentoService.atualizarAgendamento(mockId, {
        dataHoraInicio: new Date("2026-11-10T14:55:00.000Z"),
        dataHoraFim: new Date("2026-11-10T15:45:00.000Z"),
      })
    ).rejects.toThrow(
      "Horário indisponível: deve haver um intervalo mínimo de 10 minutos entre as consultas do psicólogo."
    );
  });

  it("deve atualizar duração de agendamento via resize", async () => {
    const mockId = new mongoose.Types.ObjectId().toString();
    const agendamentoExistente = {
      _id: mockId,
      psicologo: mockPsicologoId,
      paciente: mockPacienteId,
      dataHoraInicio: new Date("2026-11-10T14:00:00.000Z"),
      dataHoraFim: new Date("2026-11-10T14:50:00.000Z"),
      status: "Agendado",
      save: jest.fn().mockImplementation(function () {
        return Promise.resolve(this);
      }),
    };

    jest.spyOn(AgendamentoService, "buscarPorId").mockResolvedValue(agendamentoExistente);
    jest.spyOn(AgendamentoService, "verificarConflitoComIntervalo").mockResolvedValue(false);
    jest.spyOn(AgendamentoService, "verificarConflitoPaciente").mockResolvedValue(false);

    const novoFimEstendido = new Date("2026-11-10T15:20:00.000Z"); // 80 minutos

    const resultado = await AgendamentoService.atualizarAgendamento(mockId, {
      dataHoraFim: novoFimEstendido,
    });

    expect(resultado.dataHoraFim).toEqual(novoFimEstendido);
    expect(agendamentoExistente.save).toHaveBeenCalled();
  });

  it("deve criar agendamento recebendo dados diretos do paciente (nome e telefone)", async () => {
    const Paciente = require("../../src/models/Paciente");
    jest.spyOn(Paciente, "findOne").mockResolvedValue(null);
    jest.spyOn(Paciente, "create").mockResolvedValue({
      _id: new mongoose.Types.ObjectId(),
      nome: "Paciente Direto",
      telefone: "(11) 98888-7777",
    });

    jest.spyOn(AgendamentoService, "verificarConflitoComIntervalo").mockResolvedValue(false);
    jest.spyOn(AgendamentoService, "verificarConflitoPaciente").mockResolvedValue(false);

    const dados = {
      psicologoId: mockPsicologoId,
      pacienteNome: "Paciente Direto",
      pacienteTelefone: "(11) 98888-7777",
      dataInicio: new Date("2026-11-12T10:00:00.000Z"),
      dataFim: new Date("2026-11-12T10:50:00.000Z"),
    };

    jest.spyOn(Agendamento.prototype, "save").mockImplementation(function () {
      return Promise.resolve(this);
    });

    const agendamento = await AgendamentoService.criarAgendamento(dados);
    expect(agendamento.pacienteNome).toBe("Paciente Direto");
    expect(agendamento.pacienteTelefone).toBe("(11) 98888-7777");
    expect(agendamento.paciente).toBeDefined();
  });
});
