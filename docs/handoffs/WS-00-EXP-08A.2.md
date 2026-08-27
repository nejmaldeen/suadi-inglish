# WS-00 — EXP-08A.2: Narrow Pre-Native Voice-Surface Corrections

مهمة إصلاح ضيقة بعد QA-03. لا TTS حي، ولا LLM حي، ولا STT، ولا Fish Agent، ولا provider calls.

- الفرع: `exp/08a2-pre-native-voice-surface-corrections`
- worktree: `C:\najm\suadi-inglish-worktrees\exp-08a2-pre-native-voice-surface-corrections`
- القاعدة: `exp/08a1-pre-human-review-remediation` @ `3e5db997368795478a43e08acef32688e904cedf`
- SHA النهائي: `<انظر git log على الفرع بعد الدفع>` (ثلاثة commits ضيقة فوق القاعدة)
- GitHub: لا PR ولا merge. دفع عادي (`git push`) إلى `exp/08a2-pre-native-voice-surface-corrections` فقط.
- Commits:
  1. `fix: repair disconnected teacher reply in dialogue-m01-003`
  2. `fix: ground TTS-safe spoken surfaces and a deterministic turn rotation`
  3. `test: cover EXP-08A.2 spoken-surface and rotation regressions`
- الملفات المعدَّلة (8):
  - `scripts/harmonize-english-foundations-pack.mjs`
  - `knowledge/domain-packs/english-foundations-v1/dialogues.json`
  - `knowledge/exports/fish/english-foundations-v1/M01-greetings.md`
  - `knowledge/exports/fish/english-foundations-v1/manifest.json`
  - `lib/coach/grounding.ts`
  - `lib/coach/grounded-runtime.ts`
  - `lib/knowledge/pedagogy-contracts.ts`
  - `tests/grounded-coach-runtime.test.mjs`
- لم تُلمس: `app/api/tts/**`, `lib/voice/**`, `lib/fish/**`, أي مسار STT، أي Dynamic TTS Bridge.

**هذه المرحلة لا تجعل المحتوى native-approved ولا composed-output eligible.** الحكم النهائي في
القسم 9 يعكس ذلك صراحة.

---

## 1. dialogue-m01-003 — قبل/بعد ومصدر الحقيقة

### قبل

```
teacher: Good evening. Have we met before?
learner: Yes, we met at the training day in March. I'm Faisal.
teacher: I do. You made a good first impression that day.
```

`"I do."` لا تطابق أي فعل في سؤال «Have we met before?» (لا يوجد فعل مساعد do في السؤال أصلًا)،
ولا تطابق الغلوس العربي «أتذكر».

### بعد

```
teacher: Good evening. Have we met before?
learner: Yes, we met at the training day in March. I'm Faisal.
teacher: I do remember. You made a good first impression that day.
```

### مصدر الحقيقة

الإصلاح في `scripts/harmonize-english-foundations-pack.mjs` (سطر `T("teacher", "I do remember. ...`)
ثم إعادة التوليد بالمسار القانوني:

```
node scripts/harmonize-english-foundations-pack.mjs
  → Harmonized English foundations pack: 384 core items, 0 signed off for live tutoring.
node scripts/export-fish-knowledge.mjs
  → Generated 8 files with 363 approved items.
```

لا JSON-only patch. `display_text` و`tts_text` يتطابقان لأن `T()` تشتق كليهما من نفس `en`.
الفرق الوحيد الناتج في `knowledge/domain-packs/.../dialogues.json` سطران (display_text +
tts_text)، وفي `knowledge/exports/fish/.../M01-greetings.md` السطر المقابل، وفي `manifest.json`
`size_bytes`/`sha256` لذلك الملف فقط.

---

## 2. خوارزمية الاختيار — قديم مقابل جديد

### قديم (`lib/coach/grounded-runtime.ts`)

```ts
const primary = choose(grounding.primary_targets, request.turn_number - 1);
```

`grounding.primary_targets` مُرتَّبة بترتيب ثابت: vocabulary ثم phrases ثم common_errors ثم
pronunciation ثم expressions (`lib/coach/grounding.ts`). الفهرسة بـ`turn_number - 1 % length`
تعني أن الأدوار الأولى تقع كلها داخل صندوق vocabulary إذا كان عدده ≥ 6 (وهو الحال عادة، 8
مطلوبة). **الحوار الأساسي لم يكن أبدًا جزءًا من هذا التناوب** — كان يُستعمل فقط كـfallback نصّي
(`turns[0]`) حين يكون `primary_targets` فارغًا بالكامل، وهي حالة نادرة. النتيجة: جلسة من 6 أدوار
تنطق مفردات فقط، ولا الحوار ولا العبارة يصلان الصوت أبدًا في المسار الشائع.

### جديد

```ts
const FOCUS_ROTATION: LessonContentType[] =
  ["dialogues", "phrases", "vocabulary", "common_errors", "pronunciation", "expressions"];

function resolveFocusType(context, turnNumber) {
  const hasContent = (type) =>
    type === "dialogues" || context.primary_targets.some((item) => item.content_type === type);
  const startIndex = (turnNumber - 1) % FOCUS_ROTATION.length;
  for (let offset = 0; offset < FOCUS_ROTATION.length; offset += 1) {
    const candidate = FOCUS_ROTATION[(startIndex + offset) % FOCUS_ROTATION.length];
    if (hasContent(candidate)) return candidate;
  }
  return "dialogues";
}
```

- فتحة واحدة محجوزة لكل نوع في كل دورة من 6 أدوار. `dialogues` أولًا فلا يُزاح، و`phrases` ثانيًا
  فتصل الصوت مرة واحدة على الأقل إذا وُجدت عبارة أساسية.
- إذا كان النوع المحجوز فارغًا في هذا السياق (مثال: M08/B1 بلا phrases أساسية)، ينتقل نفس الدور
  إلى النوع التالي في القائمة بدل اختيار عنصر فارغ أو السكوت — **بدون** ترقية أي
  `supporting_review` إلى primary.
- عنصر الحوار المنطوق فعليًا يُختار بدوره من أدوار المعلّم الحقيقية:
  `chooseDialogueTeacherTurn` تفهرس `primary_dialogue.turns.filter(speaker === "teacher")`
  بـ`turn_number - 1 % length`، فلا تكرر السطر الأول دائمًا.
- الاختيار كله دالة نقية في `module + level + seed (عبر grounding) + turn_number` — لا حالة، لا
  عشوائية، فالحتمية محفوظة (مُثبتة في القسم 6).
- `supporting_review` وcorrection وfollow_up_question لم تتغير منطقيًا.
- غُلاف `"Practice turn N. "` حُذف من `tts_text`؛ رقم الدور بقي في `coach_text` العربي
  (`"الدور N: ..."`) فقط، كما طلبت المهمة.

---

## 3. الأسطح المنطوقة الخاصة بكل نوع

مشكلة الجذر: `teaching_text` (تسمية موجزة للتعليمة العربية) كان يُعاد استعماله حرفيًا كـ`tts_text`.
لذلك: مفردة منفردة، أو IPA خام، أو "wrong → correct" كانت تصل الصوت.

الحل: حقل جديد `spoken_text` على `CoachGroundingItem` (`lib/knowledge/pedagogy-contracts.ts`)،
محسوب في `grounding.ts` بجانب `teaching_text` الموجود أصلًا — لا بديل له، فـ`teaching_text` ما
زال يُستعمل في `coach_text` العربي حيث الشكل الموجز مناسب (مثال: "راجع التصحيح المعتمد: wrong →
correct" في النص العربي مقبول، لأنه ليس صوتًا).

**لماذا حقل جديد لا حل داخل `grounded-runtime.ts` فقط؟** كل نوع يحتاج حقلًا خامًا مختلفًا من
`KnowledgeItem` نفسه (`example_en`, `display_text`, `correct`, `word`, `expression_en`) لا يصل
إلى `grounded-runtime.ts` إلا عبر `plan`، وكان سيعني تكرار نفس تبديل الأنواع الموجود أصلًا في
`grounding.ts::teachingText` في ملف ثانٍ. حساب واحد في مكان واحد (حيث العنصر الخام والنوع
متوفران معًا) أقل خطرًا من تفكيك type-switch إلى ملفين.

| النوع | `teaching_text` (تعليمة عربية) | `spoken_text` (TTS) | الحقل الخام |
| --- | --- | --- | --- |
| vocabulary | الكلمة المفردة | جملة `example_en` كاملة | `example_en` |
| phrases | `display_text` | `display_text` نفسه | `display_text` |
| common_errors | `wrong → correct` | `correct` فقط، بلا سهم | `correct` |
| pronunciation | `word ipa_en_us` | `word` فقط، بلا IPA خام | `word` |
| expressions | `expression_en` | `example_en` إن وُجد وإلا `expression_en` | `example_en` ?? `expression_en` |

تحقّقتُ من البيانات الفعلية قبل الكتابة: **160/160** مفردة تملك `example_en`، **96/96** عبارة
تملك `display_text`، **48/48** خطأ يملك `correct`، **40/40** نطق يملك `word`، **16/16** تعبيرًا
يملك `example_en`. لا حقل مُخترَع.

---

## 4. الأسطح المنطوقة الست الفعلية لـ M01/A1 (seed = `M01-A1-default`)

`plan_id` الفعلي بعد التوليد: **`lesson-M01-A1-9f8a2508`** — يطابق المتوقع تمامًا.

| الدور | النوع المختار | `tts_text` (المنطوق فعليًا) | `used_target_item_ids` |
| --- | --- | --- | --- |
| 1 | dialogues | `Hello. My name is Amal.` | `dialogue-m01-001` |
| 2 | phrases | `Good morning. I live in Riyadh.` | `dialogue-m01-001`, `phrase-m01-004` |
| 3 | vocabulary | `I am from Jeddah.` | `dialogue-m01-001`, `vocab-m01-010` |
| 4 | common_errors | `Nice to meet you.` | `dialogue-m01-001`, `error-m01-003` |
| 5 | pronunciation | `please.` | `dialogue-m01-001`, `pronunciation-m01-001` |
| 6 | dialogues (fallback؛ expressions فارغة عند A1 في M01) | `Nice to meet you, Faisal. Where are you from?` | `dialogue-m01-001` |

لا واحد من الستة يساوي `city` أو `country` أو `from` أو `live` أو `evening` أو `spell` ككلمة
مفردة. الدور 3 يستعمل جملة `example_en` الكاملة لـ`vocab-m01-010` (`from`) لا الكلمة وحدها.
الدور 4 لا يحتوي السهم. الدور 5 لا يحتوي `/pliːz/` (يبقى في `coach_text` العربي فقط، وهو مقبول
لأنه ليس صوتًا). الحوار يصل الصوت مرتين (1 و6)؛ العبارة تصل مرة (2).

`follow_up_question` (لم يُعَد تصميمه، خارج نطاق QA-03 عمدًا) بقي مرتكزًا في أدوار المعلّم نفسها،
مثال الدور 1: `What do you say next after: "Hello. My name is Amal."?`.

---

## 5. جرد المراجعة البشرية النهائي لـ M01/A1 (لا يُعتبر native-approved)

لكل الأدوار الستة أعلاه: `grounding_id = grounding-lesson-M01-A1-9f8a2508`،
`primary_dialogue = dialogue-m01-001`، لا `correction` (النص التجريبي `"Hello, I want to
practice."` لا يطابق أي `wrong` معتمد).

**KnowledgeItem IDs المستعملة فعليًا عبر الأدوار الستة:**
`dialogue-m01-001`, `phrase-m01-004`, `vocab-m01-010`, `error-m01-003`, `pronunciation-m01-001`.

**الأسطح المنطوقة النهائية:** الجدول في القسم 4 أعلاه (عمود `tts_text`).

**أسطح follow-up:** أسئلة "What do you say next after: ...?" مرتكزة في أدوار معلّم
`dialogue-m01-001` الأربعة، مُعاد تدويرها حسب الدور — لم يتغيّر منطقها في هذه المرحلة.

**أي wrapper بقي:** لا شيء في `tts_text`. `coach_text` العربي وحده يحمل `"الدور N: "` كبادئة،
وهذا نص عربي موجّه للمتعلم لا غلاف تصحيح/debug.

**تصحيحات محتملة:** لا تصحيح ظهر في هذا التشغيل لأن النص التجريبي المستعمل لا يطابق أي
`wrong` معتمد في M01/A1؛ آلية `findCorrection` نفسها لم تتغير، ومختبَرة في
`tests/grounded-coach-runtime.test.mjs` (`correction is evidence-bound...`).

هذا الجرد **ليس** اعتمادًا لناطق أصلي ولا لأي مرحلة composed-output.

---

## 6. تدقيق الانحدار الشامل — 24 سياقًا × 6 أدوار

شغّلته يدويًا (سكربت مؤقت حُذف بعد التحقق، ثم أُعيد كاختبار دائم — القسم 8 اختبار C/E) على كل
`module × level` (8 وحدات × 3 مستويات) بـ`session_seed = "{module}-{level}-default"` ثم
`"{module}-{level}-audit"` في الاختبار الدائم، بست أدوار لكل سياق:

| الفحص | النتيجة |
| --- | --- |
| raw IPA في `tts_text` (`/.../ `) | **0 / 144 دورًا** |
| سهم "wrong → correct" في `tts_text` | **0 / 144** |
| مفردة منفردة في `tts_text` رغم توفر `example_en` | **0 / 144** |
| الحوار الأساسي يصل الصوت خلال 6 أدوار | **24 / 24 سياقًا** |
| العبارة الأساسية تصل الصوت خلال 6 أدوار عند وجودها | **23 / 23 سياقًا فيها عبارة أساسية** (M08/B1 الوحيد بلا عبارة أساسية أصلًا — ندرة معروفة من EXP-08A.1، لا تراجع) |
| `validateGroundedResponse` يرمي خطأ | **0 / 144** |
| نفس المدخل → نفس المخرج (تشغيلان متتاليان) | **24 / 24 سياقًا متطابقة تمامًا** |

M08/B1 وحده `hasPrimaryPhrase = false` — يطابق §15 من QA-02/EXP-08A.1 (0/4 عبارات دقيقة
معتمدة)، وليس انحدارًا جديدًا.

---

## 7. الحوكمة — لم تتغير

```
node scripts/validate-english-foundations-pack.mjs → "status": "VALID"
signed_off: 0
pending_native_review: 363
blocked: 21
live_tutor_enabled: false
item_count: 384
review_required_count: 21
```

لم يُلمس `live_tutor_review_status` ولا `isLiveTutorEligible` ولا أي منطق signoff. لا composed-
output eligibility helper أُضيف هنا (تلك مهمة INT-P03 المعلنة).

---

## 8. نتائج التحقق الكامل

| فحص | النتيجة |
| --- | --- |
| `node scripts/validate-english-foundations-pack.mjs` | VALID — 384 عنصرًا، الحوكمة كما في §7 |
| `node scripts/harmonize-english-foundations-pack.mjs` | 384 عنصرًا، 0 signed off |
| `node scripts/export-fish-knowledge.mjs` | 8 ملفات، 363 عنصرًا معتمدًا |
| `node_modules/.bin/tsc --noEmit` | 0 أخطاء |
| `node_modules/.bin/eslint .` | نظيف |
| `node --test "tests/*.test.mjs"` | **172 / 172** (كان 168 في EXP-08A.1؛ +4 اختبارات EXP-08A.2 جديدة: A/B/C-E/D) |
| `bash scripts/build-verified.sh` (يوازي `npm run build`) | نجح، Sites artifact مُتحقَّق منه |
| `git diff --check` | نظيف |
| `git status --short` (بعد commits) | نظيف |
| EXP-06B knowledge runtime | يمر |
| EXP-06C lesson composer | يمر |
| EXP-06D grounded coach | يمر (بما فيها فحص غياب Fish/LLM/Agent/audio/TTS endpoint) |
| EXP-06E grounded session orchestration | يمر (42/42 اختبارًا في ملفه، بما فيها replay الحتمي و24-context) |
| فحص الأسرار في الـdiff | لا شيء (`sk-`, `api_key=`, روابط https غير مصادر البيانات المعروفة) |
| اتصال خارجي في الملفات المعدَّلة | لا شيء؛ `fetcher`/`environment` لم تُستدعَ في اختبارات EXP-06D |
| ملفات TTS/voice/fish provider | لم تُلمس (`app/api/tts/**`, `lib/voice/**`, `lib/fish/**` خارج الـdiff تمامًا) |

ملاحظة تشغيلية: الـworktree لا يحتوي `node_modules` (كما في EXP-08A.1). رُبطت شجرة المستودع
الرئيسي عبر junction محلي (`New-Item -ItemType Junction`) لتشغيل `tsc`/`eslint`/`build` — لا
`npm install`، لا طلب شبكة. `package.json` بين هذا الفرع والمستودع الرئيسي يختلف بسطر واحد فقط
(`@fishaudio/agent-client` غير مستعملة هنا)، وlockfile يطابق حرفيًا worktree `exp-06e` القائم على
نفس الأسرة.

---

## 9. الحكم النهائي

**READY_FOR_LIMITED_QA_RECHECK**

الثلاث HIGH من QA-03 مغلقة تحديدًا:

1. `dialogue-m01-003` — السطر المكسور استُبدل من المصدر (harmonizer) وأُعيد التوليد قانونيًا.
2. لا مفردة منفردة، ولا IPA خام، ولا سهم تصحيح يصل `tts_text` بعد الآن — عبر `spoken_text` جديد
   محسوب حسب نوع كل عنصر من حقول فعلية موجودة في البيانات.
3. starvation الحوار/العبارة أُغلق بتناوب حتمي محجوز الفتحات؛ الحوار يصل الصوت في كل الـ24
   سياقًا، والعبارة الأساسية تصل الصوت في كل سياق تملك فيه عبارة أساسية.

الحوكمة، بوابة التوقيع البشري، وgrounding/source validation كلها كما كانت. لم يُلمس أي ملف TTS
حي، ولم يُستدعَ أي provider، ولم يتغيّر `follow_up_question` تصميميًا (خارج نطاق QA-03 عمدًا).

**ما لا تدّعيه هذه المرحلة:**

- **ليست** READY_FOR_NATIVE_HUMAN_REVIEW. صفر عنصر `signed_off`.
- **ليست** READY_FOR_VOICE_INTEGRATION. لم يُلمس أي مسار TTS/Fish حي.
- جرد M01/A1 في §5 مرجع تقني لا اعتماد بشري.
- لا composed-output eligibility أُنشئت؛ تلك مهمة INT-P03 منفصلة.

المطلوب التالي: QA محدود على هذه الثلاث HIGH فقط، لا إعادة تدقيق الـ384 عنصرًا كاملة.
