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
| المقدمة: موجة صوت بتتحول لكلمة «حكاية» وتحتها جمل التشويق (`LINES` و`CUES`)، اسم الزائر، العدّ، التحذير | `src/scenes/00-leader.ts` · `src/core/dust.ts` |
| الافتتاحية: مريم، الإنذار، الصمت، الكشّاف، الفريز | `src/scenes/01-cold-open.ts` |
| العنوان وتترات البداية | `src/scenes/02-title.ts` |
| «قبلها بـ٣ شهور» ومونتاج المشكلة | `src/scenes/03-problem.ts` |
| نظارة الـVR بـ3D و«البس النظارة» | `src/scenes/04-device.ts` |
| جوه الواقع الافتراضي: 360، نقاط بالنظر، الجيروسكوب، Cardboard، WebXR | `src/scenes/05-inside-vr.ts` |
| جوه النظارة وبرّها: لوحة الأخصائي، كروت الاختيار | `src/scenes/06-inside-outside.ts` |
| مريم بعد التدريب: نفس اللحظة بنهاية آمنة | `src/scenes/07-resolution.ts` |
| مكتبة الـ١٥ موقف + التريلرات | `src/scenes/08-library.ts` |
| اختبار الملاحظة (وبيتحول لاختبار إشارات لما تتسجّل) | `src/scenes/08b-quiz.ts` |
| تترات النهاية بإشارات الأسماء + مشهد ما بعد التترات | `src/scenes/09-credits.ts` |

الأنظمة المشتركة في `src/core/`: Lenis + GSAP، مدير المشاهد، الصوت (Web Audio + أصوات بديلة مولّدة)، الراوي المربوط بالسكرول (`voice.ts`)، الترجمة، كادر الصورة على التليفون (`frame.ts`)، الصوت اللي بيتشاف (`lens.ts`)، الشرائط السينمائية، الحبيبات، شريط الوقت، تأثير الترجيع، الراوي بلغة الإشارة.

## إضافة الملفات الحقيقية
حط أي ملف في `public/assets/` بنفس المسار المكتوب في `src/core/assets.ts` وهيظهر لوحده.
لحد ما الملف يتحط، المشهد بيستخدم رسمة بديلة أو صوت مولّد، وبيظهر عليه تاج صغير باسم الملف الناقص.

- الصور: `img/cold-open/*.webp` · `img/360/classroom-360.webp` (4096×2048)
- الفيديوهات: `video/*.mp4` (١٦:٩) + نسخة خفيفة للتليفون `*-720.mp4`
- الموديل: `models/headset.glb` (Draco، أقل من 3MB)
- الأصوات: `audio/narration/n03.mp3` … · نص كل جملة ووقتها ومكانها في السكرول: `src/content/narration.ts` (ملفات `subtitles/*.json` القديمة الفيلم مبقاش بيقراها)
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
- **Fonts**: two typefaces only, Reem Kufi (titles) and IBM Plex Sans Arabic (everything else), self-hosted from `@fontsource` in `src/styles/fonts.css`. No fallback families: the page stays dark until both have arrived (`src/core/fonts.ts`). Symbols are drawn in `src/core/icons.ts`; never type ▶ ✕ or an emoji, the device would draw it in its own font. No letter-spacing on Arabic anywhere.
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
- **The narrator is tied to the picture, line by line** — every line has its measured start/end in the recording and the scroll point it belongs to (`src/content/narration.ts`, played by `src/core/voice.ts`). A line starts when its shot is reached, is always spoken to its end, and is skipped if the viewer is already past it. Two lines never overlap. When the film plays itself, the scroll takes its speed from her.
- **Clips keep their own sound** — a clip plays at its natural speed when its shot arrives and its sound (`ClipSound`, `src/core/audio.ts`) starts from its first instant. The sound is never cut, repeated or stretched; if a slow phone drops frames, the silent picture catches up with it (`src/core/clip.ts`).
- **Nurse, school bell, mum** — rebuilt by `tools/foley.py`: the nurse is an ElevenLabs take placed in the clinic, the bell is a modelled brass hand bell in a courtyard, mum's call comes from the doorway. The beats of each call are listed in `src/scenes/03-problem.ts`.
- **Designed effects** — whoosh, device hum, muffled classroom inside the headset, school yard, page turns, and card tick; the synthesized ones are rendered by `tools/synth_sfx.py`.

## The film plays itself

Once the visitor presses start, the page scrolls on its own at each scene's story pace (`src/core/autoplay.ts`, `PACE`), so narration, clips and sound run together. Scrolling, swiping or the keyboard hands control to the visitor; the film carries on by itself after they rest for a few seconds, and the ▶/⏸ button turns it on or off. `?auto` starts it straight away (with `?skip`).

## Sound you can see

In the shots with a call, `src/core/lens.ts` (a small WebGL layer over the clip) sends a ring of light out of whatever is making the sound, on the real beat of that sound. It bends the picture as it passes, and it breaks before it reaches Mariam. After the training the same rings are the alarm's light, and they do reach her. Without WebGL the plain clip is shown. «دوس مطوّل… واسمع زي مريم» (`src/core/ear.ts`) lets the viewer hold a button to hear the shot the way she does.

## Phones

Scenes 01, 03, 07 and the last shot sit in a picture box (`src/core/frame.ts`): the whole 16:9 frame is always visible, with its own colours glowing around it, and the subtitles under it. Turned on its side, the phone shows only the film until it is touched.

## Mariam in every shot

The opening shot (`cold-open-mariam.mp4`) is made from the film's own clip of Mariam in the class by `tools/make_opening.py`; no cut-out of her is laid over another video any more.


All scenes about Mariam now come from images generated with her own reference (curly hair in two puffs, yellow cardigan, hearing aid): the three "before" shots (clinic, school bell, home), the empty classroom after the drill, and the assembly point with the teacher. Layers that carry furniture never move on their own. Inside the headset, the classroom is a painted panorama in the same film look.
