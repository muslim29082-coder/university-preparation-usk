"use client";
import { Submission, type Work } from "./Learning";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";

type Member = {
  member_id: string;
  account: string;
  verified: boolean;
  is_admin: boolean;
  cohort: string;
};
type Task = {
  usk_submissions?: Work | null;
  batch: string;
  recipient: string;
  title: string;
  instructions: string;
  deadline: string;
  done: boolean;
};
const dateLabel = (s: string) =>
  new Date(s + "T12:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export function useAssignments(uid: string, admin = false) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [people, setPeople] = useState<Member[]>([]);
  const [status, setStatus] = useState("Loading…");
  const [version, bump] = useState(0);
  useEffect(() => {
    let live = true;
    const db = createClient();
    async function load() {
      const members: Member[] = [],
        data: Task[] = [];
      if (admin)
        while (live) {
          const { data, error } = await db
            .rpc("usk_directory")
            .order("member_id")
            .range(members.length, members.length + 199);
          if (error) throw error;
          members.push(...data);
          if (data.length < 200) break;
        }
      while (live) {
        let q = db
          .from("usk_assignments")
          .select(
            "batch,recipient,title,instructions,deadline,done,usk_submissions(answer,url,sent,state,score,feedback,revision)",
          )
          .order("deadline")
          .order("batch")
          .order("recipient")
          .range(data.length, data.length + 199);
        if (!admin) q = q.eq("recipient", uid);
        const result = await q;
        if (result.error) throw result.error;
        data.push(
          ...result.data.map((r) => ({
            ...r,
            usk_submissions: Array.isArray(r.usk_submissions)
              ? r.usk_submissions[0]
              : r.usk_submissions,
          })),
        );
        if (result.data.length < 200) break;
      }
      if (live) {
        setTasks(data);
        setPeople(members);
        setStatus("");
      }
    }
    setStatus("Loading…");
    load().catch(() => {
      if (live) setStatus("Could not load assignments.");
    });
    return () => {
      live = false;
    };
  }, [uid, admin, version]);
  return { people, tasks, setTasks, status, reload: () => bump((n) => n + 1) };
}
export function Assigned({
  model,
  today,
  day,
}: {
  model: ReturnType<typeof useAssignments>;
  today: string;
  day?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, report] = useState("");
  const [expanded, show] = useState(false);
  const { tasks, status, reload, setTasks } = model;
  if (status)
    return status === "Loading…" ? null : (
      <p>
        {status} <button onClick={reload}>Retry</button>
      </p>
    );
  const rows = tasks
    .filter((t) => !day || t.deadline === day)
    .sort((a, b) => Number(a.done) - Number(b.done));
  if (!rows.length) return null;
  async function toggle(t: Task) {
    setBusy(true);
    report("");
    try {
      const { error } = await createClient()
        .from("usk_assignments")
        .update({ done: !t.done })
        .eq("batch", t.batch)
        .eq("recipient", t.recipient)
        .select("done")
        .single();
      if (error) throw error;
      setTasks((prev) =>
        prev.map((row) =>
          row.batch === t.batch ? { ...t, done: !t.done } : row,
        ),
      );
    } catch {
      report("Unable to update. Refresh and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel news assigned">
      <div className="row">
        <h2>
          Assigned to me{" "}
          <small>{rows.filter((r) => !r.done).length} open</small>
        </h2>
        {rows.length > 3 && (
          <button onClick={() => show(!expanded)}>
            {expanded ? "Show less" : "See all assignments"}
          </button>
        )}
      </div>
      <p>
        Admins see your status and submissions. Checking a task does not submit
        it.
      </p>
      <p role="alert">{error}</p>
      <ul>
        {rows.slice(0, expanded ? rows.length : 3).map((t) => (
          <li key={t.batch} className={t.done ? "finished" : ""}>
            <label>
              <input
                type="checkbox"
                disabled={busy}
                aria-label={"Complete assignment " + t.title}
                checked={t.done}
                onChange={() => toggle(t)}
              />
              <span>
                <strong>{t.title}</strong>
                <small className={!t.done && today > t.deadline ? "late" : ""}>
                  {t.done
                    ? "Completed"
                    : today > t.deadline
                      ? "Overdue"
                      : today === t.deadline
                        ? "Due today"
                        : "Due"}{" "}
                  · {dateLabel(t.deadline)}
                </small>
                <span className="directions">{t.instructions}</span>
              </span>
            </label>
            <Submission row={t} reload={reload} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Management({ members }: { members: boolean }) {
  const { people, tasks, status, reload } = useAssignments("", true);
  const [query, search] = useState("");
  const [selected, pick] = useState<string[]>([]);
  const [busy, lock] = useState(false);
  const [message, tell] = useState("");
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [deadline, setDeadline] = useState("");
  const [group, setGroup] = useState("");
  const verified = people.filter((m) => m.verified && !m.is_admin);
  const groups = Array.from(
    new Set(verified.map((m) => m.cohort).filter(Boolean)),
  );
  const shown = people.filter((m) =>
    (m.account + " " + m.cohort).toLowerCase().includes(query.toLowerCase()),
  );
  const eligible = verified.filter((m) => !group || m.cohort === group);
  const recipients = eligible.filter((m) => selected.includes(m.member_id));
  const batches = new Map<string, Task[]>();
  for (const task of tasks) {
    if (!batches.has(task.batch)) batches.set(task.batch, []);
    batches.get(task.batch)!.push(task);
  }
  async function run(
    fn: () => PromiseLike<{ error: unknown }>,
    success: string,
    reset?: () => void,
  ) {
    if (busy) return;
    lock(true);
    tell("");
    try {
      const result = await fn();
      if (result.error) throw result.error;
      reset?.();
      tell(success);
      reload();
    } catch {
      tell("Could not save. Refresh to check the latest status.");
    } finally {
      lock(false);
    }
  }
  const db = createClient();
  return (
    <section className="management">
      <div className="row">
        <h2>{members ? "Member directory" : "Assignments"}</h2>
        <button
          className="btn-secondary"
          disabled={busy}
          onClick={() => {
            tell("");
            reload();
          }}
        >
          Refresh
        </button>
      </div>
      <p role="status">{status || message}</p>
      {!status &&
        (members ? (
          <section className="panel">
            <div className="row">
              <h2>{people.length} accounts</h2>
              <small>
                {verified.length} verified students ·{" "}
                {people.filter((p) => p.is_admin).length} admins ·{" "}
                {people.filter((p) => !p.verified && !p.is_admin).length}{" "}
                pending
              </small>
            </div>
            <p>
              Group names are visible only to admins. Clear a name to remove the
              member from that group.
            </p>
            <input
              className="field"
              type="search"
              aria-label="Find member"
              placeholder="Search by account, ID or group"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {!shown.length && <p>No matching accounts.</p>}
            {shown.map((m) => (
              <div className="memberLine" key={m.member_id}>
                <div>
                  <strong>{m.account}</strong>
                  <small>
                    {m.is_admin
                      ? "Admin"
                      : m.verified
                        ? "Verified"
                        : "Pending verification"}
                  </small>
                </div>
                {!m.is_admin && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const cohort = String(
                        new FormData(e.currentTarget).get("group") || "",
                      ).trim();
                      run(
                        () =>
                          db
                            .from("usk_groups")
                            .upsert({ user_id: m.member_id, cohort })
                            .select("user_id")
                            .single(),
                        "Group saved.",
                      );
                    }}
                  >
                    <input
                      name="group"
                      defaultValue={m.cohort}
                      maxLength={50}
                      placeholder="Group name"
                      className="field"
                      aria-label={"Group for " + m.account}
                      disabled={busy}
                    />
                    <button className="btn-secondary" disabled={busy}>
                      Save
                    </button>
                  </form>
                )}
              </div>
            ))}
          </section>
        ) : (
          <div className="workspace studio">
            <form
              className="panel"
              onSubmit={(e) => {
                e.preventDefault();
                if (
                  !recipients.length ||
                  !title.trim() ||
                  !confirm(
                    "Assign “" +
                      title.trim() +
                      "” to " +
                      recipients.length +
                      " students?",
                  )
                )
                  return;
                const batch = crypto.randomUUID();
                run(
                  () =>
                    db.from("usk_assignments").insert(
                      recipients.map((m) => ({
                        batch,
                        recipient: m.member_id,
                        title: title.trim(),
                        instructions: instructions.trim(),
                        deadline,
                      })),
                    ),
                  "Assigned to " + recipients.length + " students.",
                  () => {
                    setTitle("");
                    setInstructions("");
                    setDeadline("");
                    pick([]);
                    setGroup("");
                  },
                );
              }}
            >
              <h2>New assignment</h2>
              <fieldset disabled={busy}>
                <label>
                  <span className="label">Task title</span>
                  <input
                    required
                    maxLength={120}
                    className="field"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </label>
                <label>
                  <span className="label">Instructions</span>
                  <textarea
                    className="textarea-field"
                    maxLength={3000}
                    rows={3}
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                  />
                </label>
                <label>
                  <span className="label">Due date</span>
                  <input
                    type="date"
                    className="field appearance-none"
                    required
                    min="1900-01-01"
                    max="9999-12-31"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                  />
                </label>
                <label>
                  <span className="label">Recipients</span>
                  <select
                    className="field"
                    value={group}
                    onChange={(e) => {
                      setGroup(e.target.value);
                      pick([]);
                    }}
                  >
                    <option value="">All verified students</option>
                    {groups.map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                  </select>
                </label>
                <div className="row">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => pick(eligible.map((m) => m.member_id))}
                  >
                    Select all
                  </button>
                  <button type="button" onClick={() => pick([])}>
                    Clear
                  </button>
                </div>
                <div className="recipients">
                  {eligible.map((m) => (
                    <label key={m.member_id}>
                      <input
                        type="checkbox"
                        checked={selected.includes(m.member_id)}
                        onChange={(e) =>
                          pick(
                            e.target.checked
                              ? [...selected, m.member_id]
                              : selected.filter((id) => id !== m.member_id),
                          )
                        }
                      />
                      {m.account}
                    </label>
                  ))}
                </div>
                <button
                  className="action"
                  disabled={!title.trim() || !recipients.length || busy}
                >
                  Assign ({recipients.length})
                </button>
              </fieldset>
            </form>
            <section className="panel">
              <h2>
                Assignment progress <small>{batches.size}</small>
              </h2>
              {!tasks.length && <p>Sent assignments will appear here.</p>}
              {Array.from(batches).map(([batch, rows]) => {
                const first = rows[0],
                  done = rows.filter((r) => r.done).length;
                return (
                  <article key={batch}>
                    <h3>{first.title}</h3>
                    <small>
                      Due {dateLabel(first.deadline)} · {done} of {rows.length}{" "}
                      complete
                    </small>
                    <p>
                      {rows.filter((r) => r.usk_submissions).length} submitted ·{" "}
                      {
                        rows.filter(
                          (r) => r.usk_submissions?.state === "Submitted",
                        ).length
                      }{" "}
                      awaiting review
                    </p>
                    <progress value={done} max={rows.length} />
                    <p className="directions">{first.instructions}</p>
                    <details>
                      <summary>View recipients</summary>
                      {rows.map((r) => (
                        <div key={r.recipient}>
                          <div className="row">
                            <span>
                              {people.find((m) => m.member_id === r.recipient)
                                ?.account || "Member"}
                            </span>
                            <b>{r.done ? "Done" : "Open"}</b>
                          </div>
                          <Submission row={r} admin reload={reload} />
                        </div>
                      ))}
                    </details>
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm(
                            "Remove “" +
                              first.title +
                              "” and all submissions, reviews and completion history for all " +
                              rows.length +
                              " recipients?",
                          )
                        )
                          run(
                            () =>
                              db
                                .from("usk_assignments")
                                .delete()
                                .eq("batch", batch),
                            "Assignment removed.",
                          );
                      }}
                    >
                      Remove assignment
                    </button>
                  </article>
                );
              })}
            </section>
          </div>
        ))}
    </section>
  );
}
