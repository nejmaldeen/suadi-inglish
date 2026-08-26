# WS-00 — EXP-08A: Live Tutor Content Remediation Gate

مرحلة إصلاح محتوى وجودة وربط فقط. لا صوت، ولا TTS، ولا LLM حي، ولا STT.

- الفرع: `exp/08a-live-tutor-content-remediation`
- worktree: `C:\najm\suadi-inglish-worktrees\exp-08a-live-tutor-content-remediation`
- القاعدة: `dca53f032e065b11bb935f1c4b8e550fdaa30a8a` (exp/06e-grounded-session-orchestration)

---

## 1. السبب الجذري الذي عالجته هذه المرحلة

الحوارات الـ24 لم تكن مكتوبة أصلًا. كان
`scripts/harmonize-english-foundations-pack.mjs`
يبنيها آليًا: يأخذ عبارات الوحدة (1‑5 لـ A1، و6‑9 لـ A2، و10‑12 لـ B1)، يرصّها أدوارًا
متناوبة، ثم يلحق بها خاتمة جاهزة (`Thanks. That helps.` / `You're welcome.`).

لذلك كانت كل حوارات QA-01 غير مترابطة بنيويًا: لم تكن حوارات فيها انحراف، بل قوائم عبارات
تحمل تسميات متحدث.

النتيجة العملية: إصلاح `dialogues.json` وحده كان سيُمحى عند أول تشغيل للمولّد. لذلك
نُقل الإصلاح إلى المولّد نفسه، وأصبحت الحوارات مُعرَّفة يدويًا داخل `dialogueDefinitions`،
وأضيف اختبار `regeneration is deterministic and preserves the remediation` يعيد تشغيل
المولّد ويقارن الملفات بايت ببايت.

## 2. سياسة recycling الجديدة

القيد القديم كان يفرض:

```
phrase_recycling_percent === 100
dialogue_recycling_percent === 100
```

أي أن كل كلمة يجب أن تظهر في عبارة **و** حوار. هذا هو ما كان يحشو الحوارات.

الآن:

| المقياس | القيمة | مفروض؟ |
| --- | --- | --- |
| `phrase_recycling_percent` | 99.38 | لا (قياس) |
| `dialogue_recycling_percent` | 91.25 | لا (قياس) |
| `instructional_recycling_percent` (اتحاد) | **100** | نعم |

الكلمة الوحيدة خارج العبارات هي `vocab-m01-006` (goodbye)، لأن العبارة الوحيدة التي كانت
تحملها هي `phrase-m01-012` المعطوبة؛ وهي الآن مغطاة داخل `dialogue-m01-001`.
`unused_instructionally` = `[]`.

## 3. سياسة review_required الجديدة

- قبل: 19، وبعد: **21**.
- الـ19 الأصلية محفوظة كلها ولم يُرفع عنها العَلَم: `phrase-m08-010/011/012` + `idiom-mXX-001/002` للوحدات الثماني.
- المدقق صار يفحص `original ⊆ current` بدل `current === 19`، ويؤكد أن كل عنصر من الـ19 خارج runtime المعتمد.
- الإضافتان: `error-m06-004` و`error-m08-006` (السبب في القسم 6).

## 4. جدول الحوارات الـ24 (كلها أُعيدت كتابتها)

| ID | المستوى | الموقف الجديد | لماذا أصبح مترابطًا |
| --- | --- | --- | --- |
| dialogue-m01-001 | A1 | لقاء أول في مركز لغة | كل سؤال يتبعه جوابه؛ سؤال الأصل يُجاب بالأصل لا بتحية |
| dialogue-m01-002 | A2 | تقديم زميل في المكتب | طلب التهجئة يأتي بعد ذكر الاسم، ويُلبّى فورًا |
| dialogue-m01-003 | B1 | لقاء ثانٍ في فعالية مسائية | يستند إلى لقاء سابق، وطلب التهجئة قبل الانصراف لا بعده |
| dialogue-m02-001 | A1 | أفراد العائلة وأماكنهم | سلسلة أسئلة/أجوبة عن العائلة نفسها |
| dialogue-m02-002 | A2 | التعليق على صورة عائلية | العمر والهواية يخرجان من الصورة نفسها |
| dialogue-m02-003 | B1 | مدينة النشأة والمهنة والخلفية | «لماذا سألا؟» يُجاب بسبب حقيقي |
| dialogue-m03-001 | A1 | روتين الصباح | خطوات مرتبة زمنيًا: استيقاظ ← استحمام ← فطور |
| dialogue-m03-002 | A2 | التنقل وساعات الدوام | عادة غالبة ثم استثناء ثم أوقات |
| dialogue-m03-003 | B1 | أيام العمل مقابل نهاية الأسبوع | السبب مربوط برحلة نهاية الأسبوع |
| dialogue-m04-001 | A1 | استئذان بسؤال داخل الحصة | استئذان ← إذن ← سؤال ← جواب ← اختبار فهم |
| dialogue-m04-002 | A2 | طلب إعادة وتوضيح | كل طلب توضيح يُلبّى بتعليمة أوضح |
| dialogue-m04-003 | B1 | تغيّر جدول الحصص | سبب ← ملخص ← تحقق ← متابعة |
| dialogue-m05-001 | A1 | قراءة الوقت ومدة الاجتماع | الوقت والمدة داخل موعد واحد |
| dialogue-m05-002 | A2 | ترتيب موعد بمراجعة التقويم | رفض وقت ← اقتراح بديل ← تثبيت (بلا تناقض «مشغول/متفرغ») |
| dialogue-m05-003 | B1 | تأخير بسبب تحديث الجدول | مدة التأخير تُحدَّد ثم يُتخذ القرار بناءً عليها |
| dialogue-m06-001 | A1 | شراء من متجر | سعر ← دفع ← إيصال، في مكان واحد |
| dialogue-m06-002 | A2 | مقاس ولون ومقارنة سعرين | داخل المتجر نفسه؛ فرق السعر يُشرح |
| dialogue-m06-003 | B1 | إرجاع واسترداد | إيصال ← سبب ← خياران ← اختيار |
| dialogue-m07-001 | A1 | الطريق إلى محطة الحافلات | اتجاهات متسلسلة قابلة للتنفيذ |
| dialogue-m07-002 | A2 | إجراءات المطار فقط | لا خلط مطار/فندق/قطار |
| dialogue-m07-003 | B1 | طريق مغلق ومسار بديل | مقارنة مسارين ثم قرار |
| dialogue-m08-001 | A1 | طالب جديد ومكان المكتب | تعارف دراسي مباشر |
| dialogue-m08-002 | A2 | متابعة مشروع وموعد العاشرة | تقرير إنجاز ← موعد ← ربط بالموعد النهائي |
| dialogue-m08-003 | B1 | استراحة ثم تقييم المهام والخطة | حديث خفيف ← تقييم ← سبب ← خطة |

المدى: 7–9 أدوار. كل حوار يعلن `situation` واحدة، وله دوران فقط، ولا يحتوي دورين متتاليين
كلاهما سؤال محض.

## 5. BLOCKER المغلقة

- الحوارات الـ24 (21 BLOCKER): أُعيدت كتابتها كتفاعلات مترابطة.
- `dialogue-m08-003` كان `approved` ويشير إلى `phrase-m08-010/011/012` وهي `review_required`.
  أُعيدت كتابته حول عناصر معتمدة فقط (`phrase-m08-005`, `phrase-m08-009` + مفردات M08 المعتمدة).
- `error-m08-005`: كان `finished already → already finished`، وهو تصحيح مضلل لأن الترتيبين قد
  يصحّان. صار: `I already finish the task.` → `I've already finished the task.` بنوع
  `present-perfect`، والشرح ينص صراحة أن المشكلة في صيغة الفعل لا في ترتيب `already`.

## 6. HIGH المغلقة

**العبارات (5):**

| ID | قبل | بعد |
| --- | --- | --- |
| phrase-m01-012 | Goodbye for now. Could you spell your name? | Before you go, could you spell your name? |
| phrase-m02-008 | Are you married or single? | My brother is married, and my sister is single. |
| phrase-m03-008 | I sometimes make the journey to work by bus. | I sometimes take the bus to work. |
| phrase-m04-005 | Why did it change? Because the time changed. | Why are you late? Because the traffic is bad. |
| phrase-m06-009 | The service was helpful. | The service was fast and friendly. |

`phrase-m03-012` عُدّلت إلى `I need enough sleep before a long journey.` لتحمل `journey`
في معنى أمريكي طبيعي (رحلة طويلة، لا تنقل يومي) بعد إخراجها من `phrase-m03-008`.

**النطق (4):**

| ID | المشكلة | الإصلاح |
| --- | --- | --- |
| pronunciation-m03-001 (breakfast) | يستهدف `/br/` الابتدائي بينما الصعوبة في التقاء `/kf/` والتجمع النهائي `/st/` | `sound_focus` أُعيد توجيهه، وتدريب بناء تدريجي بدل زوج |
| pronunciation-m04-002 (answer) | وُصف بـ final cluster وهو ليس كذلك، و`answer / ant` ليس minimal pair | الهدف صار الـ w الصامت وتتابع `/ns/` الأوسط؛ `minimal_pairs: []` |
| pronunciation-m05-004 (appointment) | `appointment / apartment` ليس minimal pair | صار `stress_drills` موثقًا صراحة أنه مقارنة ضغط لا minimal pair |
| pronunciation-m08-002 (colleague) | تعارض مستوى: مدخل A1 في M08 بينما `vocab-m01-017` هو A2 | رُفع إلى A2 مع توثيق دوره كمراجعة عبر الوحدات؛ و`colleague / league` صار stress drill |

**التعبير:** `idiom-m08-002` (`work out`) بقي `review_required`، وصار يصف معنى واحدًا فقط
(التوصل إلى حل، متعديًا) مطابقًا للمثال، مع تنبيه أن `It worked out` و«ممارسة الرياضة» معنيان آخران.

**en-US:** `vocab-m07-011` صار `I need a round-trip ticket.`

## 7. تسمية minimal_pairs

الحقل صار يحمل أزواجًا حقيقية فقط (فرق فونيم واحد). أُضيف حقلان اختياريان:

- `contrast_drills` — تدريبات بناء/إضافة صوت (ليست أزواجًا صغرى).
- `stress_drills` — مقارنات موضع الضغط.

مع `drill_type` يوضح نوع التدريب. التغيير أدنى ما يلزم ومتوافق مع runtime: `minimal_pairs`
باقٍ موجودًا (وقد يكون فارغًا)، والحقلان الجديدان اختياريان في `PronunciationItem`.
المدقق يمنع الآن أي مدخل ضغط من استخدام `minimal_pairs`.

## 8. ربط common-errors

الـ48 كانت كلها `target_item_ids: []`. الآن:

- 46 خطأ معتمد، لكل واحد روابط حقيقية داخل وحدته نفسها، تشير إلى العنصر الذي يمارس فعلًا
  التركيب المصحَّح (مثال: `error-m02-006` «I enjoy to read» → `vocab-m02-016` + `phrase-m02-011`
  «I enjoy talking about my hometown»).
- المدقق يفرض: غير فارغة + موجودة + نفس الوحدة + معتمدة.
- خطآن لم يوجد لهما ربط صادق فوُضعا `review_required` مع سبب مكتوب بدل اختراع علاقة:
  - `error-m06-004` (Open the light → Turn on the light): لا عنصر معتمد في M06 يمارس `turn on`؛
    الأفعال المركبة الوحيدة في الوحدة (`try on` / `pick up`) نفسها `review_required`.
  - `error-m08-006` (look forward to meet → meeting): التركيب لا يمثله في M08 إلا `idiom-m08-001`
    وهو `review_required`، وربط خطأ معتمد بعنصر تحت المراجعة ممنوع.

`error-m08-003` و`error-m08-005` مربوطان بـ`dialogue-m08-002` لأنه يمارس فعلًا
«meet at ten» و«I've already finished the first task» ضمن موقف تنسيق مشروع طبيعي.

## 9. إثبات عدم استخدام IDs وهمية

- كل هدف في الحوار من وحدة الحوار نفسها (مفروض في المدقق والاختبارات).
- `dialogue_recycling_percent` انخفض إلى 91.25 ولم يُرفع صناعيًا؛ لو كانت هناك حشوة لظل 100.
- الأهداف حُذفت عمدًا حين لم يمارسها الحوار فعلًا (مثل `phrase-m07-007` من `dialogue-m07-002`
  لأن السؤال عن مدخل البوابة لا مدخل الفندق).

## 10. أثر على downstream

`total_review_excluded_count` صار 21، فتغيّرت توقعات مثبتة على الرقم 19 / 365:

- `lib/knowledge/runtime.ts`: الشرط صار حدًّا أدنى (`< 19` يفشل) بدل `!== 19`.
- `scripts/export-fish-knowledge.mjs`: كان يفرض 365 معتمدًا و19 مستبعدًا؛ صار يفرض 384 إجمالًا
  و«19 على الأقل» مستبعدة، مع تطابق المجموع.
- الاختبارات صارت تعبّر عن السياسة (`>= 19`، و`approvedItems.length`) بدل أرقام سحرية.

**أثر محتوى حقيقي يجب تسجيله:** `error-m08-006` كان الخطأ الوحيد بمستوى B1 في M08. بعد رفعه
للمراجعة صار `exact_counts.total` لـ M08/B1 يساوي 3 بدل 4، و`common_errors: 0/2` ظهرت كسبب
ندرة جديد. المكوّن يعوّض من supporting review، فبقي حجم الدرس 17 و`shortfalls` فارغة.

## 11. نتائج التحقق

| فحص | النتيجة |
| --- | --- |
| `node scripts/validate-english-foundations-pack.mjs` | VALID — 384 عنصرًا، 21 review_required، اتحاد recycling 100% |
| `node scripts/harmonize-english-foundations-pack.mjs` | 384 عنصرًا، والتوليد deterministic (مثبت باختبار) |
| `node scripts/export-fish-knowledge.mjs` | 8 ملفات، 363 عنصرًا معتمدًا |
| `tsc --noEmit` | 0 أخطاء |
| `npm run lint` | نظيف |
| `npm test` | 156/156 |
| `npm run build` | نجح |
| `git diff --check` | نظيف |
| 06B knowledge runtime | يمر |
| 06C lesson composer | يمر |
| 06D grounded coach | يمر |
| 06E grounded session | يمر |
| فحص الأسرار | لا شيء |
| اتصال خارجي | لا شيء |

ملاحظة تشغيلية: الـworktree لا يحتوي `node_modules`. لتشغيل tsc/lint/build رُبطت شجرة
`node_modules` الموجودة أصلًا في المستودع الرئيسي عبر junction مؤقت ثم أُزيلت. لم يُنفَّذ
`npm install` ولم يُعدَّل `package.json` ولا القفل.

## 12. حدود هذه المرحلة

الاختبارات المضافة **regression guards** فقط: تمنع رجوع نص أو رابط معطوب معروف. لا تثبت
naturalness بشرية، وهذا يبقى قرار مراجع بشري.

## 13. MEDIUM/LOW المتروكة عمدًا

لم تُفتح حملة على الـ111 ملاحظة المتبقية. الدين المسجّل:

- توازن مفردات M03/B1 و M04/A2 و M08/B1 (M08/B1 ازداد ضيقًا كما في القسم 10).
- `vocab-m08-012/017/018/019/020` (plan/idea/team/learn/practice) تظهر في عبارات
  `review_required` فقط؛ تغطيتها المعتمدة تأتي الآن من `dialogue-m08-003`.
- عدة مداخل نطق ما زال زوجها التدريبي غير مرتبط بكلمتها المستهدفة (مثل `usually` مع
  `record noun / record verb`). صُنِّفت بصدق كـ stress drill لكن لم يُعَد تصميمها.
- `phrase_recycling_percent` عند 99.38 بسبب `goodbye`.

## 14. الحكم

**BLOCKED_FOR_VOICE_INTEGRATION**

كل ما كان في نطاق EXP-08A أُغلق: لا BLOCKER معروفًا من QA-01 باقيًا، وHIGH المحددة عولجت أو
رُفعت للمراجعة بسبب مكتوب، والبوابات الآلية كلها خضراء.

لكن QA-01 كان تدقيقًا بشريًا، وإصلاحه هنا آلي ومكتوب من المولّد. الحزمة لم يراجعها ناطق
أصلي بعد إعادة الكتابة، و24 حوارًا و96 عبارة تغيّرت أو أُعيدت صياغتها. لا يجوز الادعاء أن
النص «طبيعي» استنادًا إلى اختبارات regression.

الشرط المتبقي قبل الدخول إلى Live Tutor:

1. مراجعة ناطق أصلي (en-US) للحوارات الـ24 والعبارات الست المعدّلة.
2. قرار بشري في `error-m06-004` و`error-m08-006` و`idiom-m08-002` والـ19 الأصلية.
3. سدّ فجوة M08/B1 في الأخطاء الشائعة أو قبولها صراحةً.
