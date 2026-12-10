const Agendamento = require("../models/Agendamento");

let timerLembretes = null;

/**
 * Serviço de Lembretes Automáticos (24h e 2h antes da consulta).
 * Reduz o índice de ausências (no-show) enviando notificações via Webhook
 * de WhatsApp / E-mail quando configurados, ou registrando log auditável em modo padrão.
 */
class LembreteService {
  /**
   * Monta o texto do lembrete com dados essenciais da sessão (sem expor dados clínicos sensíveis).
   */
  static formatarMensagemLembrete(agendamento, tipoJanela) {
    const pacNome =
      agendamento.paciente?.nome || agendamento.pacienteNome || "Paciente";
    const psiNome = agendamento.psicologo?.nome || "seu psicólogo";
    const dataFormatada = new Date(agendamento.dataHoraInicio).toLocaleString(
      "pt-BR",
      {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: process.env.TZ || "America/Sao_Paulo",
      },
    );

    const textoOnline =
      agendamento.tipoSessao === "Online" && agendamento.linkVideoconferencia
        ? ` Link da teleconsulta: ${agendamento.linkVideoconferencia}`
        : "";

    return `Olá, ${pacNome}! Lembrete (${tipoJanela}): sua consulta com ${psiNome} está marcada para ${dataFormatada} (${agendamento.tipoSessao || "Presencial"}).${textoOnline}`;
  }

  /**
   * Envia o lembrete para os canais configurados via variáveis de ambiente
   * (WHATSAPP_WEBHOOK_URL e/ou EMAIL_WEBHOOK_URL).
   */
  static async dispararNotificacao(agendamento, tipoJanela) {
    const mensagem = this.formatarMensagemLembrete(agendamento, tipoJanela);
    const destinoTelefone =
      agendamento.paciente?.telefone || agendamento.pacienteTelefone || "";
    const destinoEmail =
      agendamento.paciente?.email || agendamento.pacienteEmail || "";

    const canaisEnviados = [];

    // Disparo via Webhook de WhatsApp (ex.: Evolution API, Z-API, Twilio)
    if (process.env.WHATSAPP_WEBHOOK_URL && destinoTelefone) {
      try {
        await fetch(process.env.WHATSAPP_WEBHOOK_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            telefone: destinoTelefone,
            mensagem,
            agendamentoId: agendamento._id,
            janela: tipoJanela,
          }),
        });
        canaisEnviados.push("whatsapp");
      } catch (err) {
        console.error(
          `[LembreteService] Falha ao enviar WhatsApp para agendamento ${agendamento._id}:`,
          err.message,
        );
      }
    }

    // Disparo via Webhook de E-mail (ex.: Resend, SendGrid, n8n)
    if (process.env.EMAIL_WEBHOOK_URL && destinoEmail) {
      try {
        await fetch(process.env.EMAIL_WEBHOOK_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            para: destinoEmail,
            assunto: `Lembrete de Consulta (${tipoJanela}) - AgendaPsi`,
            mensagem,
            agendamentoId: agendamento._id,
          }),
        });
        canaisEnviados.push("email");
      } catch (err) {
        console.error(
          `[LembreteService] Falha ao enviar E-mail para agendamento ${agendamento._id}:`,
          err.message,
        );
      }
    }

    // Modo log estruturado quando nenhum webhook externo está configurado
    if (canaisEnviados.length === 0) {
      canaisEnviados.push("log");
      if (process.env.NODE_ENV !== "test") {
        console.log(`[LEMBRETE ${tipoJanela}] ${mensagem}`);
      }
    }

    return {
      agendamentoId: agendamento._id,
      tipoJanela,
      canais: canaisEnviados,
      mensagem,
    };
  }

  /**
   * Varre consultas futuras nas janelas de 24h e 2h e dispara lembretes pendentes.
   */
  static async processarLembretesPendentes(agora = new Date()) {
    const agoraMs = agora.getTime();
    const limite24h = new Date(agoraMs + 24 * 60 * 60 * 1000);
    const limite2h = new Date(agoraMs + 2 * 60 * 60 * 1000);

    const [pendentes24h, pendentes2h] = await Promise.all([
      Agendamento.find({
        status: { $in: ["Agendado", "Confirmado"] },
        lembrete24hEnviado: { $ne: true },
        dataHoraInicio: { $gt: agora, $lte: limite24h },
      })
        .populate("paciente", "nome telefone email")
        .populate("psicologo", "nome crp"),
      Agendamento.find({
        status: { $in: ["Agendado", "Confirmado"] },
        lembrete2hEnviado: { $ne: true },
        dataHoraInicio: { $gt: agora, $lte: limite2h },
      })
        .populate("paciente", "nome telefone email")
        .populate("psicologo", "nome crp"),
    ]);

    const detalhes = [];

    for (const ag of pendentes24h) {
      const envio = await this.dispararNotificacao(ag, "24h");
      ag.lembrete24hEnviado = true;
      await ag.save();
      detalhes.push(envio);
    }

    for (const ag of pendentes2h) {
      const envio = await this.dispararNotificacao(ag, "2h");
      ag.lembrete2hEnviado = true;
      await ag.save();
      detalhes.push(envio);
    }

    return {
      enviados24h: pendentes24h.length,
      enviados2h: pendentes2h.length,
      totalEnviados: detalhes.length,
      detalhes,
    };
  }

  /**
   * Inicia o worker periódico em segundo plano (padrão: a cada 15 minutos).
   */
  static iniciarAgendador(intervaloMs = 15 * 60 * 1000) {
    if (timerLembretes) return;
    timerLembretes = setInterval(async () => {
      try {
        await LembreteService.processarLembretesPendentes();
      } catch (err) {
        console.error(
          "[LembreteService] Erro ao processar lembretes:",
          err.message,
        );
      }
    }, intervaloMs);

    // Permite que o processo encerre normalmente no Graceful Shutdown
    if (typeof timerLembretes.unref === "function") {
      timerLembretes.unref();
    }
  }

  static pararAgendador() {
    if (timerLembretes) {
      clearInterval(timerLembretes);
      timerLembretes = null;
    }
  }
}

module.exports = LembreteService;
