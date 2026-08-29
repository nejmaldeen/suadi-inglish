# WS-00 — EXP-09A: M01/A1 Follow-Up Coherence Micro-Fix

**الحكم النهائي: `M01_A1_FOLLOWUP_COHERENCE_READY`**

إصلاح خلل واحد معروف قبل أول اختبار صوتي: سؤال المتابعة في جولات `M01/A1` كان لا يتبع الجملة
المنطوقة في نفس الجولة. مهمة صغيرة مغلقة. لا STT، ولا LLM، ولا TTS حي، ولا اتصال Fish، ولا
Internal Test Gate، ولا تغيير في أسلوب المدرّس المعتمد في `EXP-09`، ولا تغيير في الجمل الإنجليزية
الست المنطوقة.

---

## 1. الهوية والعزل

| الحقل | القيمة |
| --- | --- |
| الفرع | `exp/09a-m01a1-followup-alignment` |
| worktree | `C:\najm\suadi-inglish-worktrees\exp-09a-m01a1-followup-alignment` (مستقل جديد) |
| base branch | `exp/09-saudi-tutor-style-m01a1` |
| base SHA | `bafccdb2c836635da6890346ab8ccbf8bb4498a1` — طابق المتوقع حرفًا بحرف |
| final SHA | رأس الفرع بعد السلسلة أدناه، أي هذا الـcommit `docs(exp-09a)` نفسه (تسجيله داخل الملف مرجع ذاتي) |
| GitHub | `https://github.com/nejmaldeen/suadi-inglish` — دفع الفرع فقط، بلا PR، بلا دمج إلى `main` |

### سلسلة الـcommits

```
<this commit>  docs(exp-09a): hand off the M01/A1 follow-up coherence micro-fix
1aaa6c0        fix(exp-09a): align the M01/A1 follow-up question to each round's spoken surface
bafccdb        docs(exp-09): record the M01/A1 internal style review and hand off   <- base
```

بلا merge، بلا rebase، بلا cherry-pick، بلا squash، بلا force.

الفحص القبلي: `git rev-parse` للـbase أعاد `bafccdb…` المتوقع. الفرع والـworktree لم يكونا
موجودين قبل هذه المهمة. `main` لم يُلمس. الـworktree لا يحتوي `node_modules` مستقلًا؛ رُبط عبر
symlink إلى `C:\najm\Saudi-English\node_modules` بعد التأكد أن `package.json` و`package-lock.json`
متطابقان بالـsha1 بين الشجرتين. **لا `npm install`، ولا أي طلب شبكة.**

القراءة القبلية: `AGENTS.md`، `README.md`، `docs/PROJECT_STATUS.md`، `docs/WORKSTREAMS.md`،
`docs/ACHIEVEMENT_TRACKER.md`، `docs/DECISIONS.md`، `docs/handoffs/WS-00-EXP-09.md`،
`docs/reviews/M01_A1_INTERNAL_STYLE_REVIEW.md`، واختبارات
`tests/saudi-tutor-style-m01a1.test.mjs` و`tests/grounded-coach-runtime.test.mjs` و
`tests/grounded-session-orchestration.test.mjs`.

---

## 2. السبب الجذري لعدم تطابق سؤال المتابعة

`follow_up_question` كان يُولَّد في `lib/coach/grounded-runtime.ts` عبر دالة `chooseTeacherTurn()`
التي تختار من قائمة `groundedFollowUps(grounding)` — وهذه القائمة مبنية **حصريًا** من أدوار
المعلّم في الحوار الأساسي (`primary_dialogue.turns` حيث `speaker === "teacher"`)، مفهرسة بـ
`turnNumber - 1`.

في المقابل، `tts_text` لأي جولة **لا يكون فيها نوع التركيز `dialogues`** (الجولات 2–5 من دورة
الست) يأتي من `primary.spoken_text` — أي عنصر التركيز المتناوب (عبارة، مفردة، خطأ شائع، نطق)، لا
من دور حوار.

المُختاران (سؤال المتابعة من جهة، والنص المنطوق من جهة) لا يشتركان في أي مدخل، فيتناوبان
**مستقلين**. يتصادفان فقط في الجولتين 1 و6 (كلتاهما تركيز `dialogues`). في الجولات 2–5 يسمع
المتعلم جملة عنصر التركيز ويُسأل عن دور حوار غير ذي صلة.

**الإصلاح (أضيق مصدر حقيقة، ثابت مشترك):** استخراج قرار التركيز الواحد إلى `resolveTurnFocus()`،
واستبدال `chooseTeacherTurn()` بـ`chooseFollowUp(primary, dialogueTurn, grounding)` التي تشتق سؤال
المتابعة من **نفس** `{ primary, dialogueTurn }` الذي يُنتج `tts_text`. المولِّد والمدقِّق
(`validateGroundedResponse`) يستعملان الدالة نفسها، فلا يمكن للسطحين أن يتناوبا مستقلين مرة أخرى
في أي وحدة أو مستوى. لا إعادة تصميم لمعمار الدرس، ولا مساس بالـ24 سياقًا كمحتوى؛ التغيير كله
داخل الدوال القائمة في ملف واحد.

- عنصر تركيز عادي (عبارة/مفردة/خطأ): `You hear: "<الجملة المنطوقة>" Now say it back.`
- عنصر نطق: `Now say "<الكلمة>" again, clearly.` — تدريب نطق صريح، لا سؤال حوار.
- تركيز حوار: `You hear: "<دور المعلّم>" What do you say next?` — **بلا تغيير عن `EXP-09`**.

---

## 3. سؤال المتابعة — قبل/بعد للجولات 1–5

`session_seed = M01-A1-default` · `learner_transcript = "Hello, I want to practice."`

| الجولة | `tts_text` (لم يتغير) | follow-up قبل | follow-up بعد |
| --- | --- | --- | --- |
| 1 | `Hello. My name is Amal.` | `You hear: "Hello. My name is Amal." What do you say next?` | **نفسه** — كان مطابقًا أصلًا |
| 2 | `Good morning. I live in Riyadh.` | `You hear: "Nice to meet you, Faisal. Where are you from?" What do you say next?` | `You hear: "Good morning. I live in Riyadh." Now say it back.` |
| 3 | `I am from Jeddah.` | `You hear: "I'm from Jeddah, but I live in Riyadh now." What do you say next?` | `You hear: "I am from Jeddah." Now say it back.` |
| 4 | `Nice to meet you.` | `You hear: "Thanks. See you in class tomorrow." What do you say next?` | `You hear: "Nice to meet you." Now say it back.` |
| 5 | `please.` | `You hear: "Hello. My name is Amal." What do you say next?` | `Now say "please" again, clearly.` |
| 6 | `Nice to meet you, Faisal. Where are you from?` | `null` (الجلسة انتهت) | `null` — **بلا تغيير** |

---

## 4. إثبات أن الأسطح المنطوقة الست لم تتغير

`m01a1().turns.map(t => t.coach_response.tts_text)` =

```
1. Hello. My name is Amal.
2. Good morning. I live in Riyadh.
3. I am from Jeddah.
4. Nice to meet you.
5. please.
6. Nice to meet you, Faisal. Where are you from?
```

بايتًا ببايت مطابق لجرد `EXP-08A.2` و`EXP-09`. محروس باختبارين:
`EXP-09 leaves every M01/A1 spoken surface byte-identical to the EXP-08A.2 inventory` و
لقطة الأسطح الست الدقيقة. `please.` تبقى تدريب نطق منفرد لا جملة محادثة.

---

## 5. إثبات أن الأسطح العربية من EXP-09 لم تتغير

`m01a1().turns.map(t => t.coach_response.coach_text)` =

```
الدور 1: خلنا نتدرب على الحوار: Hello. My name is Amal.
الدور 2: خلنا نتدرب على العبارة: Good morning. I live in Riyadh. يعني صباح الخير. أسكن في الرياض.
الدور 3: خلنا نتدرب على كلمة from، ومعناها من.
الدور 4: خلنا ننتبه لنقطة بسيطة: Nice to meet with you. → Nice to meet you. الفعل meet في معنى التعارف يأخذ مفعولًا مباشرًا بلا حرف جر. إضافة with تنقل تركيب «يتقابل مع» العربي حرفيًا.
الدور 5: خلنا نتدرب على نطق كلمة please.
الدور 6: خلنا نتدرب على الحوار: Nice to meet you, Faisal. Where are you from?
```

مطابق حرفًا بحرف لجدول `EXP-09` (§4 في `WS-00-EXP-09.md`). محروس باختبار جديد:
`EXP-09A: the M01/A1 Arabic coach_text from EXP-09 is byte-for-byte unchanged`، وبطاقة المراجعة
النهائية محروسة باختبار `EXP-09` القائم (لم يُلمس).

---

## 6. الاختبارات

### الملف: `tests/saudi-tutor-style-m01a1.test.mjs` — 20/20 (كان 13)

اختبارات جديدة (7):

| الاختبار | يثبت |
| --- | --- |
| `EXP-09A: each M01/A1 round 1–5 follow-up rehearses that same round's spoken surface` | كل جولة 1–5: سؤال المتابعة يقتبس حرفيًا نفس `tts_text` الخاص بها (والجولة 5 تدريب نطق على `please`) |
| `EXP-09A: no M01/A1 follow-up quotes a dialogue teacher turn the round did not speak` | لا سؤال متابعة يقتبس أي دور معلّم في الحوار لم تنطقه الجولة نفسها |
| `EXP-09A: round 5 follow-up is a pronunciation drill on ` + "`please`" | الجولة 5: `Now say "please" again, clearly.` — لا `what do you say next` |
| `EXP-09A: round 6 keeps follow_up_question null because the session has ended` | الجولة 6: `session_state = completed` و`follow_up_question = null` |
| `EXP-09A: the M01/A1 Arabic coach_text from EXP-09 is byte-for-byte unchanged` | الأسطح العربية الست من `EXP-09` بلا تغيير |
| `EXP-09A: every module/level follow-up quotes the surface its own round spoke` | الثابت عبر الـ24 سياقًا × 6 أدوار: سؤال المتابعة مرتبط بالنص المنطوق للجولة، والدور الأخير `null` |
| `EXP-09A touches only lib/coach, tests, and docs` | عزل هذا الفرع: لا مساس بأي مسار ممنوع، والتغيير داخل `lib/coach/` و`tests/` و`docs/` فقط |

اختبارات قائمة عُدِّلت:

- لقطة الأسطح الست: حُدِّثت حقول `follow_up_question` للجولات 2–5 إلى القيم المتوائمة الجديدة
  (مع تعليق على كل واحدة)؛ `tts_text` و`coach_text` و`used_target_item_ids` بلا تغيير.
- `EXP-09 changes no live-tutor governance`: أُضيف تأكيدان — `pending_native_review_count = 363`
  و`blocked_count = 21`.
- `EXP-09 touches no content pack …`: ثُبِّت على المدى المغلق `9325f1f..bafccdb` بدل «الأساس
  مقابل شجرة العمل» (§8).

### المجموعة الكاملة

```
tests 252   pass 252   fail 0   cancelled 0   skipped 0   todo 0
```

(245 قبل هذه المهمة + 7 جديدة.)

---

## 7. الحوكمة — لم تتغير

```
signed_off            = 0
pending_native_review = 363
blocked               = 21
live_tutor_enabled    = false
```

- لم يُلمس `live_tutor_review_status` ولا `signed_off` ولا `live_tutor_enabled` ولا
  `isLiveTutorEligible()` ولا سلوك أهلية `P03`.
- طلب صوت مؤسَّس حقيقي للجولات 1–6 من `M01/A1` ما زال يعيد **`409`**
  `{"error":"Voice content is not approved for live tutoring."}` مع **صفر** استدعاء للمزود
  (الـfetcher المحقون يرمي إن استُدعي، ولم يُستدعَ) — محروس باختبار
  `real M01/A1 grounded voice still fails closed with 409 and no provider call` (لم يُلمس).
- عقد `{scriptId}` القديم بلا تغيير — محروس باختبار
  `the legacy {scriptId} voice contract is unchanged by EXP-09` (لم يُلمس).

---

## 8. إصلاح خلل مدى اختبار عزل EXP-09

اختبار `EXP-09 touches no content pack, knowledge runtime, voice layer, or shared config` في
`tests/saudi-tutor-style-m01a1.test.mjs` كان ينفّذ `git diff --name-only <EXP09_BASE_SHA>` — أي
أساس `EXP-09` مقابل **شجرة العمل الحالية**. هذا صحيح داخل `EXP-09` وحده، لكنه على أي فرع لاحق
(مثل هذا الفرع) يقيس `EXP-09` + التغييرات اللاحقة معًا، فتصبح ضمانة `EXP-09` قياسًا لشيء آخر.
هذا نفس نمط الخلل الذي أصلحه `EXP-09` في `tests/tts-route-grounded.test.mjs` (§9 في
`WS-00-EXP-09.md`).

الإصلاح: تثبيت الطرفين — `git diff --name-only 9325f1f bafccdb` (`EXP09_BASE_SHA..EXP09_HEAD_SHA`).
الضمانة تصبح صحيحة **دائمًا** بدل «صحيحة الآن». **لم تُضعَّف المسارات الممنوعة**: نفس القائمة
(`FORBIDDEN_PREFIXES`)، نفس التأكيدات، عُزلت في `assertNoForbiddenPaths()` واستُعملت من الاختبارين.
وأُضيف اختبار عزل مستقل لـ`EXP-09A` يقيس شجرة العمل مقابل `bafccdb` ويؤكد أن التغيير داخل
`lib/coach/` و`tests/` و`docs/` فقط.

`tests/tts-transport-isolation.test.mjs` (نفس النمط، `INT-P01`) لم يُلمس — قائمته الممنوعة لا
تشمل `lib/coach/` فلم ينكسر هنا. مسجَّل كدين تقني لـ`WS-05` في `WS-00-EXP-09.md` ويبقى كذلك.

---

## 9. الملفات المعدَّلة

| الملف | التغيير |
| --- | --- |
| `lib/coach/grounded-runtime.ts` | +224/−47 عبر الملفين. هنا: حذف `groundedFollowUps()` و`chooseTeacherTurn()`؛ إضافة `resolveTurnFocus()` (قرار التركيز الواحد) و`chooseFollowUp()` (سؤال المتابعة مشتق من نفس القرار)؛ تحديث `generateLocalResponse` و`validateGroundedResponse` لاستعمالهما. لا تغيير في التناوب، ولا في `tts_text`، ولا في `coach_text`، ولا في الاختيار العربي. |
| `tests/saudi-tutor-style-m01a1.test.mjs` | 7 اختبارات جديدة، تحديث لقطة الـfollow-up للجولات 2–5، تأكيدا حوكمة إضافيان، تثبيت مدى اختبار عزل `EXP-09` + اختبار عزل `EXP-09A`. |
| `docs/handoffs/WS-00-EXP-09A.md` | **جديد** — هذا التسليم. |

**لم تُلمس:** `knowledge/**`, `lib/knowledge/**`, `lib/voice/**`, `lib/fish/**`, `lib/speech/**`,
`lib/session/**`, `lib/coach/grounding.ts`, `lib/coach/grounded-contracts.ts`, `app/**`,
`app/page.tsx`, `scripts/**`, `package.json`, `package-lock.json`, `tsconfig.json`,
`.gitattributes`, `.env.example`, حزمة المحتوى 384 عنصرًا، قواعد Saudi Tutor Style Pack، الجمل
الإنجليزية الست — محروسة باختباري العزل.

### طلبات ملفات خارج الملكية

| الملف | الطلب | السبب |
| --- | --- | --- |
| `lib/coach/grounded-runtime.ts` | إقرار لاحق من `WS-00` | مصنَّف «طبقة بنيوية بملكية `WS-00` حتى تُسند صراحةً»؛ عُدّل بتكليف مكتوب في `EXP-09A`، بنفس نمط إقرار `EXP-09`. |
| `tests/saudi-tutor-style-m01a1.test.mjs` | إقرار تثبيت مدى العزل | التعديل تثبيت طرفَي `git diff` لا إضعاف؛ نفس القائمة الممنوعة. |

---

## 10. التحقق الكامل

| الأمر | النتيجة |
| --- | --- |
| `npm exec -- tsc --noEmit` | خروج 0، بلا مخرجات |
| `npm run lint` | خروج 0، بلا تحذيرات |
| `npm test` (بناء + المجموعة) | **252/252**، خروج 0 |
| `npm run build` | خروج 0، Sites artifact مُتحقَّق منه |
| `git diff --check` | خروج 0 |
| `git status --short` | ملفان معدَّلان فقط قبل الـcommit، نظيف بعده |

**لا اتصال بمزود حي:** كل اختبار صوت يستعمل `fetcher` محقونًا؛ اختبار
`no Fish or ElevenLabs call escapes to the real network` يمر بلا تعديل.

---

## 11. ما لم يُنفَّذ عمدًا

- **لا `Internal Test Gate`**: `INTERNAL-TEST-GATE-01` مهمة تالية مستقلة، لم يُكتب منها سطر.
- **لا اتصال Fish/ElevenLabs حقيقي**، ولا LLM، ولا STT، ولا Fish Agent، ولا cache حي.
- **لا تغيير في أسلوب المدرّس المعتمد في `EXP-09`**: كل الأسطح العربية الست + بطاقة المراجعة
  بلا تغيير.
- **لا تغيير في الجمل الإنجليزية الست المنطوقة**، ولا في `please.` كتدريب نطق منفرد.
- **لا تغيير في `app/page.tsx`** ولا أي واجهة، ولا `lib/voice/**`، ولا `lib/fish/**`،
  ولا حزمة الـ384 عنصرًا.
- **لا تعديل على `lib/session/grounded-runtime.ts`**: الجلسة تمرر `coach_response` كما هو؛
  سؤال المتابعة يُولَّد كله في `lib/coach/grounded-runtime.ts`.
- **لا صياغة نطق أدق من `Now say "X" again, clearly.`**: `sound_focus` و`minimal_pairs` غير
  متاحين في `CoachGroundingItem`، وإضافتهما تعني تعديل عقود `pedagogy` — أوسع من نطاق هذه المهمة.
- **لا مساس بـ`tests/tts-transport-isolation.test.mjs`**: لم ينكسر هنا؛ يبقى دَينًا لـ`WS-05`.
- **لا `signoff`، ولا ادعاء اعتماد بشري.**

---

## 12. القيمة للمستخدم

قبل هذه المهمة: في الجولات 2–5 من كل جلسة `M01/A1`، يسمع المتعلم جملة ثم يُسأل عن جملة أخرى لا
علاقة لها بها (يسمع «Good morning. I live in Riyadh.» ويُسأل عن «Nice to meet you, Faisal…»).
هذا خلل تماسك في أول شريحة رأسية قبل أول اختبار صوتي. الآن: كل سؤال متابعة يتبع الجملة المنطوقة
في نفس الجولة، والجولة 5 تدريب نطق صريح على `please` — بلا أي تغيير في ما يسمعه المتعلم إنجليزيًا،
ولا في الأسطح العربية، ولا في الحوكمة.

---

## فحص التسليم

- [x] المهمة واحدة وقابلة للإغلاق.
- [x] الناتج موجود وواضح: سؤال متابعة متوائم لكل جولة `M01/A1`.
- [x] اختبار القبول ناجح بنتيجته الفعلية: 20/20 و252/252.
- [x] الدليل قابل للمراجعة: قبل/بعد للجولات 1–5، لقطات، مخرجات اختبار.
- [x] لا أسرار ولا ملفات محلية ولا مخرجات بناء.
- [x] التغييرات داخل النطاق، والطلبات الخارجية مسجَّلة في §9.
- [x] القيمة وما لم يكتمل مذكوران بوضوح.
- [x] شجرة العمل وحالة الفرع موثقتان.

**الخطوة التالية:** مراجعة `WS-00`، ثم — بعد موافقة المؤسس على أسطح `EXP-09` —
`INTERNAL-TEST-GATE-01`.
