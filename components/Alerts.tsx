"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import { createClient } from "@/lib/supabase";
type Alert = {
  id: string;
  kind: string;
  title: string;
  seen: boolean;
  created_at: string;
};
function badge(n: number) {
  if (n) navigator.setAppBadge?.(n).catch(() => {});
  else navigator.clearAppBadge?.().catch(() => {});
}
export async function disconnect() {
  badge(0);
  const reg = await navigator.serviceWorker?.getRegistration();
  const sub = await reg?.pushManager?.getSubscription();
  if (!sub) return;
  await sub.unsubscribe();
  await createClient()
    .from("usk_devices")
    .delete()
    .eq("endpoint", sub.endpoint);
}
export function Alerts({ uid }: { uid: string }) {
  const box = useRef<HTMLDialogElement>(null);
  const [items, set] = useState<Alert[]>([]),
    [total, count] = useState(0),
    [state, mode] = useState("Checking device…"),
    [err, warn] = useState(""),
    [msg, say] = useState(""),
    [busy, lock] = useState(false);
  const db = createClient();
  const load = useCallback(async () => {
    const {
      data,
      error,
      count: n,
    } = await db
      .from("usk_alerts")
      .select("id,kind,title,created_at,seen", { count: "exact" })
      .eq("owner_id", uid)
      .order("seen")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error || !Array.isArray(data)) {
      warn("Unable to update inbox.");
      return;
    }
    let unread = data.filter((r) => !r.seen).length;
    if (n && n > 50 && unread === 50) {
      const r = await db
        .from("usk_alerts")
        .select("id", { count: "exact", head: true })
        .eq("owner_id", uid)
        .eq("seen", false);
      unread = r.count ?? unread;
    }
    set(data);
    count(unread);
    badge(unread);
    warn("");
  }, [db, uid]);
  useEffect(() => {
    load();
    const tick = () => {
      if (!document.hidden) load();
    };
    const timer = setInterval(tick, 45000);
    window.addEventListener("focus", tick);
    async function init() {
      const apple =
        /iPhone|iPad|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      if (
        apple &&
        !matchMedia("(display-mode: standalone)").matches &&
        !(navigator as any).standalone
      ) {
        mode("Install first");
        return;
      }
      if (!(
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window
      )) {
        mode("Unsupported");
        return;
      }
      await navigator.serviceWorker.register("/sw.js");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        const { data, error } = await db
          .from("usk_devices")
          .select("endpoint")
          .eq("owner_id", uid)
          .eq("endpoint", sub.endpoint)
          .maybeSingle();
        if (error) throw error;
        if (data) {
          mode("On");
          return;
        }
        await sub.unsubscribe();
      }
      mode(Notification.permission === "denied" ? "Blocked" : "Off");
    }
    init().catch(() => mode("Retry"));
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, [db, uid, load]);
  async function action(test = false) {
    lock(true);
    say("");
    try {
      if (test) {
        const { error } = await db.rpc("usk_test_push");
        if (error) throw error;
        say(
          "Test requested for your devices. Allow 1–2 minutes. Limit one per minute.",
        );
      } else if (state === "On") {
        await disconnect();
        mode("Off");
      } else {
        if ((await Notification.requestPermission()) !== "granted") {
          mode("Blocked");
          return;
        }
        await navigator.serviceWorker.register("/sw.js");
        const reg = await navigator.serviceWorker.ready;
        const { data: key, error } = await db.rpc("usk_push_key");
        if (error || !key) throw Error();
        const applicationServerKey = Uint8Array.from(
          atob(key.replace(/-/g, "+").replace(/_/g, "/") + "="),
          (x) => x.charCodeAt(0),
        );
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey,
        });
        const res = await db
          .from("usk_devices")
          .insert({ endpoint: sub.endpoint, keys: sub.toJSON().keys });
        if (res.error) {
          const existing = await db
            .from("usk_devices")
            .select("endpoint")
            .eq("endpoint", sub.endpoint)
            .eq("owner_id", uid)
            .maybeSingle();
          if (!existing.data) {
            await sub.unsubscribe();
            throw res.error;
          }
        }
        mode("On");
        say("Notifications enabled on this device.");
      }
    } catch {
      say("Could not update push settings. Check permissions and retry.");
    } finally {
      lock(false);
    }
  }
  async function read(item?: Alert) {
    let q = db
      .from("usk_alerts")
      .update({ seen: true })
      .eq("owner_id", uid)
      .eq("seen", false);
    if (item) q = q.eq("id", item.id);
    const { error } = await q;
    if (error) {
      warn("Could not mark as read.");
      return;
    }
    if (item)
      location.assign(
        item.kind === "Announcement" || item.kind === "Test"
          ? "/dashboard"
          : "/todos",
      );
    else await load();
  }
  return (
    <>
      <button
        className="bell"
        aria-label={"Notifications, " + total + " unread"}
        onClick={() => {
          box.current?.showModal();
          load();
        }}
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M18 9a6 6 0 0 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8M10 21h4" />
        </svg>
        {total > 0 && <b>{total > 99 ? "99+" : total}</b>}
      </button>
      <dialog ref={box} className="inbox" aria-label="Notifications">
        <header>
          <h2>Notifications</h2>
          <button aria-label="Close" onClick={() => box.current?.close()}>
            ✕
          </button>
        </header>
        <section>
          <strong>Device notifications · {state}</strong>
          {state === "Install first" ? (
            <p>
              On iPhone or iPad, open in Safari → Share → Add to Home Screen.
              Launch from the new icon to enable alerts.
            </p>
          ) : state === "Blocked" ? (
            <p>
              Allow notifications in your device settings, then reopen the app.
            </p>
          ) : state === "Unsupported" ? (
            <p>This browser supports the inbox only.</p>
          ) : (
            <>
              <p>
                Get announcements, assignments, next-day reminders and feedback
                alerts.
              </p>
              <button
                disabled={busy || state.startsWith("Checking")}
                onClick={() => action()}
              >
                {state === "On" ? "Turn off" : "Enable notifications"}
              </button>
              {state === "On" && (
                <button disabled={busy} onClick={() => action(true)}>
                  Send test
                </button>
              )}
            </>
          )}
          <p role="status">{msg}</p>
        </section>
        <header>
          <strong>{total} unread</strong>
          <button disabled={!total} onClick={() => read()}>
            Mark all as read
          </button>
        </header>
        <p role="alert">{err}</p>
        {items.map((a) => (
          <button
            key={a.id}
            className={a.seen ? "alertItem" : "alertItem fresh"}
            onClick={() => read(a)}
          >
            <strong>{a.kind}</strong>
            <span>{a.title}</span>
            <small>{new Date(a.created_at).toLocaleString("en-GB")}</small>
          </button>
        ))}
        {!items.length && !err && <p>You're all caught up.</p>}
        <small>Up to 50 updates · Last 60 days</small>
      </dialog>
    </>
  );
}
