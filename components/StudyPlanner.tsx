"use client";
import {Alerts,disconnect} from "./Alerts";
import { Library } from "./Learning";

import { useEffect, useState, useRef, type FormEvent } from "react";
import { Assigned, useAssignments } from "./Assignments";
import { Admin, Updates, useNotices } from "./Notices";
import { useJourney, Journey, ProfileEditor, Countdown } from "./Journey";
import { Icon } from "./Icons";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase";

const subjects = [
  "English",
  "Biology",
  "Chemistry",
  "Interview",
  "Bahasa Indonesia",
];
const colors = [
  "bg-sky-500",
  "bg-emerald-500",
  "bg-violet-500",
  "bg-amber-500",
  "bg-rose-500",
];
type Task = {
  id: string;
  title: string;
  category: string;
  due_at: string;
  completed: boolean;
};
type Account = { id: string; email?: string };
const columns = "id,title,category,due_at,completed";
function localDate(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

export default function StudyPlanner({
  dashboard = false,
}: {
  dashboard?: boolean;
}) {
  const router = useRouter();
  const [account, setAccount] = useState<Account | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    const db = createClient();
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "SIGNED_OUT") {
        setAccount(null);
        router.replace("/login");
      }
      if (session)
        setAccount((prev) =>
          prev && prev.id !== session.user.id ? null : prev,
        );
      if (event === "SIGNED_IN" && session) setAccount(session.user);
    });
    db.auth
      .getUser()
      .then(({ data: { user }, error }) => {
        if (!active) return;
        if (user) setAccount(user);
        else if (error?.status && error.status >= 500) setFailed(true);
        else router.replace("/login");
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [router]);
  if (!account)
    return (
      <div className="page-container">
        {failed ? (
          <button className="btn-secondary" onClick={() => location.reload()}>
            Retry sign in
          </button>
        ) : (
          "Loading…"
        )}
      </div>
    );
  return <Board key={account.id} user={account} dashboard={dashboard} />;
}

function Board({ user, dashboard }: { user: Account; dashboard: boolean }) {
  const db = createClient();
  const router = useRouter();
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [filter, setFilter] = useState("All");
  const [draft, setDraft] = useState<Task | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let live = true;
    async function load() {
      const rows: Task[] = [];
      try {
        while (live) {
          const { data, error } = await db
            .from("study_tasks")
            .select(columns)
            .eq("user_id", user.id)
            .order("due_at")
            .order("id")
            .range(rows.length, rows.length + 499);
          if (error) throw error;
          rows.push(...data);
          if (data.length < 500) break;
        }
        if (live) setTasks(rows);
      } catch (e) {
        if (live)
          setError(
            (e as { code?: string })?.code === "PGRST205"
              ? "Task storage is awaiting setup."
              : "Could not load tasks. Please retry.",
          );
      }
    }
    load();
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [db, user.id, reload]);

  function edit(task?: Task) {
    setDraft(
      task
        ? { ...task, due_at: localDate(new Date(task.due_at)) }
        : {
            id: "",
            title: "",
            category: subjects[0],
            completed: false,
            due_at: calendar
              ? day + "T18:00"
              : localDate(new Date(Date.now() + 3600000)),
          },
    );
    setError("");
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ block: "nearest" });
      formRef.current?.querySelector("input")?.focus();
    });
  }
  async function change(task: Task, action: "save" | "remove" | "toggle") {
    if (busy || !tasks) return;
    if (action === "remove" && !window.confirm("Delete “" + task.title + "”?"))
      return;
    setBusy(true);
    setError("");
    try {
      const table = db.from("study_tasks");
      const fields = {
        title: task.title.trim(),
        category: task.category,
        due_at: new Date(task.due_at).toISOString(),
      };
      const query = !task.id
        ? table.insert({ ...fields, user_id: user.id })
        : (action === "remove"
            ? table.delete()
            : table.update(
                action === "toggle" ? { completed: !task.completed } : fields,
              )
          )
            .eq("user_id", user.id)
            .eq("id", task.id);
      const { data, error } = await query.select(columns).single();
      if (error || !data) throw error;
      const remaining = tasks.filter((t) => t.id !== data.id);
      setTasks(action === "remove" ? remaining : [...remaining, data]);
      if (action === "save") {
        setDraft(null);
        setFilter("All");
        setSubject("");
        setQuery("");
        if (calendar) setDay(task.due_at.slice(0, 10));
      }
    } catch {
      setError("Could not save changes. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  async function signOut() {
    setBusy(true);
    try {
      await disconnect().catch(()=>{});
      const { error } = await db.auth.signOut();
      if (error) throw error;
      router.replace("/login");
      router.refresh();
    } catch {
      setError("Could not sign out. Please retry.");
      setBusy(false);
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (draft?.title.trim()) change(draft, "save");
  }
  const path = usePathname();
  const assignments = useAssignments(user.id);
  const notices = useNotices(user.id, path);
  const model = useJourney(user.id);
  const calendar = path === "/calendar";
  const [day, setDay] = useState(() => localDate(now).slice(0, 10));
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("");
  const selected = new Date(day + "T12:00");
  const year = selected.getFullYear(),
    month = selected.getMonth();
  const dateKey = (n: number) =>
    localDate(new Date(year, month, n, 12)).slice(0, 10);
  const list = tasks ?? [];
  const done = list.filter((t) => t.completed).length;
  const percent = list.length ? Math.round((done * 100) / list.length) : 0;
  const today = localDate(now).slice(0, 10);
  const isToday = (t: Task) => localDate(new Date(t.due_at)).startsWith(today);
  const overdue = (t: Task) =>
    !t.completed && Date.parse(t.due_at) < now.getTime();
  const visible = list
    .filter(
      (t) =>
        (!calendar || localDate(new Date(t.due_at)).startsWith(day)) &&
        (!subject || t.category === subject) &&
        t.title.toLowerCase().includes(query.trim().toLowerCase()),
    )
    .filter((t) =>
      filter === "Today"
        ? isToday(t)
        : filter === "Open"
          ? !t.completed
          : filter === "Done"
            ? t.completed
            : true,
    )
    .sort(
      (a, b) =>
        Number(a.completed) - Number(b.completed) ||
        Date.parse(a.due_at) - Date.parse(b.due_at) ||
        a.id.localeCompare(b.id),
    );
  const due = list.filter((t) => isToday(t) && !t.completed).length;
  const late = list.filter(overdue).length;
  const fmt = (d: Date) =>
    d.toLocaleDateString("en-GB", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
  const name = user.email?.split("@")[0].split(/[._+\-0-9]/)[0] || "";
  const first =
    model.profile.nickname ||
    (name ? name[0].toUpperCase() + name.slice(1) : "");
  const selectDay = (key: string) => {
    setDay(key);
    setFilter("All");
    setQuery("");
    setSubject("");
  };
  return (
    <div className="planner">
      <div className="meta">
        <span>
          <Icon name="date" size={17} />
          {fmt(now)} {now.getFullYear()}
        </span>
        <div>
          {notices.admin && (
            <Link className="adminLink" href="/admin">
              Admin
            </Link>
          )}
          <Alerts uid={user.id}/>
          <Link href="/profile" aria-label="My profile" className="avatar">
            {model.profile.photo ? (
              <img alt="" src={model.profile.photo} />
            ) : (
              first[0] || "U"
            )}
          </Link>
          <span className="account">{user.email}</span>
          <button
            title="Sign out"
            aria-label="Sign out"
            disabled={busy}
            onClick={signOut}
          >
            <Icon name="out" />
          </button>
        </div>
      </div>
      {path === "/library" ? (
        <Library />
      ) : path === "/admin" ? (
        <Admin board={notices} />
      ) : path === "/journey" || path === "/profile" ? (
        model.status ? (
          <p role="status">{model.status}</p>
        ) : path === "/profile" ? (
          <ProfileEditor model={model} />
        ) : (
          <Journey model={model} today={today} />
        )
      ) : (
        <>
          <section className={dashboard ? "hero" : "intro"}>
            <div>
              {dashboard && <p className="eyebrow">USK · Study dashboard</p>}
              <h1>
                {dashboard
                  ? "Welcome back" + (first ? ", " + first : "") + "!"
                  : calendar
                    ? "Study calendar"
                    : "My tasks"}
              </h1>
              {tasks && (
                <p>
                  {dashboard
                    ? due
                      ? "You have " +
                        due +
                        " open " +
                        (due === 1 ? "task" : "tasks") +
                        " due today."
                      : list.length
                        ? "No open tasks due today."
                        : "Plan your first study session."
                    : calendar
                      ? "Choose a day to see its deadlines."
                      : "Plan your study sessions and track deadlines."}
                </p>
              )}
            </div>
            <button
              className="action"
              disabled={busy || !tasks || !!draft}
              onClick={() => edit()}
            >
              <Icon name="plus" />
              Add task
            </button>
          </section>
          {dashboard && <Link href="/interview" style={{display:"flex",alignItems:"center",justifyContent:"space-between",background:"var(--soft)",color:"var(--green)",borderRadius:16,padding:"16px 20px",fontWeight:700,marginTop:16}}>USK Mock Interview · English <Icon name="right"/></Link>}
          {dashboard && <Updates board={notices} />}
          {dashboard && <Countdown model={model} today={today} />}
          {(dashboard || path === "/todos") && (
            <Assigned model={assignments} today={today} />
          )}
          <div className="workspace">
            <section className="panel work">
              {calendar && (
                <div className="month">
                  <div className="row">
                    <h2>
                      {selected.toLocaleDateString("en-GB", {
                        month: "long",
                        year: "numeric",
                      })}
                    </h2>
                    <div className="flex items-center">
                      <button
                        aria-label="Previous month"
                        onClick={() => selectDay(dateKey(0))}
                      >
                        <Icon name="left" />
                      </button>
                      <button onClick={() => selectDay(today)}>Today</button>
                      <button
                        aria-label="Next month"
                        onClick={() =>
                          selectDay(
                            dateKey(new Date(year, month + 1, 0).getDate() + 1),
                          )
                        }
                      >
                        <Icon name="right" />
                      </button>
                    </div>
                  </div>
                  <div className="days">
                    {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(
                      (d) => (
                        <span key={d}>{d}</span>
                      ),
                    )}
                    {Array.from(
                      { length: new Date(year, month + 1, 0).getDate() },
                      (_, i) => {
                        const key = dateKey(i + 1),
                          events =
                            assignments.tasks.filter((t) => t.deadline === key)
                              .length +
                            notices.items.filter(
                              (n) => n.published && n.event_date === key,
                            ).length,
                          count = list.filter((t) =>
                            localDate(new Date(t.due_at)).startsWith(key),
                          ).length;
                        return (
                          <button
                            key={key}
                            aria-label={
                              key +
                              " · " +
                              count +
                              " tasks" +
                              (events ? " · " + events + " events" : "")
                            }
                            aria-pressed={day === key}
                            className={today === key ? "current" : ""}
                            style={
                              i === 0
                                ? {
                                    gridColumnStart:
                                      ((new Date(year, month, 1).getDay() + 6) %
                                        7) +
                                      1,
                                  }
                                : undefined
                            }
                            onClick={() => selectDay(key)}
                          >
                            {i + 1}
                            {(events > 0 || count > 0) && <i />}
                          </button>
                        );
                      },
                    )}
                  </div>
                </div>
              )}
              {calendar && (
                <Assigned model={assignments} today={today} day={day} />
              )}
              {calendar && <Updates board={notices} day={day} />}
              <div className="row">
                <h2>
                  {calendar
                    ? fmt(selected)
                    : dashboard
                      ? "Study tasks"
                      : "Task list"}{" "}
                  <small>{visible.length}</small>
                </h2>
                {dashboard && (
                  <Link href="/todos">
                    View all <Icon name="right" size={16} />
                  </Link>
                )}
              </div>
              {draft && (
                <form
                  ref={formRef}
                  onSubmit={submit}
                  className="mt-4 grid gap-4 rounded-2xl bg-slate-50 p-4 dark:bg-slate-800"
                >
                  <label>
                    <span className="label">Task name</span>
                    <input
                      className="field"
                      required
                      maxLength={160}
                      placeholder="Practice an interview answer"
                      value={draft.title}
                      onChange={(e) =>
                        setDraft({ ...draft, title: e.target.value })
                      }
                    />
                  </label>
                  <div className="grid gap-3 lg:grid-cols-2">
                    <label className="min-w-0">
                      <span className="label">Subject</span>
                      <select
                        className="field"
                        value={draft.category}
                        onChange={(e) =>
                          setDraft({ ...draft, category: e.target.value })
                        }
                      >
                        {subjects.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </label>
                    <label className="min-w-0">
                      <span className="label">Due date and time (local)</span>
                      <input
                        type="datetime-local"
                        required
                        className="field min-w-0 appearance-none"
                        value={draft.due_at}
                        onChange={(e) =>
                          setDraft({ ...draft, due_at: e.target.value })
                        }
                      />
                    </label>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={busy}
                      onClick={() => {
                        setDraft(null);
                        setError("");
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      className="btn-primary"
                      disabled={busy || !draft.title.trim()}
                    >
                      {busy
                        ? "Saving…"
                        : draft.id
                          ? "Save changes"
                          : "Create task"}
                    </button>
                  </div>
                </form>
              )}
              {error && (
                <p
                  role="alert"
                  className="mt-4 text-sm text-red-600 dark:text-red-300"
                >
                  {error}{" "}
                  {!tasks && (
                    <button
                      className="underline"
                      onClick={() => {
                        setError("");
                        setReload((n) => n + 1);
                      }}
                    >
                      Retry
                    </button>
                  )}
                </p>
              )}
              {!tasks && !error && <p className="mt-4">Loading tasks…</p>}
              {tasks && (
                <>
                  <div className="controls">
                    <div className="tabs">
                      {(calendar
                        ? ["All", "Open", "Done"]
                        : ["All", "Today", "Open", "Done"]
                      ).map((f) => (
                        <button
                          key={f}
                          aria-pressed={filter === f}
                          onClick={() => setFilter(f)}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                    <label className="finder">
                      <Icon name="search" size={17} />
                      <input
                        type="search"
                        aria-label="Search tasks"
                        placeholder="Search tasks"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                    </label>
                  </div>
                  {subject && (
                    <button className="chip" onClick={() => setSubject("")}>
                      {subject} ×
                    </button>
                  )}
                  {!visible.length && !draft && (
                    <div className="empty">
                      <span>
                        <Icon name="book" size={29} />
                      </span>
                      <h3>
                        {list.length
                          ? "No tasks in this view."
                          : "Your study plan starts here"}
                      </h3>
                      {list.length ? (
                        <button
                          onClick={() => {
                            setFilter("All");
                            setQuery("");
                            setSubject("");
                            if (calendar) edit();
                          }}
                        >
                          {calendar
                            ? "Add a task for this day"
                            : "Clear filters"}
                        </button>
                      ) : (
                        <>
                          <p>Add your first task to start tracking progress.</p>
                          <button onClick={() => edit()}>
                            + Create first task
                          </button>
                        </>
                      )}
                    </div>
                  )}
                  <ul>
                    {visible.map((t) => {
                      const d = new Date(t.due_at);
                      return (
                        <li
                          key={t.id}
                          className={t.completed ? "finished" : ""}
                        >
                          <label>
                            <input
                              type="checkbox"
                              aria-label={"Complete " + t.title}
                              checked={t.completed}
                              disabled={busy || !!draft}
                              onChange={() => change(t, "toggle")}
                            />
                            <span>
                              <strong>{t.title}</strong>
                              <span className="info">
                                <span>
                                  <i
                                    className={
                                      colors[subjects.indexOf(t.category)]
                                    }
                                  />
                                  {t.category}
                                </span>
                                <time
                                  className={overdue(t) ? "late" : ""}
                                  dateTime={t.due_at}
                                >
                                  <Icon name="time" size={14} />
                                  {overdue(t) ? "Overdue · " : ""}
                                  {isToday(t)
                                    ? "Today"
                                    : d.toLocaleDateString("en-GB", {
                                        day: "numeric",
                                        month: "short",
                                        year:
                                          d.getFullYear() !== now.getFullYear()
                                            ? "numeric"
                                            : undefined,
                                      })}
                                  ,{" "}
                                  {d.toLocaleTimeString("en-GB", {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </time>
                              </span>
                            </span>
                          </label>
                          <button
                            title="Edit"
                            aria-label="Edit"
                            disabled={busy || !!draft}
                            onClick={() => edit(t)}
                          >
                            <Icon name="edit" size={17} />
                          </button>
                          <button
                            title="Delete"
                            aria-label="Delete"
                            disabled={busy || !!draft}
                            onClick={() => change(t, "remove")}
                          >
                            <Icon name="trash" size={17} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </section>
            {tasks && (
              <aside>
                <section className="panel">
                  <h2>Overall progress</h2>
                  <div className="stats">
                    <div
                      className="progressDisc"
                      style={{
                        background:
                          "conic-gradient(var(--green) " +
                          percent +
                          "%,var(--edge) 0)",
                      }}
                    >
                      <b>{percent}%</b>
                    </div>
                    <div aria-live="polite">
                      {[
                        ["Completed", done],
                        ["Open", list.length - done],
                        ["Overdue", late],
                      ].map(([title, n]) => (
                        <div className="metric" key={title}>
                          <span>{title}</span>
                          <b>{n}</b>
                        </div>
                      ))}
                    </div>
                  </div>
                  <small>
                    {done} of {list.length} tasks complete
                  </small>
                </section>
                <section className="panel subjects">
                  <h2>By subject</h2>
                  {subjects.map((s, i) => {
                    const group = list.filter((t) => t.category === s),
                      n = group.filter((t) => t.completed).length;
                    return (
                      <button
                        key={s}
                        aria-pressed={subject === s}
                        onClick={() => {
                          setSubject(subject === s ? "" : s);
                          setQuery("");
                          setFilter("All");
                          document
                            .querySelector(".work")
                            ?.scrollIntoView({ block: "nearest" });
                        }}
                      >
                        <i className={colors[i]} />
                        {s}
                        <small>
                          {n} / {group.length}
                        </small>
                      </button>
                    );
                  })}
                </section>
              </aside>
            )}
          </div>
        </>
      )}{" "}
    </div>
  );
}
