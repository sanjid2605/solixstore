import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const PIXEL_ID = "1860772048328567";
const TOKEN = Deno.env.get("META_CAPI_ACCESS_TOKEN") ?? "";
const ALLOWED_EVENT_NAMES = new Set(["PageView", "ViewContent", "AddToCart", "InitiateCheckout", "Purchase"]);
function isSecureOrigin(origin: string): boolean {
  try {
    return new URL(origin).protocol === "https:";
  } catch {
    return false;
  }
}

function json(body: unknown, status: number, origin: string | null): Response {
  const headers = new Headers({
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });
  if (origin && isSecureOrigin(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Vary", "Origin");
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "content-type, apikey");
  }
  return new Response(JSON.stringify(body), { status, headers });
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") {
    if (!origin || !isSecureOrigin(origin)) return new Response(null, { status: 403 });
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": origin,
        "Vary": "Origin",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "content-type, apikey",
        "Access-Control-Max-Age": "86400",
      },
    });
  }
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);
  if (!origin || !isSecureOrigin(origin)) return json({ error: "Origin not allowed" }, 403, origin);
  if (!TOKEN) return json({ error: "Conversions API is not configured" }, 503, origin);

  let input: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > 12000) return json({ error: "Payload too large" }, 413, origin);
    input = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid JSON" }, 400, origin);
  }

  const eventName = typeof input.event_name === "string" ? input.event_name : "";
  const eventId = typeof input.event_id === "string" ? input.event_id.slice(0, 128) : "";
  const sourceUrl = typeof input.event_source_url === "string" ? input.event_source_url : "";
  let source: URL;
  try {
    source = new URL(sourceUrl);
  } catch {
    return json({ error: "Invalid event source URL" }, 400, origin);
  }
  if (!ALLOWED_EVENT_NAMES.has(eventName) || !eventId || source.origin !== origin) {
    return json({ error: "Invalid event" }, 400, origin);
  }

  const rawCustom = input.custom_data && typeof input.custom_data === "object"
    ? input.custom_data as Record<string, unknown>
    : {};
  const custom: Record<string, unknown> = {};
  const value = Number(rawCustom.value);
  if (Number.isFinite(value) && value >= 0) custom.value = value;
  if (rawCustom.currency === "BDT") custom.currency = "BDT";
  if (rawCustom.content_type === "product") custom.content_type = "product";
  if (Array.isArray(rawCustom.content_ids)) {
    custom.content_ids = rawCustom.content_ids
      .filter((id): id is string => typeof id === "string")
      .slice(0, 30)
      .map((id) => id.slice(0, 100));
  }
  const numItems = Number(rawCustom.num_items);
  if (Number.isInteger(numItems) && numItems >= 0) custom.num_items = numItems;

  const xff = req.headers.get("x-forwarded-for");
  const clientIp = xff ? xff.split(",")[0].trim() : "";
  const userData: Record<string, string> = {
    client_user_agent: req.headers.get("user-agent") ?? "",
  };
  if (clientIp) userData.client_ip_address = clientIp;
  for (const key of ["fbp", "fbc"] as const) {
    if (typeof input[key] === "string" && input[key].length <= 256) userData[key] = input[key] as string;
  }

  const event = {
    event_name: eventName,
    event_time: Math.floor(Date.now() / 1000),
    event_id: eventId,
    action_source: "website",
    event_source_url: source.toString(),
    user_data: userData,
    ...(Object.keys(custom).length ? { custom_data: custom } : {}),
  };
  try {
    const response = await fetch(
      "https://graph.facebook.com/v26.0/" + PIXEL_ID + "/events?access_token=" + encodeURIComponent(TOKEN),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: [event] }),
      },
    );
    const result = await response.json();
    if (!response.ok) {
      console.error("Meta CAPI request failed", response.status, JSON.stringify(result).slice(0, 1000));
      return json({ error: "Meta rejected the event" }, 502, origin);
    }
    return json({ events_received: result.events_received ?? 1 }, 200, origin);
  } catch (error) {
    console.error("Meta CAPI request error", error);
    return json({ error: "Meta request failed" }, 502, origin);
  }
});
