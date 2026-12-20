// One model per worker. The page terminates it on model changes or inactivity.
let model;
const checked = new Map();
function speechWindow(samples) {
  // Keep a generous margin around quiet consonants. Never cut internal pauses.
  let peak = 0;
  for (const v of samples) peak = Math.max(peak, Math.abs(v));
  const threshold = Math.min(0.006, peak * 0.012);
  let start = 0,
    end = samples.length;
  while (start < end && Math.abs(samples[start]) < threshold) start++;
  while (end > start && Math.abs(samples[end - 1]) < threshold) end--;
  return samples.subarray(Math.max(0, start - 6400), end + 6400);
}
self.onmessage = async ({ data: { samples, text, detailed } }) => {
  const status = (message) => self.postMessage({ message });
  try {
    const { pipeline, env } =
      await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2/dist/transformers.min.js");
    env.allowLocalModels = false;
    env.backends.onnx.wasm.numThreads = 1;
    env.backends.onnx.wasm.wasmPaths =
      "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2/dist/";
    const progress = {};
    let lastMB = -1;
    const options = {
      device: "wasm",
      dtype: "q8",
      progress_callback: (e) => {
        if (e.status === "progress") {
          progress[e.file] = e.loaded;
          const mb = Math.floor(
            Object.values(progress).reduce((a, b) => a + b, 0) / 1048576,
          );
          if (mb !== lastMB) status("Loading model · " + mb + " MB");
          lastMB = mb;
        }
      },
    };
    if (samples) {
      model ??= await pipeline(
        "automatic-speech-recognition",
        detailed ? "Xenova/whisper-base.en" : "Xenova/whisper-tiny.en",
        options,
      );
      status("Transcribing in English…");
      const out = await model(speechWindow(samples), {
        do_sample: false,
        chunk_length_s: 30,
        stride_length_s: detailed ? 5 : 3,
      });
      if (!out.text.trim()) throw Error();
      self.postMessage({ output: out.text.trim() });
    } else {
      model ??= await pipeline(
        "text2text-generation",
        "Xenova/t5-base-grammar-correction",
        options,
      );
      const sentences =
        typeof Intl.Segmenter === "function"
          ? Array.from(
              new Intl.Segmenter("en", { granularity: "sentence" }).segment(
                text,
              ),
              (x) => x.segment.trim(),
            ).filter(Boolean)
          : text
              .trim()
              .match(/[^.!?\n]+[.!?]*|[.!?]+/g)
              ?.map((x) => x.trim())
              .filter(Boolean) || [];
      const output = [];
      for (const sentence of sentences) {
        status(
          "Checking sentence " +
            (output.length + 1) +
            " of " +
            sentences.length +
            "…",
        );
        if (sentence.length > 600) throw Error();
        if (checked.has(sentence)) {
          output.push(checked.get(sentence));
          continue;
        }
        const [answer] = await model("grammar: " + sentence, {
          max_new_tokens: Math.min(200, sentence.length + 15),
          num_beams: 1,
          do_sample: false,
        });
        const suggestion = answer.generated_text.trim();
        if (!suggestion) throw Error();
        if (checked.size >= 80) checked.delete(checked.keys().next().value);
        checked.set(sentence, suggestion);
        output.push(suggestion);
      }
      self.postMessage({ output: output.join(" ") });
    }
  } catch (e) {
    self.postMessage({ failed: true, reason: e.name });
  }
};
