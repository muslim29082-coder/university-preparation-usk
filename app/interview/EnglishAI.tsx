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
  const [status, show] = useState(""),
    [error, warn] = useState(""),
    [answer, setAnswer] = useState(""),
    [draft, setDraft] = useState("");
  const worker = useRef<Worker>(),
    clock = useRef<ReturnType<typeof setTimeout>>();
  function stop() {
    clearTimeout(clock.current);
    worker.current?.terminate();
    worker.current = undefined;
  }
  useEffect(() => {
    setAnswer("");
    warn("");
    show("");
    return stop;
  }, [text, url]);
  async function start(audio: boolean) {
    if (worker.current) return;
    warn("");
    setAnswer("");
    show(audio ? "Reading audio…" : "Starting AI…");
    const fail = () => {
      stop();
      show("");
      warn(
        audio
          ? "Could not transcribe this recording. Type what you said or use English keyboard dictation."
          : "AI could not finish. Try a shorter answer or use the quick checks below.",
      );
    };
    try {
      const w = new Worker("/usk-english.js", { type: "module" });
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
        stop();
        show("");
        if (audio) {
          if (text.trim()) setDraft(data.output);
          else write(data.output.slice(0, 3000));
        } else setAnswer(data.output);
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
        w.postMessage({ samples }, [samples.buffer]);
      } else w.postMessage({ text });
    } catch {
      fail();
    }
  }
  const hints = choices.filter(([re]) => re.test(text));
  if (!url && !text.trim()) return null;
  const long = text.split(/[.!?\n]/).some((x) => x.trim().length > 418);
  return (
    <section className={s.coach}>
      <small>AI · English speaking coach</small>
      <p>
        Runs on this device. First download over Wi-Fi recommended
        {url ? " · Speech ~65 MB" : ""} · Grammar ~280 MB. Models load from
        Hugging Face and jsDelivr. Your answer stays on this device during
        analysis.
      </p>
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
      {answer && (
        <>
          <h3>AI grammar suggestions</h3>
          <Changes source={text} suggestion={answer} />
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
          Whisper Tiny English · T5 Grammar Correction by Vennify, ONNX by
          Xenova. Educational, non-commercial use.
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
