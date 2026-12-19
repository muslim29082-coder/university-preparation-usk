import { useState, useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase";
import s from "./studio.module.css";

type Row = {
  name: string;
  question: string;
  when: number;
  seconds: number;
  video: boolean;
};
type Clip = {
  url: string;
  filename: string;
  filmed: boolean;
  question: string;
  seconds: number;
};
const bucket = () => createClient().storage.from("usk-interviews");
function encode(q: string) {
  return btoa(String.fromCharCode(...Array.from(new TextEncoder().encode(q))))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}
function parse(name: string): Row[] {
  const m =
    /^(\d{13})_[a-f0-9-]{36}_(\d+)_(v|a)_([\w-]+)\.(webm|m4a|mp4|ogg)$/.exec(
      name,
    );
  if (!m) return [];
  try {
    const question = new TextDecoder().decode(
      Uint8Array.from(
        atob(m[4].replaceAll("-", "+").replaceAll("_", "/")),
        (c) => c.charCodeAt(0),
      ),
    );
    return [
      { name, question, when: +m[1], seconds: +m[2], video: m[3] === "v" },
    ];
  } catch {
    return [];
  }
}
export function useHistory() {
  const [owner, setOwner] = useState(""),
    [saved, setSaved] = useState<Record<string, string>>({}),
    [pending, setPending] = useState(""),
    [error, setError] = useState("");
  const account = useRef(""),
    lock = useRef(false);
  useEffect(() => {
    const { data } = createClient().auth.onAuthStateChange((_, session) => {
      const id = session?.user.id || "";
      if (account.current !== id) {
        if (account.current) {
          window.location.reload();
          return;
        }
        account.current = id;
        setOwner(id);
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  async function upload(c: Clip) {
    if (!owner || lock.current) return;
    lock.current = true;
    setPending(c.url);
    setError("");
    try {
      const blob = await (await fetch(c.url)).blob();
      if (blob.size > 25 * 1024 * 1024) {
        setError("Clip exceeds 25 MB. Download it instead.");
        return;
      }
      const timestamp = c.filename.split("-").pop()!.split(".")[0];
      const name =
        [
          timestamp,
          crypto.randomUUID(),
          c.seconds,
          c.filmed ? "v" : "a",
          encode(c.question),
        ].join("_") +
        "." +
        c.filename.split(".").pop();
      const type = blob.type.split(";")[0].trim();
      const { error } = await bucket().upload(
        owner + "/" + name,
        blob.slice(0, blob.size, type),
        { contentType: type, cacheControl: "0", upsert: false },
      );
      if (error) throw error;
      setSaved((old) => ({ ...old, [c.url]: name }));
    } catch {
      setError(
        "Could not save this clip. Check your connection and storage, then retry or download it.",
      );
    } finally {
      setPending("");
      lock.current = false;
    }
  }
  function button(c: Clip) {
    if (!owner)
      return (
        <p>
          Sign in before starting an interview to save clips to your account.
        </p>
      );
    return saved[c.url] ? (
      <p role="status">✓ Saved to your private history</p>
    ) : (
      <>
        <button disabled={!!pending} onClick={() => upload(c)}>
          {pending === c.url ? "Saving…" : "Save to history"}
        </button>
        <p>
          Uploads only this recording, its question, date and duration to your
          private account. 25 MB per clip.
        </p>
        {error && <p role="alert">{error}</p>}
      </>
    );
  }
  return {
    button,
    pending,
    history: (
      <History
        key={owner}
        owner={owner}
        onRemove={(name) =>
          setSaved((old) =>
            Object.fromEntries(
              Object.entries(old).filter(([, v]) => v !== name),
            ),
          )
        }
      />
    ),
  };
}
function History({
  owner,
  onRemove,
}: {
  owner: string;
  onRemove: (n: string) => void;
}) {
  const [rows, setRows] = useState<Row[]>([]),
    [status, setStatus] = useState(""),
    [compare, setCompare] = useState(false),
    [filter, setFilter] = useState(""),
    [opened, open] = useState(false);
  async function load() {
    setStatus("Loading…");
    try {
      const list: Row[] = [];
      for (let offset = 0; ; offset += 100) {
        const { data, error } = await bucket().list(owner, {
          sortBy: { column: "name", order: "desc" },
          limit: 100,
          offset,
        });
        if (error) throw error;
        list.push(...data.flatMap((d) => parse(d.name)));
        if (data.length < 100) break;
      }
      setRows(list);
      setStatus("");
      setFilter("");
      setCompare(false);
    } catch {
      setStatus(
        "Could not load your clips. Close and reopen history to retry.",
      );
    }
  }
  const filtered = filter ? rows.filter((r) => r.question === filter) : rows;
  const pair = compare && filtered.length > 1;
  return (
    <section className={s.panel}>
      <div className={s.line}>
        <h2>Interview history</h2>
        {owner && (
          <button
            aria-expanded={opened}
            disabled={status === "Loading…"}
            onClick={() => {
              if (!opened) load();
              open(!opened);
            }}
          >
            {opened ? "Close history" : "View history"}
          </button>
        )}
      </div>
      {!owner ? (
        <p>Sign in to keep recordings across devices.</p>
      ) : !opened ? (
        <p>Private recordings saved from your answer reviews.</p>
      ) : status ? (
        <p role="status">{status}</p>
      ) : !rows.length ? (
        <p>No clips yet. Choose Save to history after recording an answer.</p>
      ) : (
        <>
          <p>{filtered.length} saved · Newest first</p>
          <select
            aria-label="Filter by question"
            style={{
              width: "100%",
              background: "var(--card)",
              color: "inherit",
              padding: 10,
              border: "1px solid var(--line)",
              borderRadius: 12,
            }}
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setCompare(false);
            }}
          >
            <option value="">All questions</option>
            {Array.from(new Set(rows.map((r) => r.question))).map((q) => (
              <option key={q}>{q}</option>
            ))}
          </select>
          {filtered.length > 1 && (
            <div className={s.line}>
              <button onClick={() => setCompare(!pair)}>
                {pair ? "Show all" : "Compare first & latest"}
              </button>
            </div>
          )}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: pair
                ? "repeat(auto-fit,minmax(min(100%,290px),1fr))"
                : "1fr",
              gap: 12,
              marginTop: 14,
            }}
          >
            {(pair
              ? [filtered[filtered.length - 1], filtered[0]]
              : filtered
            ).map((r, i) => (
              <Entry
                key={r.name}
                row={r}
                owner={owner}
                label={pair ? (i ? "Latest" : "First") : ""}
                remove={() => {
                  onRemove(r.name);
                  setRows((rows) => rows.filter((x) => x.name !== r.name));
                  setCompare(false);
                  if (filtered.length === 1) setFilter("");
                }}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
function Entry({
  row: r,
  owner,
  label,
  remove,
}: {
  row: Row;
  owner: string;
  label: string;
  remove: () => void;
}) {
  const [url, setUrl] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const active = useRef(false),
    local = useRef("");
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      if (local.current) URL.revokeObjectURL(local.current);
    };
  }, []);
  async function action(del = false) {
    if (
      del &&
      !confirm(
        "Delete this recording from your account? This cannot be undone.",
      )
    )
      return;
    setBusy(true);
    setError("");
    const path = owner + "/" + r.name;
    try {
      if (del) {
        const result = await bucket().remove([path]);
        if (result.error || !result.data?.length) throw Error();
        remove();
      } else {
        const { data, error } = await bucket().download(path);
        if (error) throw error;
        if (active.current) {
          local.current = URL.createObjectURL(data);
          setUrl(local.current);
        }
      }
    } catch {
      setError(
        del
          ? "Could not delete. Refresh history and retry."
          : "Could not open this clip. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <article
      style={{
        border: "1px solid var(--line)",
        padding: 16,
        borderRadius: 18,
        minWidth: 0,
        overflowWrap: "anywhere",
      }}
    >
      <small>
        {label && label + " · "}
        {r.video ? "Video" : "Audio"} · {r.seconds}s
      </small>
      <p>{new Date(r.when).toLocaleString("en-GB")}</p>
      <h3>{r.question}</h3>
      {url &&
        (r.video ? (
          <video
            style={{
              width: "100%",
              maxHeight: 360,
              background: "#10223c",
              borderRadius: 14,
            }}
            src={url}
            playsInline
            controls
          />
        ) : (
          <audio src={url} controls />
        ))}
      <div className={s.line}>
        {url ? (
          <a
            download={"USK-" + r.when + "." + r.name.split(".").pop()}
            href={url}
          >
            Download
          </a>
        ) : (
          <button disabled={busy} onClick={() => action()}>
            Open clip
          </button>
        )}
        <button disabled={busy} onClick={() => action(true)}>
          Delete
        </button>
      </div>
      {busy && <p role="status">Please wait…</p>}
      {error && <p role="alert">{error}</p>}
    </article>
  );
}
