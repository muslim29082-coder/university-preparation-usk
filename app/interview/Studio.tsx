"use client";
import { EnglishAI } from "./EnglishAI";
import { useEffect, useRef, useState } from "react";
import { Coach, probe, useSpeech, Progress } from "./Coach";
import { useHistory } from "./History";
import Link from "next/link";
import { Icon } from "@/components/Icons";
import { sets, tips } from "./questions";
import s from "./studio.module.css";
type Answer = {
  question: string;
  topic: string;
  tip: string;
  seconds: number;
  note: string;
  url: string;
  filename: string;
  filmed: boolean;
  checked: boolean;
};
function Playback({
  url,
  filename,
  filmed,
}: Pick<Answer, "url" | "filename" | "filmed">) {
  return (
    <>
      {filmed ? (
        <video
          aria-label="Your recorded answer"
          playsInline
          controls
          preload="metadata"
          src={url}
          style={{
            display: "block",
            width: "100%",
            maxHeight: "50vh",
            background: "#0e1d37",
            borderRadius: 16,
          }}
        />
      ) : (
        <audio aria-label="Your answer" controls src={url} />
      )}
      <p>
        <a
          href={url}
          download={filename}
          style={{ textDecoration: "underline", fontWeight: 700 }}
        >
          Download {filmed ? "video" : "audio"}
        </a>{" "}
        · Download a copy to your device.
      </p>
    </>
  );
}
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
    [filename, nameClip] = useState(""),
    [filmed, film] = useState(false),
    [mic, record] = useState(false);
  const preview = useRef<HTMLVideoElement>(null),
    video = useRef<MediaStream | null>(null),
    rec = useRef<MediaRecorder | null>(null),
    completeRecording = useRef<((partial: boolean) => void) | null>(null),
    playbackTimer = useRef<number | undefined>(undefined),
    deadline = useRef(0),
    alive = useRef(false),
    urls = useRef(new Set<string>()),
    request = useRef(0),
    cameraId = useRef(0);
  const [follow, extra] = useState("");
  const speech = useSpeech();
  const archive = useHistory();
  const items = sets[set].items;
  const [topic, q, tip, example] = follow
    ? [
        "Follow-up",
        follow,
        "Make one clear point, then explain it with a specific example.",
        "One example that comes to mind is…",
      ]
    : items[i];
  const [dictating, dictate] = useState(false);
  function transcribe() {
    silence();
    warn("");
    if (speech.start(write, finish)) {
      dictate(true);
      record(false);
      deadline.current = Date.now() + limit * 1000;
      show("active");
    }
  }

  function clear() {
    urls.current.forEach((u) => URL.revokeObjectURL(u));
    urls.current.clear();
  }
  function closeCamera() {
    cameraId.current++;
    stop(video.current);
    video.current = null;
    if (preview.current) preview.current.srcObject = null;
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
    speech.stop();
    const r = rec.current;
    if (r) {
      show("saving");
      // An interrupted capture can become inactive before its final events arrive.
      playbackTimer.current = window.setTimeout(() => {
        if (rec.current === r) completeRecording.current?.(true);
      }, 6000);
      try {
        if (r.state !== "inactive") r.stop();
      } catch {
        warn("Recording interrupted. Checking for available audio…");
      } finally {
        stop(r.stream);
      }
    } else show("review");
  }
  useEffect(() => {
    alive.current = true;
    function hide() {
      if (document.hidden) {
        if (deadline.current) finish();
        closeCamera();
        silence();
        if (!rec.current) request.current++;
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
      window.clearTimeout(playbackTimer.current);
      completeRecording.current = null;
      try {
        if (rec.current?.state === "recording") rec.current.stop();
      } catch {
        /* Still release all tracks on exit. */
      }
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
  async function begin(audio: boolean, withVideo = false) {
    silence();
    warn("");
    record(audio);
    film(withVideo);
    if (withVideo) closeCamera();
    const id = ++request.current;
    if (audio) {
      show("waiting");
      let stream: MediaStream | undefined;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: withVideo
            ? {
                facingMode: "user",
                width: { ideal: 640 },
                height: { ideal: 480 },
                frameRate: { ideal: 24 },
              }
            : false,
        });
        if (request.current !== id) {
          stop(stream);
          return;
        }
        if (withVideo && (!stream.getVideoTracks().length || !preview.current))
          throw Error();
        if (!stream.getAudioTracks().length) throw Error();
        const r = new MediaRecorder(
            stream,
            withVideo ? { videoBitsPerSecond: 1100000 } : {},
          ),
          parts: Blob[] = [];
        rec.current = r;
        r.ondataavailable = (e) => {
          if (e.data.size) parts.push(e.data);
        };
        stream.getTracks().forEach(
          (track) =>
            (track.onended = () => {
              if (alive.current && rec.current === r && deadline.current) {
                warn(
                  "Recording interrupted. Check playback before continuing.",
                );
                finish();
              }
            }),
        );
        r.onerror = () => {
          if (!alive.current || rec.current !== r) return;
          warn("Recording failed. Try again or type your answer.");
          finish();
        };
        const complete = (partial: boolean) => {
          if (!alive.current || id !== request.current || rec.current !== r)
            return;
          window.clearTimeout(playbackTimer.current);
          rec.current = null;
          completeRecording.current = null;
          r.ondataavailable = r.onerror = r.onstop = null;
          stop(r.stream);
          if (withVideo) closeCamera();
          if (partial || deadline.current)
            warn(
              "Recording interrupted. This clip may be incomplete. Check playback or retry.",
            );
          if (deadline.current) {
            time(
              Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000)),
            );
            deadline.current = 0;
          }
          try {
            if (parts.length) {
              const mime = parts[0].type || r.mimeType;
              const ext = mime.includes("mp4")
                ? withVideo
                  ? "mp4"
                  : "m4a"
                : mime.includes("ogg")
                  ? "ogg"
                  : "webm";
              nameClip(
                "USK-answer-" +
                  (answers.length + 1) +
                  "-" +
                  Date.now() +
                  "." +
                  ext,
              );
              const u = URL.createObjectURL(new Blob(parts, { type: mime }));
              urls.current.add(u);
              clip(u);
            } else
              warn("No recording captured. Try again or use the timer alone.");
          } catch {
            warn("Could not prepare playback. Retry or type your answer.");
          } finally {
            show("review");
          }
        };
        completeRecording.current = complete;
        r.onstop = () => complete(false);
        if (withVideo && preview.current) {
          video.current = stream;
          preview.current.muted = true;
          preview.current.srcObject = stream;
          view(true);
        }
        r.start(1000);
      } catch {
        stop(stream);
        if (id === request.current) {
          rec.current = null;
          completeRecording.current = null;
          if (withVideo) closeCamera();
          warn(
            withVideo
              ? "Camera or microphone unavailable. Allow both permissions or choose Audio only or Timer only."
              : "Microphone unavailable. Allow microphone access or choose Timer only.",
          );
          show("ready");
        }
        return;
      }
    }
    deadline.current = Date.now() + limit * 1000;
    show("active");
  }
  function ready(n: number, sub = "") {
    speech.abort();
    extra(sub);
    dictate(false);
    index(n);
    write("");
    clip("");
    film(false);
    nameClip("");
    mark(false);
    time(limit);
    warn("");
    show("ready");
    ask(sub || items[n][1]);
    window.scrollTo(0, 0);
  }
  function next(sub = "") {
    save([
      ...answers,
      {
        question: q,
        topic,
        tip,
        seconds: limit - left,
        note,
        url,
        filename,
        filmed,
        checked,
      },
    ]);
    if (sub) {
      ready(i, sub);
      return;
    }
    if (i + 1 === items.length) {
      closeCamera();
      show("done");
      window.scrollTo(0, 0);
    } else ready(i + 1);
  }
  function reset() {
    speech.abort();
    extra("");
    clear();
    closeCamera();
    silence();
    save([]);
    clip("");
    film(false);
    nameClip("");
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
              and microphone are optional. Clips stay on this page unless you
              save them to history or download them. Unsaved clips and notes are
              cleared on exit or restart. Avoid personal or patient details.
            </p>
            <Progress />
          </div>
          {archive.history}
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
          <Progress
            entry={{
              date: 0,
              count: answers.length,
              confident: answers.filter((a) => a.checked).length,
              seconds: answers.reduce((sum, a) => sum + a.seconds, 0),
              set,
            }}
          />
          {answers.map((a, n) => (
            <details key={n}>
              <summary>
                {n + 1}. {a.topic} · {clock(a.seconds)}{" "}
                {a.checked ? "✓" : "· Practise again"}
              </summary>
              <h3>{a.question}</h3>
              {a.url && (
                <>
                  <Playback {...a} />
                  {archive.button(a)}
                </>
              )}
              <p>{a.note || "No notes"}</p>
              {review(a.note)}
              <p>{a.tip}</p>
            </details>
          ))}
          <div className={s.line}>
            <button
              disabled={!!archive.pending}
              className={s.go}
              onClick={reset}
            >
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
          <div
            className={s.stage}
            hidden={phase === "review" && filmed}
            style={
              phase === "review" && filmed ? { display: "none" } : undefined
            }
          >
            <video hidden={!camera} ref={preview} muted playsInline autoPlay />
            {!camera && (
              <div className={s.wave} aria-hidden="true">
                {[15, 28, 48, 21, 62, 84, 39, 54, 24, 38, 14].map((h, n) => (
                  <i key={n} style={{ height: h }} />
                ))}
              </div>
            )}
            <button
              disabled={phase === "waiting" || (filmed && phase !== "ready")}
              onClick={toggle}
            >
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
                  ? filmed
                    ? "● Recording video + audio"
                    : "● Recording audio"
                  : dictating
                    ? "● Dictating"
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
            {speech.message && <p>{speech.message}</p>}
            {error && <p role="alert">{error}</p>}
            {phase === "ready" && (
              <>
                <div className={s.line}>
                  <button className={s.go} onClick={() => begin(true, true)}>
                    Video &amp; audio
                  </button>
                  <button onClick={() => begin(true)}>Audio only</button>
                  <button onClick={() => begin(false)}>Timer only</button>
                  <button onClick={() => ask(q)}>Replay question</button>
                </div>
                <p>
                  Only Video &amp; audio records your camera. Save your clip in
                  Review to keep it. Switching apps ends this answer and turns
                  off the camera.
                </p>
              </>
            )}
            {phase === "ready" &&
              (speech.supported ? (
                <section className={s.coach}>
                  <small>Optional · English dictation</small>
                  <p>
                    Your browser may send speech to its recognition service.
                    This mode produces editable text instead of a recording. The
                    timer starts when you tap. A pause may end dictation.
                  </p>
                  <button onClick={transcribe}>Speak &amp; transcribe</button>
                </section>
              ) : (
                <p>
                  For a transcript, choose Timer only and use the microphone on
                  your English keyboard.
                </p>
              ))}
            {phase === "waiting" && (
              <button
                onClick={() => {
                  request.current++;
                  show("ready");
                }}
              >
                Cancel permission request
              </button>
            )}
            {phase === "saving" && (
              <p>
                Preparing playback… If interrupted, we’ll try to open any
                available recording within 6 seconds.
              </p>
            )}
            {phase === "active" && (
              <div className={s.line}>
                <button className={s.go} onClick={finish}>
                  Finish answer
                </button>
              </div>
            )}
            {phase === "review" && (
              <>
                {url && (
                  <>
                    <Playback url={url} filename={filename} filmed={filmed} />
                    {archive.button({
                      url,
                      filename,
                      filmed,
                      question: q,
                      seconds: limit - left,
                    })}
                  </>
                )}
                <h3>
                  {url ? (filmed ? "Watch back" : "Listen back") : "Review"} ·{" "}
                  {clock(limit - left)} used
                </h3>
                <p>{tip}</p>
                <p>
                  <strong>Try opening with </strong>“{example}”
                </p>
              </>
            )}
            {(phase === "active" || phase === "review") && (
              <>
                <label>
                  {dictating
                    ? "English transcript · check for mistakes"
                    : "Type your answer or notes (optional)"}
                  <textarea
                    rows={3}
                    maxLength={3000}
                    readOnly={speech.listening}
                    value={note}
                    onChange={(e) => write(e.target.value)}
                    placeholder="I would…"
                  />
                </label>
                {phase === "review" && (
                  <>
                    {!speech.listening && (
                      <EnglishAI url={url} text={note} write={write} />
                    )}
                    <Coach question={q} text={note} />
                    {!follow && (
                      <section className={s.coach}>
                        <small>Optional follow-up</small>
                        <p>{probe(note, set * 5 + i)}</p>
                        <button
                          disabled={speech.listening || !!archive.pending}
                          onClick={() => next(probe(note, set * 5 + i))}
                        >
                          Answer follow-up
                        </button>
                      </section>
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
                      <button
                        className={s.go}
                        disabled={speech.listening || !!archive.pending}
                        onClick={() => next()}
                      >
                        {i + 1 === items.length
                          ? "See summary"
                          : "Next question"}{" "}
                        <Icon name="right" />
                      </button>
                      <button
                        disabled={!!archive.pending}
                        onClick={() => {
                          if (url) {
                            URL.revokeObjectURL(url);
                            urls.current.delete(url);
                          }
                          ready(i, follow);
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
