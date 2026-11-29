# تعاهُد — نسخة الويب

تسميع القرآن بالصوت مع كشف الأخطاء (محرّك «تلاوة» على الجهاز)، وصفحات المصحف بخطوط مجمع الملك فهد، والحفظ والمراجعة والأوراد والإحصاءات.

الموقع: https://aszs111.github.io/taahud-web/

- `src/` الواجهة (JavaScript بلا إطار عمل) وتُحزم بـ esbuild مع `@tilawa/core`.
- `static/data/` نص المصحف (KFGQPC HAFS v18) وتخطيط الصفحات (mushaf-layout QPC V1).
- `scripts/build_site.sh` يبني الموقع في `site/`، وينشره سير العمل `pages.yml` على GitHub Pages.

نسخة أندرويد في المستودع `aszs111/Taahud`.
