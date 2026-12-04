# حكاية — موقع العرض (HIKAYA showcase)

فيلم قصير بالسكرول لعرض مشروع **حكاية**: منصة واقع افتراضي تأهيلية للأطفال الصم وضعاف السمع بلغة الإشارة المصرية.

## التشغيل
```bash
npm install
npm run dev      # http://localhost:5173  (أضف ?skip لتخطّي المقدمة، واضغط D للوحة الديباج)
npm run build    # الناتج في dist/
```

## المشاهد
| المشهد | الملف |
| --- | --- |
| المقدمة: العدّ التنازلي، التحذير، اسم الزائر | `src/scenes/00-leader.ts` |
| الافتتاحية: مريم، الإنذار، الصمت، الكشّاف، الفريز | `src/scenes/01-cold-open.ts` |
| العنوان وتترات البداية | `src/scenes/02-title.ts` |
| «قبلها بـ٣ شهور» ومونتاج المشكلة | `src/scenes/03-problem.ts` |
| نظارة الـVR بـ3D و«البس النظارة» | `src/scenes/04-device.ts` |
| جوه الواقع الافتراضي: 360، نقاط بالنظر، الجيروسكوب، Cardboard، WebXR | `src/scenes/05-inside-vr.ts` |
| جوه النظارة وبرّها: لوحة الأخصائي، كروت الاختيار | `src/scenes/06-inside-outside.ts` |
| مريم بعد التدريب: نفس اللحظة بنهاية آمنة | `src/scenes/07-resolution.ts` |
| مكتبة الـ١٥ موقف + التريلرات | `src/scenes/08-library.ts` |
| اختبار الإشارات + الملصقات | `src/scenes/08b-quiz.ts` |
| تترات النهاية بإشارات الأسماء + مشهد ما بعد التترات | `src/scenes/09-credits.ts` |

الأنظمة المشتركة في `src/core/`: Lenis + GSAP، مدير المشاهد، الصوت (Howler + أصوات بديلة مولّدة)، الترجمة (JSON أو VTT)، الشرائط السينمائية، الحبيبات، شريط الوقت، تأثير الترجيع، الراوي بلغة الإشارة.

## إضافة الملفات الحقيقية
حط أي ملف في `public/assets/` بنفس المسار المكتوب في `src/core/assets.ts` وهيظهر لوحده.
لحد ما الملف يتحط، المشهد بيستخدم رسمة بديلة أو صوت مولّد، وبيظهر عليه تاج صغير باسم الملف الناقص.

- الصور: `img/cold-open/*.webp` · `img/360/classroom-360.webp` (4096×2048)
- الفيديوهات: `video/*.mp4` (صدّرها بـ`-g 1` عشان تتحرك مع السكرول بنعومة)
- الموديل: `models/headset.glb` (Draco، أقل من 3MB)
- الأصوات: `audio/narration/n03.mp3` … + الترجمة `subtitles/n03.json` أو `n03.vtt` (edge-tts بيطلّعها جاهزة)
- الإشارة: `signs/narrator/*.webm` (خلفية شفافة). **ما تتولّدش بالذكاء الاصطناعي.**
- الأسماء: `src/content/credits.ts` · المواقف والستوري بورد: `src/content/situations.ts`
- بوسترات المواقف: `img/posters/s01.webp` … `s15.webp` · فريمات التريلر: `img/storyboard/s01-1.webp` …
- إشارات الاختبار: `signs/quiz/q1-a.webm` … · إشارات الأسماء: `signs/names/<slug>.webm`

## النشر على Vercel
Import للـrepo من Vercel → Framework: Vite → Build: `npm run build` → Output: `dist`.

## What's new (realistic VR + polish)

- **Scene 05 is now a real 3D classroom** (`src/scenes/vr/`): PBR floor, walls and wood from Poly Haven, HDRI lighting, sun through the windows with shadows, a ticking clock at 10:42, the alarm light, the visual schedule, the exit door, and six kids plus the teacher with idle animation. Hotspots follow the real objects.
  - Drop a real 360° render at `public/assets/img/360/classroom-360.webp` and it replaces the 3D room automatically.
  - Characters are built in code (`vr/characters.ts`); swap them for rigged GLB models (e.g. Meshy) later.
- **Scene 04** headset is lit by a real studio HDRI.
- **Fonts** are self-hosted (`@fontsource`), no Google Fonts request; no letter-spacing on Arabic anywhere.
- **Snap**: the scroll settles on the «قبلها بـ٣ شهور» card and on each poster in the library.
- **`?test=film`** opens a bench with a button for every film effect, sound and scene.
- **Share image** `public/assets/img/og-cover.jpg` (1200×630) + Open Graph / Twitter tags. Once the site has a final URL, make the `og:image` URL absolute.
- **Safari**: for every transparent sign video `name.webm` (VP9 alpha), add `name.mov` (HEVC with alpha) next to it; Safari picks it up automatically.
- **Credits**: temporary student names in `src/content/credits.ts`; supervisor «الدكتور عطية محمد». Fill `faculty` / `university` to show them in the opening card.

Lighthouse (local preview): mobile — performance 89, accessibility 100, best practices 100, SEO 100 (after robots.txt); desktop — performance 99.
