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

## Sign-language clips: recording studio

Open **`/record.html`** (e.g. `http://localhost:5173/record.html`, or on the deployed site). It lists every sign clip the film uses and whether it already exists. For each one:

1. It shows the exact Arabic line to sign (a teleprompter), and for narration clips it can play the voice-over so the signer keeps the same timing (scrubbed clips follow the scroll).
2. A head-and-body guide frames the shot; the recording is cropped to **720×960 (3:4)**, the same shape as the sign panel.
3. 3·2·1 countdown, record (Space bar to start/stop), review, then **نزّل الملف** downloads it with the right name. Put it in the folder shown (`public/assets/signs/...`) and the site picks it up.

The quiz now needs only three word clips (`signs/words/help|dont-understand|play.webm`); which option shows which word is set in `QUIZ_LAYOUT` (`src/core/assets.ts`).

Signs are never generated or drawn by code or AI: every clip must be a real Egyptian Sign Language recording, checked by a Deaf signer or a certified interpreter.

## Generated images and videos

Scene art, posters, storyboards and short cinematic clips were generated with Dreamina (Seedream 5.5 for images, Seedance for video) on the team's Dreamina account, then converted to WebP/MP4. Cut-out layers (kids, Mariam) had their backgrounds removed locally with `rembg`. Scroll-scrubbed MP4s are encoded with short keyframe intervals so seeking stays smooth.


## Sound

- **Narration** — ElevenLabs voice *Hazem* (warm Egyptian Arabic storyteller) on `eleven_v4`, with emotion tags: quiet sadness for the problem, warmth for the answer, pride for the credits. One take, split per scene; subtitle timings come from the audio.
- **The voice follows the scroll** — narration holds when the reader stops (about a second after the scroll settles) and carries on when they scroll again (`src/core/subtitles.ts`).
- **Scene sound moves with the picture** — each generated clip keeps its own sound (`audio/scenes/*.mp3`), played by `ScrubSound` (`src/core/audio.ts`): it follows the clip's scroll range at normal speed, re-seeks when the reader jumps, and fades out when scrolling stops.
- **Designed effects** — whoosh, device hum, muffled classroom inside the headset, school yard, page turns, and card tick; the synthesized ones are rendered by `tools/synth_sfx.py`.

## The film plays itself

Once the visitor presses start, the page scrolls on its own at each scene's story pace (`src/core/autoplay.ts`, `PACE`), so narration, clips and sound run together. Scrolling, swiping or the keyboard hands control to the visitor; the film carries on by itself after they rest for a few seconds, and the ▶/⏸ button turns it on or off. `?auto` starts it straight away (with `?skip`).

## Mariam in every shot

All scenes about Mariam now come from images generated with her own reference (curly hair in two puffs, yellow cardigan, hearing aid): the three "before" shots (clinic, school bell, home), the empty classroom after the drill, and the assembly point with the teacher. Layers that carry furniture never move on their own. Inside the headset, the classroom is a painted panorama in the same film look.
