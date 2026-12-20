import { useEffect, useRef, useState } from "react";
import s from "./studio.module.css";

// Keep the user's transcript intact. Colour only words that differ.
function Changes({
  source,
  suggestion,
}: {
  source: string;
  suggestion: string;
}) {
  const a = source.trim().split(/\s+/),
    b = suggestion.split(/\s+/);
  if (a.join(" ") === b.join(" "))
    return <p>No changes suggested. This check can miss mistakes.</p>;
  if (a.length * b.length > 400000) return <p>{suggestion}</p>;
  const lengths = Array.from(
    { length: a.length + 1 },
    () => new Uint16Array(b.length + 1),
  );
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) {
      lengths[i][j] =
        a[i] === b[j]
          ? 1 + lengths[i + 1][j + 1]
          : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
    }
  let i = 0,
    j = 0;
  const words = [];
  while (i < a.length || j < b.length) {
    if (a[i] === b[j]) {
      words.push(a[i++] + " ");
      j++;
    } else if (
      i < a.length &&
      (j === b.length || lengths[i + 1][j] >= lengths[i][j + 1])
    )
      words.push(<del key={"a" + i}>{a[i++]} </del>);
    else words.push(<strong key={"b" + j}>{b[j++]} </strong>);
  }
  return (
    <>
      <p className={s.marked}>{words}</p>
      <p>
        <b>Try saying</b> · {suggestion}
      </p>
    </>
  );
}
const choices: [RegExp, string, string][] = [
  [
    /\bI want to be doctor\b/i,
    "I want to be a doctor",
    "Use a before the singular job title doctor.",
  ],
  [
    /\bI enjoy to study\b/i,
    "I enjoy studying",
    "Use the -ing form after enjoy.",
  ],
  [
    /\bI prefer study in the (?:morning|evening)\b/i,
    "I prefer studying",
    "Use prefer studying or prefer to study.",
  ],
  [
    /\b(?:feel|feels|felt) (?:more )?productivity\b/i,
    "productive",
    "Use an adjective after feel to describe your state.",
  ],
  [
    /\bdo (?:a |an )?decision\b/i,
    "make a decision",
    "Use make when you choose between options.",
  ],
  [
    /\b(?:make|making) (?:a )?research\b/i,
    "do research",
    "Research is usually uncountable. You can also say conduct research.",
  ],
  [
    /\b(?:give|giving) (?:an advice|advices)\b/i,
    "give advice",
    "Advice is uncountable. Say a piece of advice for one suggestion.",
  ],
  [
    /\b(?:study|studying) doctor\b/i,
    "study medicine",
    "Medicine is the subject. A doctor is the person.",
  ],
  [
    /\b(?:learn|study) about (?:the )?human body\b/i,
    "study human anatomy",
    "Use anatomy if you specifically mean body structure.",
  ],
  [
    /\bhelp sick people\b/i,
    "care for patients",
    "A more specific phrase if you mean supporting people during medical care.",
  ],
  [
    /\bvery important\b/i,
    "essential",
    "Use essential only if something is necessary.",
  ],
  [
    /\b(?:get|got) an experience\b/i,
    "gain experience",
    "Use this phrase when you mean developing skills through practice.",
  ],
];
export function EnglishAI({
  url,
  text,
  write,
}: {
  url: string;
  text: string;
  write: (value: string) => void;
}) {
  const [detailed, detail] = useState(false);
  const busy = useRef(false),
    kind = useRef(""),
    transcripts = useRef(new Map<string, string>());
  const [status, show] = useState(""),
    [error, warn] = useState(""),
    [answer, setAnswer] = useState(""),
    [draft, setDraft] = useState("");
  const worker = useRef<Worker>(),
    clock = useRef<ReturnType<typeof setTimeout>>();
  function stop() {
    busy.current = false;
    clearTimeout(clock.current);
    worker.current?.terminate();
    worker.current = undefined;
  }
  useEffect(() => {
    transcripts.current.clear();
    setDraft("");
    return stop;
  }, [url]);
  useEffect(() => {
    if (busy.current) stop();
    setAnswer("");
    warn("");
    show("");
  }, [text, url]);
  async function start(audio: boolean) {
    if (busy.current) return;
    warn("");
    const mode = audio ? (detailed ? "base" : "tiny") : "grammar";
    const result = (value: string) => {
      if (audio) {
        transcripts.current.set(mode, value);
        if (text.trim()) setDraft(value);
        else write(value.slice(0, 3000));
      } else setAnswer(value);
    };
    if (audio) {
      setDraft("");
      const cached = transcripts.current.get(mode);
      if (cached) {
        result(cached);
        return;
      }
    } else setAnswer("");
    if (kind.current !== mode) stop();
    clearTimeout(clock.current);
    kind.current = mode;
    busy.current = true;
    show(audio ? "Reading audio…" : "Starting AI…");
    let w: Worker | undefined;
    const fail = () => {
      if (worker.current !== w || !busy.current) return;
      stop();
      show("");
      warn(
        audio
          ? "Could not transcribe this recording. Type what you said or use English keyboard dictation."
          : "AI could not finish. Try a shorter answer or use the quick checks below.",
      );
    };
    try {
      w = worker.current ?? new Worker("/usk-english.js", { type: "module" });
      worker.current = w;
      clock.current = setTimeout(fail, 240000);
      w.onerror = fail;
      w.onmessage = ({ data }) => {
        if (worker.current !== w) return;
        if (data.message) {
          show(data.message);
          return;
        }
        if (!data.output?.trim()) {
          fail();
          return;
        }
        busy.current = false;
        clearTimeout(clock.current);
        clock.current = setTimeout(stop, 90000);
        show("");
        result(data.output);
      };
      if (audio) {
        const bytes = await (await fetch(url)).arrayBuffer();
        const context = new OfflineAudioContext(1, 1, 16000);
        const sound = await context.decodeAudioData(bytes);
        if (worker.current !== w) return;
        const samples = sound.getChannelData(0).slice();
        if (!samples.some((v) => Math.abs(v) > 0.001)) {
          fail();
          return;
        }
        show("Loading Whisper…");
        w.postMessage({ samples, detailed }, [samples.buffer]);
      } else w.postMessage({ text });
    } catch {
      fail();
    }
  }
  const unclear =
    /\bhow (minutes|hours|seconds|days) (my|your|his|her|our|their)\b|\b(\w+)(?:\s+\1){2,}\b/i.test(
      text,
    );
  const hints = choices.filter(([re]) => re.test(text));
  if (!url && !text.trim()) return null;
  const long = text.split(/[.!?\n]/).some((x) => x.trim().length > 418);
  return (
    <section className={s.coach}>
      <small>AI · English speaking coach</small>
      <p>
        Runs on this device. First download over Wi-Fi recommended
        {url ? " · Fast ~65 MB or Detailed ~100 MB" : ""} · Grammar ~280 MB.
        Models load from Hugging Face and jsDelivr. Your answer stays on this
        device during analysis.
      </p>
      {url && (
        <div>
          <div className={s.line} role="group" aria-label="Transcription model">
            {[false, true].map((value) => (
              <button
                key={String(value)}
                disabled={!!status}
                aria-pressed={detailed === value}
                className={detailed === value ? s.go : undefined}
                onClick={() => {
                  detail(value);
                  setDraft("");
                  warn("");
                }}
              >
                {value ? "Detailed" : "Fast"}
              </button>
            ))}
          </div>
          <p>
            {detailed
              ? "Whisper Base · May catch more words. Takes longer."
              : "Whisper Tiny · Quick first pass. Try Detailed if words sound wrong."}
          </p>
        </div>
      )}
      <div className={s.line}>
        {status ? (
          <button
            onClick={() => {
              stop();
              show("");
            }}
          >
            Cancel analysis
          </button>
        ) : (
          <>
            {url && (
              <button onClick={() => start(true)}>Transcribe recording</button>
            )}
            {text.trim() && (
              <button
                className={s.go}
                disabled={long}
                onClick={() => start(false)}
              >
                Check my English
              </button>
            )}
          </>
        )}
      </div>
      <p role="status">
        {status ||
          error ||
          (long
            ? "Add sentence breaks before checking long answers."
            : "Check the transcript above first. AI can mishear words or change your meaning.")}
      </p>
      {draft && (
        <>
          <p>
            <b>New transcript</b> · {draft}
          </p>
          <div className={s.line}>
            <button
              onClick={() => {
                write(draft.slice(0, 3000));
                setDraft("");
              }}
            >
              Replace my notes
            </button>
            <button onClick={() => setDraft("")}>Keep my notes</button>
          </div>
        </>
      )}
      {unclear && (
        <p role="status">
          <b>Check the transcript.</b> Some words look out of place or repeated.
          Replay your answer and edit the text before using suggestions.
        </p>
      )}
      {answer && (
        <>
          <h3>AI grammar suggestions</h3>
          {unclear ? (
            <p>{answer}</p>
          ) : (
            <Changes source={text} suggestion={answer} />
          )}
        </>
      )}
      {hints.length > 0 && (
        <>
          <h3>Word choice · quick tips</h3>
          {hints.map(([re, word, why]) => (
            <p key={word}>
              <mark>{text.match(re)?.[0]}</mark> → <b>{word}</b> · {why}
            </p>
          ))}
        </>
      )}
      <details>
        <summary>About the models</summary>
        <p>
          Whisper Tiny English (Fast) or Base English (Detailed) · T5 Grammar
          Correction by Vennify, ONNX by Xenova. Educational, non-commercial
          use.
        </p>
        <a
          href="https://huggingface.co/Xenova/t5-base-grammar-correction"
          target="_blank"
          rel="noreferrer"
        >
          Model source
        </a>
        <a
          href="https://creativecommons.org/licenses/by-nc-sa/4.0/"
          target="_blank"
          rel="noreferrer"
        >
          CC BY-NC-SA 4.0
        </a>
      </details>
    </section>
  );
}
