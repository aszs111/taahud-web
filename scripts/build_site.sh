#!/usr/bin/env bash
# يبني موقع «تعاهُد» في المجلد site/.
# يحتاج: node وnpm، وpython3 مع fonttools (لتحويل خط البسملة غير مطلوب؛ تُنسخ الخطوط كما هي).
set -euo pipefail
cd "$(dirname "$0")/.."
LAYOUT_SHA=421e9eaa991897ecd50d7abb79160651a45976d3
V=$(date +%Y%m%d%H%M)
rm -rf site && mkdir -p site/fonts/qpc site/ort
[ -d node_modules ] || npm install --no-audit --no-fund
node scripts/build.mjs src/app.js site/app.js
cp src/app.css src/manifest.json src/icon.svg site/
sed "s/__V__/$V/g" src/index.html > site/index.html
sed "s/__V__/$V/g" src/sw.js > site/sw.js
cp -r static/data site/
cp static/fonts/* site/fonts/
cp node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm site/ort/
# خطوط صفحات المصحف (QPC V1) من mushaf-layout
if [ ! -d src-layout ]; then
  mkdir -p src-layout
  curl -sfL --retry 3 "https://codeload.github.com/zonetecde/mushaf-layout/tar.gz/$LAYOUT_SHA" | tar xz -C src-layout --strip-components=1 --wildcards '*/fonts/QPC1/*'
fi
# تحويل خطوط الصفحات من woff2 إلى ttf: بعض متصفحات الجوال ترفض ملفات woff2 هذه
python3 - <<'PY'
import glob, os
from fontTools.ttLib import TTFont
for p in sorted(glob.glob("src-layout/fonts/QPC1/p*.woff2")):
    f = TTFont(p); f.flavor = None
    f.save("site/fonts/qpc/" + os.path.basename(p).replace(".woff2", ".ttf"))
PY
cp src-layout/fonts/QPC1/QPC1BSML.ttf site/fonts/qpc/bsml.ttf
touch site/.nojekyll
du -sh site
