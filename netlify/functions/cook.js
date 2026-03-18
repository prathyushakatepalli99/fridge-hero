exports.handler = async function (event) {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  const GEMINI_KEY = process.env.GEMINI_API_KEY;
  if (!GEMINI_KEY) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "API key not configured on server." }),
    };
  }

  let body;
  try {
    body = JSON.parse(event.body);
  } catch {
    return { statusCode: 400, body: JSON.stringify({ error: "Invalid request body." }) };
  }

  const { ing1, ing2, ing3 } = body;
  if (!ing1 || !ing2 || !ing3) {
    return { statusCode: 400, body: JSON.stringify({ error: "All 3 ingredients are required." }) };
  }

  const prompt = `Act as a world-class Michelin-starred chef.
I have these 3 ingredients: ${ing1}, ${ing2}, ${ing3}.
Create ONE extraordinary dish using them.
Respond ONLY with a JSON object in this exact format (no markdown, no extra text):
{
  "dishName": "Elegant name for the dish",
  "steps": [
    "Step 1: detailed instruction",
    "Step 2: detailed instruction",
    "Step 3: detailed instruction"
  ]
}`;

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.9, maxOutputTokens: 512 },
        }),
      }
    );

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      return {
        statusCode: response.status,
        body: JSON.stringify({ error: err?.error?.message || "Gemini API error." }),
      };
    }

    const data = await response.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const clean = raw.replace(/```json|```/gi, "").trim();

    let parsed;
    try { parsed = JSON.parse(clean); }
    catch { return { statusCode: 500, body: JSON.stringify({ error: "Could not parse recipe. Try again!" }) }; }

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed),
    };
  } catch (err) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: err.message || "Unknown server error." }),
    };
  }
};
