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
