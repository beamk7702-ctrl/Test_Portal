// Only this server function invokes the restricted grades RPC.
const url = Deno.env.get("SUPABASE_URL")!;
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const reply = (body: unknown, status = 200) => Response.json(body, {
  status, headers: { "Cache-Control": "private, no-store" }
});
Deno.serve(async request => {
  if (request.method !== "POST") return reply({}, 405);
  try {
    const text = await request.text();
    if (text.length > 350000) return reply({}, 413);
    const { username, password, changes, revision, demo } = JSON.parse(text);
    if (typeof username !== "string" || typeof password !== "string" ||
        !username.trim() || !password || username.length > 320 || password.length > 1024) {
      return reply({error:"auth"});
    }
    if (changes !== undefined && (!Array.isArray(changes) || changes.length < 1 ||
        changes.length > 500 || typeof demo !== "boolean" || typeof revision !== "string")) {
      return reply({error:"invalid"});
    }
    const response = await fetch(url + "/rest/v1/rpc/btad_portal", {
      method:"POST",
      headers:{ apikey:key, Authorization:"Bearer " + key, "Content-Type":"application/json" },
      body:JSON.stringify({req:{ username, password, changes, revision, demo }}),
      signal:AbortSignal.timeout(10000)
    });
    if (!response.ok) return reply({error:"service"}, 503);
    return reply(await response.json());
  } catch {
    return reply({error:"service"}, 503);
  }
});