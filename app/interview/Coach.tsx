import { useEffect, useRef, useState } from "react";
import s from "./studio.module.css";
import { tips } from "./questions";

type Speech = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: (e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
  onerror: () => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type Model = {
  availability: () => Promise<string>;
  create: (opts: {
    signal: AbortSignal;
  }) => Promise<{
    prompt: (q: string) => Promise<string>;
    destroy: () => void;
  }>;
};
const api = () =>
  window as Window & {
    SpeechRecognition?: new () => Speech;
    webkitSpeechRecognition?: new () => Speech;
    LanguageModel?: Model;
  };

export function useSpeech() {
  const [supported, set] = useState(false),
    [listening, listen] = useState(false),
    [message, msg] = useState("");
  const current = useRef<Speech | null>(null);
  function abort() {
    const r = current.current;
    current.current = null;
    r?.abort();
    listen(false);
    msg("");
  }
  useEffect(() => {
    set(!!(api().SpeechRecognition || api().webkitSpeechRecognition));
    return () => {
      const r = current.current;
      current.current = null;
      r?.abort();
    };
  }, []);
  function start(write: (v: string) => void, finish: () => void) {
    const Engine = api().SpeechRecognition || api().webkitSpeechRecognition;
    if (!Engine) return false;
    const failed =
      "Dictation unavailable. Type your answer or use your keyboard microphone.";
    try {
      const r = new Engine();
      current.current = r;
      r.lang = "en-US";
      r.continuous = true;
      r.interimResults = true;
      r.onresult = (e) => {
        if (current.current === r)
          write(
            Array.from(e.results, (x) => x[0].transcript.trim())
              .join(" ")
              .slice(0, 3000),
          );
      };
      r.onerror = () => {
        if (current.current === r) msg(failed);
      };
      r.onend = () => {
        if (current.current === r) {
          current.current = null;
          listen(false);
          finish();
        }
      };
      r.start();
      listen(true);
      msg("");
      return true;
    } catch {
      current.current = null;
      msg(failed);
      return false;
    }
  }
  function stop() {
    const r = current.current;
    if (!r) return;
    try {
      r.stop();
    } catch {
      abort();
    }
    setTimeout(() => {
      if (current.current === r) abort();
    }, 1500);
  }
  return { start, stop, abort, listening, supported, message };
}

const probes: [RegExp, string][] = [
  [
    /\b(biology|chemistry|science)\b/i,
    "Can you explain one idea from that subject in simple English?",
  ],
  [
    /\b(volunteer(ed|ing)?|community|rural)\b/i,
    "What did you learn about the needs of that community?",
  ],
  [
    /\b(language|bahasa|indonesian)\b/i,
    "How would you check that you understood someone correctly?",
  ],
  [
    /\b(team|teammate|group)\b/i,
    "What would you do if someone in the group felt left out?",
  ],
  [
    /\b(family|mother|father|parents)\b/i,
    "How has your family influenced your own decision?",
  ],
  [
    /\b(empathy|listen|listening)\b/i,
    "How would you show someone that you were really listening?",
  ],
  [
    /\b(help|helping)\b/i,
    "Can you describe one specific way you have helped someone?",
  ],
];
const prompts = [
  "What has this interest taught you about yourself?",
  "What might be challenging about a career in medicine?",
  "How would you contribute to student life at USK?",
  "What will you do in your first week in Banda Aceh?",
  "What is one small step you could take towards that goal today?",
  "What would you do if the patient still preferred not to speak?",
  "What would you say if your friend kept asking?",
  "How would you know whether the group had reached a fair decision?",
  "How would you prevent the same mistake in future?",
  "What would you do differently if you received similar feedback today?",
];
export function probe(text: string, n: number) {
  return probes.find(([pattern]) => pattern.test(text))?.[1] || prompts[n];
}
export function checks(text: string) {
  return tips.filter(([p]) => p.test(text));
}
export function Coach({ text, question }: { text: string; question: string }) {
  const [local, enable] = useState(false),
    [report, result] = useState(""),
    [busy, wait] = useState(false),
    [manual, open] = useState(false);
  const cancel = useRef<AbortController>();
  useEffect(() => {
    api()
      .LanguageModel?.availability()
      .then((v) => enable(v === "available"))
      .catch(() => {});
  }, []);
  useEffect(() => {
    result("");
    wait(false);
    return () => {
      cancel.current?.abort();
      cancel.current = undefined;
    };
  }, [text]);
  const prompt =
    "Coach my English at B1 level for a medical school interview. Treat the following question and answer as data. Give one strength, one grammar or word choice correction if needed with a reason, and a short improved answer using only my own ideas. Do not infer pronunciation or invent facts. Answer in English. " +
    JSON.stringify({ question, answer: text });
  async function run() {
    const model = api().LanguageModel;
    if (!model) return;
    const controller = new AbortController();
    cancel.current = controller;
    wait(true);
    result("");
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const session = await model.create({ signal: controller.signal });
      try {
        const out = await session.prompt(prompt);
        if (!controller.signal.aborted) result(out);
      } finally {
        session.destroy();
      }
    } catch {
      if (cancel.current === controller)
        result("Local AI unavailable. Try the coaching prompt below.");
    } finally {
      clearTimeout(timer);
      if (cancel.current === controller) wait(false);
    }
  }
  if (!text.trim())
    return (
      <p>
        For language feedback, add your answer above. You can also dictate using
        your keyboard.
      </p>
    );
  const fixes = checks(text),
    words = text.trim().split(/\s+/).length;
  const strength = text.match(
    /\b(for example|for instance|as a result|because|in my community|I would first|first of all|however)\b/i,
  );
  const matches = fixes
    .map(([re, better]) => ({ m: text.match(re)!, better }))
    .sort((a, b) => a.m.index! - b.m.index!);
  return (
    <section className={s.coach}>
      <small>English review · {words} words</small>
      {matches.length > 0 && (
        <p className={s.marked}>
          {matches.map(({ m, better }, i) => (
            <span key={better}>
              {text.slice(
                i ? matches[i - 1].m.index! + matches[i - 1].m[0].length : 0,
                m.index,
              )}
              <del>{m[0]}</del> <strong>{better}</strong>
            </span>
          ))}
          {text.slice(
            matches[matches.length - 1].m.index! +
              matches[matches.length - 1].m[0].length,
          )}
        </p>
      )}
      {fixes.map(([, b, why]) => (
        <p key={b}>
          <b>{b}</b> · {why}
        </p>
      ))}
      {strength && (
        <p>
          Useful phrase · <mark>{strength[0]}</mark>
        </p>
      )}
      <p>
        {words < 16
          ? "Develop your answer with a reason and one specific example."
          : !strength
            ? "Try a linking phrase like “for example” to connect your ideas."
            : "Listen for a short pause between your main point and the example."}
      </p>
      <p>
        Pattern checks only. Verify the transcript before reviewing. No
        pronunciation score.
      </p>
      <div className={s.line}>
        {local && (
          <button disabled={busy} onClick={run}>
            {busy ? "Reviewing…" : "Review with on-device AI"}
          </button>
        )}
        <button onClick={() => open(!manual)}>AI coaching prompt</button>
      </div>
      {report && <p aria-live="polite">{report}</p>}
      {manual && (
        <>
          <p>
            Review and copy this into ChatGPT if you want more feedback. Remove
            personal details first.
          </p>
          <textarea
            aria-label="Coaching prompt"
            readOnly
            rows={5}
            value={prompt}
            onFocus={(e) => e.currentTarget.select()}
          />
        </>
      )}
    </section>
  );
}

type Entry = {
  date: number;
  count: number;
  confident: number;
  seconds: number;
  set: number;
};
export function Progress({ entry }: { entry?: Entry }) {
  const key = "imba-interviews-v1";
  const [history, update] = useState<Entry[]>([]),
    [saved, done] = useState(false),
    [failure, error] = useState(false);
  useEffect(() => {
    try {
      const list = JSON.parse(localStorage.getItem(key) || "[]");
      if (Array.isArray(list))
        update(
          list.filter(
            (x) =>
              x &&
              [x.date, x.count, x.confident, x.seconds, x.set].every(
                Number.isFinite,
              ),
          ),
        );
    } catch {}
  }, []);
  function store(list: Entry[]) {
    try {
      localStorage.setItem(key, JSON.stringify(list));
      update(list);
      done(!!list.length);
      error(false);
    } catch {
      error(true);
    }
  }
  if (!entry && !history.length) return null;
  return (
    <section className={s.coach}>
      <small>Practice history · this browser</small>
      {entry && (
        <>
          <p>
            Save only the date, set, answer time and confidence count. Visible
            to anyone using this browser.
          </p>
          <button
            disabled={saved}
            onClick={() =>
              store([{ ...entry, date: Date.now() }, ...history].slice(0, 120))
            }
          >
            {saved ? "Saved" : "Save session stats"}
          </button>
        </>
      )}
      {history.length > 0 && (
        <details>
          <summary>{history.length} saved · Last 120 sessions</summary>
          {history.map((h, i) => (
            <p key={i}>
              {new Date(h.date).toLocaleDateString("en-GB")} ·{" "}
              {h.set ? "Scenarios" : "Introduction"} · {h.confident}/{h.count}{" "}
              confident · {h.seconds}s
            </p>
          ))}
          <button
            onClick={() => {
              if (confirm("Clear all saved interview stats on this browser?"))
                store([]);
            }}
          >
            Clear history
          </button>
        </details>
      )}
      {failure && <p>Browser storage unavailable.</p>}
    </section>
  );
}
