const KEYWORD_RULES = [
  {
    dotId: "souleymane",
    keywords: [
      "code", "bug", "api", "base de données", "sql", "plateforme", "déployer",
      "vercel", "html", "js", "python", "technique", "architecture", "sécurité",
      "app", "application", "révision", "orbite", "animation"
    ]
  },
  {
    dotId: "mariama",
    keywords: [
      "budget", "coût", "prix", "trésorerie", "argent", "fcfa", "financement",
      "ressources", "dépense", "marge", "gestion", "enactus", "compte"
    ]
  },
  {
    dotId: "moussa",
    keywords: [
      "logique", "cohérence", "réaliste", "risque", "faille", "problème",
      "blocage", "crédible", "vérité", "cash", "consensus"
    ]
  },
  {
    dotId: "ndiaye",
    keywords: [
      "preuve", "test", "hypothèse", "méthode", "jury", "prof", "professeur",
      "académique", "validation", "étude", "statistiques", "probabilités", "ohada"
    ]
  },
  {
    dotId: "sarr",
    keywords: [
      "juridique", "loi", "contrat", "ohada", "données", "rgpd", "conformité",
      "légal", "responsabilité", "plan b", "droit", "fiscalité", "cgi"
    ]
  },
  {
    dotId: "ousmane",
    keywords: [
      "étapes", "action", "lancer", "vite", "délai", "planning", "exécution",
      "aujourd'hui", "demain", "séance", "heure"
    ]
  },
  {
    dotId: "fatou",
    keywords: [
      "données", "statistiques", "modèle", "critères", "indicateur", "tableau",
      "mesurer", "analyse", "score", "credit-scoring", "aio"
    ]
  },
  {
    dotId: "kevin",
    keywords: [
      "vidéo", "audio", "audiovisuel", "montage", "image", "visuel", "pitch",
      "présentation", "message", "communication", "ronde", "style", "animé", "design"
    ]
  },
  {
    dotId: "aminata",
    keywords: [
      "utilisateur", "membre", "équipe", "fatigue", "charge", "ergonomie",
      "pratique", "terrain", "étudiant", "sport", "56", "57", "muscle"
    ]
  },
  {
    dotId: "cheikh",
    keywords: [
      "stratégie", "priorité", "vision", "objectif", "long terme", "dispersion",
      "credify", "enactus", "la ronde", "chef"
    ]
  },
  {
    dotId: "awa",
    keywords: ["synthèse", "résumé", "arbitrage", "trancher", "décision"]
  }
];

export function detectRelevantDots(missionText = "") {
  const clean = missionText.toLowerCase().trim();
  if (!clean) return [];

  const matched = new Set();
  for (const rule of KEYWORD_RULES) {
    if (rule.keywords.some((kw) => clean.includes(kw))) {
      matched.add(rule.dotId);
    }
  }

  // Toujours inclure Moussa (cohérence logique) et Awa (synthèse) lorsqu'une mission est décrite
  matched.add("moussa");
  matched.add("awa");

  return Array.from(matched);
}
