process.env.NODE_ENV = "test";
const mongoose = require("mongoose");
const request = require("supertest");
const AgendamentoService = require("../../src/services/AgendamentoService");
const HorarioService = require("../../src/services/HorarioService");
const LembreteService = require("../../src/services/LembreteService");
const Agendamento = require("../../src/models/Agendamento");
const HorarioTrabalho = require("../../src/models/HorarioTrabalho");
const BloqueioAgenda = require("../../src/models/BloqueioAgenda");
const Psicologo = require("../../src/models/Psicologo");
const app = require("../../src/app");

describe("Novas Funcionalidades (Roadmap 100% Concluído)", () => {
  const mockPsicologoId = new mongoose.Types.ObjectId().toString();
  const mockPacienteId = new mongoose.Types.ObjectId().toString();

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("1. Grade de Horários, Bloqueios e Disponibilidade", () => {
    it("deve validar corretamente BloqueioAgenda no Mongoose 9 (dataFim <= dataInicio)", async () => {
      const bloqueioInvalido = new BloqueioAgenda({
        psicologo: mockPsicologoId,
        dataInicio: new Date("2026-12-20T10:00:00.000Z"),
        dataFim: new Date("2026-12-20T09:00:00.000Z"),
      });

      await expect(bloqueioInvalido.validate()).rejects.toThrow(
        "Data de fim deve ser posterior à data de início.",
      );
    });

    it("deve rejeitar horário que cruza a meia-noite UTC em verificarDentroHorarioTrabalho", async () => {
      jest.spyOn(HorarioTrabalho, "find").mockReturnValue({
        lean: jest.fn().mockResolvedValue([
          { horaInicio: "08:00", horaFim: "23:59", diasSemana: [1], ativo: true },
        ]),
      });

      const inicio = new Date("2026-12-14T23:30:00.000Z"); // Segunda-feira
      const fim = new Date("2026-12-15T00:20:00.000Z"); // Terça-feira (cruzou meia-noite)

      const res = await HorarioService.verificarDentroHorarioTrabalho(
        mockPsicologoId,
        inicio,
        fim,
      );
      expect(res.dentro).toBe(false);
    });

    it("deve calcular slots disponíveis respeitando grade, bloqueios e buffer de 10 min", async () => {
      const dataFutura = "2027-06-14"; // Segunda-feira (diaSemana = 1)

      jest.spyOn(Psicologo, "findById").mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: mockPsicologoId,
          status: "Ativo",
          intervaloMinutos: 10,
        }),
      });
      jest.spyOn(HorarioTrabalho, "find").mockReturnValue({
        lean: jest.fn().mockResolvedValue([
          { diasSemana: [1], horaInicio: "09:00", horaFim: "12:00", ativo: true },
        ]),
      });
      jest.spyOn(BloqueioAgenda, "find").mockReturnValue({
        lean: jest.fn().mockResolvedValue([
          {
            dataInicio: new Date("2027-06-14T10:00:00.000Z"),
            dataFim: new Date("2027-06-14T11:00:00.000Z"),
          },
        ]),
      });
      jest.spyOn(Agendamento, "find").mockReturnValue({
        lean: jest.fn().mockResolvedValue([
          {
            dataHoraInicio: new Date("2027-06-14T09:00:00.000Z"),
            dataHoraFim: new Date("2027-06-14T09:50:00.000Z"),
          },
        ]),
      });

      const slots = await HorarioService.calcularSlotsDisponiveis({
        psicologoId: mockPsicologoId,
        data: dataFutura,
        duracaoMinutos: 50,
      });

      // 09:00 ocupado por agendamento, 10:00 bloqueado, sobra 11:00
      expect(slots).toHaveLength(1);
      expect(slots[0].horaLabel).toBe("11:00");
    });
  });

  describe("2. Teleconsulta Integrada (Jitsi Meet)", () => {
    it("deve gerar link Jitsi automaticamente para consulta Online sem link informado", async () => {
      jest
        .spyOn(HorarioTrabalho, "find")
        .mockReturnValue({ lean: jest.fn().mockResolvedValue([]) });
      jest
        .spyOn(BloqueioAgenda, "findOne")
        .mockReturnValue({ lean: jest.fn().mockResolvedValue(null) });
      jest
        .spyOn(AgendamentoService, "verificarConflitoComIntervalo")
        .mockResolvedValue(false);
      jest
        .spyOn(AgendamentoService, "verificarConflitoPaciente")
        .mockResolvedValue(false);
      jest
        .spyOn(Agendamento.prototype, "save")
        .mockImplementation(function () {
          return Promise.resolve(this);
        });

      const criado = await AgendamentoService.criarAgendamento({
        psicologoId: mockPsicologoId,
        pacienteId: mockPacienteId,
        dataInicio: new Date("2027-06-14T14:00:00.000Z"),
        dataFim: new Date("2027-06-14T14:50:00.000Z"),
        tipoSessao: "Online",
      });

      expect(criado.linkVideoconferencia).toMatch(
        /^https:\/\/meet\.jit\.si\/AgendaPsi-[a-f0-9]{16}$/,
      );
    });
  });

  describe("3. Tolerância de Cancelamento (24h)", () => {
    it("deve rejeitar cancelamento com menos de 24h de antecedência sem permissão administrativa", async () => {
      const mockId = new mongoose.Types.ObjectId().toString();
      const daqui2Horas = new Date(Date.now() + 2 * 60 * 60 * 1000);

      jest.spyOn(AgendamentoService, "buscarPorId").mockResolvedValue({
        _id: mockId,
        status: "Agendado",
        dataHoraInicio: daqui2Horas,
        save: jest.fn(),
      });

      await expect(
        AgendamentoService.cancelarAgendamento(mockId, "Desisti"),
      ).rejects.toThrow("Cancelamento não permitido com menos de 24h");
    });

    it("deve permitir cancelamento com menos de 24h quando ignorarTolerancia=true (Admin)", async () => {
      const mockId = new mongoose.Types.ObjectId().toString();
      const daqui2Horas = new Date(Date.now() + 2 * 60 * 60 * 1000);
      const mockAg = {
        _id: mockId,
        status: "Agendado",
        dataHoraInicio: daqui2Horas,
        save: jest.fn().mockImplementation(function () {
          return Promise.resolve(this);
        }),
      };

      jest.spyOn(AgendamentoService, "buscarPorId").mockResolvedValue(mockAg);

      const res = await AgendamentoService.cancelarAgendamento(
        mockId,
        "Exceção médica",
        { ignorarTolerancia: true },
      );

      expect(res.status).toBe("Cancelado");
      expect(mockAg.save).toHaveBeenCalled();
    });
  });

  describe("4. Recorrência de Sessões", () => {
    it("deve criar série semanal com mesmo recorrenciaId e intervalo de 7 dias", async () => {
      const criarSpy = jest
        .spyOn(AgendamentoService, "criarAgendamento")
        .mockImplementation(async (dados) => ({
          _id: new mongoose.Types.ObjectId(),
          dataHoraInicio: dados.dataHoraInicio,
          dataHoraFim: dados.dataHoraFim,
          recorrenciaId: dados.recorrenciaId,
          recorrenciaFrequencia: dados.recorrenciaFrequencia,
        }));

      const resultado = await AgendamentoService.criarAgendamentoRecorrente({
        psicologoId: mockPsicologoId,
        pacienteId: mockPacienteId,
        dataHoraInicio: "2027-06-14T14:00:00.000Z",
        dataHoraFim: "2027-06-14T14:50:00.000Z",
        frequencia: "Semanal",
        quantidadeSessoes: 3,
      });

      expect(resultado.totalCriados).toBe(3);
      expect(resultado.recorrenciaId).toBeTruthy();
      expect(criarSpy).toHaveBeenCalledTimes(3);
      expect(resultado.agendamentos[0].recorrenciaId).toBe(
        resultado.agendamentos[2].recorrenciaId,
      );
      const diffDias =
        (resultado.agendamentos[1].dataHoraInicio -
          resultado.agendamentos[0].dataHoraInicio) /
        (24 * 60 * 60 * 1000);
      expect(diffDias).toBe(7);
    });
  });

  describe("5. Lembretes Automáticos (Worker)", () => {
    it("deve processar lembretes pendentes nas janelas de 24h e 2h e marcar como enviados", async () => {
      const ag24h = {
        _id: new mongoose.Types.ObjectId(),
        pacienteNome: "Carlos Silva",
        psicologo: { nome: "Dra. Ana" },
        dataHoraInicio: new Date(Date.now() + 10 * 60 * 60 * 1000),
        tipoSessao: "Online",
        linkVideoconferencia: "https://meet.jit.si/AgendaPsi-1234",
        lembrete24hEnviado: false,
        save: jest.fn().mockResolvedValue(true),
      };

      const makeQuery = (result) => ({
        populate: jest.fn().mockReturnValue({
          populate: jest.fn().mockResolvedValue(result),
        }),
      });

      jest
        .spyOn(Agendamento, "find")
        .mockReturnValueOnce(makeQuery([ag24h]))
        .mockReturnValueOnce(makeQuery([]));

      const res = await LembreteService.processarLembretesPendentes();
      expect(res.enviados24h).toBe(1);
      expect(res.enviados2h).toBe(0);
      expect(ag24h.lembrete24hEnviado).toBe(true);
      expect(ag24h.save).toHaveBeenCalled();
      expect(res.detalhes[0].mensagem).toContain(
        "https://meet.jit.si/AgendaPsi-1234",
      );
    });
  });

  describe("6. Rotas Públicas do Portal de Auto-Agendamento e Rotas de Horários", () => {
    it("deve listar psicólogos ativos no endpoint público sem exigir token", async () => {
      jest.spyOn(Psicologo, "find").mockReturnValue({
        select: jest.fn().mockReturnValue({
          sort: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue([
              {
                _id: mockPsicologoId,
                nome: "Dra. Maria",
                crp: "06/987654",
                especialidades: ["TCC"],
              },
            ]),
          }),
        }),
      });

      const res = await request(app).get("/api/public/psicologos");
      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.dados).toHaveLength(1);
      expect(res.body.dados[0].nome).toBe("Dra. Maria");
    });

    it("deve exigir autenticação (401) para acessar /api/horarios", async () => {
      const res = await request(app).get(`/api/horarios/${mockPsicologoId}`);
      expect(res.statusCode).toBe(401);
    });

    it("deve validar nome e telefone obrigatórios no pré-agendamento público (400)", async () => {
      const res = await request(app).post("/api/public/agendar").send({
        psicologoId: mockPsicologoId,
      });
      expect(res.statusCode).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });
});
