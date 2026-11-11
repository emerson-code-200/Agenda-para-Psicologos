let psicologosCache = [];
let pacientesCache = [];

// ==========================================
// GERENCIAMENTO DE AUTENTICAÇÃO E SESSÃO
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
  localStorage.setItem("agenda_psi_token", token);
  localStorage.setItem("agenda_psi_user", JSON.stringify(usuario));
  renderizarSessao();
  carregarDashboard();
  carregarPsicologos();
  carregarPacientes();
}

function fazerLogout() {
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

  document.getElementById("login-error").classList.add("hidden");
  document.getElementById("reg-error").classList.add("hidden");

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
  const usuario = getUsuario();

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
  errBox.classList.add("hidden");

  const email = document.getElementById("login-email").value.trim();
  const senha = document.getElementById("login-senha").value;

  try {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, senha }),
    });
    const data = await res.json();

    if (!res.ok) {
      errBox.innerText = data.error
        ? data.error.message
        : "Erro ao efetuar login.";
      errBox.classList.remove("hidden");
      return;
    }

    setAuth(data.token, data.usuario);
    closeModal("modal-auth");
    document.getElementById("form-login").reset();
  } catch (err) {
    errBox.innerText = err.message || "Erro de conexão ao realizar login.";
    errBox.classList.remove("hidden");
  }
}

async function fazerRegistro(e) {
  e.preventDefault();
  const errBox = document.getElementById("reg-error");
  errBox.classList.add("hidden");

  const payload = {
    nome: document.getElementById("reg-nome").value.trim(),
    email: document.getElementById("reg-email").value.trim(),
    senha: document.getElementById("reg-senha").value,
    perfil: document.getElementById("reg-perfil").value,
  };

  try {
    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();

    if (!res.ok) {
      errBox.innerText = data.error
        ? data.error.message
        : "Erro ao cadastrar usuário.";
      errBox.classList.remove("hidden");
      return;
    }

    setAuth(data.token, data.usuario);
    closeModal("modal-auth");
    document.getElementById("form-registro").reset();
  } catch (err) {
    errBox.innerText = err.message || "Erro de conexão ao cadastrar usuário.";
    errBox.classList.remove("hidden");
  }
}

// ==========================================
// OPERAÇÕES GERAIS DA AGENDA
// ==========================================
async function checkHealth() {
  try {
    const res = await fetch("/health");
    const data = await res.json();
    const badge = document.getElementById("health-badge");
    const text = document.getElementById("health-text");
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
    document.getElementById("health-text").innerText = "Servidor Offline";
  }
}

function switchTab(tabId) {
  document
    .querySelectorAll(".tab-content")
    .forEach((el) => el.classList.add("hidden"));
  document.getElementById("tab-" + tabId).classList.remove("hidden");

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
}

function openModal(id) {
  document.getElementById(id).classList.remove("hidden");
  if (id === "modal-agendamento") preencherSelectsModal();
}

function closeModal(id) {
  document.getElementById(id).classList.add("hidden");
}

async function preencherSelectsModal() {
  const selectPsi = document.getElementById("ag-psicologo");
  const selectPac = document.getElementById("ag-paciente");

  if (psicologosCache.length === 0) {
    try {
      const res = await apiFetch("/api/psicologos");
      const data = await res.json();
      if (data.success && data.dados) psicologosCache = data.dados;
    } catch (e) {
      console.error(e);
    }
  }

  if (pacientesCache.length === 0) {
    try {
      const res = await apiFetch("/api/pacientes?limit=100");
      const data = await res.json();
      if (data.success && data.dados) pacientesCache = data.dados;
    } catch (e) {
      console.error(e);
    }
  }

  selectPsi.innerHTML = '<option value="">Selecione o Psicólogo...</option>';
  psicologosCache.forEach((p) => {
    selectPsi.innerHTML += `<option value="${p._id}">${p.nome} (CRP: ${p.crp})</option>`;
  });

  selectPac.innerHTML = '<option value="">Selecione o Paciente...</option>';
  pacientesCache.forEach((p) => {
    selectPac.innerHTML += `<option value="${p._id}">${p.nome} (${p.telefone})</option>`;
  });

  const agInicio = document.getElementById("ag-inicio");
  const agFim = document.getElementById("ag-fim");
  if (!agInicio.value) {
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
      apiFetch("/api/pacientes?limit=100"),
      apiFetch("/api/agendamentos?limit=5"),
    ]);

    if (relRes && relRes.ok) {
      const relData = await relRes.json();
      if (relData.success && relData.data) {
        document.getElementById("kpi-total").innerText =
          relData.data.totalConsultas || 0;
        document.getElementById("kpi-faturamento").innerText = (
          relData.data.faturamentoGeral || 0
        ).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
        document.getElementById("kpi-recebido").innerText = (
          relData.data.faturamentoRecebido || 0
        ).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
      }
    }

    if (pacRes && pacRes.ok) {
      const pacData = await pacRes.json();
      if (pacData.success) {
        document.getElementById("kpi-pacientes").innerText = pacData.total || 0;
        pacientesCache = pacData.dados || [];
      }
    }

    if (agRes && agRes.ok) {
      const agData = await agRes.json();
      const tbody = document.getElementById("dashboard-recent-table");
      if (agData.success && agData.dados && agData.dados.length > 0) {
        tbody.innerHTML = agData.dados
          .map(
            (a) => `
              <tr class="hover:bg-slate-50">
                <td class="py-3 px-4 font-medium text-slate-900">${a.paciente ? a.paciente.nome : "N/A"}</td>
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
  const status = document.getElementById("filter-status").value;
  const url = status
    ? `/api/agendamentos?status=${status}`
    : "/api/agendamentos";
  try {
    const res = await apiFetch(url);
    const data = await res.json();
    const tbody = document.getElementById("agendamentos-table");

    if (data.success && data.dados && data.dados.length > 0) {
      tbody.innerHTML = data.dados
        .map(
          (a) => `
            <tr class="hover:bg-slate-50">
              <td class="py-3 px-4 font-semibold text-slate-900">${a.paciente ? a.paciente.nome : "N/A"}</td>
              <td class="py-3 px-4 text-slate-600">${a.psicologo ? a.psicologo.nome : "N/A"}</td>
              <td class="py-3 px-4 text-slate-700">${new Date(a.dataHoraInicio).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</td>
              <td class="py-3 px-4 text-slate-700">${new Date(a.dataHoraFim).toLocaleString("pt-BR", { timeStyle: "short" })}</td>
              <td class="py-3 px-4 text-slate-600">${a.tipoSessao}</td>
              <td class="py-3 px-4 font-medium">${(a.valorSessao || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</td>
              <td class="py-3 px-4"><span class="px-2 py-0.5 rounded text-xs font-semibold ${getStatusBadge(a.status)}">${a.status}</span></td>
              <td class="py-3 px-4 text-right">
                ${
                  a.status !== "Cancelado"
                    ? `
                  <button data-action="cancelarConsulta" data-arg="${a._id}" class="text-xs text-red-600 hover:text-red-800 font-semibold">Cancelar</button>
                `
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
  const busca = document.getElementById("search-paciente").value;
  const url = busca
    ? `/api/pacientes?busca=${encodeURIComponent(busca)}`
    : "/api/pacientes";
  try {
    const res = await apiFetch(url);
    const data = await res.json();
    const tbody = document.getElementById("pacientes-table");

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
  document.getElementById("pront-paciente-id").value = pacienteId;
  document.getElementById("pront-paciente-nome").innerText =
    `Prontuário: ${nomePaciente}`;
  document.getElementById("form-prontuario").reset();
  document.getElementById("pront-error").classList.add("hidden");
  openModal("modal-prontuario");
  await carregarEvolucoes(pacienteId);
}

async function carregarEvolucoes(pacienteId) {
  const timeline = document.getElementById("prontuario-timeline");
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
                    <span class="text-[11px] text-slate-500 font-medium">(${ev.tipoSessao})</span>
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
  errBox.classList.add("hidden");

  const pacienteId = document.getElementById("pront-paciente-id").value;
  const usuario = getUsuario() || {};

  let psicologoId = usuario.psicologoId;
  if (!psicologoId && psicologosCache.length > 0) {
    psicologoId = psicologosCache[0]._id;
  }

  if (!psicologoId) {
    errBox.innerText =
      "Nenhum psicólogo responsável disponível no sistema para vincular ao prontuário.";
    errBox.classList.remove("hidden");
    return;
  }

  const payload = {
    pacienteId,
    psicologoId,
    titulo: document.getElementById("pront-titulo").value.trim(),
    humorPaciente: document.getElementById("pront-humor").value,
    anotacoes: document.getElementById("pront-anotacoes").value.trim(),
    planoTerapeutico: document.getElementById("pront-plano").value.trim(),
  };

  try {
    const res = await apiFetch("/api/prontuarios", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const data = await res.json();

    if (!res.ok) {
      errBox.innerText = data.error
        ? data.error.message
        : "Erro ao salvar evolução clínica.";
      errBox.classList.remove("hidden");
      return;
    }

    document.getElementById("form-prontuario").reset();
    await carregarEvolucoes(pacienteId);
  } catch (err) {
    errBox.innerText = err.message || "Erro de conexão ao salvar evolução.";
    errBox.classList.remove("hidden");
  }
}

async function carregarPsicologos() {
  if (!getToken()) return;
  try {
    const res = await apiFetch("/api/psicologos");
    const data = await res.json();
    const grid = document.getElementById("psicologos-grid");

    if (data.success && data.dados && data.dados.length > 0) {
      psicologosCache = data.dados;
      grid.innerHTML = data.dados
        .map(
          (p) => `
            <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between">
              <div>
                <div class="flex items-center space-x-3 mb-3">
                  <div class="w-12 h-12 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center font-bold text-lg">
                    ${p.nome.charAt(0)}
                  </div>
                  <div>
                    <h3 class="font-bold text-slate-900">${p.nome}</h3>
                    <span class="text-xs text-teal-700 font-semibold bg-teal-50 px-2 py-0.5 rounded">CRP: ${p.crp}</span>
                  </div>
                </div>
                <div class="space-y-1.5 text-xs text-slate-600 mb-4">
                  <div><i class="bi bi-envelope mr-1 text-slate-400"></i> ${p.email}</div>
                  <div><i class="bi bi-telephone mr-1 text-slate-400"></i> ${p.telefone}</div>
                  <div><i class="bi bi-hourglass-split mr-1 text-slate-400"></i> Intervalo obrigatório: <strong>${p.intervaloMinutos} min</strong></div>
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
  errBox.classList.add("hidden");

  const rawInicio = document.getElementById("ag-inicio").value;
  const rawFim = document.getElementById("ag-fim").value;
  const dataInicio = new Date(rawInicio);
  const dataFim = new Date(rawFim);

  if (isNaN(dataInicio.getTime()) || isNaN(dataFim.getTime())) {
    errBox.innerText = "Por favor, informe data e horários válidos.";
    errBox.classList.remove("hidden");
    return;
  }

  if (dataFim <= dataInicio) {
    errBox.innerText =
      "O horário de término deve ser posterior ao horário de início.";
    errBox.classList.remove("hidden");
    return;
  }

  const payload = {
    psicologoId: document.getElementById("ag-psicologo").value,
    pacienteId: document.getElementById("ag-paciente").value,
    dataInicio: dataInicio.toISOString(),
    dataFim: dataFim.toISOString(),
    tipoSessao: document.getElementById("ag-tipo").value,
    valorSessao: Number(document.getElementById("ag-valor").value),
    observacoes: document.getElementById("ag-obs").value,
  };

  try {
    const res = await apiFetch("/api/agendamentos", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      errBox.innerText = data.error
        ? data.error.message
        : "Erro ao agendar consulta.";
      errBox.classList.remove("hidden");
      return;
    }
    closeModal("modal-agendamento");
    document.getElementById("form-agendamento").reset();
    carregarDashboard();
    carregarAgendamentos();
  } catch (err) {
    errBox.innerText = err.message || "Falha de comunicação com o servidor.";
    errBox.classList.remove("hidden");
  }
}

async function salvarPaciente(e) {
  e.preventDefault();
  const errBox = document.getElementById("pac-error");
  errBox.classList.add("hidden");

  const payload = {
    nome: document.getElementById("pac-nome").value,
    telefone: document.getElementById("pac-tel").value,
    cpf: document.getElementById("pac-cpf").value,
    email: document.getElementById("pac-email").value,
  };

  try {
    const res = await apiFetch("/api/pacientes", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      errBox.innerText = data.error
        ? data.error.message
        : "Erro ao cadastrar paciente.";
      errBox.classList.remove("hidden");
      return;
    }
    closeModal("modal-paciente");
    document.getElementById("form-paciente").reset();
    carregarPacientes();
  } catch (err) {
    errBox.innerText = err.message || "Falha de comunicação com o servidor.";
    errBox.classList.remove("hidden");
  }
}

async function salvarPsicologo(e) {
  e.preventDefault();
  const errBox = document.getElementById("psi-error");
  errBox.classList.add("hidden");

  const especStr = document.getElementById("psi-espec").value;
  const especialidades = especStr
    ? especStr
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const payload = {
    nome: document.getElementById("psi-nome").value,
    crp: document.getElementById("psi-crp").value,
    telefone: document.getElementById("psi-tel").value,
    email: document.getElementById("psi-email").value,
    especialidades,
  };

  try {
    const res = await apiFetch("/api/psicologos", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      errBox.innerText = data.error
        ? data.error.message
        : "Erro ao cadastrar psicólogo.";
      errBox.classList.remove("hidden");
      return;
    }
    closeModal("modal-psicologo");
    document.getElementById("form-psicologo").reset();
    carregarPsicologos();
  } catch (err) {
    errBox.innerText = err.message || "Falha de comunicação com o servidor.";
    errBox.classList.remove("hidden");
  }
}

async function cancelarConsulta(id) {
  const motivo = prompt("Informe o motivo do cancelamento da consulta:");
  if (motivo === null) return;

  try {
    await apiFetch(`/api/agendamentos/${id}/cancelar`, {
      method: "PATCH",
      body: JSON.stringify({ motivo }),
    });
    carregarAgendamentos();
    carregarDashboard();
  } catch (e) {
    alert("Erro ao cancelar consulta.");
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

// Inicialização da Aplicação
checkHealth();
renderizarSessao();

if (getToken()) {
  carregarDashboard();
  carregarPsicologos();
  carregarPacientes();
} else {
  openModal("modal-auth");
}

// Ativa os botões do menu
document.querySelectorAll("#nav-tabs .nav-btn").forEach((botao) => {
  botao.addEventListener("click", () => {
    switchTab(botao.dataset.tab);
  });
});

// Eventos delegados: funciona também nos elementos gerados dinamicamente.
const acoesClique = {
  switchTab,
  openModal,
  closeModal,
  carregarAgendamentos,
  alternarAbaAuth,
  fazerLogout,
  cancelarConsulta,
  abrirProntuario,
  arquivarPaciente,
  desativarPsicologo,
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
  } else {
    acao(elemento.dataset.arg);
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
