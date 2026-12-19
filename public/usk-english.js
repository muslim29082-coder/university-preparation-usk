// Run a single analysis per worker so large models are released after use.
self.onmessage = async ({ data: { samples, text } }) => {
  const status = (message) => self.postMessage({ message });
  try {
    const { pipeline, env } =
      await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2/dist/transformers.min.js");
    env.allowLocalModels = false;
    env.backends.onnx.wasm.numThreads = 1;
    env.backends.onnx.wasm.wasmPaths =
      "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2/dist/";
    const progress = {};
    const options = {
      device: "wasm",
      dtype: "q8",
      progress_callback: (e) => {
        if (e.status === "progress") {
          progress[e.file] = e.loaded;
          status(
            "Loading model · " +
              Math.floor(
                Object.values(progress).reduce((a, b) => a + b, 0) / 1048576,
              ) +
              " MB",
          );
        }
      },
    };
    if (samples) {
      const listen = await pipeline(
        "automatic-speech-recognition",
        "Xenova/whisper-tiny.en",
        options,
      );
      status("Transcribing in English…");
      const out = await listen(samples, {
        chunk_length_s: 25,
        stride_length_s: 4,
      });
      if (!out.text.trim()) throw Error();
      self.postMessage({ output: out.text.trim() });
    } else {
      const correct = await pipeline(
        "text2text-generation",
        "Xenova/t5-base-grammar-correction",
        options,
      );
      const sentences =
        text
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
        if (sentence.length > 420) throw Error();
        const [answer] = await correct("grammar: " + sentence, {
          max_new_tokens: Math.min(200, sentence.length + 15),
          num_beams: 1,
          do_sample: false,
        });
        const suggestion = answer.generated_text.trim();
        if (!suggestion) throw Error();
        output.push(suggestion);
      }
      self.postMessage({ output: output.join(" ") });
    }
  } catch (e) {
    self.postMessage({ failed: true, reason: e.name });
  }
};
