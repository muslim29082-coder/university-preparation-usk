"use client";
import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase";
const valid = (url: string) => {
  try {
    const u = new URL(url);
    return url.startsWith("https://") && !u.username && !u.password;
  } catch {
    return false;
  }
};
function LinkOut({ url }: { url: string }) {
  return valid(url) ? (
    <a href={url} target="_blank" rel="noopener noreferrer nofollow">
      Open {new URL(url).hostname} ↗
    </a>
  ) : null;
}
const blank = { title: "", subject: "", notes: "", url: "", published: false };
type Item = typeof blank & { id?: string };
export function Library({ manage = false }: { manage?: boolean }) {
  const [items, list] = useState<Item[]>([]),
    [draft, set] = useState<Item>(blank),
    [q, search] = useState(""),
    [subject, filter] = useState(""),
    [msg, say] = useState("Loading…"),
    [busy, lock] = useState(false),
    [v, bump] = useState(0);
  const table = () => createClient().from("usk_resources");
  useEffect(() => {
    let live = true;
    async function read() {
      let all: Item[] = [];
      for (;;) {
        let query = table()
          .select("id,title,subject,notes,url,published")
          .order("created_at", { ascending: false })
          .order("id")
          .range(all.length, all.length + 99);
        if (!manage) query = query.eq("published", true);
        const { data, error } = await query;
        if (error) throw error;
        all.push(...data);
        if (data.length < 100) break;
      }
      if (live) {
        list(all);
        say("");
      }
    }
    read().catch(() => live && say("Unable to load library. Try Refresh."));
    return () => {
      live = false;
    };
  }, [v, manage]);
  async function save(item: Item, remove = false) {
    if (item.url && !valid(item.url)) return say("Use a valid HTTPS link.");
    if (!remove && !item.notes.trim() && !item.url)
      return say("Add notes or a link.");
    if (remove && !confirm("Delete this resource?")) return;
    lock(true);
    try {
      const { id, ...fields } = item;
      const result = await (
        id
          ? (remove ? table().delete() : table().update(fields)).eq("id", id)
          : table().insert(fields)
      )
        .select("id")
        .single();
      if (result.error) throw result.error;
      set(blank);
      filter("");
      search("");
      bump((n) => n + 1);
    } catch {
      say("Save failed. Check the fields and try again.");
    } finally {
      lock(false);
    }
  }
  const shown = items.filter(
    (i) =>
      (!subject || subject === i.subject) &&
      [i.title, i.notes, i.subject]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  return (
    <section className="learn">
      <div className="row">
        <h2>Learning library</h2>
        <button onClick={() => bump((n) => n + 1)}>Refresh</button>
      </div>
      <p role="status">{msg}</p>
      {manage && (
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            save(draft);
          }}
        >
          <h3>{draft.id ? "Edit resource" : "New resource"}</h3>
          <label>
            Resource title
            <input
              required
              maxLength={120}
              value={draft.title}
              onChange={(e) => set({ ...draft, title: e.target.value })}
            />
          </label>
          <label>
            Subject
            <input
              required
              placeholder="English · Interview · Biology"
              maxLength={60}
              value={draft.subject}
              onChange={(e) => set({ ...draft, subject: e.target.value })}
            />
          </label>
          <label>
            Lesson notes
            <textarea
              maxLength={5000}
              value={draft.notes}
              onChange={(e) => set({ ...draft, notes: e.target.value })}
            />
          </label>
          <label>
            Video, book or file link
            <input
              type="url"
              placeholder="https://"
              maxLength={1500}
              value={draft.url}
              onChange={(e) => set({ ...draft, url: e.target.value.trim() })}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={draft.published}
              onChange={(e) => set({ ...draft, published: e.target.checked })}
            />{" "}
            Visible to all members
          </label>
          <button disabled={busy}>
            {draft.published ? "Publish resource" : "Save draft"}
          </button>
          {draft.id && (
            <button type="button" onClick={() => set(blank)}>
              Cancel
            </button>
          )}
        </form>
      )}
      <div className="findBooks">
        <input
          aria-label="Search library"
          placeholder="Search lessons…"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Filter subject"
          value={subject}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All subjects</option>
          {Array.from(new Set(items.map((i) => i.subject))).map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      <div className="shelf">
        {shown.map((i) => (
          <article className="panel" key={i.id}>
            <b>
              {i.subject}
              {!i.published && " · Draft"}
            </b>
            <h3>{i.title}</h3>
            <p>{i.notes}</p>
            <LinkOut url={i.url} />
            {manage && (
              <div>
                <button
                  disabled={busy}
                  onClick={() => {
                    set(i);
                    window.scrollTo(0, 0);
                  }}
                >
                  Edit
                </button>
                <button disabled={busy} onClick={() => save(i, true)}>
                  Delete
                </button>
              </div>
            )}
          </article>
        ))}
      </div>
      {!shown.length && !msg && (
        <p>{items.length ? "No matching lessons." : "No resources yet."}</p>
      )}
    </section>
  );
}
export type Work = {
  answer: string;
  url: string;
  sent: string;
  state: string;
  feedback: string;
  score: number | null;
  revision: number;
};
type Row = { batch: string; recipient: string; usk_submissions?: Work | null };
const mime = ["image/png", "image/jpeg", "image/webp", "application/pdf"];
export function Submission({
  row,
  admin = false,
  reload,
}: {
  row: Row;
  admin?: boolean;
  reload: () => void;
}) {
  const w = row.usk_submissions;
  const [msg, say] = useState(""),
    [busy, lock] = useState(false);
  const table = () => createClient().from("usk_submissions");
  const match = { batch: row.batch, recipient: row.recipient };
  async function download() {
    lock(true);
    try {
      const { data, error } = await table()
        .select("attachment")
        .match(match)
        .single();
      if (error) throw error;
      if (!data.attachment) return say("No attachment.");
      const type = data.attachment.slice(5, data.attachment.indexOf(";"));
      if (!mime.includes(type)) throw Error();
      const a = document.createElement("a");
      a.href = data.attachment;
      a.download = "submission." + type.split("/")[1];
      a.click();
    } catch {
      say("Download failed.");
    } finally {
      lock(false);
    }
  }
  async function send(f: FormData) {
    const get = (k: string) => String(f.get(k) || "").trim();
    let values: Record<string, unknown>;
    if (admin) {
      if (get("state") === "Revise" && !get("feedback"))
        return say("Describe what to revise.");
      values = {
        state: get("state"),
        feedback: get("feedback"),
        score: get("score") ? Number(get("score")) : null,
      };
    } else {
      const file = f.get("file") as File;
      if (!get("answer") && !get("url") && !file.size)
        return say("Add your answer, a link or a file.");
      if (get("url") && !valid(get("url")))
        return say("Use a valid HTTPS link.");
      if (file.size && (!mime.includes(file.type) || file.size > 2097152))
        return say("Choose a PDF, PNG, JPEG or WebP up to 2 MB.");
      values = { answer: get("answer"), url: get("url"), attachment: null };
    }
    lock(true);
    try {
      const file = f.get("file") as File;
      if (file?.size)
        values.attachment = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      const { error } = await (
        w
          ? table().update(values).match(match).eq("revision", w.revision)
          : table().insert({ ...match, ...values })
      )
        .select("state")
        .single();
      if (error) throw error;
      reload();
    } catch {
      say("Unable to save. Refresh to check the latest version.");
    } finally {
      lock(false);
    }
  }
  if (admin && !w) return <small>No submission</small>;
  return (
    <details className="learn handin">
      <summary>
        {w
          ? w.state +
            (w.score != null ? " · " + w.score + "/100" : "") +
            (admin ? " · View work" : "")
          : "Submit work"}
      </summary>
      {w && (
        <>
          <small>{new Date(w.sent).toLocaleString("en-GB")}</small>
          <p>{w.answer}</p>
          <LinkOut url={w.url} />
          <button disabled={busy} onClick={download}>
            Check / download file
          </button>
          {w.feedback && (
            <p>
              <b>Feedback</b> · {w.feedback}
            </p>
          )}
        </>
      )}
      {(admin || !w || w.state === "Revise") && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(new FormData(e.currentTarget));
          }}
        >
          {admin ? (
            <>
              <label>
                Decision
                <select
                  name="state"
                  defaultValue={w?.state === "Revise" ? "Revise" : "Reviewed"}
                >
                  <option>Reviewed</option>
                  <option>Revise</option>
                </select>
              </label>
              <label>
                Score out of 100
                <input
                  name="score"
                  type="number"
                  min="0"
                  max="100"
                  defaultValue={w?.score ?? ""}
                />
              </label>
              <label>
                Feedback
                <textarea
                  name="feedback"
                  maxLength={2500}
                  defaultValue={w?.feedback}
                />
              </label>
            </>
          ) : (
            <>
              {w && (
                <p>
                  Resubmitting replaces your previous work and review. Attach
                  your file again.
                </p>
              )}
              <label>
                Your answer
                <textarea
                  name="answer"
                  maxLength={4000}
                  defaultValue={w?.answer}
                />
              </label>
              <label>
                Share link
                <input
                  type="url"
                  name="url"
                  placeholder="https://"
                  maxLength={1500}
                  defaultValue={w?.url}
                />
              </label>
              <label>
                PDF or image · up to 2 MB
                <input type="file" name="file" accept={mime.join(",")} />
              </label>
            </>
          )}
          <button disabled={busy}>
            {admin ? "Save review" : w ? "Resubmit" : "Submit assignment"}
          </button>
        </form>
      )}
      <p role="status">{msg}</p>
    </details>
  );
}
