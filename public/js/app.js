let psicologosCache = [];
let pacientesCache = [];
let calendarInstance = null;
let usuarioAtual = null;
let agendamentoDetalheAtual = null;
let timeoutBuscaPaciente = null;

// ==========================================
// 1. DELEGAÇÃO DE EVENTOS (REGISTRADA PRIMEIRO!)
// ==========================================
const acoesClique = {
  switchTab,
  openModal,
  "open-modal": openModal,
  closeModal,
  "close-modal": closeModal,
  carregarAgendamentos,
  alternarAbaAuth,
  fazerLogout,
  cancelarConsulta,
  abrirProntuario,
  arquivarPaciente,
  desativarPsicologo,
  atualizarStatusConsulta,
};

const acoesFormulario = {
  salvarAgendamento,
  salvarPaciente,
  salvarPsicologo,
  fazerLogin,
  fazerRegistro,
  salvarEvolucao,
};

document.addEventListener("click", (event) => {
  const elemento = event.target.closest("[data-action]");
  if (!elemento) return;

  const acao = acoesClique[elemento.dataset.action];
  if (!acao) return;

  event.preventDefault();
  if (elemento.dataset.action === "abrirProntuario") {
    acao(elemento.dataset.id, decodeURIComponent(elemento.dataset.name));
  } else if (elemento.dataset.action === "atualizarStatusConsulta") {
    acao(elemento.dataset.id, elemento.dataset.status);
  } else {
    acao(elemento.dataset.arg || elemento.dataset.modal || elemento.dataset.id);
  }
});

document.addEventListener("submit", (event) => {
  const acao = acoesFormulario[event.target.dataset.submitAction];
  if (!acao) return;
  event.preventDefault();
  acao(event);
});

document.addEventListener("change", (event) => {
  if (event.target.dataset.changeAction === "carregarAgendamentos") {
    carregarAgendamentos();
  }
});

// ==========================================
// 2. GERENCIAMENTO DE AUTENTICAÇÃO E SESSÃO
// ==========================================
function getToken() {
  return localStorage.getItem("agenda_psi_token") || "";
}

function getUsuario() {
  try {
    return JSON.parse(localStorage.getItem("agenda_psi_user")) || null;
  } catch (e) {
    return null;
  }
}

function setAuth(token, usuario) {
  usuarioAtual = usuario;
  localStorage.setItem("agenda_psi_token", token);
  localStorage.setItem("agenda_psi_user", JSON.stringify(usuario));
  renderizarSessao();
  carregarDashboard();
  carregarPsicologos();
  carregarPacientes();
  if (calendarInstance) calendarInstance.refetchEvents();
}

function fazerLogout() {
  usuarioAtual = null;
  localStorage.removeItem("agenda_psi_token");
  localStorage.removeItem("agenda_psi_user");
  psicologosCache = [];
  pacientesCache = [];
  renderizarSessao();
  openModal("modal-auth");
}

function alternarAbaAuth(aba) {
  const formLogin = document.getElementById("form-login");
  const formRegistro = document.getElementById("form-registro");
  const btnLogin = document.getElementById("tab-btn-login");
  const btnReg = document.getElementById("tab-btn-registro");
  const title = document.getElementById("auth-modal-title");

  document.getElementById("login-error")?.classList.add("hidden");
  document.getElementById("reg-error")?.classList.add("hidden");

  if (!formLogin || !formRegistro || !btnLogin || !btnReg || !title) return;

  if (aba === "login") {
    formLogin.classList.remove("hidden");
    formRegistro.classList.add("hidden");
    btnLogin.className = "flex-1 py-2 text-teal-600 border-b-2 border-teal-600";
    btnReg.className = "flex-1 py-2 text-slate-500 hover:text-slate-800";
    title.innerText = "Entrar na AgendaPsi";
  } else {
    formLogin.classList.add("hidden");
    formRegistro.classList.remove("hidden");
    btnReg.className = "flex-1 py-2 text-teal-600 border-b-2 border-teal-600";
    btnLogin.className = "flex-1 py-2 text-slate-500 hover:text-slate-800";
    title.innerText = "Criar Nova Conta";
  }
}

function renderizarSessao() {
  const sessionContainer = document.getElementById("user-session");
  if (!sessionContainer) return;

  const usuario = getUsuario();
  usuarioAtual = usuario;

  if (usuario && getToken()) {
    const perfilColors = {
      Admin: "bg-purple-100 text-purple-800",
      Psicologo: "bg-teal-100 text-teal-800",
      Recepcionista: "bg-amber-100 text-amber-800",
    };
    const badgeClass =
      perfilColors[usuario.perfil] || "bg-slate-100 text-slate-700";

    sessionContainer.innerHTML = `
      <div class="flex items-center space-x-2">
        <div class="w-8 h-8 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center font-bold text-xs shadow-inner">
          ${(usuario.nome || "U").charAt(0).toUpperCase()}
        </div>
        <div class="hidden lg:block text-left text-xs leading-tight">
          <span class="font-bold text-slate-900 block truncate max-w-[120px]">${usuario.nome}</span>
          <span class="px-1.5 py-0.2 rounded text-[10px] font-semibold ${badgeClass}">${usuario.perfil}</span>
        </div>
        <button
          data-action="fazerLogout"
          title="Encerrar sessão"
          class="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-slate-100 transition"
        >
          <i class="bi bi-box-arrow-right text-base"></i>
        </button>
      </div>
    `;
  } else {
    sessionContainer.innerHTML = `
      <button
        data-action="openModal" data-arg="modal-auth"
        class="text-xs font-semibold px-3 py-1.5 rounded-lg bg-teal-600 text-white hover:bg-teal-700 transition flex items-center shadow-sm"
      >
        <i class="bi bi-box-arrow-in-right mr-1.5"></i> Entrar
      </button>
    `;
  }
}

async function apiFetch(url, options = {}) {
  const token = getToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(url, { ...options, headers });

  if (res.status === 401) {
    fazerLogout();
    throw new Error("Sessão expirada ou não autorizada. Faça login novamente.");
  }

  return res;
}

async function fazerLogin(e) {
  e.preventDefault();
  const errBox = document.getElementById("login-error");
  if (errBox) errBox.classList.add("hidden");

  const email = document.getElementById("login-email")?.value.trim() || "";
  const senha = document.getElementById("login-senha")?.value || "";

  try {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, senha }),
    });
    const data = await res.json();

    if (!res.ok) {
      if (errBox) {
        errBox.innerText = data.error
          ? data.error.message
          : "Erro ao efetuar login.";
        errBox.classList.remove("hidden");
      }
      return;
    }

    setAuth(data.token, data.usuario);
    closeModal("modal-auth");
    document.getElementById("form-login")?.reset();
    mostrarToast("Login realizado com sucesso!", "success");
  } catch (err) {
    if (errBox) {
      errBox.innerText = err.message || "Erro de conexão ao realizar login.";
      errBox.classList.remove("hidden");
    }
  }
}

async function fazerRegistro(e) {
  e.preventDefault();
  const errBox = document.getElementById("reg-error");
  if (errBox) errBox.classList.add("hidden");

  const payload = {
    nome: document.getElementById("reg-nome")?.value.trim() || "",
    email: document.getElementById("reg-email")?.value.trim() || "",
    senha: document.getElementById("reg-senha")?.value || "",
    perfil: document.getElementById("reg-perfil")?.value || "Recepcionista",
  };

  try {
    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();

    if (!res.ok) {
      if (errBox) {
        errBox.innerText = data.error
          ? data.error.message
          : "Erro ao cadastrar usuário.";
        errBox.classList.remove("hidden");
      }
      return;
    }

    setAuth(data.token, data.usuario);
    closeModal("modal-auth");
    document.getElementById("form-registro")?.reset();
    mostrarToast("Conta criada com sucesso!", "success");
  } catch (err) {
    if (errBox) {
      errBox.innerText = err.message || "Erro de conexão ao cadastrar usuário.";
      errBox.classList.remove("hidden");
    }
  }
}

// ==========================================
// 3. OPERAÇÕES GERAIS DA AGENDA
// ==========================================
async function checkHealth() {
  const badge = document.getElementById("health-badge");
  const text = document.getElementById("health-text");
  if (!badge || !text) return;

  try {
    const res = await fetch("/health");
    const data = await res.json();
    if (data.status === "healthy") {
      text.innerText = "Online";
      badge.className =
        "flex items-center space-x-2 text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200";
    } else {
      text.innerText = "Banco Offline";
      badge.className =
        "flex items-center space-x-2 text-xs font-semibold px-2.5 py-1 rounded-full bg-red-50 text-red-700 border border-red-200";
    }
  } catch (e) {
    text.innerText = "Servidor Offline";
    badge.className =
      "flex items-center space-x-2 text-xs font-semibold px-2.5 py-1 rounded-full bg-red-50 text-red-700 border border-red-200";
  }
}

function switchTab(tabId) {
  document
    .querySelectorAll(".tab-content")
    .forEach((el) => el.classList.add("hidden"));
  const targetTab = document.getElementById("tab-" + tabId);
  if (targetTab) targetTab.classList.remove("hidden");

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    if (btn.dataset.tab === tabId) {
      btn.className =
        "nav-btn px-4 py-2 text-sm font-semibold rounded-lg bg-teal-50 text-teal-700";
    } else {
      btn.className =
        "nav-btn px-4 py-2 text-sm font-medium rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100";
    }
  });

  if (tabId === "dashboard") carregarDashboard();
  if (tabId === "consultas") carregarAgendamentos();
  if (tabId === "pacientes") carregarPacientes();
  if (tabId === "psicologos") carregarPsicologos();
  if (tabId === "calendario") {
    if (!calendarInstance) {
      inicializarCalendario();
    } else {
      setTimeout(() => {
        calendarInstance.updateSize();
        calendarInstance.refetchEvents();
      }, 50);
    }
  }
}

function openModal(id) {
  if (!id) return;
  const modal = document.getElementById(id);
  if (modal) modal.classList.remove("hidden");
  if (id === "modal-agendamento") preencherSelectsModal();
}

function closeModal(id) {
  if (!id) return;
  const modal = document.getElementById(id);
  if (modal) modal.classList.add("hidden");
}

async function preencherSelectsModal() {
  const selectPsi = document.getElementById("ag-psicologo");

  if (psicologosCache.length === 0) {
    try {
      const res = await apiFetch("/api/psicologos");
      const data = await res.json();
      if (data.success && data.dados) psicologosCache = data.dados;
    } catch (e) {
      console.error(e);
    }
  }

  if (selectPsi) {
    selectPsi.innerHTML = '<option value="">Selecione o Psicólogo...</option>';
    psicologosCache.forEach((p) => {
      selectPsi.innerHTML += `<option value="${p._id}">${p.nome} (CRP: ${p.crp})</option>`;
    });
  }

  const agInicio = document.getElementById("ag-inicio");
  const agFim = document.getElementById("ag-fim");
  if (agInicio && agFim && !agInicio.value) {
    const now = new Date();
    now.setMinutes(0, 0, 0);
    now.setHours(now.getHours() + 1);
    const end = new Date(now.getTime() + 50 * 60 * 1000);
    const toLocalIso = (d) =>
      new Date(d.getTime() - d.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
    agInicio.value = toLocalIso(now);
    agFim.value = toLocalIso(end);
  }
}

async function carregarDashboard() {
  if (!getToken()) return;
  try {
    const [relRes, pacRes, agRes] = await Promise.all([
      apiFetch("/api/agendamentos/relatorio").catch(() => null),
      apiFetch("/api/pacientes?limit=100").catch(() => null),
      apiFetch("/api/agendamentos?limit=5").catch(() => null),
    ]);

    if (relRes && relRes.ok) {
      const relData = await relRes.json();
      if (relData.success && relData.data) {
        const elTotal = document.getElementById("kpi-total");
        const elFat = document.getElementById("kpi-faturamento");
        const elRec = document.getElementById("kpi-recebido");
        if (elTotal) elTotal.innerText = relData.data.totalConsultas || 0;
        if (elFat) {
          elFat.innerText = (relData.data.faturamentoGeral || 0).toLocaleString(
            "pt-BR",
            { style: "currency", currency: "BRL" },
          );
        }
        if (elRec) {
          elRec.innerText = (
            relData.data.faturamentoRecebido || 0
          ).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
        }
      }
    }

    if (pacRes && pacRes.ok) {
      const pacData = await pacRes.json();
      if (pacData.success) {
        const elPac = document.getElementById("kpi-pacientes");
        if (elPac) elPac.innerText = pacData.total || 0;
        pacientesCache = pacData.dados || [];
      }
    }

    if (agRes && agRes.ok) {
      const agData = await agRes.json();
      const tbody = document.getElementById("dashboard-recent-table");
      if (!tbody) return;

      if (agData.success && agData.dados && agData.dados.length > 0) {
        tbody.innerHTML = agData.dados
          .map(
            (a) => `
              <tr class="hover:bg-slate-50">
                <td class="py-3 px-4 font-medium text-slate-900">${a.paciente ? a.paciente.nome : a.pacienteNome || "N/A"}</td>
                <td class="py-3 px-4 text-slate-600">${a.psicologo ? a.psicologo.nome : "N/A"}</td>
                <td class="py-3 px-4 text-slate-600">${new Date(a.dataHoraInicio).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</td>
                <td class="py-3 px-4"><span class="px-2 py-0.5 rounded text-xs font-semibold ${getStatusBadge(a.status)}">${a.status}</span></td>
              </tr>
            `,
          )
          .join("");
      } else {
        tbody.innerHTML =
          '<tr><td colspan="4" class="py-6 text-center text-slate-400">Nenhum agendamento recente.</td></tr>';
      }
    }
  } catch (err) {
    console.error(err);
  }
}

async function carregarAgendamentos() {
  if (!getToken()) return;
  const status = document.getElementById("filter-status")?.value || "";
  const url = status
    ? `/api/agendamentos?status=${encodeURIComponent(status)}`
    : "/api/agendamentos";

  try {
    const res = await apiFetch(url);
    const data = await res.json();
    const tbody = document.getElementById("agendamentos-table");
    if (!tbody) return;

    if (data.success && data.dados && data.dados.length > 0) {
      tbody.innerHTML = data.dados
        .map(
          (a) => `
            <tr class="hover:bg-slate-50">
              <td class="py-3 px-4 font-semibold text-slate-900">${a.paciente ? a.paciente.nome : a.pacienteNome || "Paciente"}</td>
              <td class="py-3 px-4 text-slate-600">${a.psicologo ? a.psicologo.nome : "N/A"}</td>
              <td class="py-3 px-4 text-slate-700">${new Date(a.dataHoraInicio).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</td>
              <td class="py-3 px-4 text-slate-700">${new Date(a.dataHoraFim).toLocaleString("pt-BR", { timeStyle: "short" })}</td>
              <td class="py-3 px-4 text-slate-600">${a.tipoSessao || "Presencial"}</td>
              <td class="py-3 px-4 font-medium">${(a.valorSessao || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</td>
              <td class="py-3 px-4"><span class="px-2 py-0.5 rounded text-xs font-semibold ${getStatusBadge(a.status)}">${a.status}</span></td>
              <td class="py-3 px-4 text-right">
                ${
                  a.status !== "Cancelado"
                    ? `<button data-action="cancelarConsulta" data-arg="${a._id}" class="text-xs text-red-600 hover:text-red-800 font-semibold">Cancelar</button>`
                    : '<span class="text-xs text-slate-400">Cancelado</span>'
                }
              </td>
            </tr>
          `,
        )
        .join("");
    } else {
      tbody.innerHTML =
        '<tr><td colspan="8" class="py-6 text-center text-slate-400">Nenhum agendamento encontrado.</td></tr>';
    }
  } catch (e) {
    console.error(e);
  }
}

async function carregarPacientes() {
  if (!getToken()) return;
  const busca = document.getElementById("search-paciente")?.value.trim() || "";
  const url = busca
    ? `/api/pacientes?busca=${encodeURIComponent(busca)}`
    : "/api/pacientes";

  try {
    const res = await apiFetch(url);
    const data = await res.json();
    const tbody = document.getElementById("pacientes-table");
    if (!tbody) return;

    if (data.success && data.dados && data.dados.length > 0) {
      pacientesCache = data.dados;
      const usuario = getUsuario();
      const podeVerProntuario =
        usuario &&
        (usuario.perfil === "Admin" || usuario.perfil === "Psicologo");

      tbody.innerHTML = data.dados
        .map(
          (p) => `
            <tr class="hover:bg-slate-50">
              <td class="py-3 px-4 font-semibold text-slate-900">${p.nome}</td>
              <td class="py-3 px-4 text-slate-600">${p.telefone}</td>
              <td class="py-3 px-4 text-slate-600">${p.cpf || "Não informado"}</td>
              <td class="py-3 px-4 text-slate-600">${p.email || "Não informado"}</td>
              <td class="py-3 px-4"><span class="px-2 py-0.5 rounded text-xs font-semibold ${p.status === "Ativo" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"}">${p.status}</span></td>
              <td class="py-3 px-4 text-right space-x-2">
                ${
                  podeVerProntuario
                    ? `<button data-action="abrirProntuario" data-id="${p._id}" data-name="${encodeURIComponent(p.nome)}" class="text-xs text-teal-700 hover:text-teal-900 font-semibold bg-teal-50 hover:bg-teal-100 px-2.5 py-1 rounded-lg border border-teal-200 transition">
                         <i class="bi bi-journal-medical mr-1"></i>Prontuário
                       </button>`
                    : ""
                }
                <button data-action="arquivarPaciente" data-arg="${p._id}" class="text-xs text-slate-500 hover:text-red-600">Arquivar</button>
              </td>
            </tr>
          `,
        )
        .join("");
    } else {
      tbody.innerHTML =
        '<tr><td colspan="6" class="py-6 text-center text-slate-400">Nenhum paciente cadastrado.</td></tr>';
    }
  } catch (e) {
    console.error(e);
  }
}

async function abrirProntuario(pacienteId, nomePaciente) {
  const inputId = document.getElementById("pront-paciente-id");
  const titleEl = document.getElementById("pront-paciente-nome");
  if (inputId) inputId.value = pacienteId;
  if (titleEl) titleEl.innerText = `Prontuário: ${nomePaciente}`;

  document.getElementById("form-prontuario")?.reset();
  document.getElementById("pront-error")?.classList.add("hidden");
  openModal("modal-prontuario");
  await carregarEvolucoes(pacienteId);
}

async function carregarEvolucoes(pacienteId) {
  const timeline = document.getElementById("prontuario-timeline");
  if (!timeline) return;

  timeline.innerHTML =
    '<div class="py-8 text-center text-slate-400 text-xs">Carregando histórico confidencial...</div>';

  try {
    const res = await apiFetch(`/api/prontuarios/paciente/${pacienteId}`);
    const data = await res.json();

    if (data.success && data.dados && data.dados.length > 0) {
      const humorCores = {
        Estável: "bg-emerald-50 text-emerald-700 border-emerald-200",
        Ansioso: "bg-amber-50 text-amber-700 border-amber-200",
        Depressivo: "bg-blue-50 text-blue-700 border-blue-200",
        Eufórico: "bg-purple-50 text-purple-700 border-purple-200",
        Irritado: "bg-orange-50 text-orange-700 border-orange-200",
        "Em Crise": "bg-rose-50 text-rose-700 border-rose-200",
        Outro: "bg-slate-50 text-slate-700 border-slate-200",
      };

      timeline.innerHTML = data.dados
        .map(
          (ev) => `
              <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-2">
                <div class="flex items-center justify-between">
                  <div class="flex items-center space-x-2">
                    <span class="font-bold text-slate-900 text-sm">${ev.titulo}</span>
                    <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full border ${humorCores[ev.humorPaciente] || humorCores.Estável}">
                      ${ev.humorPaciente}
                    </span>
                    <span class="text-[11px] text-slate-500 font-medium">(${ev.tipoSessao || "Sessão"})</span>
                  </div>
                  <span class="text-xs text-slate-500 font-medium">
                    ${new Date(ev.dataHora).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                  </span>
                </div>
                <div class="text-xs text-slate-700 bg-slate-50 p-3 rounded-lg leading-relaxed whitespace-pre-wrap border border-slate-100">
                  ${ev.anotacoes}
                </div>
                ${
                  ev.planoTerapeutico
                    ? `
                  <div class="text-xs text-teal-800 bg-teal-50/60 p-2.5 rounded-lg border border-teal-100 flex items-start space-x-2">
                    <i class="bi bi-lightbulb text-teal-600 mt-0.5"></i>
                    <div>
                      <span class="font-semibold block text-[11px]">Plano Terapêutico & Tarefas:</span>
                      ${ev.planoTerapeutico}
                    </div>
                  </div>
                `
                    : ""
                }
                <div class="text-[11px] text-slate-400 flex items-center justify-between pt-1">
                  <span>Psicólogo: <strong>${ev.psicologo ? ev.psicologo.nome : "Autorizado"}</strong> ${ev.psicologo && ev.psicologo.crp ? `(CRP: ${ev.psicologo.crp})` : ""}</span>
                  <span class="text-emerald-600 font-medium"><i class="bi bi-lock-fill mr-0.5"></i> Decifrado</span>
                </div>
              </div>
            `,
        )
        .join("");
    } else {
      timeline.innerHTML =
        '<div class="py-8 text-center text-slate-400 text-xs">Nenhuma evolução registrada para este paciente até o momento.</div>';
    }
  } catch (err) {
    timeline.innerHTML = `<div class="p-3 text-center text-red-600 text-xs">Erro ao carregar prontuário: ${err.message}</div>`;
  }
}

async function salvarEvolucao(e) {
  e.preventDefault();
  const errBox = document.getElementById("pront-error");
  if (errBox) errBox.classList.add("hidden");

  const pacienteId = document.getElementById("pront-paciente-id")?.value;
  const usuario = getUsuario() || {};

  let psicologoId = usuario.psicologoId;
  if (!psicologoId && psicologosCache.length > 0) {
    psicologoId = psicologosCache[0]._id;
  }

  if (!psicologoId) {
    if (errBox) {
      errBox.innerText =
        "Nenhum psicólogo responsável disponível no sistema para vincular ao prontuário.";
      errBox.classList.remove("hidden");
    }
    return;
  }

  const payload = {
    pacienteId,
    psicologoId,
    titulo: document.getElementById("pront-titulo")?.value.trim() || "",
    humorPaciente: document.getElementById("pront-humor")?.value || "Estável",
    anotacoes: document.getElementById("pront-anotacoes")?.value.trim() || "",
    planoTerapeutico:
      document.getElementById("pront-plano")?.value.trim() || "",
  };

  try {
    const res = await apiFetch("/api/prontuarios", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const data = await res.json();

    if (!res.ok) {
      if (errBox) {
        errBox.innerText = data.error
          ? data.error.message
          : "Erro ao salvar evolução clínica.";
        errBox.classList.remove("hidden");
      }
      return;
    }

    document.getElementById("form-prontuario")?.reset();
    await carregarEvolucoes(pacienteId);
  } catch (err) {
    if (errBox) {
      errBox.innerText = err.message || "Erro de conexão ao salvar evolução.";
      errBox.classList.remove("hidden");
    }
  }
}

async function carregarPsicologos() {
  if (!getToken()) return;
  try {
    const res = await apiFetch("/api/psicologos");
    const data = await res.json();
    const grid = document.getElementById("psicologos-grid");
    if (!grid) return;

    if (data.success && data.dados && data.dados.length > 0) {
      psicologosCache = data.dados;
      popularFiltroPsicologosCalendario();
      grid.innerHTML = data.dados
        .map(
          (p) => `
            <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between">
              <div>
                <div class="flex items-center space-x-3 mb-3">
                  <div class="w-12 h-12 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center font-bold text-lg">
                    ${(p.nome || "P").charAt(0)}
                  </div>
                  <div>
                    <h3 class="font-bold text-slate-900">${p.nome}</h3>
                    <span class="text-xs text-teal-700 font-semibold bg-teal-50 px-2 py-0.5 rounded">CRP: ${p.crp}</span>
                  </div>
                </div>
                <div class="space-y-1.5 text-xs text-slate-600 mb-4">
                  <div><i class="bi bi-envelope mr-1 text-slate-400"></i> ${p.email}</div>
                  <div><i class="bi bi-telephone mr-1 text-slate-400"></i> ${p.telefone}</div>
                  <div><i class="bi bi-hourglass-split mr-1 text-slate-400"></i> Intervalo obrigatório: <strong>${p.intervaloMinutos ?? 10} min</strong></div>
                </div>
                <div class="flex flex-wrap gap-1 mb-4">
                  ${(p.especialidades || []).map((e) => `<span class="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-medium">${e}</span>`).join("")}
                </div>
              </div>
              <div class="pt-3 border-t border-slate-100 flex justify-between items-center text-xs">
                <span class="px-2 py-0.5 rounded font-semibold ${p.status === "Ativo" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}">${p.status}</span>
                <button data-action="desativarPsicologo" data-arg="${p._id}" class="text-slate-400 hover:text-red-600 font-medium">Desativar</button>
              </div>
            </div>
          `,
        )
        .join("");
    } else {
      grid.innerHTML =
        '<div class="col-span-full py-12 text-center text-slate-400">Nenhum psicólogo cadastrado.</div>';
    }
  } catch (e) {
    console.error(e);
  }
}

async function salvarAgendamento(e) {
  e.preventDefault();
  const errBox = document.getElementById("ag-error");
  if (errBox) errBox.classList.add("hidden");

  const rawInicio = document.getElementById("ag-inicio")?.value;
  const rawFim = document.getElementById("ag-fim")?.value;
  const dataInicio = new Date(rawInicio);
  const dataFim = new Date(rawFim);

  if (isNaN(dataInicio.getTime()) || isNaN(dataFim.getTime())) {
    if (errBox) {
      errBox.innerText = "Por favor, informe data e horários válidos.";
      errBox.classList.remove("hidden");
    }
    return;
  }

  if (dataFim <= dataInicio) {
    if (errBox) {
      errBox.innerText =
        "O horário de término deve ser posterior ao horário de início.";
      errBox.classList.remove("hidden");
    }
    return;
  }

  const pacNome =
    document.getElementById("ag-paciente-nome")?.value?.trim() || "";
  const pacTel =
    document.getElementById("ag-paciente-telefone")?.value?.trim() || "";
  const pacEmail =
    document.getElementById("ag-paciente-email")?.value?.trim() || "";

  if (!pacNome) {
    if (errBox) {
      errBox.innerText = "Por favor, informe o nome do paciente.";
      errBox.classList.remove("hidden");
    }
    return;
  }

  const frequencia =
    document.getElementById("ag-recorrencia")?.value || "Nenhuma";
  const quantidadeSessoes = Number(
    document.getElementById("ag-recorrencia-qtd")?.value || 4,
  );
  const linkVideoconferencia =
    document.getElementById("ag-link-video")?.value?.trim() || "";

  const payload = {
    psicologoId: document.getElementById("ag-psicologo")?.value,
    pacienteNome: pacNome,
    pacienteTelefone: pacTel,
    pacienteEmail: pacEmail,
    dataHoraInicio: dataInicio.toISOString(),
    dataHoraFim: dataFim.toISOString(),
    tipoSessao: document.getElementById("ag-tipo")?.value || "Presencial",
    valorSessao: Number(document.getElementById("ag-valor")?.value || 0),
    observacoes: document.getElementById("ag-obs")?.value || "",
    linkVideoconferencia,
  };

  const ehRecorrente = frequencia === "Semanal" || frequencia === "Quinzenal";
  const endpoint = ehRecorrente
    ? "/api/agendamentos/recorrente"
    : "/api/agendamentos";

  if (ehRecorrente) {
    payload.frequencia = frequencia;
    payload.quantidadeSessoes = quantidadeSessoes;
  }

  try {
    const res = await apiFetch(endpoint, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      if (errBox) {
        errBox.innerText = data.error
          ? data.error.message
          : "Erro ao agendar consulta.";
        errBox.classList.remove("hidden");
      }
      return;
    }
    closeModal("modal-agendamento");
    document.getElementById("form-agendamento")?.reset();
    carregarDashboard();
    carregarAgendamentos();
    if (calendarInstance) calendarInstance.refetchEvents();
    mostrarToast(
      ehRecorrente
        ? `Série recorrente criada (${data.data?.totalCriados || quantidadeSessoes} sessões)!`
        : "Consulta agendada com sucesso!",
      "success",
    );
  } catch (err) {
    if (errBox) {
      errBox.innerText = err.message || "Falha de comunicação com o servidor.";
      errBox.classList.remove("hidden");
    }
  }
}

async function salvarPaciente(e) {
  e.preventDefault();
  const errBox = document.getElementById("pac-error");
  if (errBox) errBox.classList.add("hidden");

  const payload = {
    nome: document.getElementById("pac-nome")?.value.trim() || "",
    telefone: document.getElementById("pac-tel")?.value.trim() || "",
    cpf: document.getElementById("pac-cpf")?.value.trim() || "",
    email: document.getElementById("pac-email")?.value.trim() || "",
  };

  try {
    const res = await apiFetch("/api/pacientes", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      if (errBox) {
        errBox.innerText = data.error
          ? data.error.message
          : "Erro ao cadastrar paciente.";
        errBox.classList.remove("hidden");
      }
      return;
    }
    closeModal("modal-paciente");
    document.getElementById("form-paciente")?.reset();
    carregarPacientes();
    mostrarToast("Paciente cadastrado com sucesso!", "success");
  } catch (err) {
    if (errBox) {
      errBox.innerText = err.message || "Falha de comunicação com o servidor.";
      errBox.classList.remove("hidden");
    }
  }
}

async function salvarPsicologo(e) {
  e.preventDefault();
  const errBox = document.getElementById("psi-error");
  if (errBox) errBox.classList.add("hidden");

  const especStr = document.getElementById("psi-espec")?.value || "";
  const especialidades = especStr
    ? especStr
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const payload = {
    nome: document.getElementById("psi-nome")?.value.trim() || "",
    crp: document.getElementById("psi-crp")?.value.trim() || "",
    telefone: document.getElementById("psi-tel")?.value.trim() || "",
    email: document.getElementById("psi-email")?.value.trim() || "",
    especialidades,
  };

  try {
    const res = await apiFetch("/api/psicologos", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      if (errBox) {
        errBox.innerText = data.error
          ? data.error.message
          : "Erro ao cadastrar psicólogo.";
        errBox.classList.remove("hidden");
      }
      return;
    }
    closeModal("modal-psicologo");
    document.getElementById("form-psicologo")?.reset();
    carregarPsicologos();
    mostrarToast("Psicólogo cadastrado com sucesso!", "success");
  } catch (err) {
    if (errBox) {
      errBox.innerText = err.message || "Falha de comunicação com o servidor.";
      errBox.classList.remove("hidden");
    }
  }
}

async function cancelarConsulta(id) {
  const motivo = prompt("Informe o motivo do cancelamento da consulta:");
  if (motivo === null) return;

  try {
    const res = await apiFetch(`/api/agendamentos/${id}/cancelar`, {
      method: "PATCH",
      body: JSON.stringify({ motivo }),
    });
    if (!res.ok) {
      mostrarToast("Erro ao cancelar consulta.", "error");
      return;
    }
    carregarAgendamentos();
    carregarDashboard();
    if (calendarInstance) calendarInstance.refetchEvents();
    mostrarToast("Consulta cancelada com sucesso.", "warning");
  } catch (e) {
    mostrarToast("Erro ao cancelar consulta.", "error");
  }
}

async function arquivarPaciente(id) {
  if (!confirm("Deseja realmente arquivar este paciente?")) return;
  try {
    await apiFetch(`/api/pacientes/${id}`, { method: "DELETE" });
    carregarPacientes();
  } catch (e) {
    alert("Erro ao arquivar paciente.");
  }
}

async function desativarPsicologo(id) {
  if (!confirm("Deseja desativar este psicólogo?")) return;
  try {
    await apiFetch(`/api/psicologos/${id}/desativar`, { method: "PATCH" });
    carregarPsicologos();
  } catch (e) {
    alert("Erro ao desativar psicólogo.");
  }
}

function getStatusBadge(status) {
  switch (status) {
    case "Agendado":
      return "bg-amber-100 text-amber-800";
    case "Confirmado":
      return "bg-blue-100 text-blue-800";
    case "Realizado":
      return "bg-emerald-100 text-emerald-800";
    case "Cancelado":
      return "bg-rose-100 text-rose-800";
    default:
      return "bg-slate-100 text-slate-700";
  }
}

// ==========================================
// 4. MÓDULO CALENDÁRIO INTERATIVO (FULLCALENDAR)
// ==========================================
function mostrarToast(mensagem, tipo = "info", duracao = 4500) {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  const tipos = {
    success: {
      bg: "bg-emerald-600 text-white shadow-emerald-900/20",
      icone: "bi-check-circle-fill",
    },
    error: {
      bg: "bg-rose-600 text-white shadow-rose-900/20",
      icone: "bi-exclamation-triangle-fill",
    },
    warning: {
      bg: "bg-amber-500 text-white shadow-amber-900/20",
      icone: "bi-exclamation-circle-fill",
    },
    info: {
      bg: "bg-teal-700 text-white shadow-teal-900/20",
      icone: "bi-info-circle-fill",
    },
  };
  const estilo = tipos[tipo] || tipos.info;

  toast.className = `pointer-events-auto flex items-center justify-between p-3.5 rounded-xl shadow-lg border border-white/10 ${estilo.bg} text-xs font-semibold space-x-3 toast-enter transition backdrop-blur-sm`;
  toast.innerHTML = `
    <div class="flex items-center space-x-2.5">
      <i class="bi ${estilo.icone} text-base"></i>
      <span>${mensagem}</span>
    </div>
    <button class="text-white/80 hover:text-white p-1 ml-2 transition" aria-label="Fechar notificação">
      <i class="bi bi-x-lg"></i>
    </button>
  `;

  const btnFechar = toast.querySelector("button");
  if (btnFechar) {
    btnFechar.addEventListener("click", () => {
      toast.classList.remove("toast-enter");
      toast.classList.add("toast-exit");
      setTimeout(() => toast.remove(), 250);
    });
  }

  container.appendChild(toast);

  setTimeout(() => {
    if (toast.parentElement) {
      toast.classList.remove("toast-enter");
      toast.classList.add("toast-exit");
      setTimeout(() => toast.remove(), 250);
    }
  }, duracao);
}

function getColorsForStatus(status) {
  switch (status) {
    case "Agendado":
      return { bg: "#2563eb", border: "#1d4ed8", text: "#ffffff" };
    case "Confirmado":
      return { bg: "#0d9488", border: "#0f766e", text: "#ffffff" };
    case "Realizado":
      return { bg: "#059669", border: "#047857", text: "#ffffff" };
    case "Cancelado":
      return { bg: "#e11d48", border: "#be123c", text: "#ffffff" };
    default:
      return { bg: "#64748b", border: "#475569", text: "#ffffff" };
  }
}

function popularFiltroPsicologosCalendario() {
  const select = document.getElementById("cal-filtro-psicologo");
  if (!select) return;

  const valorAtual = select.value;
  select.innerHTML = '<option value="">Todos os Psicólogos</option>';
  psicologosCache.forEach((p) => {
    select.innerHTML += `<option value="${p._id}">${p.nome} (CRP: ${p.crp})</option>`;
  });
  if (valorAtual) select.value = valorAtual;
}

function inicializarCalendario() {
  const calendarEl = document.getElementById("calendar");
  if (!calendarEl || calendarInstance) return;

  if (typeof FullCalendar === "undefined") {
    console.warn("FullCalendar ainda não disponível. Verifique a conexão com a CDN.");
    return;
  }

  calendarInstance = new FullCalendar.Calendar(calendarEl, {
    locale: "pt-br",
    initialView: "timeGridWeek",
    headerToolbar: {
      left: "prev,next today",
      center: "title",
      right: "dayGridMonth,timeGridWeek,timeGridDay",
    },
    buttonText: {
      today: "Hoje",
      month: "Mês",
      week: "Semana",
      day: "Dia",
    },
    slotMinTime: "07:00:00",
    slotMaxTime: "22:00:00",
    allDaySlot: false,
    slotDuration: "00:30:00",
    slotLabelInterval: "01:00",
    slotLabelFormat: {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    },
    eventTimeFormat: {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    },
    navLinks: true,
    selectable: true,
    selectMirror: true,
    editable: true,
    eventDurationEditable: true,
    eventResizableFromStart: false,
    nowIndicator: true,
    dayMaxEvents: 4,
    events: fetchEventosCalendario,
    select: onCalendarSelect,
    eventClick: onCalendarEventClick,
    eventDrop: onCalendarEventDrop,
    eventResize: onCalendarEventResize,
    eventDidMount: function (info) {
      const status = info.event.extendedProps.status || "Agendado";
      const tipo = info.event.extendedProps.tipoSessao || "Presencial";
      const startStr = info.event.start?.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
      const endStr = info.event.end?.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
      info.el.title = `${info.event.title}\nStatus: ${status}\nTipo: ${tipo}\nHorário: ${startStr} - ${endStr}\n(Dica: arraste para remarcar ou redimensione a duração)`;
    },
  });

  calendarInstance.render();
  popularFiltroPsicologosCalendario();

  document
    .getElementById("cal-filtro-psicologo")
    ?.addEventListener("change", () => calendarInstance.refetchEvents());

  document
    .getElementById("cal-filtro-status")
    ?.addEventListener("change", () => calendarInstance.refetchEvents());

  document
    .getElementById("cal-btn-atualizar")
    ?.addEventListener("click", () => {
      calendarInstance.refetchEvents();
      mostrarToast("Calendário sincronizado com sucesso!", "info", 2000);
    });
}

async function fetchEventosCalendario(
  fetchInfo,
  successCallback,
  failureCallback,
) {
  if (!getToken()) {
    successCallback([]);
    return;
  }
  const params = new URLSearchParams();
  params.set("dataInicio", fetchInfo.startStr);
  params.set("dataFim", fetchInfo.endStr);
  params.set("limit", "1000");

  const filtroPsi = document.getElementById("cal-filtro-psicologo")?.value;
  if (filtroPsi) params.set("psicologoId", filtroPsi);

  const filtroStatus = document.getElementById("cal-filtro-status")?.value;
  if (filtroStatus) params.set("status", filtroStatus);

  try {
    const res = await apiFetch(`/api/agendamentos?${params.toString()}`);
    const data = await res.json();

    if (!res.ok || !data.success) {
      failureCallback(
        new Error(data.error?.message || "Erro ao carregar eventos da agenda."),
      );
      return;
    }

    const eventos = (data.dados || []).map((ag) => {
      const cores = getColorsForStatus(ag.status);
      const pacNome = ag.paciente?.nome || ag.pacienteNome || "Paciente";
      const psiNome = ag.psicologo?.nome || "Psicólogo";
      const onlineIcon = ag.tipoSessao === "Online" ? "🌐 " : "";

      return {
        id: ag._id,
        title: `${onlineIcon}${pacNome} (${psiNome})`,
        start: ag.dataHoraInicio,
        end: ag.dataHoraFim,
        backgroundColor: cores.bg,
        borderColor: cores.border,
        textColor: cores.text,
        extendedProps: {
          paciente: ag.paciente,
          pacienteNome: ag.pacienteNome,
          pacienteTelefone: ag.pacienteTelefone,
          pacienteEmail: ag.pacienteEmail,
          psicologo: ag.psicologo,
          status: ag.status,
          tipoSessao: ag.tipoSessao,
          valorSessao: ag.valorSessao,
          pago: ag.pago,
          observacoes: ag.observacoes,
          linkVideoconferencia: ag.linkVideoconferencia,
          motivoCancelamento: ag.motivoCancelamento,
        },
      };
    });

    successCallback(eventos);
  } catch (err) {
    console.error("Erro ao buscar eventos do calendário:", err);
    failureCallback(err);
  }
}

async function onCalendarEventDrop(info) {
  const agendamentoId = info.event.id;
  const dataInicio = info.event.start;
  let dataFim = info.event.end;

  if (!dataFim) {
    dataFim = new Date(dataInicio.getTime() + 50 * 60 * 1000);
    info.event.setEnd(dataFim);
  }

  mostrarToast("Remarcando consulta...", "info", 2000);

  try {
    const res = await apiFetch(`/api/agendamentos/${agendamentoId}`, {
      method: "PUT",
      body: JSON.stringify({
        dataHoraInicio: dataInicio.toISOString(),
        dataHoraFim: dataFim.toISOString(),
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      info.revert();
      const erroMsg =
        data.error?.message ||
        "Horário indisponível ou conflito de agenda (verifique o intervalo de 10 min).";
      mostrarToast(erroMsg, "error", 5500);
      return;
    }

    const dataFormatada = dataInicio.toLocaleString("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
    });
    mostrarToast(
      `Consulta remarcada para ${dataFormatada} com sucesso!`,
      "success",
      4000,
    );

    carregarAgendamentos();
    carregarDashboard();
  } catch (err) {
    info.revert();
    mostrarToast(
      err.message || "Erro ao conectar com o servidor.",
      "error",
      5000,
    );
  }
}

async function onCalendarEventResize(info) {
  const agendamentoId = info.event.id;
  const dataInicio = info.event.start;
  const dataFim = info.event.end;

  mostrarToast("Ajustando duração da consulta...", "info", 2000);

  try {
    const res = await apiFetch(`/api/agendamentos/${agendamentoId}`, {
      method: "PUT",
      body: JSON.stringify({
        dataHoraInicio: dataInicio.toISOString(),
        dataHoraFim: dataFim.toISOString(),
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      info.revert();
      const erroMsg =
        data.error?.message ||
        "Não foi possível ajustar a duração da consulta (conflito ou intervalo de 10 min).";
      mostrarToast(erroMsg, "error", 5500);
      return;
    }

    const duracaoMinutos = Math.round(
      (dataFim.getTime() - dataInicio.getTime()) / 60000,
    );
    mostrarToast(
      `Duração da consulta ajustada para ${duracaoMinutos} minutos!`,
      "success",
      4000,
    );

    carregarAgendamentos();
    carregarDashboard();
  } catch (err) {
    info.revert();
    mostrarToast(
      err.message || "Erro ao conectar com o servidor.",
      "error",
      5000,
    );
  }
}

function onCalendarSelect(selectionInfo) {
  openModal("modal-agendamento");

  const agInicio = document.getElementById("ag-inicio");
  const agFim = document.getElementById("ag-fim");

  const toLocalIso = (d) =>
    new Date(d.getTime() - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);

  if (agInicio && agFim) {
    if (selectionInfo.allDay) {
      const start = new Date(selectionInfo.start);
      start.setHours(9, 0, 0, 0);
      const end = new Date(start.getTime() + 50 * 60 * 1000);
      agInicio.value = toLocalIso(start);
      agFim.value = toLocalIso(end);
    } else {
      agInicio.value = toLocalIso(selectionInfo.start);
      agFim.value = toLocalIso(selectionInfo.end);
    }
  }

  const filtroPsi = document.getElementById("cal-filtro-psicologo")?.value;
  if (filtroPsi) {
    const selectPsi = document.getElementById("ag-psicologo");
    if (selectPsi) selectPsi.value = filtroPsi;
  }

  if (calendarInstance) calendarInstance.unselect();
}

function onCalendarEventClick(info) {
  const ag = info.event;
  const props = ag.extendedProps;
  agendamentoDetalheAtual = {
    id: ag.id,
    start: ag.start,
    end: ag.end,
    ...props,
  };

  const pacNome =
    props.paciente?.nome || props.pacienteNome || "Paciente não informado";
  const psiNome = props.psicologo?.nome || "Psicólogo não informado";
  const crp = props.psicologo?.crp || "--";
  const status = props.status || "Agendado";
  const tipo = props.tipoSessao || "Presencial";
  const valor = (props.valorSessao || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
  const pago = props.pago ? "Pago" : "Pendente";

  const elPacNome = document.getElementById("detalhe-paciente-nome");
  if (elPacNome) elPacNome.innerText = pacNome;

  const badgeStatus = document.getElementById("detalhe-status-badge");
  if (badgeStatus) {
    badgeStatus.innerText = status;
    badgeStatus.className = `px-2 py-0.5 rounded text-xs font-semibold ${getStatusBadge(status)}`;
  }

  const inicioStr = ag.start
    ? ag.start.toLocaleString("pt-BR", {
        dateStyle: "short",
        timeStyle: "short",
      })
    : "--";
  const fimStr = ag.end
    ? ag.end.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
    : "--";
  const duracao =
    ag.start && ag.end
      ? `${Math.round((ag.end.getTime() - ag.start.getTime()) / 60000)} min`
      : "";

  const elHorario = document.getElementById("detalhe-horario");
  if (elHorario) elHorario.innerText = `${inicioStr} às ${fimStr} (${duracao})`;

  const elPsi = document.getElementById("detalhe-psicologo");
  if (elPsi) elPsi.innerText = psiNome;

  const elCrp = document.getElementById("detalhe-crp");
  if (elCrp) elCrp.innerText = `CRP: ${crp}`;

  const elTipoValor = document.getElementById("detalhe-tipo-valor");
  if (elTipoValor) elTipoValor.innerText = `${tipo} • ${valor}`;

  const elPagamento = document.getElementById("detalhe-pagamento");
  if (elPagamento) elPagamento.innerText = `Pagamento: ${pago}`;

  const pacTel =
    props.paciente?.telefone || props.pacienteTelefone || "Sem telefone";
  const pacEmail = props.paciente?.email || props.pacienteEmail || "Sem e-mail";

  const elTel = document.getElementById("detalhe-paciente-tel");
  if (elTel) {
    elTel.innerHTML = `<i class="bi bi-telephone text-slate-400 mr-1"></i>${pacTel}`;
  }

  const elEmail = document.getElementById("detalhe-paciente-email");
  if (elEmail) {
    elEmail.innerHTML = `<i class="bi bi-envelope text-slate-400 mr-1"></i>${pacEmail}`;
  }

  const teleBox = document.getElementById("detalhe-teleconsulta-container");
  const teleLink = document.getElementById("detalhe-teleconsulta-link");
  if (teleBox && teleLink) {
    if (props.linkVideoconferencia && props.linkVideoconferencia.trim()) {
      teleLink.href = props.linkVideoconferencia.trim();
      teleBox.classList.remove("hidden");
    } else {
      teleBox.classList.add("hidden");
    }
  }

  const obsBox = document.getElementById("detalhe-obs-container");
  const obsText = document.getElementById("detalhe-obs");
  if (obsBox && obsText) {
    if (props.observacoes && props.observacoes.trim()) {
      obsBox.classList.remove("hidden");
      obsText.innerText = props.observacoes;
    } else {
      obsBox.classList.add("hidden");
    }
  }

  const containerAcoes = document.getElementById("detalhe-acoes-status");
  if (containerAcoes) {
    containerAcoes.innerHTML = "";

    if (status !== "Cancelado") {
      if (status !== "Confirmado" && status !== "Realizado") {
        containerAcoes.innerHTML += `
          <button
            data-action="atualizarStatusConsulta"
            data-id="${ag.id}"
            data-status="Confirmado"
            class="w-full py-2 px-3 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white transition flex items-center justify-center space-x-1.5 shadow-sm"
          >
            <i class="bi bi-check2"></i>
            <span>Confirmar Presença</span>
          </button>
        `;
      }

      if (status !== "Realizado") {
        containerAcoes.innerHTML += `
          <button
            data-action="atualizarStatusConsulta"
            data-id="${ag.id}"
            data-status="Realizado"
            class="w-full py-2 px-3 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition flex items-center justify-center space-x-1.5 shadow-sm"
          >
            <i class="bi bi-check-all"></i>
            <span>Marcar Realizada</span>
          </button>
        `;
      }
    }
  }

  const btnProntuario = document.getElementById("detalhe-btn-prontuario");
  const usuario = getUsuario();
  if (btnProntuario) {
    if (
      usuario &&
      (usuario.perfil === "Admin" || usuario.perfil === "Psicologo") &&
      props.paciente?._id
    ) {
      btnProntuario.classList.remove("hidden");
      btnProntuario.onclick = () => {
        closeModal("modal-detalhe-agendamento");
        abrirProntuario(props.paciente._id, props.paciente.nome);
      };
    } else {
      btnProntuario.classList.add("hidden");
    }
  }

  const btnCancelar = document.getElementById("detalhe-btn-cancelar");
  if (btnCancelar) {
    if (status === "Cancelado") {
      btnCancelar.classList.add("hidden");
    } else {
      btnCancelar.classList.remove("hidden");
      btnCancelar.onclick = async () => {
        closeModal("modal-detalhe-agendamento");
        await cancelarConsulta(ag.id);
      };
    }
  }

  openModal("modal-detalhe-agendamento");
}

async function atualizarStatusConsulta(id, novoStatus) {
  try {
    const res = await apiFetch(`/api/agendamentos/${id}`, {
      method: "PUT",
      body: JSON.stringify({ status: novoStatus }),
    });
    const data = await res.json();
    if (!res.ok) {
      mostrarToast(
        data.error?.message || "Erro ao atualizar status da consulta.",
        "error",
      );
      return;
    }
    closeModal("modal-detalhe-agendamento");
    mostrarToast(`Status atualizado para "${novoStatus}"!`, "success");
    if (calendarInstance) calendarInstance.refetchEvents();
    carregarAgendamentos();
    carregarDashboard();
  } catch (err) {
    mostrarToast(err.message || "Erro ao conectar com o servidor.", "error");
  }
}

// ==========================================
// 5. INICIALIZAÇÃO SEGURA DO DOM
// ==========================================
window.atualizarStatusConsulta = atualizarStatusConsulta;
window.mostrarToast = mostrarToast;

function iniciarAplicacao() {
  document.querySelectorAll("#nav-tabs .nav-btn").forEach((botao) => {
    botao.addEventListener("click", () => {
      switchTab(botao.dataset.tab);
    });
  });

  const inputBuscaPaciente = document.getElementById("search-paciente");
  if (inputBuscaPaciente) {
    inputBuscaPaciente.addEventListener("input", () => {
      clearTimeout(timeoutBuscaPaciente);
      timeoutBuscaPaciente = setTimeout(() => {
        carregarPacientes();
      }, 300);
    });
  }

  renderizarSessao();
  checkHealth();
  carregarPsicologos();
  carregarAgendamentos();
  switchTab("calendario");
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", iniciarAplicacao);
} else {
  iniciarAplicacao();
}