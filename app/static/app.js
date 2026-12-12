"use strict";

// ---------- Opções ----------
const OPT = {
  category: ["Folhagem", "Suculenta", "Cacto", "Orquídea", "Bromélia", "Samambaia", "Flor", "Trepadeira", "Erva / Tempero", "Hortaliça", "Frutífera", "Árvore / Arbusto", "Carnívora", "Aquática", "Outra"],
  environment: ["Interno", "Varanda", "Externo", "Jardim", "Estufa"],
  light: ["Sol pleno (4h+ de sol direto)", "Sol da manhã", "Meia-sombra", "Luz indireta intensa", "Luz indireta média", "Pouca luz / sombra", "Luz artificial (grow light)"],
  humidity: ["Baixa", "Média", "Alta"],
  difficulty: ["Fácil", "Média", "Difícil"],
  toxic_pets: ["Não tóxica", "Tóxica para pets", "Tóxica para pets e pessoas", "Não sei"],
  status: ["viva", "em tratamento", "dormente", "morta", "doada"],
  origin: ["Comprada (loja/viveiro)", "Comprada (online)", "Presente", "Muda / estaca", "Semente", "Troca", "Resgate"],
  event: ["rega", "adubação", "poda", "replantio", "tratamento", "mudança de local", "limpeza das folhas", "floração", "propagação / muda", "foto de acompanhamento", "observação"],
  issueType: ["Praga", "Doença (fungo/bactéria/vírus)", "Deficiência nutricional", "Excesso de água", "Falta de água", "Excesso de sol / queimadura", "Falta de luz", "Estresse (mudança/replantio)", "Outro"],
  priority: ["alta", "média", "baixa"],
};
const STATUS_LABEL = { "viva": "Viva", "em tratamento": "Em tratamento", "dormente": "Dormente", "morta": "Morta", "doada": "Doada" };
const EVENT_ICON = { "rega": "💧", "adubação": "🌱", "poda": "✂️", "replantio": "🪴", "tratamento": "💊", "mudança de local": "📍", "limpeza das folhas": "🧽", "floração": "🌸", "propagação / muda": "🌿", "foto de acompanhamento": "📷", "observação": "📝" };

const LEAF_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21V11"/><path d="M12 12c0-5 3.5-8 8-8 0 5-3.5 8-8 8z"/><path d="M12 15c0-4-3-6.5-7-6.5 0 4 3 6.5 7 6.5z"/></svg>`;

// ---------- Utilidades ----------
const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const fmtDate = (s) => { if (!s) return "—"; const [y, m, d] = s.slice(0, 10).split("-"); return `${d}/${m}/${y}`; };
const money = (v) => v == null ? "—" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const photoUrl = (p) => p ? `/uploads/${p}` : null;

function since(s) {
  if (!s) return "";
  const days = Math.round((new Date(today()) - new Date(s.slice(0, 10))) / 864e5);
  if (days < 0) return `em ${-days} dia${days === -1 ? "" : "s"}`;
  if (days === 0) return "hoje";
  if (days < 30) return `há ${days} dia${days === 1 ? "" : "s"}`;
  if (days < 365) { const m = Math.floor(days / 30); return `há ${m} ${m === 1 ? "mês" : "meses"}`; }
  const y = Math.floor(days / 365), m = Math.floor((days % 365) / 30);
  return `há ${y} ano${y > 1 ? "s" : ""}${m ? ` e ${m} ${m === 1 ? "mês" : "meses"}` : ""}`;
}
function dueLabel(due) {
  if (!due) return null;
  const n = due.days_left;
  if (n < 0) return `atrasada ${-n}d`;
  if (n === 0) return "hoje";
  if (n === 1) return "amanhã";
  return `em ${n}d`;
}

async function api(url, opts = {}) {
  const res = await fetch(url, opts);
  const ct = res.headers.get("content-type") || "";
  const data = ct.includes("json") ? await res.json() : await res.text();
  if (!res.ok) throw new Error((data && data.error) || "Erro na requisição");
  return data;
}
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 2200);
}
function lightbox(src) {
  const d = document.createElement("div"); d.className = "lightbox";
  d.innerHTML = `<img src="${esc(src)}" alt="">`; d.onclick = () => d.remove(); document.body.appendChild(d);
}
document.addEventListener("click", (e) => { const img = e.target.closest("img[data-zoom]"); if (img) lightbox(img.src); });

// ---------- Formulários ----------
function input(name, label, val, { type = "text", wide = false, hint = "", placeholder = "", attrs = "" } = {}) {
  return `<div class="field${wide ? " wide" : ""}"><label for="f_${name}">${label}</label>
    <input id="f_${name}" name="${name}" type="${type}" value="${esc(val)}" placeholder="${esc(placeholder)}" ${attrs}>
    ${hint ? `<span class="hint">${hint}</span>` : ""}</div>`;
}
function textarea(name, label, val, { wide = true, placeholder = "" } = {}) {
  return `<div class="field${wide ? " wide" : ""}"><label for="f_${name}">${label}</label>
    <textarea id="f_${name}" name="${name}" placeholder="${esc(placeholder)}">${esc(val)}</textarea></div>`;
}
function select(name, label, val, options, { wide = false, blank = true, labels = null } = {}) {
  const opts = options.map((o) => `<option value="${esc(o)}"${o === val ? " selected" : ""}>${esc(labels ? labels[o] : o)}</option>`).join("");
  const extra = val && !options.includes(val) ? `<option selected>${esc(val)}</option>` : "";
  return `<div class="field${wide ? " wide" : ""}"><label for="f_${name}">${label}</label>
    <select id="f_${name}" name="${name}">${blank ? '<option value="">—</option>' : ""}${opts}${extra}</select></div>`;
}
function photoField(current) {
  return `<div class="field wide"><label for="f_photo">Foto</label><div class="photo-input">
    <div class="prev" id="photo-prev">${current ? `<img src="${photoUrl(current)}" alt="">` : `<span class="placeholder">${LEAF_SVG}</span>`}</div>
    <div style="flex:1;display:flex;flex-direction:column;gap:6px">
      <input type="file" name="photo" accept="image/*" id="f_photo">
      ${current ? `<label style="font-size:13px;display:flex;gap:6px;align-items:center;color:var(--muted)"><input type="checkbox" name="remove_photo" value="1" style="width:auto;min-height:0"> Remover foto atual</label>` : ""}
    </div></div></div>`;
}

const modal = $("#modal");
modal.addEventListener("click", (e) => { if (e.target === modal || e.target.closest("[data-close]")) modal.close(); });

function openModal({ title, body, submitLabel = "Salvar", onSubmit, extraFoot = "" }) {
  $("#modal-title").textContent = title;
  $("#modal-body").innerHTML = body;
  $("#modal-foot").innerHTML = `${extraFoot}<span style="flex:1"></span><button type="button" class="btn" data-close>Cancelar</button><button type="submit" class="btn primary">${submitLabel}</button>`;
  const form = $("#modal-form");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    try { await onSubmit(new FormData(form)); modal.close(); }
    catch (err) { toast(err.message); }
    finally { btn.disabled = false; }
  };
  const f = $("#f_photo");
  if (f) f.onchange = () => { const file = f.files[0]; if (file) $("#photo-prev").innerHTML = `<img src="${URL.createObjectURL(file)}" alt="">`; };
  modal.showModal();
  const first = form.querySelector(".modal-body input:not([type=file]):not([type=checkbox]), .modal-body select, .modal-body textarea");
  if (first && window.innerWidth > 700) first.focus();
}
function stripPhotoIfEmpty(fd) { const f = fd.get("photo"); if (f && !f.size) fd.delete("photo"); return fd; }

// ---------- Formulário de planta ----------
function plantForm(p = {}, { fromWish = null } = {}) {
  const isNew = !p.id;
  const death = ["morta", "doada"].includes(p.status);
  const body = `
  <fieldset><legend>Identificação</legend><div class="form-grid">
    ${photoField(p.photo)}
    ${input("name", "Nome popular *", p.name, { attrs: "required", placeholder: "Ex.: Costela-de-adão" })}
    ${input("scientific_name", "Nome científico", p.scientific_name, { placeholder: "Ex.: Monstera deliciosa" })}
    ${input("family", "Família", p.family, { placeholder: "Ex.: Araceae" })}
    ${select("category", "Categoria", p.category, OPT.category)}
    ${select("status", "Situação", p.status || "viva", OPT.status, { blank: false, labels: STATUS_LABEL })}
    ${select("difficulty", "Dificuldade", p.difficulty, OPT.difficulty)}
  </div></fieldset>

  <fieldset><legend>Aquisição</legend><div class="form-grid">
    ${input("acquired_at", "Data de aquisição", p.acquired_at || (isNew ? today() : ""), { type: "date" })}
    ${select("origin", "Origem", p.origin, OPT.origin)}
    ${input("price", "Preço pago (R$)", p.price, { type: "number", attrs: 'step="0.01" min="0"' })}
    ${input("size_at_acquisition", "Tamanho na chegada", p.size_at_acquisition, { placeholder: "Ex.: 30 cm, 4 folhas" })}
  </div></fieldset>

  <fieldset><legend>Local e ambiente</legend><div class="form-grid">
    ${input("location", "Onde fica", p.location, { placeholder: "Ex.: Sala, janela leste" })}
    ${select("environment", "Ambiente", p.environment, OPT.environment)}
    ${select("light", "Luz", p.light, OPT.light)}
    ${select("humidity", "Umidade preferida", p.humidity, OPT.humidity)}
    ${input("temperature", "Temperatura ideal", p.temperature, { placeholder: "Ex.: 18–30 °C, não tolera geada" })}
    ${select("toxic_pets", "Toxicidade", p.toxic_pets, OPT.toxic_pets)}
  </div></fieldset>

  <fieldset><legend>Cuidados</legend><div class="form-grid">
    ${input("watering_interval_days", "Regar a cada (dias)", p.watering_interval_days, { type: "number", attrs: 'min="1"', hint: "Usado para lembrar a próxima rega" })}
    ${input("pruning_interval_days", "Podar a cada (dias)", p.pruning_interval_days, { type: "number", attrs: 'min="1"' })}
    ${textarea("watering_notes", "Como regar", p.watering_notes, { placeholder: "Ex.: quando os 3 cm de cima secarem; reduzir no inverno; não molhar folhas" })}
    ${isNew ? `
    ${input("fertilizer_type", "Adubo (1º plano de adubação)", p.fertilizer_type, { placeholder: "Ex.: NPK 10-10-10, Bokashi, húmus" })}
    ${input("fertilizing_interval_days", "Ciclo de adubação (dias)", p.fertilizing_interval_days, { type: "number", attrs: 'min="1"', hint: "Você receberá lembretes. Outros planos podem ser adicionados na página da planta." })}
    ${input("fert_dose", "Dose", "", { wide: true, placeholder: "Ex.: 1 colher de chá em 1 L de água" })}` : ""}
    ${input("flowering_season", "Época de floração", p.flowering_season, { placeholder: "Ex.: primavera" })}
    ${textarea("pruning_notes", "Como podar", p.pruning_notes, { placeholder: "Ex.: retirar folhas secas; podar após a floração" })}
    ${input("substrate", "Substrato", p.substrate, { placeholder: "Ex.: terra vegetal + perlita + casca de pinus" })}
    ${input("pot", "Vaso", p.pot, { placeholder: "Ex.: plástico 20 cm, com furo" })}
    ${input("propagation", "Como propagar", p.propagation, { wide: true, placeholder: "Ex.: estaca com nó em água" })}
  </div></fieldset>

  <fieldset><legend>Anotações</legend><div class="form-grid">
    ${textarea("notes", "Observações gerais", p.notes)}
  </div></fieldset>

  <details class="more" ${death ? "open" : ""}><summary>Registro de morte / despedida</summary>
    <div class="form-grid">
      ${input("death_date", "Data", p.death_date, { type: "date" })}
      ${input("death_cause", "Causa provável", p.death_cause, { placeholder: "Ex.: podridão de raiz por excesso de rega" })}
      ${textarea("death_lessons", "O que aprendi", p.death_lessons)}
    </div>
    <p class="hint" style="font-size:12px;color:var(--muted)">Ao preencher a data, a situação muda para "Morta" automaticamente.</p>
  </details>`;

  openModal({
    title: isNew ? (fromWish ? "Adquiri esta planta" : "Nova planta") : "Editar planta",
    body,
    onSubmit: async (fd) => {
      stripPhotoIfEmpty(fd);
      if (fd.get("death_date") && !["morta", "doada"].includes(fd.get("status"))) fd.set("status", "morta");
      if (fromWish) fd.set("from_wish", fromWish);
      if (isNew) {
        const r = await api("/api/plants", { method: "POST", body: fd });
        toast("Planta adicionada"); location.hash = `#/planta/${r.id}`;
      } else {
        await api(`/api/plants/${p.id}`, { method: "PUT", body: fd });
        toast("Alterações salvas"); render();
      }
    },
  });
}

// ---------- Evento ----------
function eventForm(plantId, ev = {}, presetType, plans = []) {
  const isNew = !ev.id;
  const type = ev.type || presetType || "rega";
  const planSel = plans.length ? `<div class="field wide" id="plan-wrap" style="${type === "adubação" ? "" : "display:none"}"><label for="f_plan_id">Plano de adubação</label>
    <select id="f_plan_id" name="plan_id"><option value="">Avulsa (fora dos planos)</option>${plans.map((pl) => `<option value="${pl.id}" data-f="${esc(pl.fertilizer)}" data-d="${esc(pl.dose || "")}"${ev.plan_id == pl.id ? " selected" : ""}>${esc(pl.fertilizer)} · a cada ${pl.interval_days} dias</option>`).join("")}</select></div>` : "";
  openModal({
    title: isNew ? "Registrar cuidado" : "Editar registro",
    body: `<div class="form-grid">
      ${select("type", "Tipo", type, OPT.event, { blank: false })}
      ${input("date", "Data", ev.date || today(), { type: "date", attrs: "required" })}
      ${planSel}
      ${input("product", "Produto / material", ev.product, { placeholder: "Ex.: NPK 4-14-8, óleo de neem" })}
      ${input("quantity", "Quantidade / dose", ev.quantity, { placeholder: "Ex.: 300 ml, 1 colher" })}
      ${textarea("notes", "Observações", ev.notes, { placeholder: "Como a planta estava? O que mudou?" })}
      ${photoField(ev.photo)}
    </div>`,
    onSubmit: async (fd) => {
      stripPhotoIfEmpty(fd);
      if (isNew) await api(`/api/plants/${plantId}/events`, { method: "POST", body: fd });
      else await api(`/api/events/${ev.id}`, { method: "PUT", body: fd });
      toast("Registro salvo"); render();
    },
  });
  const t = $("#f_type"), pw = $("#plan-wrap"), ps = $("#f_plan_id");
  if (t && pw) t.onchange = () => { pw.style.display = t.value === "adubação" ? "" : "none"; if (t.value !== "adubação") ps.value = ""; };
  if (ps) ps.onchange = () => { const o = ps.selectedOptions[0]; if (o && o.dataset.f) { $("#f_product").value = o.dataset.f; if (o.dataset.d) $("#f_quantity").value = o.dataset.d; } };
}

// ---------- Plano de adubação ----------
const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
function planForm(plantId, pl = {}) {
  const isNew = !pl.id;
  const sel = new Set((pl.months || "").split(",").filter(Boolean).map(Number));
  openModal({
    title: isNew ? "Novo plano de adubação" : "Editar plano de adubação",
    body: `<div class="form-grid">
      ${input("fertilizer", "Adubo *", pl.fertilizer, { attrs: "required", placeholder: "Ex.: NPK 10-10-10, Bokashi, farinha de osso" })}
      ${input("interval_days", "Ciclo (a cada quantos dias) *", pl.interval_days, { type: "number", attrs: 'min="1" required', placeholder: "Ex.: 30" })}
      ${input("dose", "Dose / diluição", pl.dose, { placeholder: "Ex.: 2 g por litro" })}
      ${input("start_date", "Contar a partir de", pl.start_date || today(), { type: "date", hint: "Usado até o primeiro registro de adubação deste plano" })}
      <div class="field wide"><label>Meses ativos</label>
        <div class="chips" id="months">${MONTHS.map((m, i) => `<button type="button" class="chip-filter${sel.has(i + 1) ? " active" : ""}" data-m="${i + 1}">${m}</button>`).join("")}</div>
        <span class="hint">Nenhum selecionado = o ano todo. Ex.: selecione Set–Mar para adubar só na primavera/verão.</span>
        <input type="hidden" name="months" id="f_months" value="${esc(pl.months || "")}"></div>
      ${textarea("notes", "Observações", pl.notes, { placeholder: "Ex.: regar antes de adubar; não adubar planta doente" })}
      <div class="field wide"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="active" value="1" style="width:auto;min-height:0" ${pl.active === 0 ? "" : "checked"}> Plano ativo (enviar lembretes)</label></div>
    </div>`,
    onSubmit: async (fd) => {
      if (isNew) await api(`/api/plants/${plantId}/plans`, { method: "POST", body: fd });
      else await api(`/api/plans/${pl.id}`, { method: "PUT", body: fd });
      toast("Plano salvo"); render();
    },
    extraFoot: isNew ? "" : `<button type="button" class="btn danger" id="plan-del">Excluir plano</button>`,
  });
  document.querySelectorAll("#months [data-m]").forEach((b) => b.onclick = () => {
    b.classList.toggle("active");
    $("#f_months").value = [...document.querySelectorAll("#months .active")].map((x) => x.dataset.m).join(",");
  });
  const del = $("#plan-del");
  if (del) del.onclick = async () => { if (confirm("Excluir este plano? O histórico de adubações é mantido.")) { await api(`/api/plans/${pl.id}`, { method: "DELETE" }); modal.close(); render(); } };
}
async function planDone(planId, name) {
  await api(`/api/plans/${planId}/done`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date: today() }) });
  toast(`Adubação registrada${name ? `: ${name}` : ""}`); render();
}
function monthsLabel(m) {
  if (!m) return "o ano todo";
  return m.split(",").filter(Boolean).map((x) => MONTHS[+x - 1]).join(", ");
}
async function quickEvent(plantId, type) {
  const fd = new FormData(); fd.set("type", type); fd.set("date", today());
  await api(`/api/plants/${plantId}/events`, { method: "POST", body: fd });
  toast(`${type[0].toUpperCase() + type.slice(1)} registrada hoje`); render();
}

// ---------- Problema ----------
function issueForm(plantId, it = {}) {
  const isNew = !it.id;
  openModal({
    title: isNew ? "Registrar problema" : "Editar problema",
    body: `<div class="form-grid">
      ${input("title", "Problema *", it.title, { wide: true, attrs: "required", placeholder: "Ex.: Cochonilha nas folhas novas" })}
      ${select("type", "Tipo", it.type, OPT.issueType)}
      ${input("detected_at", "Detectado em", it.detected_at || today(), { type: "date" })}
      ${textarea("symptoms", "Sintomas observados", it.symptoms, { placeholder: "Ex.: manchas brancas algodonosas, folhas pegajosas" })}
      ${textarea("diagnosis", "Diagnóstico / causa provável", it.diagnosis)}
      ${textarea("solution", "Solução aplicada", it.solution, { placeholder: "O que você fez (produto, dose, frequência)" })}
      ${textarea("result", "Resultado", it.result, { placeholder: "Funcionou? Em quanto tempo?" })}
      ${select("status", "Situação", it.status || "aberto", ["aberto", "em tratamento", "resolvido"], { blank: false })}
      ${input("resolved_at", "Resolvido em", it.resolved_at, { type: "date" })}
      ${photoField(it.photo)}
    </div>`,
    onSubmit: async (fd) => {
      stripPhotoIfEmpty(fd);
      if (isNew) await api(`/api/plants/${plantId}/issues`, { method: "POST", body: fd });
      else await api(`/api/issues/${it.id}`, { method: "PUT", body: fd });
      toast("Problema salvo"); render();
    },
  });
}

// ---------- Desejo ----------
function wishForm(w = {}) {
  const isNew = !w.id;
  openModal({
    title: isNew ? "Nova planta desejada" : "Editar desejo",
    body: `
    <fieldset><legend>A planta</legend><div class="form-grid">
      ${photoField(w.photo)}
      ${input("name", "Nome popular *", w.name, { attrs: "required" })}
      ${input("scientific_name", "Nome científico", w.scientific_name)}
      ${select("category", "Categoria", w.category, OPT.category)}
      ${select("priority", "Prioridade", w.priority || "média", OPT.priority, { blank: false })}
    </div></fieldset>
    <fieldset><legend>Compra</legend><div class="form-grid">
      ${input("est_price", "Preço estimado (R$)", w.est_price, { type: "number", attrs: 'step="0.01" min="0"' })}
      ${input("where_to_buy", "Onde comprar", w.where_to_buy, { placeholder: "Ex.: Ceagesp, viveiro X" })}
      ${input("link", "Link", w.link, { type: "url", wide: true, placeholder: "https://" })}
    </div></fieldset>
    <fieldset><legend>Requisitos (pesquise antes de comprar)</legend><div class="form-grid">
      ${select("light", "Luz necessária", w.light, OPT.light)}
      ${input("watering", "Rega", w.watering, { placeholder: "Ex.: 2x por semana no verão" })}
      ${select("humidity", "Umidade", w.humidity, OPT.humidity)}
      ${input("temperature", "Temperatura", w.temperature)}
      ${input("substrate", "Substrato", w.substrate)}
      ${input("pot", "Vaso recomendado", w.pot)}
      ${input("final_size", "Tamanho adulto", w.final_size, { placeholder: "Ex.: até 2 m" })}
      ${select("difficulty", "Dificuldade", w.difficulty, OPT.difficulty)}
      ${select("toxic_pets", "Toxicidade", w.toxic_pets, OPT.toxic_pets)}
      ${input("planned_location", "Onde vou colocar", w.planned_location)}
      ${textarea("care_notes", "Cuidados especiais", w.care_notes)}
    </div></fieldset>
    <fieldset><legend>Anotações</legend><div class="form-grid">
      ${textarea("reason", "Por que quero", w.reason)}
      ${textarea("notes", "Observações", w.notes)}
    </div></fieldset>`,
    onSubmit: async (fd) => {
      stripPhotoIfEmpty(fd);
      if (isNew) await api("/api/wishlist", { method: "POST", body: fd });
      else await api(`/api/wishlist/${w.id}`, { method: "PUT", body: fd });
      toast("Desejo salvo"); render();
    },
  });
}
function acquireFromWish(w) {
  const careBits = [w.care_notes, w.temperature ? `Temperatura: ${w.temperature}` : "", w.final_size ? `Tamanho adulto: ${w.final_size}` : ""].filter(Boolean).join("\n");
  plantForm({
    name: w.name, scientific_name: w.scientific_name, category: w.category, light: w.light,
    humidity: w.humidity, temperature: w.temperature, substrate: w.substrate, pot: w.pot,
    difficulty: w.difficulty, toxic_pets: w.toxic_pets, location: w.planned_location,
    watering_notes: w.watering, price: w.est_price, photo: null,
    origin: w.where_to_buy ? "Comprada (loja/viveiro)" : "", notes: careBits, status: "viva",
  }, { fromWish: w.id });
}

// ---------- Views ----------
const state = { filter: "ativas", q: "", wishFilter: "desejadas", issueFilter: "abertos" };

function photoButton(p) {
  const label = esc("Adicionar foto de " + p.name);
  return `<button type="button" class="photo-add" data-add-photo="${p.id}" aria-label="${label}" title="${label}">+</button>`;
}
document.addEventListener("click", event => {
  const button = event.target.closest("[data-add-photo]");
  if (!button) return;
  let selectedPhoto;
  let previewUrl;
  openModal({
    title: button.getAttribute("aria-label"),
    submitLabel: "Salvar foto",
    body: `<div class="form-grid"><div class="field wide">
      <div class="photo-sources">
        <button class="btn primary" type="button" data-source="camera"><span aria-hidden="true">📷</span> Tirar foto</button>
        <button class="btn" type="button" data-source="gallery"><span aria-hidden="true">🖼️</span> Escolher da galeria</button>
      </div>
      <input hidden id="camera" type="file" accept="image/*" capture="environment">
      <input hidden id="gallery" type="file" accept="image/*">
      <img hidden id="shot-preview" alt="Prévia da foto selecionada">
      </div>
      ${input("date", "Data da foto", today(), {type:"date", attrs:"required"})}
      ${textarea("notes", "Observação (opcional)", "", {placeholder:"O que mudou na planta?"})}</div>`,
    onSubmit: async fd => {
      if (!selectedPhoto) throw new Error("Tire ou escolha uma foto para continuar.");
      fd.set("photo", selectedPhoto);
      fd.set("type", "foto de acompanhamento");
      await api(`/api/plants/${button.dataset.addPhoto}/events`, {method:"POST", body:fd});
      toast("Foto adicionada ao histórico"); render();
    }
  });
  const save = modal.querySelector("button[type=submit]");
  save.disabled = true;
  for (const action of modal.querySelectorAll("[data-source]")) {
    const picker = document.getElementById(action.dataset.source);
    action.onclick = () => picker.click();
    picker.onchange = () => {
      const file = picker.files[0];
      if (!file) return;
      selectedPhoto = file;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(file);
      const preview = $("#shot-preview");
      preview.src = previewUrl;
      preview.hidden = false;
      save.disabled = false;
    };
  }
  modal.addEventListener("close", () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, {once:true});
  modal.querySelector("[data-source]").focus();
});

function plantCard(p) {
  const cover = p.cover_photo || p.photo;
  const dead = ["morta", "doada"].includes(p.status);
  const b = [];
  if (dead) b.push(`<span class="badge">${STATUS_LABEL[p.status]}</span>`);
  else {
    if (p.status && p.status !== "viva") b.push(`<span class="badge">${esc(STATUS_LABEL[p.status] || p.status)}</span>`);
    const w = dueLabel(p.water_due); if (w) b.push(`<span class="badge water">💧 ${w}</span>`);
    if (p.fert_due && p.fert_due.days_left <= 3) b.push(`<span class="badge fert">🌱 ${dueLabel(p.fert_due)}</span>`);
    if (p.prune_due && p.prune_due.days_left <= 3) b.push(`<span class="badge prune">✂️ ${dueLabel(p.prune_due)}</span>`);
    if (p.open_issues) b.push(`<span class="badge danger">${p.open_issues} problema${p.open_issues > 1 ? "s" : ""}</span>`);
  }
  return `<article class="card${dead ? " dead" : ""}">
    <div class="thumb photo-action-area"><a class="card-photo-link" href="#/planta/${p.id}" aria-label="Abrir ${esc(p.name)}">${cover ? `<img src="${photoUrl(cover)}" alt="" loading="lazy">` : `<span class="placeholder">${LEAF_SVG}</span>`}</a>${photoButton(p)}</div>
    <a class="body" href="#/planta/${p.id}">
      <div class="title">${esc(p.name)}</div>
      ${p.scientific_name ? `<div class="sci">${esc(p.scientific_name)}</div>` : ""}
      ${p.location ? `<div style="font-size:13px;color:var(--muted)">📍 ${esc(p.location)}</div>` : ""}
      <div class="badges">${b.join("")}</div>
    </a></article>`;
}

async function viewPlants() {
  const plants = await api("/api/plants");
  const alive = plants.filter((p) => !["morta", "doada"].includes(p.status));
  const tasks = [];
  for (const p of alive) {
    if (!p.water_deferred && p.water_due && p.water_due.days_left <= 0) tasks.push({ p, type: "rega", due: p.water_due, cls: "water", icon: "💧" });
    if (p.plans && p.plans.length) {
      for (const pl of p.plans) if (pl.due && pl.due.days_left <= 0) tasks.push({ p, type: "adubação", label: `adubação · ${pl.fertilizer}`, plan: pl, due: pl.due, cls: "fert", icon: "🌱" });
    } else if (p.fert_due && p.fert_due.days_left <= 0) tasks.push({ p, type: "adubação", due: p.fert_due, cls: "fert", icon: "🌱" });
    if (p.prune_due && p.prune_due.days_left <= 0) tasks.push({ p, type: "poda", due: p.prune_due, cls: "prune", icon: "✂️" });
  }
  tasks.sort((a, b) => a.due.days_left - b.due.days_left);

  const q = state.q.toLowerCase();
  const list = plants.filter((p) => {
    if (state.filter === "ativas" && ["morta", "doada"].includes(p.status)) return false;
    if (state.filter === "memorial" && !["morta", "doada"].includes(p.status)) return false;
    if (state.filter === "problemas" && !p.open_issues) return false;
    if (q && ![p.name, p.scientific_name, p.location, p.category].some((x) => (x || "").toLowerCase().includes(q))) return false;
    return true;
  });

  const filters = [["ativas", `Ativas (${alive.length})`], ["todas", "Todas"], ["problemas", "Com problemas"], ["memorial", "Memorial"]];
  $("#view").innerHTML = `
    <div class="page-head garden-cover">
      <div><h1>Minhas plantas</h1><div class="sub">${alive.length} planta${alive.length === 1 ? "" : "s"} no caderno</div></div>
      <button class="btn primary" id="add">+ Nova planta</button>
    </div>
    ${alive.length ? `<section class="today">
      <div class="today-head"><h3 style="margin:0">Para hoje</h3>
        ${tasks.length ? `<button class="btn small" id="do-selected">Marcar selecionados como feitos</button>` : ""}</div>
      ${tasks.length ? `<div class="today-list">${tasks.map((t, i) => `
        <label class="today-item"><input type="checkbox" data-i="${i}" checked>
          <span class="badge ${t.cls}">${t.icon} ${esc(t.label || t.type)}</span>
          <span class="name">${esc(t.p.name)}</span>
          <span style="font-size:13px;color:var(--muted)">${t.due.days_left < 0 ? `atrasada ${-t.due.days_left}d` : "hoje"}</span>
        </label>${t.type === "rega" ? `<button class="btn small" data-defer="${t.p.id}">Verificar amanhã</button>` : ""}`).join("")}</div>` : `<div class="empty-ok">Tudo em dia. Nenhuma rega, adubação ou poda pendente.</div>`}
    </section>` : ""}
    <div class="toolbar">
      <input class="search" id="q" type="search" placeholder="Buscar planta…" value="${esc(state.q)}">
      <div class="chips">${filters.map(([k, l]) => `<button class="chip-filter${state.filter === k ? " active" : ""}" data-f="${k}">${l}</button>`).join("")}</div>
    </div>
    ${plants.length === 0 ? `<div class="empty"><div class="placeholder" style="display:inline-block">${LEAF_SVG}</div>
        <h2>Seu caderno está vazio</h2><p>Cadastre a primeira planta para começar a acompanhar os cuidados.</p>
        <button class="btn primary" id="add2">+ Nova planta</button></div>`
      : list.length ? `<div class="grid">${list.map(plantCard).join("")}</div>`
      : `<div class="empty"><p>Nenhuma planta neste filtro.</p></div>`}
    <div class="footer-links"><a href="/api/export">Exportar backup (JSON)</a></div>`;

  $("#add").onclick = () => plantForm();
  const a2 = $("#add2"); if (a2) a2.onclick = () => plantForm();
  document.querySelectorAll("[data-f]").forEach((b) => b.onclick = () => { state.filter = b.dataset.f; viewPlants(); });
  const qi = $("#q"); qi.oninput = () => { state.q = qi.value; clearTimeout(qi._t); qi._t = setTimeout(async () => { await viewPlants(); const n = $("#q"); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
  document.querySelectorAll("[data-defer]").forEach(button => button.onclick = async () => {
    await api(`/api/plants/${button.dataset.defer}/water-review`, {method: "POST"});
    await viewPlants();
  });
  const ds = $("#do-selected");
  if (ds) ds.onclick = async () => {
    const chosen = [...document.querySelectorAll(".today-item input:checked")].map((c) => tasks[+c.dataset.i]);
    if (!chosen.length) return;
    const byType = {};
    for (const t of chosen.filter((t) => t.plan)) await api(`/api/plans/${t.plan.id}/done`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date: today() }) });
    chosen.filter((t) => !t.plan).forEach((t) => (byType[t.type] ||= []).push(t.p.id));
    for (const [type, ids] of Object.entries(byType)) {
      await api("/api/events/quick", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type, plant_ids: ids, date: today() }) });
    }
    toast(`${chosen.length} cuidado${chosen.length > 1 ? "s" : ""} registrado${chosen.length > 1 ? "s" : ""}`); viewPlants();
  };
}

function kv(label, val, wide = false) {
  if (val == null || val === "") return "";
  return `<div class="${wide ? "wide" : ""}"><div class="k">${label}</div><div class="v">${esc(val)}</div></div>`;
}
function dueBox(cls, label, last, due, interval) {
  let v = "—", s = "";
  const iv = typeof interval === "string" ? interval : interval ? `a cada ${interval} dias` : "";
  if (due) v = due.days_left < 0 ? `Atrasada ${-due.days_left} dia${due.days_left === -1 ? "" : "s"}` : due.days_left === 0 ? "Hoje" : fmtDate(due.next);
  s = iv;
  return `<div class="due ${cls}"><div class="k">${label}</div><div class="v">${v}</div>
    <div class="s">Última: ${last ? `${fmtDate(last)} (${since(last)})` : "sem registro"}${s ? ` · ${s}` : ""}</div></div>`;
}

function bindAlbum(pictures) {
  const track = $(".album-track");
  const prev = $("#album-prev"), next = $("#album-next");
  const index = () => Math.max(0, Math.min(pictures.length - 1, Math.round(track.scrollLeft / (track.clientWidth || 1))));
  const update = () => {
    const i = index(), picture = pictures[i];
    $("#album-date").textContent = picture.label;
    $("#album-note").textContent = picture.notes || "";
    if (prev) {
      prev.disabled = i === 0;
      next.disabled = i === pictures.length - 1;
      $("#album-count").textContent = (i + 1) + " de " + pictures.length;
    }
  };
  const move = delta => track.scrollTo({left:(index() + delta) * track.clientWidth, behavior:"instant"});
  if (prev) {
    prev.onclick = () => move(-1);
    next.onclick = () => move(1);
    track.onkeydown = event => {
      if (["ArrowLeft","ArrowRight"].includes(event.key)) {
        event.preventDefault();
        move(event.key === "ArrowLeft" ? -1 : 1);
      }
    };
  }
  track.onscroll = update;
  update();
}

async function viewPlant(id) {
  let p;
  try { p = await api(`/api/plants/${id}`); } catch { $("#view").innerHTML = `<div class="empty"><p>Planta não encontrada.</p><a class="btn" href="#/">Voltar</a></div>`; return; }
  const dead = ["morta", "doada"].includes(p.status);
  const pictures = p.events.filter(e => e.photo).map(e => ({
    photo: e.photo, label: fmtDate(e.date) + " · " + e.type, notes: e.notes
  }));
  if (p.photo) pictures.push({photo: p.photo, label: "Foto da ficha", notes: p.notes});
  const options = pictures.map((pic, i) => `<option value="${i}">${esc(pic.label)}</option>`).join("");
  const evtFilter = state.evtFilter || "todos";
  const events = evtFilter === "todos" ? p.events : p.events.filter((e) => e.type === evtFilter);
  const evtTypes = [...new Set(p.events.map((e) => e.type))];

  $("#view").innerHTML = `
    <a href="#/" class="back">← Plantas</a>
    ${pictures.length >= 2 ? `<details class="panel"><summary>Comparar fotos</summary>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
      ${[0,1].map(i => `<div style="min-width:0"><select aria-label="Foto ${i+1}" data-picture="${i}" style="width:100%">${options}</select>
      <img alt="Foto selecionada" data-zoom style="width:100%;height:220px;object-fit:contain"><p></p></div>`).join("")}</div></details>` : ""}
    <div class="detail">
      <aside class="hero">
        <div class="photo-action-area">
          ${pictures.length ? `<div class="album-track" tabindex="0" aria-label="Fotos de ${esc(p.name)}">
            ${pictures.map((pic,i) => `<img src="${photoUrl(pic.photo)}" alt="${esc(p.name)} · ${esc(pic.label)}" loading="${i ? "lazy" : "eager"}" data-zoom>`).join("")}
          </div>` : `<div class="photo"><span class="placeholder">${LEAF_SVG}</span></div>`}
          ${photoButton(p)}
        </div>
        ${pictures.length ? `<div class="album-caption">
          ${pictures.length > 1 ? `<div class="album-controls"><button class="btn" id="album-prev" aria-label="Foto anterior">‹</button><span id="album-count"></span><button class="btn" id="album-next" aria-label="Próxima foto">›</button></div>` : ""}
          <strong id="album-date"></strong><p id="album-note"></p>
        </div>` : ""}
        <div class="info">
          <div><h1>${esc(p.name)}</h1>${p.scientific_name ? `<div style="font-style:italic;color:var(--muted)">${esc(p.scientific_name)}</div>` : ""}</div>
          <div class="badges" style="margin:0">
            <span class="badge ${dead ? "" : "ok"}">${esc(STATUS_LABEL[p.status] || p.status || "Viva")}</span>
            ${p.category ? `<span class="badge">${esc(p.category)}</span>` : ""}
            ${p.toxic_pets && p.toxic_pets.startsWith("Tóxica") ? `<span class="badge danger">${esc(p.toxic_pets)}</span>` : ""}
          </div>
          ${p.acquired_at ? `<div style="font-size:14px;color:var(--muted)">Comigo desde ${fmtDate(p.acquired_at)} · ${since(p.acquired_at)}</div>` : ""}
          ${!dead ? `<div class="actions">
            <button class="btn water" data-q="rega">💧 Reguei</button>
            <button class="btn fert" data-q="adubação">🌱 Adubei</button>
            <button class="btn prune" data-q="poda">✂️ Podei</button>
          </div>` : ""}
          <div class="row-actions">
            <button class="btn" id="add-ev" style="flex:1">+ Registro</button>
            <button class="btn" id="add-is" style="flex:1">+ Problema</button>
          </div>
          <div class="row-actions">
            <button class="btn small" id="edit">Editar</button>
            <button class="btn small danger" id="del">Excluir</button>
          </div>
        </div>
      </aside>
      <section>
        ${dead ? `<div class="panel"><h3>${p.status === "doada" ? "Despedida" : "Em memória"}</h3><div class="memorial">
          <div><b>${p.status === "doada" ? "Doada" : "Morreu"} em ${fmtDate(p.death_date)}</b>${p.acquired_at && p.death_date ? ` · ficou ${since(p.acquired_at).replace("há ", "")} comigo` : ""}</div>
          ${p.death_cause ? `<div style="margin-top:4px">Causa: ${esc(p.death_cause)}</div>` : ""}
          ${p.death_lessons ? `<div style="margin-top:4px;white-space:pre-wrap">Aprendizado: ${esc(p.death_lessons)}</div>` : ""}
        </div></div>` : `
        <div class="panel"><h3>Próximos cuidados</h3><div class="due-grid">
          ${dueBox("water", "💧 Rega", p.last_watering, p.water_due, p.watering_interval_days)}
          ${dueBox("fert", "🌱 Adubação", p.last_fertilizing, p.fert_due, p.plans.length ? `${p.plans.length} plano${p.plans.length > 1 ? "s" : ""}` : p.fertilizing_interval_days)}
          ${dueBox("prune", "✂️ Poda", p.last_pruning, p.prune_due, p.pruning_interval_days)}
        </div>
        ${p.last_repotting ? `<div style="font-size:13px;color:var(--muted);margin-top:10px">🪴 Último replantio: ${fmtDate(p.last_repotting)} (${since(p.last_repotting)})</div>` : ""}
        </div>
        <div class="panel"><div class="panel-head"><h3>Plano de adubação</h3><button class="link-btn" id="add-plan">+ Adicionar adubo</button></div>
          ${p.plans.length ? `<div class="plans">${p.plans.map((pl) => `
            <div class="plan${pl.active ? "" : " off"}">
              <div style="flex:1;min-width:0">
                <div style="font-weight:600">🌱 ${esc(pl.fertilizer)}${pl.dose ? ` <span style="font-weight:400;color:var(--muted)">· ${esc(pl.dose)}</span>` : ""}</div>
                <div style="font-size:13px;color:var(--muted)">A cada ${pl.interval_days} dias · ${esc(monthsLabel(pl.months))}${!pl.active ? " · pausado" : !pl.in_season ? " · fora de época" : ""}</div>
                <div style="font-size:13px">Última: ${pl.last ? `${fmtDate(pl.last)} (${since(pl.last)})` : "sem registro"}${pl.due ? ` · Próxima: <b>${pl.due.days_left < 0 ? `atrasada ${-pl.due.days_left}d` : pl.due.days_left === 0 ? "hoje" : fmtDate(pl.due.next)}</b>` : ""}</div>
                ${pl.notes ? `<div style="font-size:13px;color:var(--muted);white-space:pre-wrap">${esc(pl.notes)}</div>` : ""}
              </div>
              <div style="display:flex;gap:6px;align-items:start">
                <button class="btn small fert" data-pd="${pl.id}">Adubei</button>
                <button class="link-btn" data-pe="${pl.id}">Editar</button>
              </div>
            </div>`).join("")}</div>`
          : `<div class="empty-ok">Nenhum plano. Adicione o adubo e o ciclo para receber lembretes no Telegram ou Discord.</div>`}
        </div>`}

        <div class="panel"><div class="panel-head"><h3>Ficha</h3><button class="link-btn" id="edit2">Editar</button></div>
          <div class="kv">
            ${kv("Família", p.family)}${kv("Dificuldade", p.difficulty)}
            ${kv("Onde fica", p.location)}${kv("Ambiente", p.environment)}
            ${kv("Luz", p.light)}${kv("Umidade", p.humidity)}${kv("Temperatura", p.temperature)}
            ${kv("Toxicidade", p.toxic_pets)}
            ${kv("Como regar", p.watering_notes, true)}
            ${kv("Floração", p.flowering_season)}
            ${kv("Como podar", p.pruning_notes, true)}
            ${kv("Substrato", p.substrate)}${kv("Vaso", p.pot)}${kv("Propagação", p.propagation)}
            ${kv("Origem", p.origin)}${kv("Preço pago", p.price != null ? money(p.price) : "")}${kv("Tamanho na chegada", p.size_at_acquisition)}
            ${kv("Observações", p.notes, true)}
          </div>
        </div>

        <div class="panel"><div class="panel-head"><h3>Problemas e soluções</h3><button class="link-btn" id="add-is2">+ Adicionar</button></div>
          ${p.issues.length ? p.issues.map(issueBlock).join("") : `<div class="empty-ok">Nenhum problema registrado.</div>`}
        </div>

        <div class="panel"><div class="panel-head"><h3>Histórico</h3>
          ${evtTypes.length > 1 ? `<select id="evf" style="width:auto;min-height:32px;padding:4px 8px;font-size:13px"><option value="todos">Todos</option>${evtTypes.map((t) => `<option${t === evtFilter ? " selected" : ""}>${esc(t)}</option>`).join("")}</select>` : ""}
        </div>
          ${events.length ? `<ul class="timeline">${events.map((e) => `
            <li><div class="date">${fmtDate(e.date)}</div>
              <div class="what"><div>${EVENT_ICON[e.type] || "•"} <b>${esc(e.type[0].toUpperCase() + e.type.slice(1))}</b>${e.product ? ` · ${esc(e.product)}` : ""}${e.quantity ? ` · ${esc(e.quantity)}` : ""}</div>
                ${e.notes ? `<div class="meta">${esc(e.notes)}</div>` : ""}
                ${e.photo ? `<img src="${photoUrl(e.photo)}" alt="" data-zoom loading="lazy">` : ""}</div>
              <div class="ops"><button class="link-btn" data-ee="${e.id}">Editar</button><button class="link-btn" data-ed="${e.id}">Excluir</button></div></li>`).join("")}</ul>`
            : `<div class="empty-ok">Nenhum registro ainda. Use os botões ao lado para registrar regas, adubações e podas.</div>`}
        </div>
      </section>
    </div>`;

  if (pictures.length) bindAlbum(pictures);
  document.querySelectorAll("[data-picture]").forEach(select => {
    select.value = select.dataset.picture;
    select.onchange = () => {
      const pic = pictures[Number(select.value)];
      select.parentElement.querySelector("img").src = photoUrl(pic.photo);
      select.parentElement.querySelector("p").textContent = pic.notes || "";
    };
    select.onchange();
  });
  document.querySelectorAll("[data-q]").forEach((b) => b.onclick = () => {
    if (b.dataset.q === "adubação" && p.plans.length) {
      const due = p.plans.filter((pl) => pl.due && pl.due.days_left <= 0);
      if (p.plans.length === 1) return planDone(p.plans[0].id, p.plans[0].fertilizer);
      if (due.length === 1) return planDone(due[0].id, due[0].fertilizer);
      return eventForm(p.id, {}, "adubação", p.plans);
    }
    quickEvent(p.id, b.dataset.q);
  });
  $("#add-ev").onclick = () => eventForm(p.id, {}, undefined, p.plans);
  const ap = $("#add-plan"); if (ap) ap.onclick = () => planForm(p.id);
  document.querySelectorAll("[data-pd]").forEach((b) => b.onclick = () => { const pl = p.plans.find((x) => x.id == b.dataset.pd); planDone(pl.id, pl.fertilizer); });
  document.querySelectorAll("[data-pe]").forEach((b) => b.onclick = () => planForm(p.id, p.plans.find((x) => x.id == b.dataset.pe)));
  $("#add-is").onclick = $("#add-is2").onclick = () => issueForm(p.id);
  $("#edit").onclick = $("#edit2").onclick = () => plantForm(p);
  $("#del").onclick = async () => {
    if (!confirm(`Excluir "${p.name}" e todo o histórico? Para registrar que ela morreu, use Editar > Registro de morte.`)) return;
    await api(`/api/plants/${p.id}`, { method: "DELETE" }); toast("Planta excluída"); location.hash = "#/";
  };
  const evf = $("#evf"); if (evf) evf.onchange = () => { state.evtFilter = evf.value; viewPlant(id); };
  document.querySelectorAll("[data-ee]").forEach((b) => b.onclick = () => eventForm(p.id, p.events.find((e) => e.id == b.dataset.ee), undefined, p.plans));
  document.querySelectorAll("[data-ed]").forEach((b) => b.onclick = async () => { if (confirm("Excluir este registro?")) { await api(`/api/events/${b.dataset.ed}`, { method: "DELETE" }); render(); } });
  bindIssueButtons(p.issues);
}

function issueBlock(it, withPlant = false) {
  const closed = it.status === "resolvido";
  return `<div class="issue ${closed ? "closed" : "open"}">
    <div class="top"><div>
      <div class="ttl">${esc(it.title)}</div>
      <div style="font-size:13px;color:var(--muted)">${withPlant ? `<a href="#/planta/${it.plant_id}" style="text-decoration:underline">${esc(it.plant_name)}</a> · ` : ""}${it.type ? esc(it.type) + " · " : ""}desde ${fmtDate(it.detected_at)}${closed && it.resolved_at ? ` · resolvido em ${fmtDate(it.resolved_at)}` : ""}</div>
    </div>
    <span class="badge ${closed ? "ok" : "danger"}">${esc(it.status)}</span></div>
    <div class="fields">
      ${it.symptoms ? `<div><b>Sintomas</b>${esc(it.symptoms)}</div>` : ""}
      ${it.diagnosis ? `<div><b>Diagnóstico</b>${esc(it.diagnosis)}</div>` : ""}
      ${it.solution ? `<div><b>Solução</b>${esc(it.solution)}</div>` : ""}
      ${it.result ? `<div><b>Resultado</b>${esc(it.result)}</div>` : ""}
    </div>
    ${it.photo ? `<img src="${photoUrl(it.photo)}" alt="" data-zoom loading="lazy">` : ""}
    <div style="display:flex;gap:4px;margin-top:8px">
      ${!closed ? `<button class="link-btn" data-ir="${it.id}">Marcar como resolvido</button>` : ""}
      <button class="link-btn" data-ie="${it.id}">Editar</button>
      <button class="link-btn" data-id="${it.id}">Excluir</button>
    </div></div>`;
}
function bindIssueButtons(issues) {
  document.querySelectorAll("[data-ie]").forEach((b) => b.onclick = () => { const it = issues.find((i) => i.id == b.dataset.ie); issueForm(it.plant_id, it); });
  document.querySelectorAll("[data-id]").forEach((b) => b.onclick = async () => { if (confirm("Excluir este problema?")) { await api(`/api/issues/${b.dataset.id}`, { method: "DELETE" }); render(); } });
  document.querySelectorAll("[data-ir]").forEach((b) => b.onclick = () => { const it = issues.find((i) => i.id == b.dataset.ir); issueForm(it.plant_id, { ...it, status: "resolvido", resolved_at: today() }); });
}

async function viewIssues() {
  const issues = await api("/api/issues");
  const open = issues.filter((i) => i.status !== "resolvido");
  const list = state.issueFilter === "abertos" ? open : state.issueFilter === "resolvidos" ? issues.filter((i) => i.status === "resolvido") : issues;
  $("#view").innerHTML = `
    <div class="page-head"><div><h1>Problemas e soluções</h1><div class="sub">${open.length} em aberto · ${issues.length - open.length} resolvidos</div></div></div>
    <div class="toolbar"><div class="chips">
      ${[["abertos", "Em aberto"], ["resolvidos", "Resolvidos"], ["todos", "Todos"]].map(([k, l]) => `<button class="chip-filter${state.issueFilter === k ? " active" : ""}" data-f="${k}">${l}</button>`).join("")}
    </div></div>
    ${list.length ? list.map((i) => issueBlock(i, true)).join("") : `<div class="empty"><p>${issues.length ? "Nada neste filtro." : "Nenhum problema registrado. Registre pragas, doenças e o que funcionou na página de cada planta."}</p></div>`}`;
  document.querySelectorAll("[data-f]").forEach((b) => b.onclick = () => { state.issueFilter = b.dataset.f; viewIssues(); });
  bindIssueButtons(issues);
}

async function viewWishlist() {
  const items = await api("/api/wishlist");
  const wanted = items.filter((w) => w.status !== "adquirida");
  const list = state.wishFilter === "desejadas" ? wanted : items.filter((w) => w.status === "adquirida");
  const total = wanted.reduce((s, w) => s + (w.est_price || 0), 0);
  $("#view").innerHTML = `
    <div class="page-head"><div><h1>Lista de desejos</h1>
      <div class="sub">${wanted.length} planta${wanted.length === 1 ? "" : "s"}${total ? ` · ${money(total)} estimados` : ""}</div></div>
      <button class="btn primary" id="add">+ Novo desejo</button></div>
    <div class="toolbar"><div class="chips">
      ${[["desejadas", "Desejadas"], ["adquiridas", "Já adquiridas"]].map(([k, l]) => `<button class="chip-filter${state.wishFilter === k ? " active" : ""}" data-f="${k}">${l}</button>`).join("")}
    </div></div>
    ${list.length ? `<div class="grid">${list.map((w) => `
      <div class="card">
        <div class="thumb">${w.photo ? `<img src="${photoUrl(w.photo)}" alt="" loading="lazy" data-zoom style="cursor:zoom-in">` : `<span class="placeholder">${LEAF_SVG}</span>`}</div>
        <div class="body">
          <div class="title">${esc(w.name)}</div>
          ${w.scientific_name ? `<div class="sci">${esc(w.scientific_name)}</div>` : ""}
          <div style="font-size:13px;color:var(--muted);display:flex;flex-direction:column;gap:2px">
            ${w.light ? `<span>☀️ ${esc(w.light)}</span>` : ""}
            ${w.watering ? `<span>💧 ${esc(w.watering)}</span>` : ""}
            ${w.planned_location ? `<span>📍 ${esc(w.planned_location)}</span>` : ""}
            ${w.where_to_buy ? `<span>🛒 ${esc(w.where_to_buy)}</span>` : ""}
            ${w.link ? `<a href="${esc(w.link)}" target="_blank" rel="noopener" style="text-decoration:underline">Abrir link</a>` : ""}
          </div>
          <div class="badges">
            <span class="badge ${w.priority === "alta" ? "danger" : w.priority === "baixa" ? "" : "fert"}">prioridade ${esc(w.priority)}</span>
            ${w.est_price != null ? `<span class="badge">${money(w.est_price)}</span>` : ""}
            ${w.difficulty ? `<span class="badge">${esc(w.difficulty)}</span>` : ""}
            ${w.toxic_pets && w.toxic_pets.startsWith("Tóxica") ? `<span class="badge danger">tóxica</span>` : ""}
          </div>
          <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
            ${w.status === "adquirida" ? (w.plant_id ? `<a class="btn small" href="#/planta/${w.plant_id}">Ver planta</a>` : "") : `<button class="btn small primary" data-buy="${w.id}">Adquiri</button>`}
            <button class="btn small" data-we="${w.id}">Detalhes</button>
            <button class="btn small danger" data-wd="${w.id}">Excluir</button>
          </div>
        </div></div>`).join("")}</div>`
      : `<div class="empty"><p>${state.wishFilter === "desejadas" ? "Nenhuma planta na lista. Anote aqui as plantas que você quer e pesquise os cuidados antes de comprar." : "Nenhuma planta adquirida da lista ainda."}</p></div>`}`;
  $("#add").onclick = () => wishForm();
  document.querySelectorAll("[data-f]").forEach((b) => b.onclick = () => { state.wishFilter = b.dataset.f; viewWishlist(); });
  document.querySelectorAll("[data-we]").forEach((b) => b.onclick = () => wishForm(items.find((w) => w.id == b.dataset.we)));
  document.querySelectorAll("[data-buy]").forEach((b) => b.onclick = () => acquireFromWish(items.find((w) => w.id == b.dataset.buy)));
  document.querySelectorAll("[data-wd]").forEach((b) => b.onclick = async () => { if (confirm("Excluir este desejo?")) { await api(`/api/wishlist/${b.dataset.wd}`, { method: "DELETE" }); viewWishlist(); } });
}

async function viewSettings() {
  const s = await api("/api/settings");
  const chk = (k, l) => `<label style="display:flex;gap:8px;align-items:center;font-size:14px"><input type="checkbox" id="s_${k}" ${s[k] === "1" ? "checked" : ""} style="width:auto;min-height:0"> ${l}</label>`;
  $("#view").innerHTML = `
    <div class="page-head"><div><h1>Ajustes</h1><div class="sub">Lembretes por Telegram ou Discord · horário do servidor: ${esc(s.server_time)}</div></div></div>
    <div class="panel"><h3>Aparência</h3><label><input style="width:auto;min-height:0" type="checkbox" id="garden-motion" ${visitorsEnabled() ? "checked" : ""}> Mostrar insetos em pixel art neste navegador</label></div>\n    <div class="panel"><h3>Backup da coleção</h3>
      <a class="btn" href="/api/backup">Baixar ZIP com fotos</a>
      <label>Restaurar coleção (ZIP, até 512 MB) <input type="file" id="restore" accept=".zip"></label>
      <p>Inclui plantas, histórico, planos, problemas, desejos e fotos. Os ajustes de notificação são locais.</p></div>
    <div class="panel"><h3>Quando avisar</h3><div class="form-grid">
      <div class="field"><label for="s_notify_hour">Horário do lembrete diário</label><input type="time" id="s_notify_hour" value="${esc(s.notify_hour)}"></div>
      <div class="field"><label for="s_notify_advance_days">Avisar com antecedência (dias)</label><input type="number" min="0" max="7" id="s_notify_advance_days" value="${esc(s.notify_advance_days)}"><span class="hint">0 = só no dia e enquanto estiver atrasado</span></div>
      <div class="field wide" style="gap:8px">${chk("notify_fert", "Adubação (planos de adubação)")}${chk("notify_water", "Rega")}${chk("notify_prune", "Poda")}</div>
      <div class="field wide"><label for="s_app_url">Endereço do app (opcional, vai no fim da mensagem)</label><input id="s_app_url" type="url" placeholder="http://192.168.0.10:8095" value="${esc(s.app_url)}"></div>
    </div></div>

    <p>Telegram: ${esc(s.delivery.telegram)} · Discord: ${esc(s.delivery.discord)}</p>
    <div class="panel"><h3>Telegram</h3><div class="form-grid">
      <div class="field"><label for="s_telegram_token">Token do bot</label><input id="s_telegram_token" type="password" autocomplete="off" placeholder="${s.telegram_token_set ? "•••••• (salvo, deixe vazio para manter)" : "123456:ABC..."}"></div>
      <div class="field"><label for="s_telegram_chat_id">Chat ID</label><input id="s_telegram_chat_id" value="${esc(s.telegram_chat_id)}" placeholder="Ex.: 123456789"></div>
      <div class="field wide"><p style="margin:0;font-size:13px;color:var(--muted)">1) No Telegram, fale com <b>@BotFather</b>, envie <code>/newbot</code> e copie o token. 2) Envie qualquer mensagem para o seu bot. 3) Abra <code>https://api.telegram.org/bot&lt;TOKEN&gt;/getUpdates</code> no navegador e copie o número em <code>"chat":{"id":...}</code>.</p></div>
      ${s.telegram_token_set ? `<div class="field wide"><label style="display:flex;gap:8px;align-items:center;font-size:13px"><input type="checkbox" id="s_tg_clear" style="width:auto;min-height:0"> Remover token salvo</label></div>` : ""}
    </div></div>

    <div class="panel"><h3>Discord</h3><div class="form-grid">
      <div class="field wide"><label for="s_discord_webhook">URL do webhook</label><input id="s_discord_webhook" type="password" autocomplete="off" placeholder="${s.discord_webhook_set ? "•••••• (salvo, deixe vazio para manter)" : "https://discord.com/api/webhooks/..."}"></div>
      <div class="field wide hint" style="font-size:13px;color:var(--muted)">No servidor do Discord: Configurações do canal → Integrações → Webhooks → Novo webhook → Copiar URL.</div>
      ${s.discord_webhook_set ? `<div class="field wide"><label style="display:flex;gap:8px;align-items:center;font-size:13px"><input type="checkbox" id="s_dc_clear" style="width:auto;min-height:0"> Remover webhook salvo</label></div>` : ""}
    </div></div>

    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn primary" id="save">Salvar</button>
      <button class="btn" id="test">Enviar teste</button>
      <button class="btn" id="run">Enviar lembretes de hoje agora</button>
    </div>
    <p style="font-size:13px;color:var(--muted)">${s.last_sent ? `Último envio automático: ${fmtDate(s.last_sent)}` : "Nenhum envio automático ainda."}</p>`;

  $("#garden-motion").onchange = event => {
    localStorage.setItem("garden-visitors", event.target.checked ? "on" : "off");
    clearVisitors();
  };
  $("#restore").onchange = async event => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    const body = new FormData();
    body.append("backup", file);
    try {
      const preview = await api("/api/restore", {method: "POST", body});
      const n = preview.counts;
      if (!confirm(`Substituir a coleção atual por ${n.plants} plantas, ${n.events} eventos, ${n.fert_plans} planos, ${n.issues} problemas, ${n.wishlist} desejos e ${preview.photos} fotos?`)) return;
      body.append("apply", "1");
      await api("/api/restore", {method: "POST", body});
      toast("Coleção restaurada");
      location.hash = "#/";
    } catch (error) { toast(error.message); }
  };
  const val = (id) => { const e = $("#s_" + id); return e ? (e.type === "checkbox" ? (e.checked ? "1" : "0") : e.value) : undefined; };
  const save = async () => {
    const body = {};
    ["notify_hour", "notify_advance_days", "notify_fert", "notify_water", "notify_prune", "app_url", "telegram_chat_id", "telegram_token", "discord_webhook"].forEach((k) => body[k] = val(k));
    if ($("#s_tg_clear")?.checked) { body.telegram_token = ""; body.telegram_token_clear = true; }
    if ($("#s_dc_clear")?.checked) { body.discord_webhook = ""; body.discord_webhook_clear = true; }
    await api("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  };
  const report = (res) => Object.entries(res).map(([k, v]) => `${k === "telegram" ? "Telegram" : "Discord"}: ${v.ok ? "ok" : "falhou" + (v.status ? ` (${v.status})` : "")}`).join(" · ");
  $("#save").onclick = async () => { try { await save(); toast("Ajustes salvos"); viewSettings(); } catch (e) { toast(e.message); } };
  $("#test").onclick = async () => { try { await save(); toast(report(await api("/api/notify/test", { method: "POST" }))); } catch (e) { toast(e.message); } };
  $("#run").onclick = async () => { try { await save(); const r = await api("/api/notify/run", { method: "POST" }); toast(r.sent ? report(r.result) : r.message); } catch (e) { toast(e.message); } };
}

// ---------- Router ----------
let lastPlantId = null;
function render() {
  const h = location.hash || "#/";
  let tab = "plants";
  const m = h.match(/^#\/planta\/(\d+)/);
  if (m) { if (lastPlantId !== m[1]) state.evtFilter = "todos"; lastPlantId = m[1]; viewPlant(m[1]); }
  else if (h.startsWith("#/problemas")) { tab = "issues"; viewIssues(); }
  else if (h.startsWith("#/desejos")) { tab = "wish"; viewWishlist(); }
  else if (h.startsWith("#/ajustes")) { tab = "settings"; viewSettings(); }
  else viewPlants();
  document.querySelectorAll(".tabs a").forEach((a) => a.classList.toggle("active", a.dataset.tab === tab));
}
window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });
render();

function visitorsEnabled() {
  return localStorage.getItem("garden-visitors") !== "off";
}

// Pixel maps face right. A shuffled deck shows every species before repeating.
const gardenFauna = [
  {name:"grilo", gait:"hop", art:[
    "............k..k",".........k.k..k.","..........kggk..","....ggggggggwk..",
    "..kgllllgggggk..",".kgggggggkk.....","....kggk..k.....","...kg..gk..k....","..kk....kk..kk.."]},
  {name:"joaninha", gait:"walk", art:[
    ".....kkkk.......","...krrrrrkk.....","..krrwrrkrrk..k.",".krrkrrkrrrkkk..",
    ".krrrkkrrkrkkwk.",".kkrrrrkrrkkkkk.","...kkkkkkkk.....","...k..k..k......"]},
  {name:"lagarta", gait:"inch", art:[
    "............k.k.","...........kgkgk","...ll..ll..glgwk",".kglgkglgkglgggk",
    "kgggggggggggggk.",".kggggggggggkk..","..kyk.kyk.kyk..."]},
  {name:"borboleta", gait:"flutter", art:[
    ".kk.........kk..",".kppk.....kppk..",".kpspk...kpspk..","..kpppk.kpppk...",
    "...kssk kkssk...",".....kkk kk.....","...kpppkpppk....","...kspkkkpsk....","....kk...kk....."]},
  {name:"formiga", gait:"march", art:[
    "............k..k",".............kk.","..kkk.......krrk",".krrrk..kk..krwk",
    ".krrrkkkkrkkkrkk","..kkk..krk...k..",".....k.k..k.....","....k..k...kk..."]},
  {name:"abelha", gait:"hover", art:[
    ".....ww..ww.....","....wbbwwbbw....",".....wbwwbw.....","....kkykykk..k..",
    "..kkyykykyykkw..",".kkyyykykyykykk.","...kkykykyykk...",".....kkkkyk.....","......k..k......"]},
  {name:"libélula", gait:"glide", art:[
    "...bb.......bb..","....wb.....bw...",".....wb...bw....","......wb.bw.....",
    ".bbbbbbggggggwk.","......wb.bw.....",".....bw...wb....","....bb.....bb..."]},
  {name:"vagalume", gait:"drift", art:[
    "...........k.k..","......kkkk..kk..","....kyygggkkwk..","..wyylgggggkkk..",
    "..wyylggggkk....","....kyykkk......","......k..k......"]}
];
const gardenInk = {k:"#292635",r:"#f15e50",g:"#48894e",l:"#afdc76",p:"#ba70db",
  s:"#ffd1b6",y:"#ffce52",w:"#fff4d6",b:"#83d7dc"};
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const visitors = new Set();
let deck = [];
function clearVisitors() {
  for (const bug of visitors) bug.remove();
  visitors.clear();
}
function travelHeight(gait, t) {
  const wave = Math.sin(t * Math.PI * 4);
  switch (gait) {
    case "hop": return -44 * Math.abs(Math.sin(t * Math.PI * 3));
    case "flutter": return 23 * wave + 8 * Math.sin(t * Math.PI * 10);
    case "hover": return 12 * Math.sin(t * Math.PI * 8);
    case "glide": return 25 * Math.sin(t * Math.PI * 2);
    case "drift": return 19 * Math.sin(t * Math.PI * 3);
    case "inch": return -4 * Math.abs(wave);
    case "march": return 7 * wave;
    default: return 4 * wave;
  }
}
function visitGarden() {
  if (document.hidden || reducedMotion.matches || !visitorsEnabled() || visitors.size >= 2 ||
      document.querySelector("dialog[open], .lightbox")) return;
  if (!deck.length) deck = gardenFauna.slice();
  const [species] = deck.splice(Math.floor(Math.random()*deck.length), 1);
  const bug = document.createElement("canvas");
  bug.className = "visitor";
  bug.width = bug.height = 18;
  bug.style.width = bug.style.height = "35px";
  bug.setAttribute("aria-hidden","true");
  const ctx = bug.getContext("2d");
  const direction = Math.random() < .5 ? 1 : -1;
  const distance = Math.min(innerWidth * .45, 100 + Math.random()*175);
  const left = Math.random()*Math.max(0,innerWidth-distance-35);
  bug.style.left = (left + (direction < 0 ? distance : 0)) + "px";
  bug.style.top = (Math.min(95,innerHeight*.22) + Math.random()*Math.max(0,innerHeight-235)) + "px";
  document.body.append(bug);
  visitors.add(bug);
  const duration = species.gait === "inch" ? 10500 : 6500 + Math.random()*2800;
  const frames = Array.from({length:49}, (_,i) => {
    const t = i/48;
    const x = distance * (species.gait === "inch" ? t - Math.sin(8*Math.PI*t)/(8*Math.PI) : t);
    return {transform:`translate(${direction*x}px,${travelHeight(species.gait,t)}px) scaleX(${direction})`,
      opacity:Math.min(1,t*12,(1-t)*12)};
  });
  bug.animate(frames,{duration,fill:"forwards"}).onfinish = () => {bug.remove(); visitors.delete(bug);};
  function paint(beat) {
    if (!bug.isConnected) return;
    ctx.clearRect(0,0,18,18);
    species.art.forEach((line,y) => [...line].forEach((pixel,x) => {
      if (!gardenInk[pixel]) return;
      let shift = 0;
      if (species.gait === "flutter") shift = beat && (x < 6 || x > 9) ? 1 : 0;
      else if (species.gait === "inch") shift = beat && x > 4 && x < 11 ? -1 : 0;
      else if (pixel === "b" || pixel === "w") shift = beat && y < 4 ? -1 : 0;
      else if (y >= species.art.length-2) shift = beat && x%3 === 0 ? -1 : 0;
      ctx.fillStyle = gardenInk[pixel];
      ctx.fillRect(x+1, y+4+shift, 1, 1);
    }));
    setTimeout(() => paint(!beat), 180);
  }
  paint(false);
}
function scheduleVisitor() {
  visitGarden();
  setTimeout(scheduleVisitor, 4300 + Math.random()*6100);
}
document.addEventListener("visibilitychange", clearVisitors);
reducedMotion.addEventListener("change", clearVisitors);
setTimeout(scheduleVisitor, 900);
