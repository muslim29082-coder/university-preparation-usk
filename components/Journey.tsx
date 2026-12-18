"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase";
import { Icon } from "./Icons";

type Goal = { id: string; title: string; target: string; done: boolean };
const defaults = { nickname: "", school: "", faculty: "", photo: "" };
type Profile = typeof defaults;
const fields = "id,title,target,done";
export function useJourney(uid: string) {
  const [profile, setProfile] = useState<Profile>(defaults);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [status, setStatus] = useState("Loading…");
  useEffect(() => {
    let active = true;
    async function load() {
      const db = createClient();
      const p = await db
        .from("study_profiles")
        .select("nickname,school,faculty,photo")
        .eq("user_id", uid)
        .maybeSingle();
      if (p.error) throw p.error;
      const data: Goal[] = [];
      while (active) {
        const r = await db
          .from("study_milestones")
          .select(fields)
          .eq("user_id", uid)
          .order("target")
          .order("id")
          .range(data.length, data.length + 499);
        if (r.error) throw r.error;
        data.push(...r.data);
        if (r.data.length < 500) break;
      }
      if (active) {
        setProfile(p.data ?? defaults);
        setGoals(data);
        setStatus("");
      }
    }
    load().catch(() => {
      if (active) setStatus("Could not load your journey. Refresh to retry.");
    });
    return () => {
      active = false;
    };
  }, [uid]);
  return { uid, profile, setProfile, goals, setGoals, status };
}
type Model = ReturnType<typeof useJourney>;
function remaining(date: string, today: string) {
  const n = (Date.parse(date) - Date.parse(today)) / 86400000;
  return n === 0
    ? "Today"
    : Math.abs(n) +
        (Math.abs(n) === 1 ? " day" : " days") +
        (n < 0 ? " past due" : " left");
}
const pretty = (s: string) =>
  new Date(s + "T12:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export function Countdown({ model, today }: { model: Model; today: string }) {
  const { goals, profile, status } = model;
  const open = goals.filter((g) => !g.done);
  const next = open.find((g) => g.target >= today) ?? open[open.length - 1];
  const finished = goals.length - open.length;
  return (
    <Link href="/journey" className="trail">
      <span className="trailIcon">
        <Icon name="route" size={23} />
      </span>
      <div>
        <small>My journey {profile.faculty && " · " + profile.faculty}</small>
        <h3>
          {status ||
            next?.title ||
            (goals.length
              ? "All milestones complete"
              : "Set your first milestone")}
        </h3>
      </div>
      {next && (
        <div className="clock">
          <b>{remaining(next.target, today)}</b>
          <small>{pretty(next.target)}</small>
        </div>
      )}
      {goals.length > 0 && (
        <div className="track">
          <small>
            {finished} of {goals.length} complete
          </small>
          <progress value={finished} max={goals.length} />
        </div>
      )}
      <Icon name="right" />
    </Link>
  );
}

async function thumbnail(file: File) {
  if (
    file.size > 8 * 1024 * 1024 ||
    !["image/png", "image/jpeg", "image/webp"].includes(file.type)
  )
    throw Error();
  const img = new Image();
  const url = URL.createObjectURL(file);
  try {
    img.src = url;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = c.height = 192;
    const size = Math.min(img.naturalWidth, img.naturalHeight);
    c.getContext("2d")!.drawImage(
      img,
      (img.naturalWidth - size) / 2,
      (img.naturalHeight - size) / 2,
      size,
      size,
      0,
      0,
      192,
      192,
    );
    return c.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}
export function ProfileEditor({ model }: { model: Model }) {
  const { profile, setProfile, uid } = model;
  const [p, update] = useState(profile);
  const [busy, lock] = useState(false);
  const [note, notify] = useState("");
  return (
    <section className="panel bio">
      <h1>My profile</h1>
      <p>Only you can see these details. All fields are optional.</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          lock(true);
          notify("");
          try {
            const data = {
              ...p,
              nickname: p.nickname.trim(),
              school: p.school.trim(),
              faculty: p.faculty.trim(),
            };
            const { error } = await createClient()
              .from("study_profiles")
              .upsert({ ...data, user_id: uid })
              .select("user_id")
              .single();
            if (error) throw error;
            setProfile(data);
            update(data);
            notify("Profile saved.");
          } catch {
            notify("Could not save. Please try again.");
          } finally {
            lock(false);
          }
        }}
      >
        <fieldset disabled={busy}>
          <div className="portrait">
            {p.photo ? (
              <img alt="Profile preview" src={p.photo} />
            ) : (
              <Icon name="person" size={40} />
            )}
            <div>
              <label className="label" htmlFor="picture">
                Profile photo · JPG, PNG or WebP up to 8 MB
              </label>
              <input
                type="file"
                id="picture"
                accept="image/png,image/jpeg,image/webp"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  e.target.value = "";
                  lock(true);
                  notify("");
                  try {
                    const photo = await thumbnail(file);
                    update({ ...p, photo });
                  } catch {
                    notify("Choose a JPG, PNG or WebP up to 8 MB.");
                  } finally {
                    lock(false);
                  }
                }}
              />
              {p.photo && (
                <button
                  type="button"
                  onClick={() => {
                    update({ ...p, photo: "" });
                    notify("");
                  }}
                >
                  Remove photo
                </button>
              )}
            </div>
          </div>
          {(
            [
              ["nickname", "Display name", "How should we greet you?"],
              ["school", "School", "Your school"],
              ["faculty", "Target faculty", "e.g. Medicine"],
            ] as const
          ).map(([key, label, example]) => (
            <label key={key}>
              <span className="label">{label}</span>
              <input
                className="field"
                placeholder={example}
                maxLength={key === "nickname" ? 50 : 120}
                value={p[key]}
                onChange={(e) => {
                  update({ ...p, [key]: e.target.value });
                  notify("");
                }}
              />
            </label>
          ))}
          <button className="action">
            {busy ? "Working…" : "Save profile"}
          </button>
        </fieldset>
        <p role="status">{note}</p>
      </form>
    </section>
  );
}

export function Journey({ model, today }: { model: Model; today: string }) {
  const { uid, goals, setGoals } = model;
  const blank = { id: "", title: "", target: "", done: false };
  const [draft, edit] = useState(blank);
  const [busy, lock] = useState(false);
  const [error, setError] = useState("");
  async function save(g: Goal, mode: "save" | "toggle" | "delete") {
    if (busy || (mode === "delete" && !confirm("Delete “" + g.title + "”?")))
      return;
    lock(true);
    setError("");
    try {
      const table = createClient().from("study_milestones");
      const values = { title: g.title.trim(), target: g.target };
      const q = !g.id
        ? table.insert({ ...values, user_id: uid })
        : (mode === "delete"
            ? table.delete()
            : table.update(mode === "toggle" ? { done: !g.done } : values)
          )
            .eq("user_id", uid)
            .eq("id", g.id);
      const { data, error } = await q.select(fields).single();
      if (error || !data) throw error;
      const items = goals.filter((x) => x.id !== data.id);
      if (mode !== "delete") items.push(data);
      setGoals(
        items.sort(
          (a, b) =>
            a.target.localeCompare(b.target) || a.id.localeCompare(b.id),
        ),
      );
      if (mode === "save") edit(blank);
    } catch {
      setError("Could not save your milestone. Please retry.");
    } finally {
      lock(false);
    }
  }
  return (
    <>
      <section className="intro">
        <div>
          <h1>My journey</h1>
          <p>Choose your own dates for each step toward USK.</p>
        </div>
      </section>
      <Countdown model={model} today={today} />
      {error && <p role="alert">{error}</p>}
      <div className="workspace way">
        <section className="panel entry" id="milestone">
          <h2>{draft.id ? "Edit milestone" : "New milestone"}</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save(draft, "save");
            }}
          >
            <fieldset disabled={busy}>
              <label>
                <span className="label">Milestone</span>
                <input
                  className="field"
                  required
                  placeholder="e.g. USK interview"
                  maxLength={100}
                  value={draft.title}
                  onChange={(e) => edit({ ...draft, title: e.target.value })}
                />
              </label>
              <div className="suggest">
                {["Entrance exam", "Interview", "Travel to Aceh"].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => edit({ ...draft, title: t })}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <label>
                <span className="label">Target date</span>
                <input
                  type="date"
                  className="field"
                  required
                  min="1900-01-01"
                  max="9999-12-31"
                  value={draft.target}
                  onChange={(e) => edit({ ...draft, target: e.target.value })}
                />
              </label>
              <button className="action" disabled={!draft.title.trim() || busy}>
                {draft.id ? "Save changes" : "Add milestone"}
              </button>
              {draft.id && (
                <button type="button" onClick={() => edit(blank)}>
                  Cancel
                </button>
              )}
            </fieldset>
          </form>
        </section>
        <section className="panel pathList">
          <h2>Timeline</h2>
          {!goals.length && <p>Add a milestone to start your countdown.</p>}
          <ul>
            {goals.map((g) => (
              <li key={g.id} className={g.done ? "finished" : ""}>
                <label>
                  <input
                    type="checkbox"
                    checked={g.done}
                    disabled={busy}
                    onChange={() => save(g, "toggle")}
                    aria-label={"Complete " + g.title}
                  />
                  <span>
                    <strong>{g.title}</strong>
                    <small>
                      {pretty(g.target)} ·{" "}
                      {g.done ? "Completed" : remaining(g.target, today)}
                    </small>
                  </span>
                </label>
                <button
                  aria-label={"Edit " + g.title}
                  disabled={busy || !!draft.id}
                  onClick={() => {
                    edit(g);
                    document
                      .getElementById("milestone")
                      ?.scrollIntoView({ block: "center" });
                  }}
                >
                  <Icon name="edit" />
                </button>
                <button
                  aria-label={"Delete " + g.title}
                  disabled={busy || !!draft.id}
                  onClick={() => save(g, "delete")}
                >
                  <Icon name="trash" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
