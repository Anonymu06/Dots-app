export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: { message: "Méthode non autorisée" } });
  }

  const requiredCode = (process.env.ACCESS_CODE || "").trim();
  const providedCode = String(req.headers["x-access-code"] || "").trim();

  if (requiredCode && providedCode !== requiredCode) {
    return res.status(401).json({ error: { message: "Code d'accès invalide" } });
  }

  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    return res.status(500).json({ error: { message: "GEMINI_API_KEY manquante sur Vercel" } });
  }

  try {
    const { model, body } = req.body || {};
    const targetModel = model || "gemini-3.8-flash";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const upstream = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {})
    });

    const text = await upstream.text();
    res.status(upstream.status).setHeader("Content-Type", "application/json; charset=utf-8");
    return res.send(text);
  } catch (err) {
    return res.status(502).json({ error: { message: err.message || "Erreur proxy Gemini" } });
  }
}
