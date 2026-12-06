import { DOTS_META, renderOrbitStage } from "./avatars_renderer.js";
import { detectRelevantDots } from "./auto_detector.js";
import { runCommitteeDebate, sendMeetingMessage } from "./gemini_engine.js";
import {
  exportStateJson,
  importStateJson,
  loadApiKey,
  loadCloudConfig,
  loadInitialContext,
  saveApiKey,
  saveCloudConfig,
  saveLocalContext,
  subscribeRealtimeState
} from "./sync_bridge.js";

const pickerEl = document.getElementById("dotsPicker");
const arenaEl = document.getElementById("orbitArena");
const logEl = document.getElementById("debateLog");
const syntheseEl = document.getElementById("syntheseBox");
const missionInput = document.getElementById("missionInput");
const startTimeInput = document.getElementById("startTimeInput");
const apiKeyInput = document.getElementById("apiKeyInput");
const statusBadge = document.getElementById("sessionStatus");
const autoModeToggle = document.getElementById("autoSelectToggle");
const livePhaseEl = document.getElementById("livePhaseLabel");

const chefReplyInput = document.getElementById("chefReplyInput");
const targetDotSelect = document.getElementById("targetDotSelect");
const sendChefReplyBtn = document.getElementById("sendChefReplyBtn");

let currentContext = null;
let selectedDotIds = ["cheikh", "moussa", "sarr", "souleymane", "awa"];
let suggestedDotIds = [];
let avatarStates = {};
let transcript = [];
let scheduledTasks = JSON.parse(localStorage.getItem("dots_scheduled_tasks_v1") || "[]");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function saveScheduledTasks() {
  localStorage.setItem("dots_scheduled_tasks_v1", JSON.stringify(scheduledTasks));
}

function toggleDot(dotId) {
  if (selectedDotIds.includes(dotId)) {
    selectedDotIds = selectedDotIds.filter((id) => id !== dotId);
  } else {
    selectedDotIds.push(dotId);
  }
  renderPicker();
  refreshTargetDotOptions();
  renderOrbitStage(arenaEl, selectedDotIds, avatarStates, toggleDot);
}

function refreshTargetDotOptions() {
  if (!targetDotSelect) return;
  const currentVal = targetDotSelect.value;
  targetDotSelect.innerHTML = `<option value="all">Tous les dots convoqués</option>`;
  DOTS_META.filter((d) => selectedDotIds.includes(d.id)).forEach((dot) => {
    const opt = document.createElement("option");
    opt.value = dot.id;
    opt.textContent = `@${dot.name} (${dot.role})`;
    targetDotSelect.appendChild(opt);
  });
  if ([...targetDotSelect.options].some((o) => o.value === currentVal)) {
    targetDotSelect.value = currentVal;
  }
}

function applyAutoDetection(forceSelect = false) {
  const detected = detectRelevantDots(missionInput.value);
  suggestedDotIds = detected;
  if (detected.length > 0 && (forceSelect || autoModeToggle.checked)) {
    selectedDotIds = [...detected];
  }
  renderPicker();
  refreshTargetDotOptions();
  renderOrbitStage(arenaEl, selectedDotIds, avatarStates, toggleDot);
}

function renderPicker() {
  pickerEl.innerHTML = "";
  DOTS_META.forEach((dot) => {
    const active = selectedDotIds.includes(dot.id);
    const suggested = suggestedDotIds.includes(dot.id);
    const chip = document.createElement("div");
    chip.className = `dot-chip ${active ? "active" : ""} ${suggested ? "auto-suggested" : ""}`;
    chip.innerHTML = `
      <span>${active ? "● " : "○ "}${dot.name}</span>
      <span class="pole-tag">${dot.pole === "Administration" ? "ADM" : "EMP"}</span>
    `;
    chip.title = `${dot.name} (${dot.pole}) — ${dot.role}${suggested ? " [Suggéré auto]" : ""}`;
    chip.addEventListener("click", () => toggleDot(dot.id));
    pickerEl.appendChild(chip);
  });
}

function appendChefBubble(text, targetLabel) {
  const div = document.createElement("div");
  div.className = "log-item";
  div.style.borderLeftColor = "#f59e0b";
  div.innerHTML = `
    <strong>Iba (Chef)</strong> → <em>${targetLabel}</em>
    <p style="margin-top:4px">${text}</p>
  `;
  logEl.appendChild(div);
  logEl.scrollTop = logEl.scrollHeight;
}

async function animateDebateSequence(interventions) {
  for (let i = 0; i < interventions.length; i++) {
    const item = interventions[i];
    const meta = DOTS_META.find((d) => d.id === item.dot_id);
    const name = meta ? meta.name : item.dot_id;
    const targetTag = item.repond_a ? ` → <em>à ${item.repond_a}</em>` : "";

    livePhaseEl.textContent = `Tour ${i + 1}/${interventions.length} — ${name} parle${item.repond_a ? ` à ${item.repond_a}` : ""}...`;

    selectedDotIds.forEach((id) => {
      const prev = avatarStates[id] || {};
      avatarStates[id] = {
        speaking: id === item.dot_id,
        blocked: Boolean(prev.blocked),
        badge: id === item.dot_id ? `→ ${item.repond_a || "Tous"}` : prev.badge || "Écoute"
      };
    });
    renderOrbitStage(arenaEl, selectedDotIds, avatarStates, toggleDot);

    const div = document.createElement("div");
    div.className = `log-item ${item.bloque ? "blocked" : ""}`;
    div.innerHTML = `
      <strong>${name}</strong>${targetTag} — <span style="opacity:0.8">${item.type_livrable}</span> ${item.bloque ? '<strong style="color:#fda4af">[BLOCAGE FACTUEL]</strong>' : ""}
      <p style="margin-top:4px;white-space:pre-wrap">${item.message}</p>
      ${item.critere_factuel ? `<p class="app-sub" style="margin-top:4px">Critère : ${item.critere_factuel}</p>` : ""}
    `;
    logEl.appendChild(div);
    logEl.scrollTop = logEl.scrollHeight;

    transcript.push({
      speaker: name,
      dot_id: item.dot_id,
      repond_a: item.repond_a,
      type_livrable: item.type_livrable,
      message: item.message,
      bloque: Boolean(item.bloque)
    });

    await sleep(950);

    avatarStates[item.dot_id] = {
      speaking: false,
      blocked: Boolean(item.bloque),
      badge: item.bloque ? "BLOCAGE" : item.type_livrable
    };
    renderOrbitStage(arenaEl, selectedDotIds, avatarStates, toggleDot);
    await sleep(250);
  }

  livePhaseEl.textContent = "Réunion active — Tu peux répondre ou relancer";
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function renderSyntheseAndDeliverable(result) {
  statusBadge.textContent = `${result.statut_seance} — Alignement réel : ${result.consensus_estime_pct}%`;

  let deliverableHtml = "";
  if (result.livrable_final && result.livrable_final.trim()) {
    deliverableHtml = `
      <div style="margin-bottom:12px;padding:10px;border-radius:8px;background:rgba(15,23,42,0.85);border:1px solid rgba(56,189,248,0.25)">
        <div class="card-title" style="color:#38bdf8">Livrable produit par l'équipe</div>
        <pre style="white-space:pre-wrap;font-family:ui-monospace,monospace;font-size:0.82rem;overflow-x:auto">${escapeHtml(result.livrable_final)}</pre>
      </div>
    `;
  }

  const awaHtml = result.synthese_awa
    ? `
      <div class="card-title">Synthèse d'Awa</div>
      <p><strong>1) Tranché :</strong> ${result.synthese_awa.tranche}</p>
      <p><strong>2) À vérifier en réel :</strong> ${result.synthese_awa.a_verifier_en_reel}</p>
      <p><strong>3) Décision du Chef (Iba) :</strong> ${result.synthese_awa.decision_chef}</p>
    `
    : "";

  syntheseEl.innerHTML = deliverableHtml + awaHtml;
}

async function executeSession({ mission, timeStr, dotsIds, autonomousMode = false }) {
  const apiKey = apiKeyInput.value.trim();
  if (!apiKey) {
    statusBadge.textContent = "Clé API manquante pour exécuter la séance";
    return;
  }

  selectedDotIds = [...dotsIds];
  renderPicker();
  refreshTargetDotOptions();

  transcript = [{ speaker: "Chef (Mission)", message: mission }];
  statusBadge.textContent = `${autonomousMode ? "[AUTO-PLANIFIÉ] " : ""}Séance lancée (${timeStr})...`;
  livePhaseEl.textContent = "Débat entre les dots en cours...";
  logEl.innerHTML = "";
  syntheseEl.innerHTML = "";

  avatarStates = {};
  selectedDotIds.forEach((id) => {
    avatarStates[id] = { speaking: true, blocked: false, badge: "Réflexion..." };
  });
  renderOrbitStage(arenaEl, selectedDotIds, avatarStates, toggleDot);

  try {
    const result = await runCommitteeDebate({
      apiKey,
      selectedDotIds,
      contextSync: currentContext,
      mission,
      startTime: timeStr,
      transcript,
      autonomousMode
    });

    avatarStates = {};
    await animateDebateSequence(result.interventions || []);
    renderSyntheseAndDeliverable(result);

    currentContext.decisions_et_alertes.push({
      date: new Date().toISOString(),
      heure_debut: timeStr,
      mode: autonomousMode ? "planifie_autonome" : "direct",
      mission,
      dots_convoques: [...selectedDotIds],
      statut: result.statut_seance,
      consensus_pct: result.consensus_estime_pct,
      livrable_final: result.livrable_final || "",
      synthese_awa: result.synthese_awa
    });
    saveLocalContext(currentContext);
  } catch (err) {
    livePhaseEl.textContent = "Erreur pendant la séance";
    statusBadge.textContent = "Erreur";
    logEl.innerHTML = `<div class="log-item blocked"><strong>Erreur :</strong> ${err.message}</div>`;
  }
}

function injectSchedulerControls() {
  const launchBtn = document.getElementById("launchDebateBtn");
  if (!launchBtn || document.getElementById("scheduleMissionBtn")) return;

  const schedBtn = document.createElement("button");
  schedBtn.id = "scheduleMissionBtn";
  schedBtn.textContent = "Planifier à l'heure choisie (auto)";
  schedBtn.style.width = "100%";
  schedBtn.style.marginTop = "8px";

  const schedList = document.createElement("div");
  schedList.id = "scheduledTasksList";
  schedList.className = "app-sub";
  schedList.style.marginTop = "8px";

  launchBtn.parentElement.appendChild(schedBtn);
  launchBtn.parentElement.appendChild(schedList);

  function renderScheduledList() {
    const pending = scheduledTasks.filter((t) => !t.done);
    if (pending.length === 0) {
      schedList.innerHTML = "Aucune tâche planifiée en attente.";
      return;
    }
    schedList.innerHTML = pending
      .map((t) => `• <strong>${t.time}</strong> : ${escapeHtml(t.mission)} (${t.dots.length} dots)`)
      .join("<br/>");
  }

  schedBtn.addEventListener("click", () => {
    const mission = missionInput.value.trim();
    const time = startTimeInput.value;
    if (!mission || !time) {
      alert("Renseigne la mission et l'heure de déclenchement.");
      return;
    }
    if (autoModeToggle.checked) {
      applyAutoDetection(true);
    }
    scheduledTasks.push({
      id: Date.now(),
      time,
      mission,
      dots: [...selectedDotIds],
      done: false
    });
    saveScheduledTasks();
    renderScheduledList();
    statusBadge.textContent = `Tâche planifiée pour ${time} — S'exécutera automatiquement même en ton absence.`;
  });

  // Vérification toutes les 10 secondes si une tâche planifiée atteint son heure
  setInterval(() => {
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const due = scheduledTasks.find((t) => !t.done && t.time === hhmm);
    if (due) {
      due.done = true;
      saveScheduledTasks();
      renderScheduledList();
      missionInput.value = due.mission;
      executeSession({
        mission: due.mission,
        timeStr: due.time,
        dotsIds: due.dots,
        autonomousMode: true
      });
    }
  }, 10000);

  renderScheduledList();
}

async function init() {
  currentContext = await loadInitialContext();
  subscribeRealtimeState((remoteState) => {
  currentContext = remoteState;
  statusBadge.textContent = "Synchronisé en temps réel avec l'autre appareil";
});
  apiKeyInput.value = loadApiKey();
  const now = new Date();
  startTimeInput.value = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  missionInput.addEventListener("input", () => {
    if (autoModeToggle.checked) {
      applyAutoDetection(true);
    }
  });

  document.getElementById("autoDetectBtn").addEventListener("click", () => {
    applyAutoDetection(true);
  });

  document.getElementById("selectAllBtn").addEventListener("click", () => {
    selectedDotIds = DOTS_META.map((d) => d.id);
    renderPicker();
    refreshTargetDotOptions();
    renderOrbitStage(arenaEl, selectedDotIds, avatarStates, toggleDot);
  });

  document.getElementById("clearAllBtn").addEventListener("click", () => {
    selectedDotIds = [];
    renderPicker();
    refreshTargetDotOptions();
    renderOrbitStage(arenaEl, selectedDotIds, avatarStates, toggleDot);
  });

  document.getElementById("toggleOrbitMotionBtn").addEventListener("click", (e) => {
    arenaEl.classList.toggle("paused");
    const paused = arenaEl.classList.contains("paused");
    e.target.textContent = paused ? "Reprendre l'orbite" : "Pause orbite";
  });

  apiKeyInput.addEventListener("change", () => saveApiKey(apiKeyInput.value));

  document.getElementById("exportJsonBtn").addEventListener("click", async () => {
    const raw = exportStateJson(currentContext);
    await navigator.clipboard?.writeText(raw).catch(() => {});
    alert("État JSON copié dans le presse-papiers.");
  });

  document.getElementById("importJsonBtn").addEventListener("click", () => {
    const pasted = prompt("Colle ici le JSON de synchronisation mis à jour :");
    if (!pasted) return;
    try {
      currentContext = importStateJson(pasted);
      alert("Contexte synchronisé avec succès.");
    } catch (err) {
      alert("JSON invalide : " + err.message);
    }
  });
  document.getElementById("cloudConfigBtn")?.addEventListener("click", async () => {
    const currentCfg = loadCloudConfig();
    const url = prompt("1/3 — Colle ton Project URL Supabase (https://xxxx.supabase.co) :", currentCfg.url || "");
    if (url === null) return;

    const anonKey = prompt("2/3 — Colle ta clé publique Supabase (anon / publishable key) :", currentCfg.anonKey || "");
    if (anonKey === null) return;

    const roomId = prompt("3/3 — Choisis un nom de salle secret (ex: iba-dots-7492) à mettre sur PC et iPhone :", currentCfg.roomId || "iba-dots-7492");
    if (roomId === null) return;

    saveCloudConfig({ url: url.trim(), anonKey: anonKey.trim(), roomId: roomId.trim() || "iba-dots-7492" });
    statusBadge.textContent = "Connexion au cloud en cours...";

    currentContext = await loadInitialContext();
    subscribeRealtimeState((remoteState) => {
      currentContext = remoteState;
      statusBadge.textContent = "Synchronisé en temps réel avec l'autre appareil";
    });
    statusBadge.textContent = `Cloud connecté (Salle : ${roomId.trim()})`;
  });

  document.getElementById("launchDebateBtn").addEventListener("click", async () => {
    const mission = missionInput.value.trim();
    if (!mission) {
      alert("Écris d'abord ta mission ou ta question.");
      return;
    }
    if (autoModeToggle.checked) {
      applyAutoDetection(true);
    }
    if (selectedDotIds.length === 0) {
      alert("Sélectionne au moins un dot.");
      return;
    }
    saveApiKey(apiKeyInput.value.trim());
    await executeSession({
      mission,
      timeStr: startTimeInput.value,
      dotsIds: selectedDotIds,
      autonomousMode: false
    });
  });

  sendChefReplyBtn?.addEventListener("click", async () => {
    const msg = chefReplyInput?.value.trim();
    const apiKey = apiKeyInput.value.trim();
    const targetDotId = targetDotSelect?.value || "all";

    if (!msg) return;
    saveApiKey(apiKey);

    const targetLabel =
      targetDotId === "all"
        ? "Tous les dots convoqués"
        : DOTS_META.find((d) => d.id === targetDotId)?.name || targetDotId;

    appendChefBubble(msg, targetLabel);
    transcript.push({ speaker: "Iba (Chef)", target: targetLabel, message: msg });
    chefReplyInput.value = "";

    const respondents = targetDotId === "all" ? selectedDotIds : [targetDotId];
    respondents.forEach((id) => {
      avatarStates[id] = { speaking: true, blocked: false, badge: "Répond..." };
    });
    renderOrbitStage(arenaEl, selectedDotIds, avatarStates, toggleDot);
    livePhaseEl.textContent = `Réponse en cours (${targetLabel})...`;

    try {
      const result = await sendMeetingMessage({
        apiKey,
        selectedDotIds,
        contextSync: currentContext,
        mission: missionInput.value.trim() || "Réunion en cours",
        chefMessage: msg,
        targetDotId,
        transcript
      });

      await animateDebateSequence(result.interventions || []);
      renderSyntheseAndDeliverable(result);
    } catch (err) {
      livePhaseEl.textContent = "Erreur de réponse";
      logEl.innerHTML += `<div class="log-item blocked"><strong>Erreur :</strong> ${err.message}</div>`;
    }
  });

  window.addEventListener("resize", () => {
    renderOrbitStage(arenaEl, selectedDotIds, avatarStates, toggleDot);
  });

  injectSchedulerControls();
  renderPicker();
  refreshTargetDotOptions();
  renderOrbitStage(arenaEl, selectedDotIds, avatarStates, toggleDot);
}

init();