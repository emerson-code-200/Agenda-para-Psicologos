/**
 * Script do Portal Público de Auto-Agendamento do Paciente (/agendar.html).
 * Consome apenas endpoints públicos (/api/public/*) sem expor dados sensíveis.
 */
let slotSelecionado = null;

function mostrarErroPortal(mensagem) {
  const box = document.getElementById("portal-erro");
  if (!box) return;
  if (!mensagem) {
    box.classList.add("hidden");
    box.innerText = "";
    return;
  }
  box.innerText = mensagem;
  box.classList.remove("hidden");
}

async function carregarPsicologosPublicos() {
  const select = document.getElementById("portal-psicologo");
  if (!select) return;

  try {
    const res = await fetch("/api/public/psicologos");
    const data = await res.json();

    if (!res.ok || !data.success) {
      select.innerHTML =
        '<option value="">Erro ao carregar profissionais</option>';
      return;
    }

    if (!data.dados || data.dados.length === 0) {
      select.innerHTML =
        '<option value="">Nenhum psicólogo disponível no momento</option>';
      return;
    }

    select.innerHTML = '<option value="">Selecione um profissional...</option>';
    data.dados.forEach((p) => {
      const espec =
        p.especialidades && p.especialidades.length
          ? ` — ${p.especialidades.slice(0, 2).join(", ")}`
          : "";
      const opt = document.createElement("option");
      opt.value = p._id;
      opt.textContent = `${p.nome} (CRP: ${p.crp})${espec}`;
      select.appendChild(opt);
    });
  } catch (err) {
    select.innerHTML = '<option value="">Falha de conexão</option>';
  }
}

async function carregarSlotsDisponiveis() {
  const psicologoId = document.getElementById("portal-psicologo")?.value;
  const data = document.getElementById("portal-data")?.value;
  const container = document.getElementById("portal-slots");
  slotSelecionado = null;

  if (!container) return;
  if (!psicologoId || !data) {
    container.innerHTML =
      '<span class="col-span-full text-slate-400">Selecione um psicólogo e uma data para visualizar os horários disponíveis.</span>';
    return;
  }

  container.innerHTML =
    '<span class="col-span-full text-slate-400">Buscando horários vagos...</span>';

  try {
    const params = new URLSearchParams({ psicologoId, data, duracao: "50" });
    const res = await fetch(`/api/public/disponibilidade?${params.toString()}`);
    const payload = await res.json();

    if (!res.ok || !payload.success) {
      container.innerHTML = `<span class="col-span-full text-rose-600">${payload.error?.message || "Erro ao consultar disponibilidade."}</span>`;
      return;
    }

    if (!payload.slots || payload.slots.length === 0) {
      container.innerHTML =
        '<span class="col-span-full text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3">Não há horários disponíveis nesta data. Por favor, tente outro dia.</span>';
      return;
    }

    container.innerHTML = "";
    payload.slots.forEach((slot) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className =
        "portal-slot-btn py-2 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-400 text-slate-800 font-semibold transition";
      btn.textContent = slot.horaLabel;
      btn.addEventListener("click", () => {
        document.querySelectorAll(".portal-slot-btn").forEach((b) => {
          b.className =
            "portal-slot-btn py-2 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-400 text-slate-800 font-semibold transition";
        });
        btn.className =
          "portal-slot-btn py-2 px-3 rounded-xl border-2 border-teal-600 bg-teal-600 text-white font-bold shadow-sm transition";
        slotSelecionado = slot;
        mostrarErroPortal("");
      });
      container.appendChild(btn);
    });
  } catch (err) {
    container.innerHTML =
      '<span class="col-span-full text-rose-600">Erro de conexão ao consultar horários.</span>';
  }
}

async function enviarPreAgendamento(e) {
  e.preventDefault();
  mostrarErroPortal("");

  const psicologoId = document.getElementById("portal-psicologo")?.value;
  if (!psicologoId || !slotSelecionado) {
    mostrarErroPortal(
      "Por favor, selecione o psicólogo, a data e um horário disponível.",
    );
    return;
  }

  const payload = {
    psicologoId,
    dataHoraInicio: slotSelecionado.inicio,
    dataHoraFim: slotSelecionado.fim,
    tipoSessao: document.getElementById("portal-tipo")?.value || "Presencial",
    pacienteNome: document.getElementById("portal-nome")?.value.trim() || "",
    pacienteTelefone:
      document.getElementById("portal-telefone")?.value.trim() || "",
    pacienteEmail: document.getElementById("portal-email")?.value.trim() || "",
    observacoes: document.getElementById("portal-obs")?.value.trim() || "",
  };

  try {
    const res = await fetch("/api/public/agendar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();

    if (!res.ok || !data.success) {
      mostrarErroPortal(
        data.error?.message || "Não foi possível concluir o pré-agendamento.",
      );
      return;
    }

    const form = document.getElementById("form-portal-agendamento");
    const boxSucesso = document.getElementById("portal-sucesso");
    const textoSucesso = document.getElementById("portal-sucesso-texto");
    const linkSucesso = document.getElementById("portal-sucesso-link");

    if (form) form.classList.add("hidden");
    if (boxSucesso) boxSucesso.classList.remove("hidden");
    if (textoSucesso) {
      const inicioFormatado = new Date(
        data.data.dataHoraInicio,
      ).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
      textoSucesso.textContent = `${data.message} Consulta (${data.data.tipoSessao}) agendada para ${inicioFormatado}.`;
    }
    if (linkSucesso) {
      if (data.data.linkVideoconferencia) {
        linkSucesso.classList.remove("hidden");
        linkSucesso.innerHTML = `<a href="${data.data.linkVideoconferencia}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center space-x-1.5 text-xs font-bold text-teal-700 underline"><i class="bi bi-camera-video-fill"></i><span>Link da Sala de Teleconsulta: ${data.data.linkVideoconferencia}</span></a>`;
      } else {
        linkSucesso.classList.add("hidden");
      }
    }
  } catch (err) {
    mostrarErroPortal("Erro de conexão com o servidor. Tente novamente.");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const inputData = document.getElementById("portal-data");
  if (inputData) {
    const hoje = new Date().toISOString().split("T")[0];
    inputData.min = hoje;
    inputData.value = hoje;
  }

  carregarPsicologosPublicos();

  document
    .getElementById("portal-psicologo")
    ?.addEventListener("change", carregarSlotsDisponiveis);
  document
    .getElementById("portal-data")
    ?.addEventListener("change", carregarSlotsDisponiveis);
  document
    .getElementById("form-portal-agendamento")
    ?.addEventListener("submit", enviarPreAgendamento);
  document
    .getElementById("btn-novo-agendamento")
    ?.addEventListener("click", () => {
      document.getElementById("portal-sucesso")?.classList.add("hidden");
      const form = document.getElementById("form-portal-agendamento");
      if (form) {
        form.reset();
        form.classList.remove("hidden");
      }
      slotSelecionado = null;
      carregarSlotsDisponiveis();
    });
});
