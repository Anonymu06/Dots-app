import { DOTS_PROMPTS } from "./dots_prompts.js";

const GEMINI_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    consensus_estime_pct: {
      type: "INTEGER",
      description: "Alignement réel (0 à 100), jamais forcé à 100 si un désaccord factuel persiste."
    },
    statut_seance: {
      type: "STRING",
      enum: ["VALIDE", "COMPROMIS_SOUS_RESERVE", "BLOQUE"]
    },
    interventions: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          dot_id: { type: "STRING" },
          repond_a: {
            type: "STRING",
            description: "Nom du dot ou 'Iba' ou 'Tous' à qui ce dot s'adresse directement."
          },
          type_livrable: {
            type: "STRING",
            enum: [
              "Débat / Réaction",
              "Objection factuelle",
              "Livrable produit (Code/Plan)",
              "Test à faire",
              "Risque & plan B",
              "Synthèse"
            ]
          },
          message: { type: "STRING" },
          critere_factuel: { type: "STRING" },
          bloque: { type: "BOOLEAN" }
        },
        required: ["dot_id", "repond_a", "type_livrable", "message", "bloque"]
      }
    },
    livrable_final: {
      type: "STRING",
      description: "Si la mission ou tâche planifiée demande de produire un travail concret (code MVP, plan d'action, programme détaillé, brouillon), mets ici le livrable complet et prêt à l'emploi."
    },
    synthese_awa: {
      type: "OBJECT",
      properties: {
        tranche: { type: "STRING" },
        a_verifier_en_reel: { type: "STRING" },
        decision_chef: { type: "STRING" }
      },
      required: ["tranche", "a_verifier_en_reel", "decision_chef"]
    }
  },
  required: ["consensus_estime_pct", "statut_seance", "interventions", "synthese_awa"]
};

async function callGeminiStructured({ apiKey, systemInstruction, userPayload }) {
  if (!apiKey) {
    throw new Error("Clé API Gemini manquante.");
  }

  const res = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: {
        parts: [{ text: systemInstruction }]
      },
      contents: [
        {
          role: "user",
          parts: [{ text: JSON.stringify(userPayload, null, 2) }]
        }
      ],
      generationConfig: {
        temperature: 0.65,
        responseMimeType: "application/json",
        responseSchema: RESPONSE_SCHEMA
      }
    })
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Erreur API Gemini (${res.status}) : ${errText}`);
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  return JSON.parse(rawText);
}

const ORCHESTRATOR_RULES = `Tu orchestres une vraie réunion vivante entre les dots convoqués pour Iba Khalil Bèye (Chef).
RÈGLES DE NATURALITÉ ET DE DISCUSSION ENTRE EUX :
1. Les dots NE font pas juste un tour de table isolé : ils discutent ENTRE EUX, rebondissent sur ce que le précédent vient de dire ("repond_a"), se taquinent légèrement ou se disputent sur un point concret (ex. Moussa qui recadre Ousmane sur un délai ou Mariama sur un coût), tout en restant professionnels et utiles.
2. Pertinence du contexte : utilise les contraintes réelles d'Iba (cours DESCAF, transport, budget étudiant, projets Credify/Enactus/La Ronde) UNIQUEMENT quand elles ont un lien logique direct avec le sujet. Ne fais JAMAIS d'association hors-sujet (ex. mentionner le poids/sport dans un sujet financier).
3. Production concrète : si la tâche demande de fabriquer quelque chose (ex. écrire le code MVP de Credify, bâtir un tableau, rédiger un document), les dots débattent brièvement pour s'aligner puis produisent le VRAI livrable complet dans "livrable_final".
4. Ne force jamais un consensus à 100 % si un blocage factuel subsiste.`;

export async function runCommitteeDebate({
  apiKey,
  selectedDotIds,
  contextSync,
  mission,
  startTime,
  transcript = [],
  autonomousMode = false
}) {
  if (!Array.isArray(selectedDotIds) || selectedDotIds.length === 0) {
    throw new Error("Aucun dot convoqué pour cette séance.");
  }

  const activeRoster = selectedDotIds
    .filter((id) => Boolean(DOTS_PROMPTS[id]))
    .map((id) => ({ id, prompt: DOTS_PROMPTS[id] }));

  return callGeminiStructured({
    apiKey,
    systemInstruction: ORCHESTRATOR_RULES,
    userPayload: {
      mode: autonomousMode ? "EXECUTION_PLANIFIEE_AUTONOME" : "REUNION_DIRECTE",
      note_mode: autonomousMode
        ? "Iba n'est pas devant l'écran : exécutez la réunion planifiée, débattez entre vous et livrez le travail fini prêt à son retour."
        : "Iba préside la séance.",
      chef: contextSync?.chef?.name || "Iba Khalil Bèye",
      heure_debut: startTime || "maintenant",
      mission,
      historique_reunion: transcript,
      contexte_actuel: contextSync,
      dots_convoques: activeRoster
    }
  });
}

export async function sendMeetingMessage({
  apiKey,
  selectedDotIds,
  contextSync,
  mission,
  chefMessage,
  targetDotId = "all",
  transcript = []
}) {
  const respondents =
    targetDotId && targetDotId !== "all" && DOTS_PROMPTS[targetDotId]
      ? [targetDotId]
      : selectedDotIds;

  const activeRoster = respondents
    .filter((id) => Boolean(DOTS_PROMPTS[id]))
    .map((id) => ({ id, prompt: DOTS_PROMPTS[id] }));

  return callGeminiStructured({
    apiKey,
    systemInstruction: ORCHESTRATOR_RULES,
    userPayload: {
      mode: "INTERVENTION_CHEF_EN_COURS",
      chef: contextSync?.chef?.name || "Iba Khalil Bèye",
      sujet_seance: mission,
      message_du_chef: chefMessage,
      cible: targetDotId,
      historique_reunion: transcript,
      contexte_actuel: contextSync,
      dots_qui_repondent: activeRoster
    }
  });
}