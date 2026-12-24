"use client";
import { Schedule } from "./Hadith";
import { Library } from "./Learning";
import { Management } from "./Assignments";
import { useEffect, useState, useRef } from "react";
import { createClient } from "@/lib/supabase";
import { Icon } from "./Icons";

const empty = {
  id: "",
  title: "",
  body: "",
  event_date: "",
  link: "",
  published: false,
};
type Notice = Omit<typeof empty, "event_date"> & { event_date: string | null };
const fields = "id,title,body,event_date,link,published";
export function useNotices(uid: string, path: string) {
  const [admin, setAdmin] = useState(false);
  const [items, setItems] = useState<Notice[]>([]);
  const [status, setStatus] = useState("Loading…");
  const [version, retry] = useState(0);
  useEffect(() => {
    let active = true;
    async function load() {
      const db = createClient();
      const role = await db
        .from("usk_admins")
        .select("user_id")
        .eq("user_id", uid);
      if (role.error) throw role.error;
      const allowed = role.data.some((row) => row.user_id === uid);
      if (active) setAdmin(allowed);
      const rows: Notice[] = [];
      if (
        path === "/dashboard" ||
        path === "/calendar" ||
        (path === "/admin" && allowed)
      ) {
        while (active) {
          let q = db
            .from("usk_notices")
            .select(fields)
            .order("created_at", { ascending: false })
            .order("id")
            .range(rows.length, rows.length + 199);
          if (path !== "/admin") q = q.eq("published", true);
          const r = await q;
          if (r.error) throw r.error;
          rows.push(...r.data);
          if (r.data.length < 200) break;
        }
      }
      if (active) {
        setItems(rows);
        setStatus("");
      }
    }
    setStatus("Loading…");
    load().catch(() => {
      if (active) {
        setItems([]);
        setAdmin(false);
        setStatus("Could not load updates.");
      }
    });
    return () => {
      active = false;
    };
  }, [uid, path, version]);
  return { admin, items, status, setItems, reload: () => retry((v) => v + 1) };
}
type Board = ReturnType<typeof useNotices>;
function Note({ item }: { item: Notice }) {
  return (
    <div className="noteText">
      {item.event_date && (
        <time dateTime={item.event_date}>
          <Icon name="date" size={15} />
          {new Date(item.event_date + "T12:00").toLocaleDateString("en-GB", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </time>
      )}
      <h3>{item.title}</h3>
      {item.body && <p>{item.body}</p>}
      {item.link.startsWith("https://") && (
        <a href={item.link} target="_blank" rel="noopener noreferrer">
          Open resource ↗
        </a>
      )}
    </div>
  );
}
function Status({ board }: { board: Board }) {
  return (
    <p role="status">
      {board.status}{" "}
      {board.status !== "Loading…" && (
        <button className="underline" onClick={board.reload}>
          Retry
        </button>
      )}
    </p>
  );
}
export function Updates({ board, day }: { board: Board; day?: string }) {
  const [all, expand] = useState(false);
  const posts = board.items.filter(
    (x) => x.published && (!day || day === x.event_date),
  );
  if (board.status)
    return board.status === "Loading…" ? null : <Status board={board} />;
  if (!posts.length) return null;
  return (
    <section className="panel news">
      <div className="row">
        <h2>{day ? "USK events" : "USK announcements"}</h2>
        {posts.length > 2 && (
          <button onClick={() => expand(!all)}>
            {all ? "Show less" : "View all (" + posts.length + ")"}
          </button>
        )}
      </div>
      {posts.slice(0, all ? posts.length : 2).map((n) => (
        <article key={n.id}>
          <Note item={n} />
        </article>
      ))}
    </section>
  );
}
export function Admin({ board }: { board: Board }) {
  const [tab, switchTab] = useState("Announcements");
  const [draft, edit] = useState<Notice>(empty);
  const [busy, lock] = useState(false);
  const [message, tell] = useState("");
  const [filter, choose] = useState("All");
  const form = useRef<HTMLFormElement>(null);
  if (board.status) return <Status board={board} />;
  if (!board.admin)
    return (
      <section className="panel">
        <h2>Admin access required</h2>
        <p>This account can view published announcements on the dashboard.</p>
      </section>
    );
  const visible = board.items.filter(
    (n) => filter === "All" || n.published === (filter === "Published"),
  );
  async function save(n: Notice, mode: "delete" | "save" | "hide") {
    if (busy) return;
    if (mode === "delete" && !confirm("Delete “" + n.title + "” permanently?"))
      return;
    if (
      mode === "save" &&
      n.published &&
      !confirm("Publish “" + n.title + "” to all members?")
    )
      return;
    if (mode === "hide" && !confirm("Move this announcement back to drafts?"))
      return;
    lock(true);
    tell("");
    try {
      const table = createClient().from("usk_notices");
      const values = {
        title: n.title.trim(),
        body: n.body.trim(),
        event_date: n.event_date || null,
        link: n.link.trim(),
        published: n.published,
      };
      const q =
        mode === "delete"
          ? table.delete().eq("id", n.id)
          : n.id
            ? table.update(values).eq("id", n.id)
            : table.insert(values);
      const { data, error } = await q.select(fields).single();
      if (error || !data) throw error;
      board.setItems((prev) =>
        mode === "delete"
          ? prev.filter((i) => i.id !== n.id)
          : n.id
            ? prev.map((i) => (i.id === n.id ? data : i))
            : [data, ...prev],
      );
      edit(empty);
      choose("All");
      tell(
        mode === "delete"
          ? "Deleted."
          : n.published
            ? "Published to all members."
            : "Draft saved.",
      );
    } catch {
      tell("Change failed. Check your access and connection.");
    } finally {
      lock(false);
    }
  }
  return (
    <>
      <section className="intro">
        <div>
          <h1>Admin workspace</h1>
          <p>Manage announcements, student groups and assignments.</p>
        </div>
      </section>
      <nav className="tabs adminTabs">
        {["Announcements", "Members", "Assignments", "Library", "Hadith"].map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            disabled={busy}
            onClick={() => switchTab(t)}
          >
            {t}
          </button>
        ))}
      </nav>
      {tab === "Hadith" ? <Schedule /> : tab === "Library" ? (
        <Library manage />
      ) : tab !== "Announcements" ? (
        <Management members={tab === "Members"} />
      ) : (
        <div className="workspace studio">
          <form
            ref={form}
            className="panel"
            onSubmit={(e) => {
              e.preventDefault();
              save({ ...draft, published: true }, "save");
            }}
          >
            <h2>{draft.id ? "Edit announcement" : "New announcement"}</h2>
            <fieldset disabled={busy}>
              <label>
                <span className="label">Title</span>
                <input
                  className="field"
                  required
                  maxLength={120}
                  placeholder="Interview preparation session"
                  value={draft.title}
                  onChange={(e) => {
                    edit({ ...draft, title: e.target.value });
                    tell("");
                  }}
                />
              </label>
              <label>
                <span className="label">Details</span>
                <textarea
                  className="textarea-field"
                  rows={4}
                  maxLength={4000}
                  placeholder="What do members need to know?"
                  value={draft.body}
                  onChange={(e) => edit({ ...draft, body: e.target.value })}
                />
              </label>
              <label>
                <span className="label">Calendar date (optional)</span>
                <input
                  type="date"
                  min="1900-01-01"
                  max="9999-12-31"
                  className="field appearance-none"
                  value={draft.event_date || ""}
                  onChange={(e) =>
                    edit({ ...draft, event_date: e.target.value })
                  }
                />
              </label>
              <label>
                <span className="label">Resource link (optional)</span>
                <input
                  type="url"
                  maxLength={1500}
                  pattern="https://.+"
                  placeholder="https://"
                  className="field"
                  value={draft.link}
                  onChange={(e) => edit({ ...draft, link: e.target.value })}
                />
              </label>
              <div className="editorButtons">
                <button
                  className="action"
                  disabled={busy || !draft.title.trim()}
                >
                  {draft.published ? "Publish changes" : "Publish"}
                </button>
                {!draft.published && (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={busy || !draft.title.trim()}
                    onClick={() => {
                      if (form.current?.reportValidity()) save(draft, "save");
                    }}
                  >
                    Save draft
                  </button>
                )}
                {(draft.id ||
                  draft.title ||
                  draft.body ||
                  draft.link ||
                  draft.event_date) && (
                  <button
                    type="button"
                    onClick={() => {
                      edit(empty);
                      tell("");
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </fieldset>
            <p role="status">{message}</p>
          </form>
          <section className="panel">
            <h2>
              Content library <small>{board.items.length}</small>
            </h2>
            <div className="tabs">
              {["All", "Published", "Drafts"].map((f) => (
                <button
                  key={f}
                  aria-pressed={filter === f}
                  onClick={() => choose(f)}
                >
                  {f}
                </button>
              ))}
            </div>
            {!visible.length && <p>No announcements here yet.</p>}
            {visible.map((n) => (
              <article key={n.id}>
                <small>{n.published ? "Published" : "Draft"}</small>
                <Note item={n} />
                <div className="editorButtons">
                  <button
                    disabled={busy || !!draft.id}
                    onClick={() => {
                      if (
                        (draft.title ||
                          draft.link ||
                          draft.body ||
                          draft.event_date) &&
                        !confirm("Discard unsaved changes?")
                      )
                        return;
                      edit(n);
                      tell("");
                      form.current?.scrollIntoView({ block: "start" });
                    }}
                  >
                    Edit
                  </button>
                  {n.published && (
                    <button
                      disabled={busy || !!draft.id || draft !== empty}
                      onClick={() => save({ ...n, published: false }, "hide")}
                    >
                      Unpublish
                    </button>
                  )}
                  <button
                    disabled={busy || !!draft.id || draft !== empty}
                    onClick={() => save(n, "delete")}
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </section>
        </div>
      )}
    </>
  );
}
