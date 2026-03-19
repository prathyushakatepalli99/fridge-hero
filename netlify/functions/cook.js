exports.handler = async function (event) {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  const GROQ_KEY = process.env.GROQ_API_KEY;
  if (!GROQ_KEY) {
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

  const prompt = `You are a creative Indian chef who specialises in traditional and fusion Indian cuisine.
I have these 3 ingredients: ${ing1}, ${ing2}, ${ing3}.
Create ONE authentic Indian dish using them.
Respond ONLY with a JSON object in this exact format (no markdown, no extra text):
{
  "dishName": "Name of the Indian dish",
  "steps": [
    "Step 1: detailed instruction",
    "Step 2: detailed instruction",
    "Step 3: detailed instruction"
  ]
}`;

  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${GROQ_KEY}`,
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.9,
        max_tokens: 512,
      }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      return {
        statusCode: response.status,
        body: JSON.stringify({ error: err?.error?.message || "Groq API error." }),
      };
    }

    const data = await response.json();
    const raw = data?.choices?.[0]?.message?.content || "";

    const clean = raw.replace(/```json|```/gi, "").trim();

    let parsed;
    try {
      parsed = JSON.parse(clean);
    } catch {
      return {
        statusCode: 500,
        body: JSON.stringify({ error: "Could not parse recipe. Try again!" }),
      };
    }

    if (!parsed.dishName || !Array.isArray(parsed.steps) || parsed.steps.length < 3) {
      return {
        statusCode: 500,
        body: JSON.stringify({ error: "Incomplete recipe received. Try again!" }),
      };
    }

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
