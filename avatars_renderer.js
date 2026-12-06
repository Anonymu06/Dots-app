export const DOTS_META = [
  // Orbite intérieure : Administration (6)
  { id: "cheikh", name: "Cheikh", pole: "Administration", orbit: "admin", role: "Stratège Cadre", color: "#fb923c" },
  { id: "mariama", name: "Mariama", pole: "Administration", orbit: "admin", role: "Chiffres & Ressources", color: "#f59e0b" },
  { id: "moussa", name: "Moussa", pole: "Administration", orbit: "admin", role: "Lucide & Sans Filtre", color: "#ef4444" },
  { id: "ndiaye", name: "Prof. Ndiaye", pole: "Administration", orbit: "admin", role: "Méthode & Preuves", color: "#eab308" },
  { id: "sarr", name: "Maître Sarr", pole: "Administration", orbit: "admin", role: "Juridique & Risques", color: "#ec4899" },
  { id: "awa", name: "Awa", pole: "Administration", orbit: "admin", role: "Synthèse & Arbitrage", color: "#38bdf8" },

  // Orbite extérieure : Employés (5)
  { id: "ousmane", name: "Ousmane", pole: "Employés", orbit: "emp", role: "Exécutant Rapide", color: "#10b981" },
  { id: "fatou", name: "Fatou", pole: "Employés", orbit: "emp", role: "Données & Modèles", color: "#14b8a6" },
  { id: "kevin", name: "Kévin", pole: "Employés", orbit: "emp", role: "Média & Narration", color: "#06b6d4" },
  { id: "souleymane", name: "Souleymane", pole: "Employés", orbit: "emp", role: "Code & Architecture", color: "#22c55e" },
  { id: "aminata", name: "Aminata", pole: "Employés", orbit: "emp", role: "Usage & Équipe", color: "#84cc16" }
];

function createOrbitGroup(dots, radiusPx, trackClass, selectedIds, activeStates, onSelectDot) {
  const track = document.createElement("div");
  track.className = `orbit-track ${trackClass}`;

  dots.forEach((dot, idx) => {
    const angleDeg = (360 / dots.length) * idx - 90;
    const rad = (angleDeg * Math.PI) / 180;
    const x = Math.cos(rad) * radiusPx;
    const y = Math.sin(rad) * radiusPx;

    const isSelected = selectedIds.includes(dot.id);
    const st = activeStates[dot.id] || {
      speaking: false,
      blocked: false,
      badge: isSelected ? "Convoqué" : "Réserve"
    };

    const node = document.createElement("div");
    node.className = `orbit-node ${isSelected ? "" : "dimmed"}`;
    node.style.marginLeft = `${x.toFixed(1)}px`;
    node.style.marginTop = `${y.toFixed(1)}px`;

    const upright = document.createElement("div");
    upright.className = "upright-lock";

    const pod = document.createElement("div");
    pod.className = `dot-pod ${st.speaking ? "speaking" : ""} ${st.blocked ? "blocked" : ""}`;
    pod.title = `${dot.name} (${dot.pole}) — ${dot.role}. Cliquer pour convoquer/retirer.`;
    pod.addEventListener("click", () => onSelectDot(dot.id));

    pod.innerHTML = `
      <div class="avatar-sprite">
        <svg width="36" height="36" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="19" r="11" fill="${dot.color}" />
          <path d="M13 54 C13 38, 51 38, 51 54 Z" fill="${dot.color}" opacity="0.9" />
          <circle cx="28" cy="18" r="2.2" fill="#070b16" />
          <circle cx="36" cy="18" r="2.2" fill="#070b16" />
          <path d="${st.blocked ? "M27 25 Q32 21 37 25" : "M27 24 Q32 28 37 24"}" stroke="#070b16" stroke-width="2.4" fill="none" stroke-linecap="round" />
        </svg>
      </div>
      <div class="dot-label">${dot.name}</div>
      <div class="dot-status">${st.badge}</div>
    `;

    upright.appendChild(pod);
    node.appendChild(upright);
    track.appendChild(node);
  });

  return track;
}

export function renderOrbitStage(arenaEl, selectedIds, activeStates = {}, onSelectDot) {
  const isMobile = window.innerWidth <= 600;
  const innerRadius = isMobile ? 92 : 120;
  const outerRadius = isMobile ? 157 : 205;

  // Conserver les anneaux et le centre Chef, remplacer les pistes orbitales
  arenaEl.querySelectorAll(".orbit-track").forEach((el) => el.remove());

  const adminDots = DOTS_META.filter((d) => d.orbit === "admin");
  const empDots = DOTS_META.filter((d) => d.orbit === "emp");

  arenaEl.appendChild(
    createOrbitGroup(adminDots, innerRadius, "admin-orbit", selectedIds, activeStates, onSelectDot)
  );
  arenaEl.appendChild(
    createOrbitGroup(empDots, outerRadius, "emp-orbit", selectedIds, activeStates, onSelectDot)
  );
}
