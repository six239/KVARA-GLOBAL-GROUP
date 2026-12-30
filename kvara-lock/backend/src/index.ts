export interface Env {
  DB: D1Database;
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json; charset=utf-8",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });

    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return json({ ok: true, service: "KVARA LOCK API", version: "1.0.0" });
    }

    if (request.method === "POST" && url.pathname === "/v1/devices") {
      let body: any;
      try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
      const deviceId = String(body.device_id ?? "").trim();
      const deviceName = String(body.device_name ?? "Android device").trim().slice(0, 80);
      if (!/^[a-f0-9-]{16,64}$/i.test(deviceId)) return json({ error: "Invalid device_id" }, 400);

      await env.DB.prepare(
        "INSERT INTO devices (device_id, device_name, platform) VALUES (?, ?, 'android') ON CONFLICT(device_id) DO UPDATE SET device_name = excluded.device_name, last_seen_at = CURRENT_TIMESTAMP"
      ).bind(deviceId, deviceName || "Android device").run();

      return json({ ok: true, device_id: deviceId }, 201);
    }

    if (request.method === "POST" && url.pathname === "/v1/events") {
      let body: any;
      try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
      const deviceId = String(body.device_id ?? "").trim();
      const eventType = String(body.event_type ?? "");
      const allowed = ["app_opened", "fingerprint_success", "fingerprint_failed", "voice_phrase_success", "voice_phrase_failed"];
      if (!/^[a-f0-9-]{16,64}$/i.test(deviceId) || !allowed.includes(eventType)) {
        return json({ error: "Invalid event" }, 400);
      }
      const device = await env.DB.prepare("SELECT device_id FROM devices WHERE device_id = ?").bind(deviceId).first();
      if (!device) return json({ error: "Device not registered" }, 404);
      await env.DB.prepare("INSERT INTO security_events (device_id, event_type) VALUES (?, ?)").bind(deviceId, eventType).run();
      return json({ ok: true }, 201);
    }

    return json({ error: "Not found" }, 404);
  },
};
