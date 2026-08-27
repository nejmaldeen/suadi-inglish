# غرف عمل مشروع سوالف

آخر تحديث: 27 أغسطس 2026

## قواعد التشغيل

- `WS-00` هي غرفة القيادة الوحيدة المسموح لها بالدمج إلى `main` وتعديل وثائق القيادة المركزية.
- لكل غرفة فرع وGit worktree مستقلان منشآن من أحدث `main`؛ لا تعمل محادثتان في worktree واحد.
- إنشاء الغرفة أو الفرع أو الـworktree تأسيس تشغيلي، وليس إنجازًا في المنتج.
- لا تنتقل مهمة إلى `متحقق` إلا بعد استيفاء معيار الإنجاز في `AGENTS.md`.
- تضع الغرف تقاريرها في `docs/handoffs/WS-XX.md` ولا تعدّل حالة المشروع أو متتبع الإنجاز مباشرة.
- أي تعديل على `package.json` أو `package-lock.json` أو `tsconfig.json` أو إعداد عام مشترك يحتاج موافقة مسبقة من `WS-00`.

## سجل الغرف

| الغرفة | المسؤولية | الفرع | مسار worktree الشقيق | الحالة عند التأسيس |
| --- | --- | --- | --- | --- |
| `WS-00` | القيادة، القرارات، مراجعة الأدلة، الدمج، وتحديث الحالة | `main` | `C:\najm\Saudi-English` | `جارٍ` |
| `WS-01` | جودة الصوت وإعدادات ElevenLabs والتحول بين العربية السعودية والإنجليزية وزمن الاستجابة والكاش واختبارات TTS | `ws/01-voice-quality` | `C:\najm\suadi-inglish-worktrees\ws-01-voice-quality` | `لم يبدأ` |
| `WS-02` | إدخال المايك والصلاحيات والأخطاء وSTT والتفريغ واختبارات الصوت الداخل | `ws/02-speech-input` | `C:\najm\suadi-inglish-worktrees\ws-02-speech-input` | `لم يبدأ` |
| `WS-03` | تحليل كلام المتعلم والتصحيح والشرح والرد الديناميكي وprompts واختبارات التقييم | `ws/03-coach-engine` | `C:\najm\suadi-inglish-worktrees\ws-03-coach-engine` | `لم يبدأ` |
| `WS-04` | تجربة الجلسة والواجهة والحالات والانتقالات والجوال والوصول | `ws/04-session-ui` | `C:\najm\suadi-inglish-worktrees\ws-04-session-ui` | `لم يبدأ` |
| `WS-05` | التكامل وE2E وCI والبناء والنشر والأمن والأداء | `ws/05-quality-release` | `C:\najm\suadi-inglish-worktrees\ws-05-quality-release` | `لم يبدأ` |

## مسارات التجارب والتكامل

هذه المسارات نُفذت تحت إشراف `WS-00` في فروع وworktrees مستقلة، ودخلت `main` جميعًا داخل القاعدة البنيوية الواحدة في 27 أغسطس 2026.

| المسار | المهمة | الفرع | الحالة |
| --- | --- | --- | --- |
| `EXP-04B` | مختبر صوت تعبيري آمن بلا Fish Agent | `exp/04b-safe-expressive-voice-lab` | `مدمج` |
| `EXP-05` | مقارنة أصوات ثنائية اللغة بأسماء عمياء | `exp/05-bilingual-voice-audition` | `مدمج` |
| `EXP-06A` | حزمة `English Foundations` بـ384 عنصرًا | `exp/06a-english-foundations-domain-pack` | `مدمج` |
| `EXP-06A.1` | harmonization الأدلة وبوابة جودة المحتوى | `exp/06a1-evidence-harmonization` | `مدمج` |
| `EXP-06B` | runtime المعرفة وتصدير Markdown الحتمي | `exp/06b-knowledge-runtime-integration` | `مدمج` |
| `EXP-06C` | مؤلف الدروس التربوي وgrounding المدرب | `exp/06c-pedagogical-lesson-composer` | `مدمج` |
| `EXP-06D` | runtime المدرب المؤسَّس الحتمي | `exp/06d-grounded-coach-runtime` | `مدمج` |
| `EXP-06E` | تنسيق الجلسة المؤسَّسة ومصالحة الملخص | `exp/06e-grounded-session-orchestration` | `مدمج` |
| `EXP-07A` | تكامل مزود Fish TTS | `exp/07a-fish-tts-provider-integration` | `مدمج` |
| `EXP-08A` | بوابة إصلاح محتوى المدرّس الحي | `exp/08a-live-tutor-content-remediation` | `مدمج` |
| `EXP-08A.1` | إصلاح صنفي قبل المراجعة البشرية | `exp/08a1-pre-human-review-remediation` | `مدمج` |
| `EXP-08A.2` | تصحيح الأسطح المنطوقة قبل المراجعة | `exp/08a2-pre-native-voice-surface-corrections` | `مدمج` |
| `INT-P01` | تكامل Fish TTS البنيوي بفشل مغلق | `int/p01-fish-tts-structural-integration` | `مدمج` |
| `INT-P02` | تركيب بوابة المحتوى مع Fish TTS | `int/p02-content-voice-structural-combination` | `مدمج` |
| `INT-P02A` | تحديث بوابة المحتوى على `EXP-08A.2` | `int/p02a-content-gate-refresh` | `مدمج` |
| `INT-P03` | `Grounded Dynamic TTS Bridge` | — | `لم يبدأ` |

## ملكية الملفات

### WS-00 — القيادة والدمج

- `AGENTS.md`
- `docs/PROJECT_STATUS.md`
- `docs/WORKSTREAMS.md`
- `docs/ACHIEVEMENT_TRACKER.md`
- `docs/DECISIONS.md`
- `docs/HANDOFF_TEMPLATE.md`
- `docs/ROOM_PROMPTS.md`
- مراجعة ودمج أي تغيير على الملفات العامة المشتركة.

### WS-01 — جودة الصوت

- `app/api/tts/**`
- `lib/voice/**`
- اختبارات TTS والصوت الخاصة بها داخل `tests/`.

تترك توصيل أي تغيير يحتاج `app/page.tsx` إلى `WS-04` أو `WS-00`.

### WS-02 — الميكروفون والتحويل إلى نص

- وحدات إدخال الصوت وSTT الجديدة واختباراتها.
- لا تملك `app/page.tsx`؛ تقدم واجهة مستقلة موثقة وتطلب التوصيل من الغرفة المالكة.

### WS-03 — عقل المدرّب

- وحدات التحليل والتصحيح والـprompts واختبارات التقييم الجديدة.
- لا تملك `app/page.tsx` ولا ملفات الصوت الحالية.

### WS-04 — تجربة الجلسة والواجهة

- `app/page.tsx` حصريًا.
- المكونات المرئية والحالات والانتقالات وتجربة الجوال والوصول.
- تنسق أي تعديل على `app/globals.css` مع `WS-00` إذا تزامن مع عمل غرفة أخرى.

### WS-05 — الجودة والنشر

- اختبارات التكامل وE2E وملفات CI والنشر وفحوصات الأمن والأداء.
- لا تغيّر إعدادًا عامًا أو ملف قفل دون موافقة `WS-00`.

### الطبقات البنيوية — ملكية `WS-00` حتى تُسند صراحةً

دخلت هذه المسارات `main` مع القاعدة البنيوية، ولا تعدّلها أي غرفة دون تكليف مكتوب من `WS-00`:

- `knowledge/**` — حزمة المحتوى وتصديراتها. تُولَّد من `scripts/harmonize-english-foundations-pack.mjs`؛ لا تُحرَّر ملفات الحزمة يدويًا، لأن أول تشغيل للمولّد يمحو التحرير.
- `lib/knowledge/**` — runtime المعرفة، ومؤلف الدروس، وبوابة `isLiveTutorEligible()`.
- `lib/coach/**` — عقود المدرب المؤسَّس وruntime الحتمي وgrounding.
- `lib/session/**` — عقود الجلسة المؤسَّسة وruntime المصالحة.
- `lib/voice/**` و`lib/fish/**` — طبقة المزود وtransport الـFish الوحيد.
- `app/api/knowledge/**` و`app/api/session/**` و`app/api/fish/**` و`app/api/tts/**`.
- `scripts/**` — المولّد والمدقق وسكربتات البناء.
- `app/exp-*/**` — صفحات المختبر المعزولة؛ ليست جزءًا من العرض الأساسي.

قواعد ملزمة على هذه الطبقات:

- عقد `POST /api/tts` هو `{ scriptId }` فقط؛ لا يُوسَّع دون قرار في `docs/DECISIONS.md`.
- لا تستورد وحدة تحت `lib/coach/` أو `lib/knowledge/` أو `lib/session/` أو `app/api/session/` أو `app/api/coach/` مزود الصوت أو transport الـFish. الفصل محروس باختبار.
- لا تُنشأ بوابة أهلية منافسة لـ`isLiveTutorEligible()`.
- لا تُعدَّل `.gitattributes`؛ سياسة نهايات الأسطر جزء من القاعدة المحققة.

## بروتوكول المهمة والتسليم

1. تثبت الغرفة أنها على الفرع والـworktree الصحيحين وأن شجرة العمل آمنة.
2. تسجل الناتج واختبار القبول وحتى ثلاثة مخاطر وفحوصها الوقائية.
3. تنفذ مهمة واحدة فقط، ثم تشغّل التحقق المناسب.
4. تنشئ commit مستقلًا ولا تدمجه إلى `main`.
5. تكتب بطاقة الإنجاز في `docs/handoffs/WS-XX.md` وفق القالب الرسمي.
6. تراجع `WS-00` الدليل والتداخل قبل الدمج، ثم تحدّث وثائق الحالة.

إذا احتاجت الغرفة ملفًا خارج ملكيتها، تسجل الطلب والسبب واختبار القبول المطلوب في بطاقة التسليم وتتوقف عن تعديل ذلك الملف.
