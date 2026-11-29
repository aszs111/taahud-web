// يحزم جسر «تلاوة» مع مشغّل ONNX بنسخة WASM فقط (بلا WebGPU) لتصغير الحجم.
import { build } from "esbuild";
const [entry, outfile] = process.argv.slice(2);
await build({
  entryPoints: [entry], outfile, bundle: true, format: "esm", target: "es2022", minify: true, logLevel: "warning",
  plugins: [{
    name: "ort-wasm-only",
    setup(b) {
      b.onResolve({ filter: /^onnxruntime-web(\/all)?$/ }, async (a) =>
        a.pluginData === "inner" ? undefined
          : b.resolve("onnxruntime-web/wasm", { resolveDir: a.resolveDir, kind: a.kind, pluginData: "inner" }));
    },
  }],
});
