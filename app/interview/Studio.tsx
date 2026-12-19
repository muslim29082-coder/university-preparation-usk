"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icons";
import { sets, tips } from "./questions";
import s from "./studio.module.css";
type Answer = { seconds: number; note: string; url: string; checked: boolean };
function stop(stream?: MediaStream | null) {
  stream?.getTracks().forEach((t) => t.stop());
}
function clock(n: number) {
  return Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
}
function review(note: string) {
  return tips.map(([pattern, better, why]) => {
    const match = note.match(pattern);
    return match ? (
      <p className={s.fix} key={better}>
        <del>{match[0]}</del> → <strong>{better}</strong> · {why}
      </p>
    ) : null;
  });
}
export default function Studio() {
  const [set, select] = useState(0),
    [limit, duration] = useState(60),
    [i, index] = useState(0);
  const [phase, show] = useState<
    "setup" | "ready" | "waiting" | "active" | "saving" | "review" | "done"
  >("setup");
  const [left, time] = useState(60),
    [answers, save] = useState<Answer[]>([]),
    [note, write] = useState(""),
    [url, clip] = useState(""),
    [error, warn] = useState(""),
    [checked, mark] = useState(false),
    [camera, view] = useState(false),
    [mic, record] = useState(false);
  const preview = useRef<HTMLVideoElement>(null),
    video = useRef<MediaStream | null>(null),
    rec = useRef<MediaRecorder | null>(null),
    deadline = useRef(0),
    alive = useRef(false),
    urls = useRef(new Set<string>()),
    request = useRef(0),
    cameraId = useRef(0);
  const items = sets[set].items,
    [topic, q, tip, example] = items[i];
  function clear() {
    urls.current.forEach((u) => URL.revokeObjectURL(u));
    urls.current.clear();
  }
  function closeCamera() {
    cameraId.current++;
    stop(video.current);
    video.current = null;
    view(false);
  }
  function silence() {
    window.speechSynthesis?.cancel();
  }
  function ask(question: string) {
    silence();
    if (!window.speechSynthesis) {
      warn("Voice unavailable. Read the question on screen.");
      return;
    }
    const voice = new SpeechSynthesisUtterance(question);
    voice.lang = "en-US";
    voice.rate = 0.9;
    voice.onerror = (e) => {
      if (!["canceled", "interrupted"].includes(e.error))
        warn("Voice unavailable. Read the question on screen.");
    };
    speechSynthesis.speak(voice);
  }
  function finish() {
    if (!deadline.current) return;
    time(Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000)));
    deadline.current = 0;
    const r = rec.current;
    if (r && r.state !== "inactive") {
      show("saving");
      r.stop();
      stop(r.stream);
    } else show("review");
  }
  useEffect(() => {
    alive.current = true;
    function hide() {
      if (document.hidden) {
        closeCamera();
        silence();
        if (deadline.current) finish();
        request.current++;
        show((p) => (p === "waiting" ? "ready" : p));
      }
    }
    document.addEventListener("visibilitychange", hide);
    return () => {
      alive.current = false;
      request.current++;
      cameraId.current++;
      document.removeEventListener("visibilitychange", hide);
      silence();
      stop(video.current);
      stop(rec.current?.stream);
      clear();
    };
  }, []);
  useEffect(() => {
    if (phase !== "active") return;
    const timer = setInterval(() => {
      if (!deadline.current) return;
      const n = Math.ceil((deadline.current - Date.now()) / 1000);
      if (n <= 0) finish();
      else time(n);
    }, 200);
    return () => clearInterval(timer);
  }, [phase]);
  async function toggle() {
    if (camera) {
      closeCamera();
      return;
    }
    const id = ++cameraId.current;
    warn("");
    try {
      const feed = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: false,
      });
      if (id !== cameraId.current || !preview.current) {
        stop(feed);
        return;
      }
      video.current = feed;
      preview.current.srcObject = feed;
      view(true);
    } catch {
      warn("Camera unavailable. You can continue without video.");
    }
  }
  async function begin(audio: boolean) {
    silence();
    warn("");
    record(audio);
    const id = ++request.current;
    if (audio) {
      show("waiting");
      let stream: MediaStream | undefined;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (request.current !== id) {
          stop(stream);
          return;
        }
        const r = new MediaRecorder(stream),
          parts: Blob[] = [];
        rec.current = r;
        r.ondataavailable = (e) => {
          if (e.data.size) parts.push(e.data);
        };
        r.onerror = () => {
          warn("Recording failed. Try again or type your answer.");
          finish();
        };
        r.onstop = () => {
          stop(r.stream);
          rec.current = null;
          if (!alive.current || id !== request.current) return;
          if (deadline.current) {
            time(
              Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000)),
            );
            deadline.current = 0;
          }
          if (parts.length) {
            const u = URL.createObjectURL(
              new Blob(parts, { type: parts[0].type || r.mimeType }),
            );
            urls.current.add(u);
            clip(u);
          } else warn("No audio captured. Try again or use the timer alone.");
          show("review");
        };
        r.start();
      } catch {
        stop(stream);
        rec.current = null;
        if (id === request.current) {
          warn(
            "Microphone unavailable. Allow microphone access or choose Timer only.",
          );
          show("ready");
        }
        return;
      }
    }
    deadline.current = Date.now() + limit * 1000;
    show("active");
  }
  function ready(n: number) {
    index(n);
    write("");
    clip("");
    mark(false);
    time(limit);
    warn("");
    show("ready");
    ask(items[n][1]);
    window.scrollTo(0, 0);
  }
  function next() {
    save([...answers, { seconds: limit - left, note, url, checked }]);
    if (i + 1 === items.length) {
      closeCamera();
      show("done");
      window.scrollTo(0, 0);
    } else ready(i + 1);
  }
  function reset() {
    clear();
    closeCamera();
    silence();
    save([]);
    clip("");
    write("");
    warn("");
    index(0);
    show("setup");
    window.scrollTo(0, 0);
  }
  return (
    <main className={s.shell} lang="en">
      <header>
        <Link href="/">
          <Icon name="left" /> INSAN
        </Link>
        <b>
          IMBA <span>/</span> Speaking
        </b>
        <Link href="/dashboard">
          Dashboard <Icon name="right" />
        </Link>
      </header>
      {phase === "setup" ? (
        <>
          <section className={s.hero}>
            <small>USK · MEDICINE</small>
            <h1>Mock interview</h1>
            <p>
              Practise speaking in English for your medical school interview at
              Universitas Syiah Kuala.
            </p>
          </section>
          <div className={s.panel}>
            <h2>Choose your interview</h2>
            <div className={s.choices}>
              {sets.map((a, n) => (
                <button
                  key={n}
                  aria-pressed={set === n}
                  onClick={() => select(n)}
                >
                  <Icon name={n ? "route" : "person"} size={25} />
                  <strong>{a.title}</strong>
                  <span>
                    {n
                      ? "Privacy, teamwork and integrity"
                      : "Your story, motivation and goals"}
                  </span>
                </button>
              ))}
            </div>
            <h3>Time per answer</h3>
            <div className={s.line}>
              {[30, 60, 90].map((n) => (
                <button
                  key={n}
                  aria-pressed={limit === n}
                  onClick={() => duration(n)}
                >
                  {n} sec
                </button>
              ))}
            </div>
            <div className={s.line}>
              <button className={s.go} onClick={() => ready(0)}>
                Start interview <Icon name="right" />
              </button>
              <span>5 questions · English</span>
            </div>
            <p>
              Original practice questions, not official USK questions. Camera
              and microphone are optional. Audio and notes stay on this page and
              are cleared when you leave or restart. Avoid personal or patient
              details.
            </p>
          </div>
        </>
      ) : phase === "done" ? (
        <div className={s.panel}>
          <small>SESSION REVIEW</small>
          <h1>Interview complete</h1>
          <p>
            {answers.length} questions reviewed ·{" "}
            {clock(answers.reduce((a, b) => a + b.seconds, 0))} answer time ·{" "}
            {answers.filter((a) => a.checked).length} marked confident
          </p>
          {answers.map((a, n) => (
            <details key={n}>
              <summary>
                {n + 1}. {items[n][0]} · {clock(a.seconds)}{" "}
                {a.checked ? "✓" : "· Practise again"}
              </summary>
              <h3>{items[n][1]}</h3>
              {a.url && <audio controls src={a.url} />}
              <p>{a.note || "No notes"}</p>
              {review(a.note)}
              <p>{items[n][2]}</p>
            </details>
          ))}
          <div className={s.line}>
            <button className={s.go} onClick={reset}>
              Clear & start over
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className={s.line}>
            <small>
              QUESTION {i + 1} OF {items.length} · {topic}
            </small>
            <progress value={i + 1} max={items.length} />
          </div>
          <div className={s.stage}>
            <video hidden={!camera} ref={preview} muted playsInline autoPlay />
            {!camera && (
              <div className={s.wave} aria-hidden="true">
                {[15, 28, 48, 21, 62, 84, 39, 54, 24, 38, 14].map((h, n) => (
                  <i key={n} style={{ height: h }} />
                ))}
              </div>
            )}
            <button onClick={toggle}>
              {camera ? "Camera off" : "Camera on"}
            </button>
            <strong
              role="timer"
              style={{
                background:
                  "conic-gradient(#67ead0 " +
                  (left / limit) * 360 +
                  "deg,#46566a 0)",
              }}
            >
              <span>{clock(left)}</span>
            </strong>
            <b>
              {phase === "active"
                ? mic
                  ? "● Recording audio"
                  : "Timer only"
                : phase === "review"
                  ? "Review"
                  : phase === "ready"
                    ? "Interviewer"
                    : "Please wait"}
            </b>
          </div>
          <div className={s.panel}>
            <h2 aria-live="polite">{q}</h2>
            {error && <p role="alert">{error}</p>}
            {phase === "ready" && (
              <>
                <div className={s.line}>
                  <button className={s.go} onClick={() => begin(true)}>
                    Record answer
                  </button>
                  <button onClick={() => begin(false)}>Timer only</button>
                  <button onClick={() => ask(q)}>Replay question</button>
                </div>
                <p>
                  Start when ready. Switching apps ends this answer and turns
                  off the camera.
                </p>
              </>
            )}
            {phase === "waiting" && (
              <button
                onClick={() => {
                  request.current++;
                  show("ready");
                }}
              >
                Cancel microphone request
              </button>
            )}
            {phase === "saving" && <p>Preparing playback…</p>}
            {phase === "active" && (
              <div className={s.line}>
                <button className={s.go} onClick={finish}>
                  Finish answer
                </button>
              </div>
            )}
            {phase === "review" && (
              <>
                {url && <audio aria-label="Your answer" controls src={url} />}
                <h3>Listen back · {clock(limit - left)} used</h3>
                <p>{tip}</p>
                <p>
                  <strong>Try opening with </strong>“{example}”
                </p>
              </>
            )}
            {(phase === "active" || phase === "review") && (
              <>
                <label>
                  Type your answer or notes (optional)
                  <textarea
                    rows={3}
                    maxLength={3000}
                    value={note}
                    onChange={(e) => write(e.target.value)}
                    placeholder="I would…"
                  />
                </label>
                {phase === "review" && (
                  <>
                    {note.trim() && (
                      <>
                        <p>
                          {note.trim().split(/\s+/).length} words · Basic phrase
                          checks on typed text only
                        </p>
                        {review(note)}
                      </>
                    )}
                    <label>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => mark(e.target.checked)}
                      />{" "}
                      I feel confident about this answer
                    </label>
                    <div className={s.line}>
                      <button className={s.go} onClick={next}>
                        {i + 1 === items.length
                          ? "See summary"
                          : "Next question"}{" "}
                        <Icon name="right" />
                      </button>
                      <button
                        onClick={() => {
                          if (url) {
                            URL.revokeObjectURL(url);
                            urls.current.delete(url);
                          }
                          ready(i);
                        }}
                      >
                        Discard & retry
                      </button>
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        </>
      )}
    </main>
  );
}
