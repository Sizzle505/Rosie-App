// The AI service is optional. Both experiences retain local curated fallbacks.
export async function generateRosieText(payload, timeoutMs = 19500) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch("/api/rosie-ai", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
      cache: "no-store"
    });
    if (!response.ok) {
      let code;
      try { code = (await response.json())?.error; } catch { /* non-JSON gateway error */ }
      const error = new Error("Rosie's inspiration is temporarily unavailable.");
      const safeCodes = ["ai_unavailable","invalid_metre","invalid_poem","invalid_json","truncated_response","empty_response","provider_rate_limit","too_many_requests","timeout","provider_error"];
      error.code = safeCodes.includes(code) ? code : "provider_error";
      throw error;
    }
    const data = await response.json();
    if (data.feature !== payload.feature) throw new Error("Invalid response from Rosie.");
    return data;
  } finally {
    window.clearTimeout(timer);
  }
}
