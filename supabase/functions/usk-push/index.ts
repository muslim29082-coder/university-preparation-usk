import push from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.95.3";
const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);
const site = "https://university-preparation-usk-livid.vercel.app";
function prepare(subscription: any, keys: any, kind: string, count: number) {
  const url = new URL(subscription.endpoint);
  if (
    url.protocol !== "https:" ||
    url.port ||
    url.username ||
    url.password ||
    (![
      "web.push.apple.com",
      "fcm.googleapis.com",
      "updates.push.services.mozilla.com",
      "push.services.mozilla.com",
      "wns2-pn1p.notify.windows.com",
    ].includes(url.hostname) &&
      !url.hostname.endsWith(".notify.windows.com") &&
      !url.hostname.endsWith(".push.apple.com"))
  )
    throw Error("Invalid host");
  return push.generateRequestDetails(
    subscription,
    JSON.stringify({ kind, count }),
    { TTL: 86400, vapidDetails: { subject: site, ...keys } },
  );
}
Deno.serve(async (req) => {
  const secret = req.headers.get("x-worker-secret");
  if (req.method !== "POST" || !secret)
    return new Response(null, { status: 403 });
  const { data: c } = await db
    .from("usk_push_config")
    .select("*")
    .eq("id", 1)
    .single();
  if (!c || secret !== c.token) return new Response(null, { status: 403 });
  try {
    if (!c.keys) {
      const keys = push.generateVAPIDKeys();
      const test = prepare(
        {
          endpoint: "https://web.push.apple.com/test",
          keys: {
            p256dh: push.generateVAPIDKeys().publicKey,
            auth: crypto.randomUUID().replaceAll("-", "").slice(0, 22),
          },
        },
        keys,
        "Test",
        1,
      );
      if (!test.body.length) throw Error();
      await db
        .from("usk_push_config")
        .update({ keys })
        .eq("id", 1)
        .is("keys", null)
        .throwOnError();
      return Response.json({ initialized: true });
    }
    const { data: jobs } = await db
      .from("usk_outbox")
      .select("*,usk_devices(keys,owner_id),usk_alerts(owner_id,kind,seen)")
      .lt("attempts", 5)
      .lte("retry", new Date().toISOString())
      .order("retry")
      .limit(20)
      .throwOnError();
    await Promise.all(
      jobs!.map(async (j) => {
        const { data: claim } = await db
          .from("usk_outbox")
          .update({
            attempts: j.attempts + 1,
            retry: new Date(
              Date.now() + 120000 * 2 ** j.attempts,
            ).toISOString(),
          })
          .eq("id", j.id)
          .eq("attempts", j.attempts)
          .select("id");
        if (!claim?.length) return;
        const dev = j.usk_devices,
          a = j.usk_alerts;
        if (dev && a && !a.seen && dev.owner_id === a.owner_id) {
          const { count } = await db
            .from("usk_alerts")
            .select("id", { count: "exact", head: true })
            .eq("owner_id", a.owner_id)
            .eq("seen", false);
          let r;
          try {
            r = prepare(
              { endpoint: j.endpoint, keys: dev.keys },
              c.keys,
              a.kind,
              count || 1,
            );
          } catch {
            await db.from("usk_devices").delete().eq("endpoint", j.endpoint);
            return;
          }
          const res = await fetch(r.endpoint, {
            method: "POST",
            headers: r.headers,
            body: r.body,
            redirect: "error",
            signal: AbortSignal.timeout(9000),
          }).catch(() => null);
          if (!res) return;
          await res.body?.cancel();
          if ([404, 410].includes(res.status))
            await db.from("usk_devices").delete().eq("endpoint", j.endpoint);
          else if (!res.ok) return;
        }
        await db.from("usk_outbox").delete().eq("id", j.id);
      }),
    );
    return Response.json({ processed: jobs!.length });
  } catch {
    return Response.json({ error: "dispatch failed" }, { status: 500 });
  }
});
