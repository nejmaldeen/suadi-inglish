# WS-00 — INT-P02: Content Gate + Fish TTS Structural Combination

## 1. الهوية

| البند | القيمة |
| --- | --- |
| Branch | `int/p02-content-voice-structural-combination` |
| Worktree | `C:\najm\suadi-inglish-worktrees\int-p02-content-voice-structural-combination` |
| Base SHA (EXP-08A) | `e84f0524dec190813674490efe67873471522cf0` |
| Merged SHA (INT-P01) | `791c0a1368df9a6585cb5a0f3f7ccb377e3628f8` |
| merge-base | `dca53f032e065b11bb935f1c4b8e550fdaa30a8a` (EXP-06E) |
| Merge commit | `5f2775ef5fc723f8222904d312af6ad7794e045f` |
| Final SHA | رأس الفرع بعد سلسلة §1.1 (آخر commit فيها) |
| GitHub | https://github.com/nejmaldeen/suadi-inglish/tree/int/p02-content-voice-structural-combination |

### 1.1 سلسلة الـcommits على هذا الفرع

| # | SHA | الوصف |
| --- | --- | --- |
| 1 | `5f2775e` | merge — دمج INT-P01 داخل قاعدة EXP-08A بـ`--no-ff` |
| 2 | `ac4cc49` | test — توسيع قاعدة حارس العزل إلى EXP-08A (§8) |
| 3 | `b776ff3` | docs — هذا التسليم |
| 4 | `4794b5e` | docs — توضيح سلوك نهايات الأسطر (§11) |
| 5 | (هذا الـcommit) | docs — تثبيت سلسلة الـcommits بدل SHA ذاتي المرجع |

لا تغييرات شيفرة تشغيلية بعد الـcommit رقم 2؛ الباقي توثيق فقط.

الـmerge-base المرصود طابق المتوقع `dca53f0` تمامًا قبل الدمج.

## 2. هل حصل conflict؟

**لا.** مجموعتا الملفات غير متقاطعتين إطلاقًا: تقاطع `EXP-08A ∩ INT-P01` = صفر ملف.
تم الدمج بـ`--no-ff` باستراتيجية `ort` دون أي تدخل يدوي.

## 3. الملفات القادمة من EXP-08A (25 ملفًا)

`knowledge/domain-packs/english-foundations-v1/` : `common-errors.json`, `dialogues.json`,
`idioms-proverbs.json`, `phrases.json`, `pronunciation.json`, `vocabulary.json`

`knowledge/exports/fish/english-foundations-v1/` : `M01`–`M08` + `manifest.json`

`lib/knowledge/` : `contracts.ts`, `runtime.ts`

`scripts/` : `harmonize-english-foundations-pack.mjs`, `validate-english-foundations-pack.mjs`, `export-fish-knowledge.mjs`

`tests/` : `english-foundations-pack`, `knowledge-runtime`, `pedagogical-lesson-composer`, `grounded-coach-runtime`

`docs/handoffs/WS-00-EXP-08A.md`

## 4. الملفات القادمة من INT-P01 (11 ملفًا)

`.env.example` (M) · `app/api/tts/route.ts` (M) · `lib/fish/audition.ts` (M) · `lib/fish/tts.ts` (M)

`lib/voice/fish.ts` (A) · `lib/voice/provider.ts` (A)

`tests/fish-tts-provider` (A) · `tests/tts-provider-selection` (A) · `tests/tts-route-fish` (A) · `tests/tts-transport-isolation` (A)

`docs/handoffs/WS-00-INT-P01.md` (A)

لم يظهر أي ملف غير متوقع. `app/page.tsx` و`package.json` و`package-lock.json` **لم تتغير** إطلاقًا.

## 5. إثبات عدم تغيّر محتوى EXP-08A

`git diff e84f052 HEAD -- knowledge/ lib/knowledge/ scripts/` = **فارغ**.

تطابق tree hashes بايتًا:

| المسار | 08A | HEAD |
| --- | --- | --- |
| `knowledge/` | `3a44d3b4…` | `3a44d3b4…` |
| `knowledge/domain-packs/english-foundations-v1` | `5c4db091…` | `5c4db091…` |
| `knowledge/exports/fish/english-foundations-v1` | `6d472035…` | `6d472035…` |
| `lib/knowledge/` | `edd64723…` | `edd64723…` |

وblob hashes متطابقة للسكربتات الثلاثة ولاختبارات EXP-08A الأربعة. لم تُعدَّل الحوارات ولا
`common-errors` ولا أي عنصر محتوى لإنجاح اختبار.

## 6. إثبات بقاء INT-P01 وinvariants الصوت

الملفات العشرة لـINT-P01 مطابقة **بايتًا** لـ`791c0a1` (blob hash لكل ملف).
الاستثناء الوحيد `tests/tts-transport-isolation.test.mjs` — انظر §8.

| Invariant | الحالة |
| --- | --- |
| canonical transport واحد | `lib/voice/fish.ts:218` هو موضع `fetcher(FISH_TTS_URL, …)` الوحيد |
| `/v1/tts` معلن مرة واحدة | `FISH_TTS_URL` في `lib/voice/fish.ts:9` فقط |
| no dual invocation | `lib/fish/tts.ts` و`lib/fish/audition.ts` تستوردان `postFishTtsAudio` وتفوّضان |
| invalid provider ← 503 قبل fetch | يمر، وعدد الاستدعاءات = 0 |
| non-audio 2xx ← reject | يمر (`200` يحمل JSON لا يُسلَّم كصوت) |
| no upstream body leak | يمر (502 لا يسرّب المفتاح ولا جسم المزوّد) |
| `/api/tts` يبقى scriptId-only | يمر (العميل لا يختار صوتًا ولا reference_id ولا model ولا provider) |
| لا arbitrary text | يمر (سكربت غير معروف لا يصل Fish) |

`FISH_AGENT_SESSIONS_URL` و`FISH_ASR_URL` في `lib/fish/adapter.ts` مساران مختلفان
(Agent/ASR) موجودان قبل هذه المرحلة ولا يمسّان مسار TTS.

## 7. النتائج

| الفحص | النتيجة |
| --- | --- |
| `node scripts/validate-english-foundations-pack.mjs` | `VALID` — 384 عنصرًا، 13 مصدرًا، `review_required_count = 21` |
| اختبارات المحتوى (5 ملفات) | 52/52 |
| اختبارات الصوت/TTS (8 ملفات) | تمر بالكامل |
| `tsc --noEmit` | 0 أخطاء |
| `npm run lint` | نظيف، صفر أخطاء وصفر تحذيرات |
| `npm run build` | نجح، و`Validated Sites artifact` نجح |
| `npm test` (الحزمة الكاملة) | **196/196** |
| `git diff --check` | نظيف |

سياسات EXP-08A كما هي: الـ19 الأصلية ⊆ `review_required`؛ `review_required = 21 ≥ 21`؛
runtime المعتمد يستثني `review_required`؛ إعادة التدوير التعليمية = 100%؛ إعادة تدوير
الحوارات = 91.25% (غير مجبَرة على 100%)؛ لا `target_item_ids` فارغة في الأخطاء المعتمدة؛
الحوارات المعتمدة لا تشير إلى `review_required`.

ملاحظة: 156 + 183 لا تُجمع إلى 339 لأن الفرعين يتقاسمان قاعدة EXP-06E نفسها؛ الاتحاد 196.

## 8. التغيير الوحيد المقصود على ملف من INT-P01

`tests/tts-transport-isolation.test.mjs` — سطر `BASE_SHA` فقط، من `dca53f0` إلى `e84f052`
(commit `ac4cc49`).

**السبب:** الاختبار حارس نطاق يقيس `git diff --name-only BASE_SHA` ويؤكد خلوّه من
`knowledge/` و`lib/knowledge/` و`app/api/session/` وغيرها. هذا صحيح على فرع أحادي المسار،
لكنه على INT-P02 يرى محتوى EXP-08A ويصنّفه خطأً بوصفه تغييرًا من مسار الصوت.

**لماذا هذا الحل:** تثبيت القاعدة على EXP-08A يجعل الفرق **بالضبط** مساهمة INT-P01
(11 ملفًا، صفر منها تحت `knowledge/`)، فيحتفظ الحارس بقيمته الحمائية كاملة ولا يصبح فارغًا
(`changed.length > 0` ما زال محققًا). لم يُعدَّل أي محتوى ولا أي سلوك تشغيلي.

القرار اتُّخذ منك صراحةً، ولم يُحَل تلقائيًا.

## 9. الأمن

- لا مفتاح API مكتوب في الشيفرة (مسح أنماط `sk-…`, `AIza…`, `Bearer …`, `xi-api-key`): صفر نتيجة.
- لا ملف `.env` حقيقي متعقَّب؛ `.env.example` فقط وكل قيم المفاتيح فيه فارغة.
- لا تسريب لجسم خطأ المزوّد ولا stack، ولا fallback لمزوّد مجهول.
- لا TTS بنص حر من العميل، ولا `reference_id` مختار من العميل في المسار canonical.
- لا artifacts مولَّدة متعقَّبة (`dist/`, `.next/` غير موجودة في الفهرس).

## 10. Network guard

لم يُنفَّذ أي اتصال حي: لا Fish ولا ElevenLabs ولا Gemini ولا OpenAI ولا Agent ولا
Knowledge Base ولا تثبيت حزم عبر الشبكة. كل `fetch` في طبقة الصوت محقون
(`fetcher: Fetcher = fetch`) وتُمرَّر له نسخة mock في الاختبارات. اختباران يحرسان ذلك
صراحةً ويمران: «no Fish or ElevenLabs call escapes to the real network» و«the TTS suites
open no raw network client».

**التبعيات:** الـworktree لا يحوي `node_modules`. اتُّبع أسلوب EXP-08A نفسه: junction مؤقت
إلى شجرة `node_modules` الموجودة أصلًا في المستودع الرئيسي، ثم أُزيل. لم يُنفَّذ `npm install`
ولا `npm ci`، ولم يُعدَّل `package.json` ولا القفل.

## 11. ملاحظة بيئية (سابقة لهذه المرحلة)

اختبار EXP-08A «regeneration is deterministic» يقارن الملف بعد إعادة توليده بمحتواه قبلها.
المولّد يكتب `LF`، بينما `core.autocrlf=true` على Windows يفحص الملفات إلى `CRLF`.

**الأثر العملي المرصود على Windows:** أول `npm test` بعد checkout جديد يفشل في هذا الاختبار
وحده (195/196) لفارق أسطر بحت، لأن الاختبار نفسه يشغّل `harmonize` فيعيد كتابة الملفات بـ`LF`
— فيُصلح الحالة ذاتيًا. كل تشغيل تالٍ يعطي **196/196**. رُصدت الدورة كاملة: `CRLF` ← فشل واحد
← `LF` ← 196/196 ← 196/196.

الأرقام المعتمدة أعلاه قيست وشجرة العمل بحالة `LF`، وهي ما يخزّنه Git فعلًا وما يُخرجه المولّد.
المحتوى متطابق في الحالتين: `git diff` يبقى فارغًا والفرق في نهايات الأسطر فقط، وblob hashes
بعد التطبيع مطابقة لـ`HEAD`.

شجرة العمل سُلِّمت بحالة `CRLF` النظيفة (`git status` فارغ). هذا سلوك موروث من EXP-08A على
Windows وليس أثرًا لهذا الدمج، وتُرك خارج النطاق عمدًا لأن إصلاحه يقتضي المساس بمحتوى أو
باختبار من EXP-08A.

## 12. ما لم يتم عمدًا

لم يُبنَ ولم يُفعَّل أي من: dynamic grounded TTS bridge · arbitrary text TTS · `session → TTS`
· `STT → session` · live LLM · E2E voice lesson · Fish Agent · Fish Knowledge Base · UI جديد
· auth/database/payment · إصلاحات محتوى جديدة · إصلاحات QA-02.

ولم يُنشأ PR، ولم يُدمج شيء إلى `main`، ولا rebase ولا cherry-pick ولا force push، ولم
يُلمَس فرعا EXP-08A وINT-P01.

## 13. الحالة

حكم EXP-08A **لم يتغيّر**: `BLOCKED_FOR_VOICE_INTEGRATION`.

هذا الفرع **STRUCTURALLY COMBINED** — وليس `LIVE READY` ولا `VOICE READY`.

مسار QA-02 ومراجعة الناطق الأصلي منفصلان ولم يُمسّا.

## 14. الحكم

**READY_FOR_POST_QA_INTEGRATION_WORK**

بمعناه الحرفي فقط: المساران صارا على فرع واحد دون أي regression.
لا يعني اعتماد المحتوى من ناطق أصلي، ولا جاهزية صوت حي، ولا dynamic TTS، ولا LLM حي، ولا E2E.

## 15. الخطوة التالية الوحيدة

مراجعة WS-00 لهذا الفرع، ثم مسار QA-02 / native-human review.
