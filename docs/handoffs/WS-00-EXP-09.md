# WS-00 — EXP-09: Saudi Tutor Style Pack v1 + M01/A1 Runtime Remediation

**الحكم النهائي: `SAUDI_TUTOR_STYLE_M01A1_READY_FOR_FOUNDER_REVIEW`**

مرحلة أسلوب/محتوى/runtime ضيقة. لا STT، ولا LLM حي، ولا TTS حي، ولا اتصال بمزود، ولا تغيير في
`signed_off`، ولا واجهة جديدة.

---

## تعريف المهمة قبل التنفيذ

- **الغرفة:** `WS-00` (مسار تجربة `EXP-09`)
- **الفرع:** `exp/09-saudi-tutor-style-m01a1`
- **مسار worktree:** `C:\najm\suadi-inglish-worktrees\exp-09-saudi-tutor-style-m01a1`
- **الناتج القابل للاختبار:** الأسطح الست لـ`M01/A1` بعد تطبيق حزمة الأسلوب، مع اختبار لقطة دقيق.
- **اختبار القبول:** `tests/saudi-tutor-style-m01a1.test.mjs` يمر 13/13، والمجموعة الكاملة 245/245.
- **أسباب الفشل المحتملة والفحوص الوقائية:**
  1. تسرّب التغيير إلى النص المنطوق → اختبار يثبّت الأسطح الست بايتًا ببايت مقابل جرد `EXP-08A.2`.
  2. كسر الجلسة بسبب طول `coach_text` بعد إدخال الشرح العربي → اختبار حدّ 400 حرف على 24 سياقًا × 6 أدوار.
  3. إضعاف حوكمة `P03` بلا قصد → اختبار يعيد `409` × 6 مع صفر اتصال بمزود، واختبار عزل الفرع.
- **الملفات المتوقعة:** `lib/coach/**`, `lib/session/grounded-runtime.ts`, `tests/**`, `docs/**`.
- **طلبات ملفات خارج الملكية:** مسجَّلة في §8.

---

## 1. الهوية والعزل

| الحقل | القيمة |
| --- | --- |
| الفرع | `exp/09-saudi-tutor-style-m01a1` |
| worktree | `C:\najm\suadi-inglish-worktrees\exp-09-saudi-tutor-style-m01a1` |
| base SHA | `9325f1ff4a80bc3b134005967ee055c7db6b00ee` (`int/p03-grounded-dynamic-tts-bridge`) |
| final SHA | رأس الفرع بعد سلسلة الـcommits أدناه، أي هذا الـcommit نفسه (تسجيله داخل الملف مرجع ذاتي) |
| GitHub | `https://github.com/nejmaldeen/suadi-inglish.git` — دفع عادي، بلا PR وبلا دمج |

الفحص القبلي طابق تمامًا: `git rev-parse int/p03-grounded-dynamic-tts-bridge` أعاد الـSHA المتوقع
حرفًا بحرف، ولم يكن الفرع ولا الـworktree موجودين قبل هذه المرحلة. `main` لم يُلمس.

### سلسلة الـcommits

```
<this commit>  docs(exp-09): record the M01/A1 internal style review and hand off
a64070d        test(exp-09): cover the M01/A1 tutor surfaces and pin the P03 isolation range
32ab4a7        feat(exp-09): apply the tutor style pack to the M01/A1 Arabic surfaces
657d8ca        docs(exp-09): add Saudi Tutor Style Pack v1
9325f1f        docs(int-p03): hand off the grounded dynamic TTS bridge   <- base
```

بلا merge، بلا rebase، بلا cherry-pick، بلا squash، بلا force.

**ملاحظة تشغيلية:** الـworktree لا يحتوي `node_modules`. رُبطت شجرة `C:\najm\Saudi-English` عبر
junction محلي بعد التأكد أن `package.json` و`package-lock.json` متطابقان بالـsha1 بين الشجرتين.
**لا `npm install`، ولا أي طلب شبكة.**

---

## 2. الملفات المعدَّلة

| الملف | التغيير |
| --- | --- |
| `lib/coach/grounding.ts` | +21: دالة مصدَّرة واحدة `describeGroundingItemAr()` بجانب `teachingText`/`spokenText`/`guidanceText` القائمة. لا تعديل على أي اشتقاق قائم. |
| `lib/coach/grounded-runtime.ts` | +28/−7: قوالب `focusInstruction` و`reviewNote` و`correctionNote` العربية، وصياغة `groundedFollowUps` الإنجليزية. لا تغيير في الاختيار ولا التناوب ولا التحقق. |
| `lib/session/grounded-runtime.ts` | +24/−8: `summary_ar` و`strengths` و`next_focus.guidance_ar`. لا تغيير في الدرجة ولا التجميع ولا `validateSummary`. |
| `tests/tts-route-grounded.test.mjs` | +11/−2: تثبيت اختبار عزل `INT-P03` على مدى commits مغلق. |
| `tests/saudi-tutor-style-m01a1.test.mjs` | **جديد** — 13 اختبارًا. |
| `docs/research/SAUDI_TUTOR_STYLE_PACK_V1.md` | **جديد** — حزمة الأسلوب. |
| `docs/reviews/M01_A1_INTERNAL_STYLE_REVIEW.md` | **جديد** — المراجعة للمؤسس. |
| `docs/handoffs/WS-00-EXP-09.md` | **جديد** — هذا التسليم. |

**لم تُلمس:** `knowledge/**`, `lib/knowledge/**`, `lib/voice/**`, `lib/fish/**`, `lib/speech/**`,
`app/api/tts/**`, `app/api/coach/**`, `app/api/session/**`, `app/api/knowledge/**`,
`app/api/stt/**`, `app/page.tsx`, `scripts/**`, `package.json`, `package-lock.json`,
`tsconfig.json`, `.gitattributes`, `.env.example` — محروسة باختبار آلي (§6، اختبار 13).

---

## 3. خريطة مسار `M01/A1` الحقيقي (مفحوصة في الكود، غير مفترضة)

```
knowledge/domain-packs/english-foundations-v1/*.json   (384 عنصرًا، مولَّدة)
  │   الحقول الفعلية المستعملة: word/meaning_ar/example_en · display_text/meaning_ar
  │   wrong/correct/explanation_ar · word/ipa_en_us/coaching_tip_ar · turns[]
  ↓
lib/knowledge/runtime.ts        getItemById() · isLiveTutorEligible()
  ↓
lib/knowledge/pedagogy.ts       createPedagogicalLessonPlan()
  │   plan_id = lesson-M01-A1-9f8a2508
  ↓
lib/coach/grounding.ts          createCoachGroundingContext()
  │   CoachGroundingItem { teaching_text, spoken_text, meaning_or_guidance_ar }
  │   ★ describeGroundingItemAr()  ← أُضيفت هنا
  ↓
lib/coach/grounded-runtime.ts   executeKnowledgeGroundedCoach()
  │   ★ coach_text  (السطح العربي الوحيد المُوجَّه للمتعلم لكل جولة)
  │     tts_text    (= spoken_text أو دور المعلّم؛ لم يتغير)
  │   ★ follow_up_question
  ↓
lib/session/grounded-runtime.ts executeGroundedSessionAction() · reconcileSessionSnapshot()
  │   ★ final_summary.summary_ar / strengths / next_focus.guidance_ar
  ↓
app/api/session/grounded/route.ts        ·  app/exp-06e (مختبر يعرض كل ما سبق)
  ↓
lib/voice/grounded.ts           tts_text ← turn.coach_response.tts_text فقط
  ↓
app/api/tts/route.ts            بوابة isLiveTutorEligible() لكل id في الجولة
  ↓
409  (المحتوى غير معتمد) — لا يصل المزود
```

### نتائج الفحص التي غيّرت خطة العمل

1. **يوجد سطح لغة عربية مستهلَك فعلًا**، فلم تكن الحزمة وثيقة ميتة: `coach_text` يُعرض في
   `app/exp-06d` و`app/exp-06e`، ويُعاد حقنه في `conversation_history` للجولة التالية.
2. **`meaning_or_guidance_ar` كان محسوبًا ومهملًا بالكامل** — `grep` أثبت أن الحقل يُكتب في
   `grounding.ts` ويُعلن في العقد ولا يقرؤه أي مستهلك. هذا هو سبب `تدرب على from.`: الغلوس
   العربي كان موجودًا وجاهزًا ولا يصل المتعلم. الإصلاح استهلك حقلًا قائمًا ولم يخترع حقلًا.
3. **`coach_text` مقيَّد فعليًا بـ400 حرف** عبر `MAX_GROUNDED_HISTORY_TEXT_LENGTH`، لأنه يُغذّى
   إلى `conversation_history`. اكتُشف قبل الكتابة، فأصبح اختبارًا (أقصى طول فعلي: **351** حرفًا
   في `M08/A2` مع تصحيح ومراجعة مساندة معًا).
4. **`explanation_ar_saudi` في الحزمة ليس سطح مدرّس**: قيمته للمفردات نص تنويه
   (`… وليست ادعاءً بلهجة منطقة بعينها.`) وللعبارات مجرد ترجمة. لم يُستعمل.

---

## 4. الأسطح الست — قبل/بعد (الجرد الكامل في `docs/reviews/M01_A1_INTERNAL_STYLE_REVIEW.md`)

`session_seed = M01-A1-default` · `learner_transcript = "Hello, I want to practice."`

| # | القرار | `coach_text` قبل | `coach_text` بعد | `tts_text` |
| --- | --- | --- | --- | --- |
| 1 | `ADAPT_BOTH` | `الدور 1: تدرب على الحوار: Hello. My name is Amal.` | `الدور 1: خلنا نتدرب على الحوار: Hello. My name is Amal.` | `Hello. My name is Amal.` — **بلا تغيير** |
| 2 | `ADAPT_ARABIC` | `الدور 2: تدرب على Good morning. I live in Riyadh.` | `الدور 2: خلنا نتدرب على العبارة: Good morning. I live in Riyadh. يعني صباح الخير. أسكن في الرياض.` | `Good morning. I live in Riyadh.` — **بلا تغيير** |
| 3 | `ADAPT_ARABIC` | `الدور 3: تدرب على from.` | `الدور 3: خلنا نتدرب على كلمة from، ومعناها من.` | `I am from Jeddah.` — **بلا تغيير** |
| 4 | `ADAPT_ARABIC` | `الدور 4: راجع التصحيح المعتمد: Nice to meet with you. → Nice to meet you.` | `الدور 4: خلنا ننتبه لنقطة بسيطة: Nice to meet with you. → Nice to meet you. الفعل meet في معنى التعارف يأخذ مفعولًا مباشرًا بلا حرف جر. إضافة with تنقل تركيب «يتقابل مع» العربي حرفيًا.` | `Nice to meet you.` — **بلا تغيير** |
| 5 | `ADAPT_ARABIC` + `KEEP_AS_IS` للمنطوق | `الدور 5: تدرب على please /pliːz/.` | `الدور 5: خلنا نتدرب على نطق كلمة please.` | `please.` — **بلا تغيير** |
| 6 | `ADAPT_ARABIC` | `الدور 6: تدرب على الحوار: Nice to meet you, Faisal. Where are you from?` | `الدور 6: خلنا نتدرب على الحوار: Nice to meet you, Faisal. Where are you from?` | `Nice to meet you, Faisal. Where are you from?` — **بلا تغيير** |

**الأسطح المنطوقة الست لم تتغير بايتًا واحدًا.** هذه مرحلة لغة مدرّس، لا مرحلة محتوى.

### `please.` — الحكم المطلوب صراحةً

لم تُعامل كخطأ لمجرد أنها شظية. فُحص دورها أولًا في بيانات `pronunciation-m01-001`:
`drill_type = "minimal-pair"` · `sound_focus = "/p/ and /b/"` · `target_words = ["please"]` ·
`minimal_pairs = ["pack / back"]`. دور الجولة نمذجة الكلمة الهدف منفردة لتمييز `/p/` عن `/b/`،
والجملة الكاملة تُضعف الهدف. الكسرة الأولى والنقطة أثر `sentence()` النصي ولا أثر لهما في الصوت.
**`KEEP_AS_IS` مع تبرير، لا افتراض.**

### `follow_up_question`

`What do you say next after: "X."?` → `You hear: "X" What do you say next?`
السبب: `."?` تصادم ترقيمي غير قياسي أمريكيًا، والصياغة كانت صياغة كتاب لا صياغة مدرّس. الاقتباس
نفسه بقي حرفيًا، فبقي السؤال مرتكزًا في دور معلّم حقيقي، والمولِّد والمدقِّق يستعملان الدالة نفسها.

### بطاقة المراجعة

| الحقل | قبل | بعد |
| --- | --- | --- |
| `summary_ar` | `اكتملت جلسة نصية من 6 أدوار، ومورست 5 أهداف أساسية دون تصحيحات فعلية.` | `خلّصنا جلسة نصية من 6 أدوار، وتدرّبنا على 5 أهداف أساسية دون تصحيحات فعلية.` |
| `strengths` | `أكملت …` / `تدرّبت …` / `لم تظهر … القانونية المتاحة.` | `أكملنا …` / `تدرّبنا …` / `ما ظهرت … المعتمدة المتاحة.` |
| `next_focus.guidance_ar` | `ركّز لاحقًا على: city` | `خلنا نركز المرة الجاية على كلمة city، ومعناها مدينة.` |
| `score_note_ar` | — | **`KEEP_AS_IS`** — `Pronunciation Score` نفي تقني لا حشو، ومحروس باختبار `EXP-06E`. |

---

## 5. الحوكمة — لم تتغير

```
signed_off            = 0
pending_native_review = 363
blocked               = 21
live_tutor_enabled    = false
item_count            = 384      validator status: VALID
```

- لم يُضبط `signed_off = true` لأي عنصر.
- لم يُعَد تفسير `signed_off` على أنه «مراجعة AI».
- لا `skipEligibility`، ولا التفاف على المصالحة، ولا نص عميل حر.
- `isLiveTutorEligible()` لم تُلمس، ولم تُنشأ بوابة منافسة.
- `live_tutor_enabled` لم يُفعَّل، ولا يُقرأ من مسار الصوت.
- **دليل حي:** طلب صوت مؤسَّس حقيقي للجولات 1–6 من `M01/A1` يعيد `409`
  `{"error":"Voice content is not approved for live tutoring."}` مع **صفر** استدعاء للمزود
  (الـfetcher المحقون يرمي إن استُدعي، ولم يُستدعَ).

---

## 6. الاختبارات

### جديد: `tests/saudi-tutor-style-m01a1.test.mjs` — 13/13

| # | الاختبار | النتيجة |
| --- | --- | --- |
| 1 | لقطة الأسطح الست الدقيقة لـ`M01/A1` (`coach_text` + `tts_text` + follow-up + ids) | pass |
| 2 | الأسطح المنطوقة الست مطابقة بايتًا ببايت لجرد `EXP-08A.2` | pass |
| 3 | نية `A1` محفوظة: المستوى، الحوار الأساسي، معرّفات المحتوى | pass |
| 4 | بطاقة المراجعة محايدة الجنس ولا تزال مرتكزة على الأدلة | pass |
| 5 | لا عربية داخل `tts_text` — 24 سياقًا × 6 أدوار = 144 دورًا | pass |
| 6 | لا سجل `RED` سعودي في أي سطح عربي (144 دورًا + 24 ملخصًا) | pass |
| 7 | إطار المدرّس لا يفترض جنس المتعلم أبدًا (144 + 24) | pass |
| 8 | `coach_text` يبقى داخل حد 400 حرف حتى مع تصحيح ومراجعة مساندة | pass |
| 9 | حتمية: نفس المدخل ينتج نفس العربية | pass |
| 10 | عدادات الحوكمة كما هي | pass |
| 11 | `M01/A1` الحقيقي ما زال `409` × 6 بصفر اتصال بمزود | pass |
| 12 | عقد `{scriptId}` القديم بلا تغيير (200 + رفض مفتاح زائد + رفض معرّف مجهول) | pass |
| 13 | عزل فرع `EXP-09`: لا حزمة محتوى، ولا knowledge runtime، ولا voice/fish، ولا إعداد مشترك | pass |

### المجموعة الكاملة

```
tests 245   pass 245   fail 0   cancelled 0   skipped 0   todo 0
```

(232 قبل هذه المرحلة + 13 جديدة.)

---

## 7. التحقق الكامل

| الأمر | النتيجة |
| --- | --- |
| `node scripts/validate-english-foundations-pack.mjs` | `"status": "VALID"`، 384 عنصرًا، 13 مصدرًا، خروج 0 |
| `npm exec -- tsc --noEmit` | خروج 0، بلا مخرجات |
| `npm run lint` | خروج 0، بلا تحذيرات |
| `npm test` (بناء + المجموعة) | **245/245**، خروج 0 |
| `npm run build` | خروج 0، Sites artifact مُتحقَّق منه |
| `git diff --check` | خروج 0 (تحذيرات CRLF-عند-اللمسة-التالية فقط، لا أخطاء) |
| `git status --short` | نظيف بعد الـcommits |

**لا اتصال بمزود حي:** كل اختبار صوت يستعمل `fetcher` محقونًا؛ اختبار
`no Fish or ElevenLabs call escapes to the real network` يمر بلا تعديل.

### ملاحظة صدق: فشل عابر واحد

في تشغيل واحد لـ`npm test` فشل اختباران في `tests/english-foundations-pack.test.mjs` بـ
`UNKNOWN: errno -4094` أثناء `fs.writeFileSync` على `dialogues.json` — قفل ملف مؤقت على Windows
بعد إنهاء عملية المولّد المُستدعاة داخل الاختبار. **شجرة العمل بقيت نظيفة** (بلوك `finally`
أعاد البايتات)، وثلاث تشغيلات متتالية بعده أعطت 245/245. الاختبار سابق لهذه المرحلة ولا يمسّه
هذا التغيير، لكنه flake حقيقي مسجَّل هنا لغرفة `WS-05`.

---

## 8. طلبات ملفات خارج الملكية

| الملف | الطلب | السبب |
| --- | --- | --- |
| `docs/research/` و`docs/reviews/` (مجلدان جديدان) | إسناد الملكية في `docs/WORKSTREAMS.md` | التكليف حدد هذين المسارين. لا يوجد لهما مالك في سجل الملكية الحالي. |
| `lib/coach/**` و`lib/session/grounded-runtime.ts` | إقرار لاحق من `WS-00` | مصنَّفان «طبقات بنيوية بملكية `WS-00` حتى تُسند صراحةً»؛ عُدّلا بتكليف مكتوب من المستخدم في `SAUDI-STYLE-01`. |
| `tests/tts-route-grounded.test.mjs` | إقرار التثبيت | مملوك لـ`INT-P03`. التعديل تثبيت مدى commits لا إضعاف؛ التفصيل في §9. |
| `docs/PROJECT_STATUS.md` · `docs/WORKSTREAMS.md` · `docs/ACHIEVEMENT_TRACKER.md` | **لم تُعدَّل** | ملك `WS-00` حصريًا حسب `AGENTS.md`. |

---

## 9. مشكلة بنيوية مكتشفة (وما فُعل بها)

**اختبار عزل مرحلة كان يقارن بشجرة العمل بدل مدى commits مغلق.**

`tests/tts-route-grounded.test.mjs` كان ينفّذ `git diff --name-only <main>` — أي شجرة العمل
الحالية مقابل `main` — ثم يؤكد أن `lib/coach/` لم يتغير. هذا صحيح داخل `INT-P03` وحده، وينزلق
تلقائيًا على كل فرع لاحق: أي مرحلة **مسموح** لها بلمس `lib/coach/` كانت ستُبلَّغ كخرق لـ`INT-P03`
لم يرتكبه `INT-P03`.

الإصلاح: تثبيت الطرفين — `git diff --name-only 6445474 9325f1f`. الضمانة تصبح صحيحة **دائمًا**
بدل «صحيحة الآن»، ولا تُضعَّف: نفس القائمة الممنوعة، نفس التأكيدات. وأُضيف اختبار عزل مستقل
لـ`EXP-09` بمدى الأساس الخاص به.

نفس النمط موجود في `tests/tts-transport-isolation.test.mjs` (`INT-P01`, base `dd97dc2`) ولم
يُلمس لأنه لم ينكسر هنا — قائمته الممنوعة لا تشمل `lib/coach/`. **مسجَّل كدين تقني لـ`WS-05`.**

---

## 10. ما لم يُنفَّذ عمدًا

- **لا `signoff`**: صفر عنصر `signed_off` قبل وبعد.
- **لا بوابة اختبار داخلي**: `INTERNAL-TEST-GATE-01` مهمة تالية مستقلة، لم يُكتب منها سطر.
- **لا اتصال Fish/ElevenLabs حقيقي**، ولا LLM حي، ولا STT، ولا Fish Agent.
- **لا محرك أسلوب جديد** ولا تجريد جديد: التغيير كله داخل الدوال القائمة + دالة مصدَّرة واحدة.
- **لا نظام prompts جديد**، ولا قاعدة بيانات، ولا auth، ولا سطح API جديد.
- **لا مراجعة 384 عنصرًا**، ولا بحث جديد.
- **لا تعديل على `knowledge/**`**: `coaching_tip_ar` لعناصر النطق ما زالت بصيغة الأمر المفرد
  داخل الحزمة؛ إصلاحها يعني تعديل المولّد وإعادة توليد كل الحزمة، وهو أوسع من نطاق هذه المهمة.
  مسجَّل `NEEDS_VERIFICATION` في المراجعة.
- **لا تعديل على `M01/A2`**: رُصد تناقض ترجمة حقيقي في `phrase-m01-008`
  (`Good afternoon, my friend.` ↔ `مساء الخير يا صديقي.`) وسُجل، ولم يُصلَح — خارج `M01/A1`.
- **لا واجهة**: `app/page.tsx` وصفحات المختبر لم تُلمس.
- **لا ادعاء اعتماد بشري**: هذه مراجعة أسلوب داخلية، ولا تُربط بـ`signed_off`.

---

## 11. القيمة للمستخدم

قبل هذه المرحلة كان مدرّس `M01/A1` يخاطب المتعلم بصيغة المذكّر المفرد في كل جولة من كل جلسة،
ويعطيه كلمة إنجليزية مجرّدة (`تدرب على from.`) بدل شرح، بينما الغلوس العربي المدقَّق لنفس العنصر
موجود في الحزمة ولا يصل إليه. الآن: خطاب محايد الجنس بالكامل، وشرح عربي حقيقي مأخوذ من مصدر
موثَّق، وتصحيح مليَّن — بلا أي تغيير في ما سيسمعه المتعلم إنجليزيًا، وبلا أي تخفيف في الحوكمة.

---

## فحص التسليم

- [x] المهمة واحدة وقابلة للإغلاق.
- [x] الناتج موجود وواضح: `docs/reviews/M01_A1_INTERNAL_STYLE_REVIEW.md`.
- [x] اختبار القبول ناجح بنتيجته الفعلية: 13/13 و245/245.
- [x] الدليل قابل للمراجعة: commits، مخرجات اختبار، لقطة الأسطح الست.
- [x] لا أسرار ولا ملفات محلية ولا مخرجات بناء.
- [x] التغييرات داخل النطاق، والطلبات الخارجية مسجَّلة في §8.
- [x] القيمة وما لم يكتمل مذكوران بوضوح.
- [x] شجرة العمل وحالة الفرع موثقتان.

**الخطوة التالية الوحيدة:** مراجعة المؤسس للأسطح الست في
`docs/reviews/M01_A1_INTERNAL_STYLE_REVIEW.md`، ثم — بعد الموافقة فقط — `INTERNAL-TEST-GATE-01`.
