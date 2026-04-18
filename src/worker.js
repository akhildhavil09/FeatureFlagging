export class FlagState {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/flags") {
      const flags = await this.state.storage.list();
      return Response.json(Object.fromEntries(flags));
    }

    if (request.method === "POST" && url.pathname === "/toggle") {
      const { key, rollout } = await request.json();

      if (!key || typeof rollout !== "number" || rollout < 0 || rollout > 100) {
        return Response.json(
          { error: "Expected { key: string, rollout: number(0-100) }" },
          { status: 400 }
        );
      }

      const value = { rollout };

      await this.state.storage.put(key, value);
      await this.env.FLAGS_KV.put(key, JSON.stringify(value));

      return Response.json({ ok: true, key, rollout });
    }

    return new Response("Not found", { status: 404 });
  }
}

async function hashToBucket(input) {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray[0] % 100;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");

    const corsHeaders = {
      "Access-Control-Allow-Origin": origin || "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    if (url.pathname === "/") {
      return new Response("Worker is running", { headers: corsHeaders });
    }

    const id = env.FLAG_STATE.idFromName("global");
    const stub = env.FLAG_STATE.get(id);

    if (url.pathname.startsWith("/check/") && request.method === "GET") {
      const flagKey = url.pathname.split("/check/")[1];
      const userId = url.searchParams.get("user_id") || "anonymous";

      const raw = await env.FLAGS_KV.get(flagKey);

      if (!raw) {
        return Response.json(
          { flag: flagKey, enabled: false, rollout: 0 },
          { headers: corsHeaders }
        );
      }

      let config;
      try {
        config = JSON.parse(raw);
      } catch {
        return Response.json(
          { error: `Invalid JSON for flag ${flagKey}` },
          { status: 500, headers: corsHeaders }
        );
      }

      const rollout = config.rollout ?? 0;
      const bucket = await hashToBucket(`${userId}:${flagKey}`);
      const enabled = bucket < rollout;

      return Response.json(
        { flag: flagKey, enabled, rollout, bucket, userId },
        { headers: corsHeaders }
      );
    }

    if (url.pathname === "/flags" && request.method === "GET") {
      const res = await stub.fetch("https://internal/flags");
      const data = await res.json();
      return Response.json(data, { headers: corsHeaders });
    }

    if (url.pathname === "/toggle" && request.method === "POST") {
      const body = await request.text();

      const doRequest = new Request("https://internal/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });

      const res = await stub.fetch(doRequest);
      const data = await res.json();

      return Response.json(data, {
        status: res.status,
        headers: corsHeaders,
      });
    }

    return new Response("Not found", { status: 404, headers: corsHeaders });
  },
};