"use client";
import Link from "next/link";
import { useEffect, useState, useRef } from "react";
import { useTheme } from "./ThemeProvider";
import { Icon } from "./Icons";
import css from "./HomeHub.module.css";

const spaces = [
  {
    name: "IMBA",
    tag: "Learn & Grow",
    th: "เตรียมสัมภาษณ์เข้า USK วางแผนอ่านหนังสือ และติดตามงานของคุณ",
    en: "Prepare for your USK interview, plan study sessions and track your tasks.",
  },
  {
    name: "RABBANI",
    tag: "Faith & Character",
    th: "ทบทวนอัลกุรอาน เรียนรู้ศาสนา และบันทึกการพัฒนาตนเอง",
    en: "Review the Qur’an, study Islam and reflect on your personal growth.",
    plans: [
      [
        "ตารางท่องจำและทบทวน",
        "บทเรียนพร้อมแหล่งอ้างอิงและผู้ตรวจทาน",
        "บันทึกมุหาสะบะห์ส่วนตัว",
      ],
      [
        "Memorisation and review schedule",
        "Lessons with sources and reviewers",
        "Private reflection journal",
      ],
    ],
  },
  {
    name: "BTM",
    tag: "Finance & Responsibility",
    th: "ฝึกวางแผนออมเงิน จดรายรับรายจ่าย และเรียนรู้การเงินอิสลาม",
    en: "Set savings goals, track daily spending and explore Islamic finance.",
    plans: [
      ["สมุดรายรับรายจ่ายส่วนตัว", "เป้าหมายเงินออม", "บทเรียนเรื่องซะกาตและริบา"],
      [
        "Personal spending journal",
        "Savings goals",
        "Lessons on zakat and riba",
      ],
    ],
  },
];
import { collection, reading, today, Source } from "./Hadith";
import { createClient } from "@/lib/supabase";
import { Alerts } from "./Alerts";

type Notice = { title: string; body: string; id: string };
function hijri(day: string) {
  try {
    const fmt = new Intl.DateTimeFormat("en-US-u-ca-islamic-umalqura", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Bangkok",
    });
    return fmt.resolvedOptions().calendar.startsWith("islamic")
      ? " · " + fmt.format(new Date(day))
      : "";
  } catch {
    return "";
  }
}
export default function HomeHub() {
  const [en, set] = useState(false),
    [day, date] = useState(""),
    [special, pick] = useState<{ day: string; id: number }>(),
    [uid, user] = useState(""),
    [name, greet] = useState(""),
    [notes, announce] = useState<Notice[]>([]),
    [panel, open] = useState(""),
    [q, search] = useState(""),
    [saved, save] = useState<number[]>([]),
    [error, warn] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const { theme, toggleTheme } = useTheme();
  const t = (th: string, eng: string) => (en ? eng : th);
  const key = "insan-favorites-" + (uid || "guest");
  useEffect(() => {
    try {
      set(localStorage.getItem("insan-lang") === "en");
    } catch {}
    const refresh = () => date(today());
    refresh();
    const timer = setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    const db = createClient();
    const { data } = db.auth.onAuthStateChange((_, session) => {
      user(session?.user.id || "");
      const first =
        session?.user.email?.split("@")[0].split(/[._+0-9-]/)[0] || "";
      greet(first.charAt(0).toUpperCase() + first.slice(1));
    });
    return () => {
      clearInterval(timer);
      data.subscription.unsubscribe();
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  useEffect(() => {
    let active = true;
    try {
      const list = JSON.parse(localStorage.getItem(key) || "[]");
      save(
        collection
          .filter((x) => Array.isArray(list) && list.includes(x.id))
          .map((x) => x.id),
      );
    } catch {
      save([]);
    }
    announce([]);
    if (!uid) return;
    const db = createClient();
    db.from("study_profiles")
      .select("nickname")
      .eq("user_id", uid)
      .maybeSingle()
      .then(({ data }) => {
        if (active && data?.nickname) greet(data.nickname);
      });
    db.from("usk_notices")
      .select("id,title,body")
      .eq("published", true)
      .order("created_at", { ascending: false })
      .limit(20)
      .then(({ data }) => {
        if (active) announce(data || []);
      });
    return () => {
      active = false;
    };
  }, [key, uid, day]);
  useEffect(() => {
    if (!day) return;
    let active = true;
    const load = () => {
      if (!document.hidden)
        createClient()
          .from("insan_hadith_days")
          .select("number")
          .eq("day", day)
          .maybeSingle()
          .then(({ data, error }) => {
            if (active && !error) pick({ day, id: data?.number });
          });
    };
    load();
    window.addEventListener("focus", load);
    const timer = setInterval(load, 300000);
    return () => {
      active = false;
      window.removeEventListener("focus", load);
      clearInterval(timer);
    };
  }, [day]);
  useEffect(() => {
    if (panel) {
      dialog.current?.showModal();
      dialog.current?.scrollTo(0, 0);
    }
  }, [panel]);
  function show(id: string) {
    search("");
    warn("");
    open(id);
  }
  const h = reading(
    day || "2026-12-24",
    special?.day === day ? special?.id : undefined,
  );
  const bookmark = (id: number) => (
    <button
      className={css.mark}
      aria-label={t("บันทึกฮะดีษบนอุปกรณ์นี้", "Bookmark on this device")}
      aria-pressed={saved.includes(id)}
      onClick={() => {
        const next = saved.includes(id)
          ? saved.filter((n) => n !== id)
          : [...saved, id];
        try {
          localStorage.setItem(key, JSON.stringify(next));
          save(next);
          warn("");
        } catch {
          warn(t("บันทึกบนเครื่องนี้ไม่ได้", "Cannot save on this device"));
        }
      }}
    >
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
        fill={saved.includes(id) ? "currentColor" : "none"}
      >
        <path d="M5 21V5Q5 3 7 3H17Q19 3 19 5V21L12 16Z" />
      </svg>
    </button>
  );
  const pages = [
    ["USK Mock Interview", "/interview", "สัมภาษณ์ speaking"],
    ["USK Preparation", "/dashboard", "แดชบอร์ด"],
    ["Study Tasks", "/todos", "งาน"],
    ["Calendar", "/calendar", "ปฏิทิน"],
    ["Journey", "/journey", "เป้าหมาย"],
    ["Library", "/library", "คลังบทเรียน"],
  ];
  const space = spaces.find((s) => s.name === panel);
  const detail = collection.find((x) => String(x.id) === panel);
  const links = (list: string[][]) =>
    list.map(([label, to]) =>
      to.startsWith("/") ? (
        <Link className={css.item} key={to} href={to}>
          {label}
          <Icon name="right" />
        </Link>
      ) : (
        <button className={css.item} key={to} onClick={() => show(to)}>
          {label}
          <Icon name="right" />
        </button>
      ),
    );
  const results = [
    ...spaces.map((x) => [x.name, x.name, x.en + x.th + x.tag]),
    ...pages,
    ...collection.map((x) => [
      t(x.th, x.en),
      String(x.id),
      "ฮะดีษ hadith " + x.en + x.th + x.ar,
    ]),
    ...notes.map((x) => [x.title, "notice" + x.id, x.body]),
  ].filter((x) => x.join(" ").toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <main className={css.home} lang={en ? "en" : "th"}>
      <div className={css.bar}>
        <div className={css.top}>
          <strong>
            <svg width="36" viewBox="0 0 40 40" aria-hidden>
              <path fill="#009b80" d="M2 4 20 13V37L2 28Z" />
              <path fill="#61d6b6" d="M38 4 20 13V37L38 28Z" />
            </svg>
            INSAN
          </strong>
          <button
            className={css.find}
            onClick={() => show("search")}
            aria-label={t("ค้นหาทุกพื้นที่", "Search all spaces")}
          >
            <Icon name="search" size={22} />
            <span>{t("ค้นหาทุกพื้นที่", "Search all spaces")}</span>
          </button>
          <button
            aria-label={t("สลับโหมดสี", "Switch theme")}
            onClick={toggleTheme}
          >
            <Icon name={theme === "dark" ? "sun" : "moon"} size={23} />
          </button>
          {uid ? (
            <div className={"planner " + css.alerts}>
              <Alerts key={uid} uid={uid} />
            </div>
          ) : (
            <Link href="/login" aria-label="Notifications">
              <svg
                width="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="M18 9a6 6 0 0 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8M10 21h4" />
              </svg>
            </Link>
          )}
          <button
            aria-label="Profile"
            className={css.avatar}
            onClick={() => show("profile")}
          >
            {name[0] || <Icon name="person" />}
          </button>
        </div>
      </div>
      <section className={css.content}>
        <h1>Assalamu Alaikum{name ? ", " + name : ""}!</h1>
        <div className={css.date}>
          <Icon name="date" />
          {day &&
            new Date(day).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric",
              timeZone: "Asia/Bangkok",
            }) + hijri(day)}
        </div>
        <div className={css.daily}>
          <button className={css.quote} onClick={() => show(String(h.id))}>
            <span aria-hidden>“</span>
            <div>
              <small>
                <b>{t("ฮะดีษประจำวัน", "Daily Hadith")}</b> Sahih al-Bukhari{" "}
                {h.id}
              </small>
              <p>{t(h.th, h.en)}</p>
            </div>
          </button>
          {bookmark(h.id)}
        </div>
        {error && !panel && <p role="alert">{error}</p>}
        <div className={css.grid}>
          {spaces.map((s, i) => (
            <button
              key={s.name}
              className={css.card}
              onClick={() => show(s.name)}
            >
              <div className={css.art} aria-hidden />
              <div className={css.label}>
                {s.name}
                <i>→</i>
              </div>
              <div className={css.tag}>{s.tag}</div>
            </button>
          ))}
        </div>
        <button className={css.notice} onClick={() => show("notices")}>
          <Icon name="book" size={22} />
          <b>{t("ประกาศ", "News")}</b>
          <span>
            {notes[0]?.title || t("ยินดีต้อนรับสู่ INSAN", "Welcome to INSAN")}
          </span>
          <Icon name="right" />
        </button>
      </section>
      <dialog ref={dialog} className={css.dialog} onClose={() => open("")}>
        <button
          aria-label="Close"
          className={css.close}
          onClick={() => dialog.current?.close()}
        >
          ×
        </button>
        {panel === "profile" && (
          <>
            <h2>{name || "INSAN"}</h2>
            {links([
              [
                uid ? t("โปรไฟล์", "Profile") : t("เข้าสู่ระบบ", "Sign in"),
                uid ? "/profile" : "/login",
              ],
              [t("ฮะดีษที่บันทึกไว้", "Saved hadiths"), "saved"],
            ])}
            <button
              className={css.item}
              onClick={() => {
                set(!en);
                try {
                  localStorage.setItem("insan-lang", en ? "th" : "en");
                } catch {}
              }}
            >
              {en ? "ไทย" : "English"}
            </button>
          </>
        )}
        {panel === "search" && (
          <>
            <h2>{t("ค้นหาทุกพื้นที่", "Search all spaces")}</h2>
            <input
              autoFocus
              type="search"
              value={q}
              onChange={(e) => search(e.target.value)}
              placeholder={t(
                "ค้นหาเมนู ฮะดีษ และประกาศ",
                "Search navigation, hadiths and news",
              )}
            />
            {results.length ? links(results) : t("ไม่พบผลลัพธ์", "No results")}
          </>
        )}
        {space && (
          <>
            <h2>{space.name}</h2>
            <p>{t(space.th, space.en)}</p>
            {space.plans ? (
              <>
                <h3>{t("แผนพัฒนา", "Planned")}</h3>
                {space.plans[en ? 1 : 0].map((x) => (
                  <p key={x}>• {x}</p>
                ))}
              </>
            ) : (
              links(pages)
            )}
          </>
        )}
        {panel === "saved" && (
          <>
            <h2>{t("ฮะดีษที่บันทึกไว้", "Saved hadiths")}</h2>
            <p>{t("เก็บไว้ในเบราว์เซอร์นี้เท่านั้น", "Stored only in this browser")}</p>
            {saved.length
              ? links(
                  collection
                    .filter((x) => saved.includes(x.id))
                    .map((x) => [t(x.th, x.en), String(x.id)]),
                )
              : t("ยังไม่มีรายการ", "No bookmarks yet")}
          </>
        )}
        {detail && (
          <>
            <h2>{t("ฮะดีษ", "Hadith")}</h2>
            <div className={css.ref}>
              <Source id={detail.id} />
              {bookmark(detail.id)}
            </div>
            <p className={css.ar} lang="ar" dir="rtl">
              {detail.ar}
            </p>
            <p>{t(detail.th, detail.en)}</p>
            <small>
              {t(
                "คำแปลความหมายเฉพาะข้อความที่ยกมา",
                "Meaning of the quoted passage",
              )}
            </small>
            <h3>{t("ชวนคิดวันนี้", "Reflection")}</h3>
            <p>{t(detail.idea, detail.tip)}</p>
            {links([[t("ฮะดีษที่บันทึกไว้", "Saved hadiths"), "saved"]])}
          </>
        )}
        {panel.startsWith("notice") && (
          <>
            <h2>{t("ประกาศ", "Announcements")}</h2>
            {!notes.length && <p>{t("ยินดีต้อนรับสู่ INSAN", "Welcome to INSAN")}</p>}
            {notes
              .filter((n) => panel === "notices" || panel === "notice" + n.id)
              .map((n) => (
                <article key={n.id}>
                  <h3>{n.title}</h3>
                  <p>{n.body}</p>
                </article>
              ))}
            {links([[t("ดูในแดชบอร์ด", "Open dashboard"), "/dashboard"]])}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </dialog>
    </main>
  );
}
