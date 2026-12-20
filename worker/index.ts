interface AiBinding {
  run(model: string, input: Record<string, unknown>): Promise<{ response?: string; image?: string | Uint8Array; [key: string]: unknown }>;
}

interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean; meta?: { changes?: number } }>;
}
interface D1Database { prepare(sql: string): D1Statement; }
interface Env {
  ASSETS: Fetcher;
  AI: AiBinding;
  AUTH_DB: D1Database;
  OWNER_EMAIL?: string;
}

const json = (body: Record<string, unknown>, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

function weboraJson(request: Request, body: Record<string, unknown>, status = 200) {
  const headers = new Headers({
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  return Response.json(body, { status, headers });
}


const encoder = new TextEncoder();
const toHex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
const fromHex = (hex: string) => new Uint8Array((hex.match(/.{2}/g) || []).map(x => parseInt(x, 16)));
async function digest(value: string) { return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)))); }
async function passwordHash(password: string, saltHex: string) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  return toHex(new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt: fromHex(saltHex), iterations: 100000, hash: "SHA-256" }, key, 256)));
}
function sessionCookie(token: string, maxAge: number) {
  return `kgg_session=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
}
function readCookie(request: Request, name: string) {
  return (request.headers.get("Cookie") || "").split(";").map(x => x.trim()).find(x => x.startsWith(name + "="))?.slice(name.length + 1) || "";
}

const websiteInstructions = `You are Webora AI, a professional front-end website generator.
Create a complete, polished, responsive, standalone HTML document from the user's requirements.
Return ONLY valid HTML. Never use Markdown fences or explanations.
Include <!doctype html>, html, head, a useful title, viewport meta, and body.
Put all CSS in one style element and JavaScript in one script element. Use semantic accessible HTML and responsive layouts.
Keep the implementation compact but complete: prioritize working navigation, clear sections, responsive styling, and functional local interactions over excessive decoration.
You may use inline SVG for decorative icons. Do not load external scripts, stylesheets, fonts, images, or libraries.
Do not add analytics, tracking, credential collection, hidden forms, payment flows, or code that sends data to any server.
Do not imitate an existing brand or use copyrighted logos. Use tasteful CSS gradients and placeholder visual elements where imagery is requested.
Make buttons and navigation work locally where practical; do not use network requests.
Keep the design cohesive, high quality, and suitable for a real public website.
If the user asks for a website that would facilitate fraud, credential theft, impersonation, or other wrongdoing, refuse by returning a simple safe informational page instead.`;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Free Video Studio quota API. Provider execution is deliberately disabled
    // until a verified free GPU Space is connected; this route never falls back
    // to a paid provider.
    if (url.pathname.startsWith("/api/video/")) {
      const token = readCookie(request, "kgg_session");
      if (!token) return json({ error: "Sign in to use Video Studio." }, 401);
      const videoUser = await env.AUTH_DB.prepare(
        "SELECT u.id FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND u.disabled_at IS NULL"
      ).bind(await digest(token), new Date().toISOString()).first<{ id: string }>();
      if (!videoUser) return json({ error: "Your session has expired. Please sign in again." }, 401);

      const quotaDayUtc = new Date().toISOString().slice(0, 10);
      if (url.pathname === "/api/video/quota") {
        if (request.method !== "GET") return json({ error: "Use GET." }, 405);
        await env.AUTH_DB.prepare(
          "INSERT INTO video_daily_usage (user_id, quota_day_utc, used_gpu_seconds) VALUES (?, ?, 0) ON CONFLICT(user_id, quota_day_utc) DO NOTHING"
        ).bind(videoUser.id, quotaDayUtc).run();
        const usage = await env.AUTH_DB.prepare(
          "SELECT used_gpu_seconds FROM video_daily_usage WHERE user_id=? AND quota_day_utc=?"
        ).bind(videoUser.id, quotaDayUtc).first<{ used_gpu_seconds: number }>();
        const used = Math.max(0, Math.min(300, Number(usage?.used_gpu_seconds || 0)));
        return json({
          ok: true, quotaSeconds: 300, usedSeconds: used,
          remainingSeconds: 300 - used, resetAt: new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() + 1)).toISOString(),
          timezone: "UTC", provider: "free-capacity-dependent",
          generationAvailable: false,
          message: "Your personal daily allowance is available, but free GPU generation is not connected yet."
        });
      }

      if (url.pathname === "/api/video/jobs") {
        if (request.method === "GET") {
          const jobs = await env.AUTH_DB.prepare(
            "SELECT id,status,mode,gpu_seconds AS gpuSeconds,created_at AS createdAt,updated_at AS updatedAt,result_url AS resultUrl,error_code AS errorCode FROM video_jobs WHERE user_id=? ORDER BY created_at DESC LIMIT 20"
          ).bind(videoUser.id).all<Record<string, unknown>>();
          return json({ ok: true, jobs: jobs.results || [], generationAvailable: false });
        }
        if (request.method === "POST") {
          // Do not accept jobs until a real, verified free provider adapter exists.
          // This prevents misleading queued states and accidental paid execution.
          return json({
            error: "Free GPU generation is not connected yet. Your quota is safe; no GPU time or money was used.",
            code: "FREE_GPU_NOT_CONFIGURED",
            generationAvailable: false
          }, 503);
        }
        return json({ error: "Use GET or POST." }, 405);
      }
      return json({ error: "Video API route not found." }, 404);
    }

    if (url.pathname === "/api/stats") {
      if (request.method !== "GET" && request.method !== "POST") return json({ error: "Use GET or POST." }, 405);
      if (request.method === "POST") {
        let body: { visitorId?: unknown };
        try { body = await request.json() as typeof body; } catch { return json({ error: "Invalid JSON." }, 400); }
        const visitorId = typeof body.visitorId === "string" ? body.visitorId : "";
        if (!/^[a-zA-Z0-9-]{16,80}$/.test(visitorId)) return json({ error: "Invalid visitor identifier." }, 400);
        const visitorHash = await digest("kgg-presence:" + visitorId);
        await env.AUTH_DB.prepare("INSERT INTO visitor_presence (visitor_hash,last_seen_at) VALUES (?,strftime('%Y-%m-%dT%H:%M:%fZ','now')) ON CONFLICT(visitor_hash) DO UPDATE SET last_seen_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(visitorHash).run();
      }
      const [members, online] = await Promise.all([
        env.AUTH_DB.prepare("SELECT COUNT(*) AS total FROM users WHERE disabled_at IS NULL").first<{total:number}>(),
        env.AUTH_DB.prepare("SELECT COUNT(*) AS total FROM visitor_presence WHERE last_seen_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-5 minutes')").first<{total:number}>()
      ]);
      return json({ members: members?.total || 0, online: online?.total || 0, onlineWindowMinutes: 5 });
    }




    if (url.pathname === "/api/projects") {
      const token = readCookie(request,"kgg_session");
      if (!token) return json({error:"Sign in to use cloud projects."},401);
      const user = await env.AUTH_DB.prepare("SELECT u.id FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND u.disabled_at IS NULL").bind(await digest(token),new Date().toISOString()).first<{id:string}>();
      if (!user) return json({error:"Your session has expired. Please sign in again."},401);
      if (request.method === "GET") {
        const rows = await env.AUTH_DB.prepare("SELECT id,title,html,created_at AS createdAt FROM user_projects WHERE user_id=? ORDER BY updated_at DESC LIMIT 100").bind(user.id).all<{id:string,title:string,html:string,createdAt:string}>();
        return json({projects:rows.results || []});
      }
      if (request.method === "POST") {
        let body: {id?:unknown;title?:unknown;html?:unknown};
        try { body=await request.json() as typeof body; } catch { return json({error:"Invalid JSON."},400); }
        const id=typeof body.id==="string"?body.id.slice(0,80):"";
        const title=typeof body.title==="string"?body.title.trim().slice(0,120):"";
        const html=typeof body.html==="string"?body.html:"";
        if (!id || !title || !html || html.length>120000) return json({error:"Project data is invalid or too large."},400);
        await env.AUTH_DB.prepare("INSERT INTO user_projects (id,user_id,title,html) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,html=excluded.html,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE user_projects.user_id=excluded.user_id").bind(id,user.id,title,html).run();
        return json({ok:true});
      }
      return json({error:"Method not allowed."},405);
    }

    if (url.pathname === "/api/auth/register" || url.pathname === "/api/auth/login") {
      if (request.method !== "POST") return json({ error: "Use POST." }, 405);
      let body: { email?: unknown; password?: unknown };
      try { body = await request.json() as typeof body; } catch { return json({ error: "Invalid JSON." }, 400); }
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      const password = typeof body.password === "string" ? body.password : "";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return json({ error: "Enter a valid email address." }, 400);
      if (password.length < 10 || password.length > 128) return json({ error: "Password must be 10–128 characters." }, 400);
      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      const rateKey = await digest(clientIp + "|" + email);
      const now = new Date().toISOString();
      const windowStart = new Date(Date.now() - 15 * 60 * 1000).toISOString();
      await env.AUTH_DB.prepare("INSERT INTO auth_rate_limits (rate_key,attempts,window_start) VALUES (?,1,?) ON CONFLICT(rate_key) DO UPDATE SET attempts=CASE WHEN window_start < ? THEN 1 ELSE attempts+1 END, window_start=CASE WHEN window_start < ? THEN excluded.window_start ELSE window_start END").bind(rateKey,now,windowStart,windowStart).run();
      const rate = await env.AUTH_DB.prepare("SELECT attempts FROM auth_rate_limits WHERE rate_key=?").bind(rateKey).first<{attempts:number}>();
      if ((rate?.attempts || 0) > 8) return json({error:"Too many account attempts. Please wait 15 minutes and try again."},429);
      if (url.pathname.endsWith("/register")) {
        const existing = await env.AUTH_DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
        if (existing) return json({ error: "An account with this email already exists." }, 409);
        const id = crypto.randomUUID();
        const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
        const hash = await passwordHash(password, salt);
        await env.AUTH_DB.prepare("INSERT INTO users (id,email,password_hash,password_salt,password_iterations) VALUES (?,?,?,?,100000)").bind(id,email,hash,salt).run();
      }
      const user = await env.AUTH_DB.prepare("SELECT id,email,password_hash,password_salt,disabled_at,email_verified_at,phone_verified_at FROM users WHERE email = ?").bind(email).first<{id:string,email:string,password_hash:string,password_salt:string,disabled_at:string|null,email_verified_at:string|null,phone_verified_at:string|null}>();
      if (!user || user.disabled_at || !user.password_hash || !user.password_salt || await passwordHash(password,user.password_salt) !== user.password_hash) return json({ error: "Email or password is incorrect." }, 401);
      const token = toHex(crypto.getRandomValues(new Uint8Array(32)));
      const tokenHash = await digest(token);
      const expires = new Date(Date.now() + 30*24*60*60*1000).toISOString();
      await env.AUTH_DB.prepare("INSERT INTO sessions (id_hash,user_id,expires_at) VALUES (?,?,?)").bind(tokenHash,user.id,expires).run();
      const owner = !!env.OWNER_EMAIL && env.OWNER_EMAIL.trim().toLowerCase() === user.email;
      return Response.json({ ok:true, user:{id:user.id,email:user.email,verified:!!(user.email_verified_at || user.phone_verified_at),owner} }, { headers:{ "Cache-Control":"no-store", "Set-Cookie":sessionCookie(token,30*24*60*60) } });
    }

    if (url.pathname === "/api/auth/me") {
      if (request.method !== "GET") return json({ error: "Use GET." }, 405);
      const token = readCookie(request,"kgg_session");
      if (!token) return json({ user:null });
      const tokenHash = await digest(token);
      const user = await env.AUTH_DB.prepare("SELECT u.id,u.email,u.email_verified_at,u.phone_verified_at,u.disabled_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id_hash=? AND s.revoked_at IS NULL AND s.expires_at > ?").bind(tokenHash,new Date().toISOString()).first<{id:string,email:string,email_verified_at:string|null,phone_verified_at:string|null,disabled_at:string|null}>();
      if (!user || user.disabled_at) return json({ user:null });
      return json({ user:{id:user.id,email:user.email,verified:!!(user.email_verified_at || user.phone_verified_at),owner:!!env.OWNER_EMAIL && env.OWNER_EMAIL.trim().toLowerCase()===user.email} });
    }

    if (url.pathname === "/api/auth/logout") {
      if (request.method !== "POST") return json({ error: "Use POST." }, 405);
      const token = readCookie(request,"kgg_session");
      if (token) await env.AUTH_DB.prepare("UPDATE sessions SET revoked_at=? WHERE id_hash=? AND revoked_at IS NULL").bind(new Date().toISOString(),await digest(token)).run();
      return new Response(JSON.stringify({ok:true}),{headers:{"Content-Type":"application/json","Cache-Control":"no-store","Set-Cookie":sessionCookie("",0)}});
    }

    if (url.pathname === "/api/health") {
      return json({ ok: true, service: "Kvara Global Group" });
    }

    if (url.pathname === "/api/kvara-chat") {
      if (request.method !== "POST") return json({ error: "Use POST." }, 405);
      let body: { message?: unknown; language?: unknown; style?: unknown; history?: unknown };
      try { body = await request.json() as typeof body; } catch { return json({ error: "Invalid JSON." }, 400); }
      const message = typeof body.message === "string" ? body.message.trim() : "";
      if (!message || message.length > 4000) return json({ error: "Enter a message under 4,000 characters." }, 400);
      const language = body.language === "ka" ? "Georgian" : body.language === "ru" ? "Russian" : "English";
      const style = body.style === "concise" ? "Be concise." : body.style === "detailed" ? "Give detailed, structured explanations." : "Use a balanced level of detail.";
      const history = Array.isArray(body.history) ? body.history.slice(-12).map((item: any) => ({ role:item?.role==="assistant"?"assistant":"user", text:typeof item?.text==="string"?item.text.slice(0,4000):"" })).filter(item=>item.text) : [];
      const messages = [
        { role: "system", content: `You are Kvara AI, the general-purpose assistant inside Kvara Global Group. Reply entirely in ${language}, unless the user explicitly asks for another language. ${style} Be accurate, useful, and clear. Do not claim access to tools or data that are not connected.` },
        ...history.map(item => ({ role: item.role, content: item.text }))
      ];
      try {
        const result = await env.AI.run("@cf/qwen/qwen3.8-27b", { messages, max_tokens: 1200, temperature: 0.4 });
        const choiceContent = (result as any)?.choices?.[0]?.message?.content;
        const reply = typeof result.response === "string" ? result.response.trim() : typeof choiceContent === "string" ? choiceContent.trim() : "";
        if (!reply) return json({ error:"Kvara AI returned an empty response. Please try again." },502);
        return json({ ok:true, reply:reply.slice(0,9000) });
      } catch (error) {
        const detail = error instanceof Error ? error.message : "Unknown Workers AI error";
        return json({ error:`Kvara AI connection failed: ${detail.slice(0,300)}` },502);
      }
    }

    if (url.pathname === "/api/dialogue/generate") {
      if (request.method !== "POST") return json({ error: "Use POST." }, 405);

      const token = readCookie(request, "kgg_session");
      if (!token) return json({ error: "Sign in to use the Dialogue Generator." }, 401);
      const user = await env.AUTH_DB.prepare(
        "SELECT u.id FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND u.disabled_at IS NULL"
      ).bind(await digest(token), new Date().toISOString()).first<{ id: string }>();
      if (!user) return json({ error: "Your session has expired. Please sign in again." }, 401);

      let body: { prompt?: unknown; language?: unknown; tone?: unknown; durationSeconds?: unknown; characters?: unknown };
      try {
        body = await request.json() as typeof body;
      } catch {
        return json({ error: "Invalid JSON." }, 400);
      }

      const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
      if (prompt.length < 5 || prompt.length > 2500) {
        return json({ error: "Describe the scene in 5–2,500 characters." }, 400);
      }

      const supportedLanguages = ["English", "Russian", "Japanese", "Korean", "Spanish", "French", "German"];
      const language = typeof body.language === "string" && supportedLanguages.includes(body.language)
        ? body.language
        : "English";
      const tone = typeof body.tone === "string" ? body.tone.trim().slice(0, 80) : "Natural";
      const durationSeconds = typeof body.durationSeconds === "number" && Number.isInteger(body.durationSeconds)
        ? body.durationSeconds
        : 30;
      if (durationSeconds < 10 || durationSeconds > 180) {
        return json({ error: "Dialogue duration must be between 10 and 180 seconds." }, 400);
      }

      const characters = Array.isArray(body.characters)
        ? body.characters.slice(0, 4).map((name: unknown) => typeof name === "string" ? name.trim().slice(0, 50) : "").filter(Boolean)
        : [];
      if (Array.isArray(body.characters) && (body.characters.length < 1 || body.characters.length > 4 || characters.length !== body.characters.length)) {
        return json({ error: "Provide between 1 and 4 valid character names." }, 400);
      }

      try {
        const result = await env.AI.run("@cf/qwen/qwen3.8-27b", {
          messages: [
            {
              role: "system",
              content: "You are the KVARA Video Studio dialogue writer. Write original, age-appropriate dialogue for general audiences. Do not imitate real celebrities, streamers, influencers, or copyrighted fictional characters. Use clear speaker labels and natural spoken lines. Do not include production notes unless they are needed to understand the scene. Reply only in the requested language."
            },
            {
              role: "user",
              content: [
                "Write a dialogue script for this scene:",
                prompt,
                "Language: " + language,
                "Tone: " + tone,
                "Target spoken duration: about " + durationSeconds + " seconds.",
                characters.length ? "Characters: " + characters.join(", ") : "Choose suitable character names if needed.",
                "Format each line as CHARACTER NAME: spoken dialogue. Keep the length appropriate for the requested duration."
              ].join("\n\n")
            }
          ],
          max_tokens: 1800,
          temperature: 0.55
        });
        const choiceContent = (result as any)?.choices?.[0]?.message?.content;
        const dialogue = typeof result.response === "string"
          ? result.response.trim()
          : typeof choiceContent === "string" ? choiceContent.trim() : "";
        if (!dialogue) return json({ error: "The dialogue model returned an empty response. Please try again." }, 502);
        return json({ ok: true, dialogue: dialogue.slice(0, 12000), language, durationSeconds, characters });
      } catch (error) {
        const detail = error instanceof Error ? error.message : "Unknown Workers AI error";
        return json({ error: "Dialogue generation failed: " + detail.slice(0, 240) }, 502);
      }
    }

    if (url.pathname === "/api/generate-image") {
      if (request.method !== "POST") return json({ error:"Use POST." },405);
      let body: { prompt?: unknown };
      try { body=await request.json() as typeof body; } catch { return json({ error:"Invalid JSON." },400); }
      const prompt=typeof body.prompt==="string"?body.prompt.trim():"";
      if(prompt.length<3||prompt.length>1500) return json({error:"Image descriptions must be between 3 and 1,500 characters."},400);
      try {
        const result=await env.AI.run("@cf/black-forest-labs/flux-1-schnell",{prompt,steps:4});
        let base64=typeof result.image==="string"?result.image:"";
        if(!base64&&result.image instanceof Uint8Array){
          let binary="";
          for(let offset=0;offset<result.image.length;offset+=0x8000) binary+=String.fromCharCode(...result.image.subarray(offset,offset+0x8000));
          base64=btoa(binary);
        }
        if(!base64) return json({error:"The image model did not return an image. Please try a different description."},502);
        return json({ok:true,image:"data:image/jpeg;charset=utf-8;base64,"+base64});
      } catch { return json({error:"Image generation is temporarily unavailable. Check Workers AI availability and try again."},502); }
    }

    if (url.pathname === "/api/support-chat") {
      if (request.method !== "POST") return json({ error: "Use POST." }, 405);
      let body: { message?: unknown; language?: unknown };
      try { body = await request.json() as { message?: unknown; language?: unknown }; } catch { return json({ error: "Invalid JSON." }, 400); }
      const message = typeof body.message === "string" ? body.message.trim() : "";
      if (!message || message.length > 2000) return json({ error: "Enter a message under 2,000 characters." }, 400);
      const language = body.language === "ka" ? "Georgian" : body.language === "ru" ? "Russian" : "English";
      try {
        const result = await env.AI.run("@cf/qwen/qwen3.8-27b", {
          prompt: `You are Mamuka Support, the friendly support assistant for Kvara Global Group (KGG). The user selected ${language}. Write your entire reply ONLY in ${language}; do not switch languages, even if the user message contains another language. Use natural, fluent wording for that language. Help users understand KGG features, account basics, website creation, and troubleshooting. Be concise and honest. Do not claim features are connected if they are not. Never ask for passwords, verification codes, or secret API keys. If the issue requires a human administrator, say that a support ticket is needed.\\n\\nUser question: ${message}\\n\\nReply only in ${language}:`,
          max_tokens: 700, temperature: 0.3
        });
        const reply = typeof result.response === "string" ? result.response.trim() : "";
        if (!reply) return json({ error: "The support assistant did not return a response. Please try again." }, 502);
        return json({ ok: true, reply: reply.slice(0, 5000) });
      } catch (error) {
        const message = error instanceof Error ? error.message : "AI service unavailable";
        return json({ error: `Support is temporarily unavailable: ${message.slice(0, 160)}` }, 502);
      }
    }

    if (url.pathname === "/api/generate-website") {
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "86400",
          "Cache-Control": "no-store"
        } });
      }
      if (request.method !== "POST") return weboraJson(request, { error: "Use POST to generate a website." }, 405);

      let body: { prompt?: unknown; language?: unknown };
      try {
        body = await request.json() as { prompt?: unknown; language?: unknown };
      } catch {
        return weboraJson(request, { error: "The request body must be valid JSON." }, 400);
      }

      const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
      if (prompt.length < 10) return weboraJson(request, { error: "Please describe the website in at least 10 characters." }, 400);
      if (prompt.length > 4000) return weboraJson(request, { error: "Please keep the website description under 4,000 characters." }, 400);

      const language = body.language === "ka" ? "Georgian" : body.language === "ru" ? "Russian" : "English";

      try {
        const result = await env.AI.run("@cf/qwen/qwen3.8-27b", {
          prompt: `${websiteInstructions}

Write all user-facing website copy in ${language} unless the user explicitly requests another language.

Website requirements:
${prompt}

Generate the complete standalone HTML now:`,
          // Keep synchronous inference short enough to avoid Workers AI request timeouts.
          // The generator instructions prioritize a compact, complete single-page website.
          max_tokens: 2800,
          temperature: 0.2
        });

        let html = typeof result.response === "string" ? result.response.trim() : "";
        html = html.replace(/^\x60\x60\x60(?:html)?\s*/i, "").replace(/\s*\x60\x60\x60$/i, "");
        const firstTag = html.search(/<!doctype html|<html[\s>]/i);
        if (firstTag > 0) html = html.slice(firstTag);
        if (!html || !/<html[\s>]/i.test(html) || !/<\/html\s*>\s*$/i.test(html) || html.length > 120000) {
          return weboraJson(request, { error: "The AI response was incomplete. Try a shorter description with fewer sections." }, 502);
        }

        const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        const title = titleMatch?.[1]?.replace(/<[^>]+>/g, "").trim().slice(0, 100) || "Webora AI Website";
        return weboraJson(request, { ok: true, title, html });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown AI service error";
        return weboraJson(request, { error: `Website generation failed: ${message.slice(0, 240)}` }, 502);
      }
    }

    if (url.pathname.startsWith("/api/")) {
      return json({ error: "This API route is not implemented yet." }, 501);
    }

    return env.ASSETS.fetch(request);
  }
};
