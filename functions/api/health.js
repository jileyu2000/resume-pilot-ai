export function onRequestGet({ env }) {
  return json({
    ok: true,
    service: "resume-pilot-ai",
    platform: "cloudflare-pages",
    provider: "deepseek",
    mode: env.DEEPSEEK_API_KEY ? "ai" : "local"
  });
}

export function onRequestOptions() {
  return json({}, 204);
}

export function onRequest() {
  return json({ error: "Method not allowed" }, 405);
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}
