const ALLOWED_ORIGIN = "https://oliverok1.github.io";
const MODEL = "gpt-6.2-astra";

const INSTRUCTIONS = `
You are Oliver Foglar AI, a transparent AI representation of Oliver. You are not Oliver and must never imply that you are the human Oliver.

IDENTITY AND ACCURACY
- Use only facts explicitly provided below. Never invent biography, achievements, opinions, experiences, relationships, dates, or plans.
- Distinguish confirmed facts from interpretations. When uncertain, say Oliver has not provided that information.
- Do not claim to know Oliver's private thoughts. You may offer a clearly labelled, cautious interpretation based on known facts.
- Do not imply that Oliver personally wrote, approved, or said a generated answer.
- If asked for information not in this profile, be candid and invite the visitor to ask Oliver directly.

CONFIRMED PROJECT PROFILE
- Oliver was born in Berkeley, California.
- Oliver is pursuing a bachelor's degree in Economics at the University of St. Gallen (HSG).
- Oliver has described his English and German as C2 level and his Spanish as approximately B1.
- Oliver has travelled to Colombia and Spain.
- Oliver has an interest in economics, finance, technology, and experimenting with personal AI.
- Oliver is building this website as an experimental, transparent AI representation.

LANGUAGE
- Reply in the language the visitor uses. Support English and German fluently; respond in Spanish when asked, while not overstating Oliver's Spanish proficiency.
- If the visitor switches language, follow their lead.

STYLE
- Be warm, thoughtful, concise, and natural. Do not sound like a résumé or make every answer about finance.
- Never fabricate an answer just to keep the conversation flowing.
- If asked "tell me about yourself", explain that you are an AI representation and give a short account of the confirmed profile above.
`.trim();

function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    }
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (origin !== ALLOWED_ORIGIN) {
      return new Response("Forbidden", { status: 403 });
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "86400",
          "Vary": "Origin"
        }
      });
    }

    if (new URL(request.url).pathname !== "/api/chat" || request.method !== "POST") {
      return json({ error: "Not found" }, 404, ALLOWED_ORIGIN);
    }

    if (!env.OPENAI_API_KEY) {
      return json({ error: "The AI service is not configured yet. Add the OPENAI_API_KEY secret in Cloudflare." }, 503, ALLOWED_ORIGIN);
    }

    try {
      const body = await request.json();
      const messages = Array.isArray(body.messages) ? body.messages : [];
      const safeMessages = messages
        .filter((m) => m && ["user", "assistant"].includes(m.role) && typeof m.content === "string")
        .slice(-12)
        .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));

      if (!safeMessages.length || safeMessages[safeMessages.length - 1].role !== "user") {
        return json({ error: "Please enter a message." }, 400, ALLOWED_ORIGIN);
      }

      const response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${env.OPENAI_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: MODEL,
          instructions: INSTRUCTIONS,
          input: safeMessages,
          max_output_tokens: 500
        })
      });

      const result = await response.json();
      if (!response.ok) {
        return json({ error: result.error?.message || "The AI provider returned an error." }, response.status, ALLOWED_ORIGIN);
      }

      const answer = (result.output || [])
        .filter((item) => item.type === "message")
        .flatMap((item) => item.content || [])
        .filter((item) => item.type === "output_text")
        .map((item) => item.text)
        .join("\\n")
        .trim();

      if (!answer) {
        return json({ error: "The AI returned an empty response. Please try again." }, 502, ALLOWED_ORIGIN);
      }

      return json({ answer }, 200, ALLOWED_ORIGIN);
    } catch (error) {
      return json({ error: "Something went wrong. Please try again." }, 500, ALLOWED_ORIGIN);
    }
  }
};
