# WS-00 — EXP-08A.1: Class-Wide Pre-Human Review Remediation

مرحلة إصلاح موضوعي قبل المراجعة البشرية. لا TTS حي، ولا LLM حي، ولا STT، ولا Fish Agent.

- الفرع: `exp/08a1-pre-human-review-remediation`
- worktree: `C:\najm\suadi-inglish-worktrees\exp-08a1-pre-human-review-remediation`
- القاعدة: `e84f0524dec190813674490efe67873471522cf0` (`exp/08a-live-tutor-content-remediation`)
- قائمة القبول: QA-02 — Post-Remediation Naturalness & Review-Gate Acceptance Audit

**هذه المرحلة لا تجعل المحتوى native-approved.** لم يقرأ أي ناطق أصلي en-US الحزمة بعد
إعادة كتابتها في EXP-08A، والبوابة الجديدة تعكس ذلك في البيانات نفسها.

---

## 1. B-1 — مراجعة الأخطاء الشائعة الـ48 كاملة

### السبب الجذري

`error_type` كان يُستنتج بـregex على الجملة الخاطئة:

```js
/\b(at|in|to|with|from)\b/i.test(wrong) ? "preposition" : "grammar"
```

و`explanation_ar` كان يُسحب من جدول قوالب حسب النوع (`explainError`). فأي خطأ يقع في صندوق
`grammar` كان يحصل على الشرح نفسه: «استخدم الفعل المساعد أو صيغة الفعل التي يتطلبها التركيب» —
سواء كان الخطأ أداة تعريف أو مطابقة فاعل أو اقترانًا أو ترتيب كلمات.

### الإصلاح

حُذف `explainError` نهائيًا واستُبدل بـ`errorSpecs`: 48 مدخلًا مكتوبًا يدويًا، لكل واحد
`type` و`scope` و`explanation` و`feedback` و`targets` و`grounding`. المولّد يرمي خطأً إذا نقص
مدخل، فلا يمكن أن يعود القالب.

| ما تغيّر | العدد |
| --- | --- |
| `error_type` | **37 / 48** |
| `explanation_ar` | **47 / 48** |
| `corrective_feedback` | **48 / 48** |
| `target_item_ids` | **26 / 48** |
| `evidence_scope` | 33 / 48 |

`error-m03-001` وحده احتفظ بشرحه لأن EXP-08A كان قد كتبه بالفعل شرحًا خاصًا بمثاله.

### التصنيف الجديد

`grammar` أُلغي بوصفه صندوقًا عامًا، ويمنعه المدقق الآن صراحة. التصنيف المستعمل:

`copula-be`, `redundant-be`, `subject-verb-agreement`, `subject-repetition`, `article`,
`preposition`, `collocation`, `fixed-expression`, `verb-complement`, `question-formation`,
`indirect-question`, `word-order`, `adverb-position`, `adverb-form`, `degree-modifier`,
`existential-there`, `uncountable-noun`, `past-tense`, `present-perfect`, `literal-translation`.

أمثلة على التصحيح (كلها كانت `grammar` أو `literal-translation`):

| ID | قبل | بعد |
| --- | --- | --- |
| error-m05-001 (`at Monday`) | grammar | preposition |
| error-m05-004 (`I have appointment`) | grammar | article |
| error-m06-003 (`pay by cash`) | grammar | collocation |
| error-m06-005 (`too much expensive`) | grammar | degree-modifier |
| error-m07-001 (`Where is airport?`) | grammar | article |
| error-m07-003 (`Go straightly`) | grammar | adverb-form |
| error-m07-005 (`by the taxi`) | grammar | fixed-expression |
| error-m08-001 (`work in a project`) | grammar | collocation |
| error-m08-004 (`How is going your course?`) | grammar | word-order |
| error-m02-003 (`My family is five people`) | grammar | existential-there |
| error-m03-004 (`I take breakfast`) | grammar | collocation |
| error-m02-002 / error-m03-002 | literal-translation | subject-verb-agreement |
| error-m07-006 (`My luggages`) | literal-translation | uncountable-noun |

### أخطاء تحولت إلى review_required

**لا شيء جديد.** بقيت `error-m06-004` و`error-m08-006` وحدهما، بأسبابهما المكتوبة من EXP-08A.
مجموع `review_required` ما زال **21**، والـ19 الأصلية محفوظة كلها.

---

## 2. H-7/H-8/H-9 — ربط دلالي حقيقي

القاعدة المطبقة: **العنصر الهدف يجب أن يكون نصه التعليمي نفسه محققًا للتركيب المصحح، أو تقابلًا
تعليميًا مباشرًا موثقًا.** الاشتراك في الموضوع وحده لا يكفي. أُضيف حقل `grounding_note` لكل خطأ
معتمد يشرح العلاقة في البيانات نفسها، لا في الوثيقة.

| ID | قبل | بعد | لماذا |
| --- | --- | --- | --- |
| error-m02-001 | `vocab-m02-014` (age) | `vocab-m02-010` + `phrase-m02-007` | «We are the same age» ليست نمط `is + عدد + years old`؛ «Their son is six years old» هي |
| error-m02-005 | `vocab-m02-008` (wife) | `vocab-m02-006` + `phrase-m02-006` | مثال vocab-m02-006 هو `My sister studies medicine` — الصيغة المصححة حرفيًا |
| error-m03-002 | `vocab-m03-010` (drive) | `vocab-m03-006` + `phrase-m03-004` | `She arrives at work early` يمارس مطابقة المفرد الغائب فعلًا؛ `I drive to work` يبقى للتقابل |
| error-m03-006 | `vocab-m03-020` + `phrase-m03-012` | `dialogue-m03-003` | الحوار ينطق `I go to bed early` — تقابل مضارع/ماضٍ على التعبير نفسه |
| error-m04-004 | `phrase-m04-004` (قلب مع can) | `vocab-m04-013` + `phrase-m04-003` | `Where does she work?` هو do-support، وphrase-m04-004 كان قلبًا بفعل ناقص |
| error-m04-005 | `vocab-m04-012` (what) | `phrase-m04-010` + `dialogue-m04-003` | `a summary of how this works` سؤال مضمّن حقيقي |
| error-m08-002 | `vocab-m08-006` + `phrase-m08-004` | `vocab-m08-020` + `dialogue-m08-003` | `I practice speaking every day` فعل رئيسي بلا am |
| error-m08-004 | `vocab-m08-002` + `phrase-m08-002` | `dialogue-m08-002` + `vocab-m08-002` | الحوار ينطق `How is your project going?` — التركيب المصحح نفسه |
| error-m08-005 | `vocab-m08-008` (task) | `dialogue-m08-002` | الحوار ينطق `I've already finished the first task` |
| error-m07-005 | `phrase-m07-005` | `vocab-m07-014` | `take the bus` هو البديل الأمريكي المذكور في الشرح |

### حالات دُوّن فيها الدَّين صراحة

أربعة أخطاء لا يوجد داخل وحدتها عنصر معتمد يمارس التركيب المصحح نفسه، فرُبطت بتقابل تعليمي
مباشر مكتوب في `grounding_note` بدل اختراع علاقة:

- `error-m02-003` — لا `There are` معتمدة في M02.
- `error-m03-006` — لا ماضٍ بسيط معتمد في M03.
- `error-m05-005` — لا مبني للمجهول معتمد في M05.
- `error-m06-001` — لا فاعل جمع مع `be` معتمد في M06.
- `error-m07-005` — لا `by + وسيلة تنقل` معتمدة في M07.

لم يُوسَّع cross-module linking. قاعدة same-module باقية ويفرضها المدقق.

---

## 3. B-2 — 160/160 ترجمة عربية حقيقية

كان المولّد يكتب:

```js
example_ar: `مثال يوضح استعمال «${meaningAr}» في سياق الوحدة.`
```

أي 160 نسخة من قالب واحد لا يترجم شيئًا. الآن `exampleTranslations` جدول من 160 ترجمة مكتوبة،
و`exampleTranslation(id)` يرمي خطأً عند أي نقص، فلا يعود placeholder عند إعادة التوليد.

| ID | example_en | قبل | بعد |
| --- | --- | --- | --- |
| vocab-m01-012 | Riyadh is a large city. | مثال يوضح استعمال «مدينة» في سياق الوحدة. | الرياض مدينة كبيرة. |
| vocab-m02-020 | Tell me about your educational background. | مثال يوضح استعمال «خلفية»… | حدثني عن خلفيتك التعليمية. |
| vocab-m04-018 | I asked because I was unsure. | مثال يوضح استعمال «لأن»… | سألت لأنني لم أكن متأكدًا. |
| vocab-m06-010 | Here is your change. | مثال يوضح استعمال «الباقي»… | تفضل الباقي. |
| vocab-m07-011 | I need a round-trip ticket. | مثال يوضح استعمال «تذكرة»… | أحتاج تذكرة ذهاب وعودة. |

**المدقق يمنع الآن:** النمط `/^مثال يوضح استعمال/`، وغياب حروف عربية، وبقاء إنجليزية غير
مترجمة، **وتكرار أي `example_ar` بين عنصرين** — أي قالب واحد لكل 160 يفشل فورًا.

---

## 4. G-1 — بوابة التوقيع البشري في البيانات

### المشكلة

QA-02 وجد 24 حوارًا بـ`runtime_status=approved` و`needs_native_review=false`، بينما handoff
EXP-08A يقول إنها تحتاج مراجعة ناطق أصلي. الدَّين كان في الوثيقة فقط، فلا شيء downstream
يستطيع التصرف بناءً عليه.

### لماذا لم نحوّلها إلى review_required

`lib/knowledge/pedagogy.ts` يرمي `An exact-level primary dialogue is required` — حجب الحوارات
كان سيجعل 06C/06D/06E غير قابلة للاختبار أصلًا.

### التصميم

حقل جديد على كل عنصر: `live_tutor_review_status` بثلاث قيم، مع `live_tutor_review_note` إجباري.

| الحقل | يجيب عن |
| --- | --- |
| `runtime_status` | هل يجوز للـruntime الداخلي الحتمي استعمال العنصر؟ **ليس ادعاءً بموافقة ناطق أصلي.** |
| `needs_native_review` | هل العنصر محجوب عن runtime المعتمد بانتظار قرار بشري؟ |
| `live_tutor_review_status` | هل وقّع ناطق أصلي en-US على النص للاستعمال الحي؟ |

القاعدة الوحيدة للأهلية، في `lib/knowledge/runtime.ts`:

```ts
export function isLiveTutorEligible(item: KnowledgeItem): boolean {
  return item.runtime_status === "approved" && item.live_tutor_review_status === "signed_off";
}
```

### الحالة الفعلية

| الحالة | العدد |
| --- | --- |
| `signed_off` | **0** |
| `pending_native_review` | **363** |
| `blocked` (= الـ21 review_required) | **21** |
| `live_tutor_enabled` | **false** |

صفر `signed_off` ليس نقصًا في التنفيذ: لم يراجع أحد الحزمة بعد EXP-08A، فأي بوابة live تُبنى
على هذه القاعدة **تفشل مغلقة** افتراضيًا. المدقق يمنع اعتبار أي عنصر pending أو blocked مؤهلًا،
ويمنع أن يكون `signed_off_count` في manifest مخالفًا للبيانات.

الحوارات الـ24 تبقى `runtime_status=approved` (فتظل 06C/06D/06E قابلة للاختبار) و
`live_tutor_review_status=pending_native_review` في الوقت نفسه. هذا هو الفصل المطلوب بين
**internal deterministic testability** و**live tutor eligibility**.

`auditLessonCoverage()` صار يعيد `live_tutor_eligible` و`live_tutor_block_reasons` لكل سياق من
الـ24.

---

## 5. G-2 — أسباب M08 الخاصة بكل عنصر

كانت العبارات الثلاث تحمل السبب نفسه: «راجع طبيعية الشرح السعودي قبل الاعتماد الافتراضي» —
وهو سبب ينطبق على 96 عبارة كلها ولا يفسّر لماذا هذه الثلاث تحديدًا محجوبة.

| ID | النص | السبب الجديد |
| --- | --- | --- |
| phrase-m08-010 | Our team has a practical idea. | مراجعة اقتران وطبيعية: هل `practical idea` هو الاقتران الأمريكي المعتاد، أم `workable idea` / `practical solution` أنسب؟ |
| phrase-m08-011 | I want to learn and practice this skill. | النص سليم نحويًا ومناسب للمستوى؛ المطلوب توقيع ناطق أصلي en-US على طبيعية `learn and practice this skill` فقط |
| phrase-m08-012 | Our plan is to finish the project this week. | مراجعة مستوى ومصدر: `Our plan is to +` مصدر قد يكون أدنى من أداء B1، والدليل لا يثبت أنه عنصر B1 بذاته |

الثلاث ما زالت `review_required`. لم يُرفع الحظر عن أي منها.

`explanation_ar_saudi` المكرر عبر 96 عبارة **لم يُعالج** — دَين MEDIUM مسجل (القسم 11).

---

## 6. H-1 — dialogue-m01-002

كان المشهد ثلاثي الأطراف داخل schema فيها دوران فقط:

```
teacher: "Good afternoon, Faisal. Is this your colleague?"
learner: "Yes. Let me introduce my colleague, Nasser."
teacher: "Nice to meet you, Nasser. Could you spell your last name?"   ← موجّه إلى ناصر
learner: "My last name is Alharbi. A-L-H-A-R-B-I."                      ← فيصل يجيب بهوية ناصر
```

أُعيدت كتابته موقفًا ثنائيًا صريحًا: اليوم الأول في المكتب، المديرة + الموظف الجديد فيصل. فيصل
يجيب عن نفسه، ويتهجى اسم عائلته هو، ويُذكر الزميل ناصر دون أن يُخاطَب:

```
teacher: "Good afternoon. You must be the new engineer."
learner: "Yes, I'm Faisal. Nice to meet you."
teacher: "Nice to meet you too. Could you spell your last name for the badge?"
learner: "Sure. My last name is Alharbi. A-L-H-A-R-B-I."
teacher: "Thanks. Are you from Riyadh?"
learner: "No, I'm from Dammam, but I live in Riyadh now."
teacher: "Welcome. I hope you like the city."
learner: "Thanks. Let me introduce my colleague Nasser after the meeting. He starts today too."
```

الأهداف الثلاثة (`phrase-m01-002/006/007`) وكل مفردات الوحدة العشر ما زالت ممارَسة نصيًا.

**الحارس المضاف عام لا خاص:** لأي حوار، لا يجوز أن يخاطب متحدث واحد شخصين مختلفين بالاسم —
وهي البصمة الموضوعية لمشهد يحتاج أكثر من دورين. يُفحص على 24 حوارًا، مع قائمة أسماء أشخاص
معلنة حتى لا تُحسب الأسماء البدلية أو أسماء المدن.

---

## 7. H-2 — سجل منطوق أمريكي

راجعت 24 حوارًا سطرًا سطرًا، بلا search/replace أعمى. الإصلاحات المؤكدة من QA-02:

| الحوار | قبل | بعد |
| --- | --- | --- |
| m01-001 | Welcome. It's a big city. | Welcome to Riyadh, then. It's a big city, but you'll like it. |
| m01-001 | Thank you. See you in class tomorrow. | Thanks. See you in class tomorrow. |
| m01-003 | Please say hello back. | Say hello back for me. |
| m01-003 | Thank you. I remember your talk was very clear. | Thanks. I remember your talk. It was really clear. |
| m01-003 | Of course. / That's kind. | I do. / That's kind of you. |
| m02-001 | That's a nice family. | That sounds like a nice family. |
| m02-002 | She is six years old. She is our only child. | She's six. She's our only child. |
| m02-003 | …background before I chose it. | …background before I started. |
| m02-003 | Yes, I enjoy it. It is difficult, but it matters. | Yes, I do. It's hard, but it matters. |
| m03-003 | Yes. My weekday routine changes on the weekend. | It does. My weekday routine changes on the weekend. |
| m04-001 | Yes. 'I am busy this morning.' | Sure. 'I'm busy this morning.' |
| m04-002 | send a message any time | send me a message anytime |
| m05-001 | The clock says ten. | Let me check. The clock says ten. |
| m05-001 | Then we finish early. | Then we'll finish early. |
| m06-001 | I will pay in cash. | I'll pay in cash. |
| m06-002 | …that one is expensive. Why? | …that one is expensive. What's the difference? |
| m06-003 | I will process it now. | I'll take care of it now. |
| m07-001 | It is about five minutes on foot. | It's about a five-minute walk. |
| m07-002 | Thank you. I will go there now. | Thanks. I'll head there now. |
| m08-002 | Good. Your feedback was helpful… | Sounds good. Your feedback was helpful… |
| m08-003 | That was sensible. What is your plan…? | That was smart. What's your plan…? |

مع تمرير انكماشات (`I'll`, `it's`, `that's`, `we'll`, `you've`, `won't`) حيث تكون طبيعية، وترك
نصوص العبارات المستهدفة حرفية حتى تبقى ممارَسة فعلًا.

**هذا ليس ادعاء أن النصوص native-reviewed.** الحارس المضاف يمنع عودة الأسطر المؤكدة فقط.

---

## 8. H-4 / H-5 / H-6 — النطق

### الاتفاقية المعلنة

`manifest.pronunciation_convention`:

1. الحركات الطويلة تحمل `ː` (كان `/wɝk/` بجوار `/wɝːld/`).
2. حين يكتب Cambridge حركة `/ɪ/` غير مشددة ويكتب CMUdict `AH0`، تُكتب الشوا لتتطابق IPA مع
   ARPAbet، ويُحفظ بديل Cambridge في `ipa_variants` بدل حذفه بصمت.
3. عدد المقاطع وموضع الضغط الرئيسي في IPA يجب أن يطابقا سطر ARPAbet.

### تناقضات IPA/ARPAbet المُصلحة

| ID | الكلمة | التناقض | الإصلاح |
| --- | --- | --- | --- |
| m05-001 | Wednesday | IPA `/ˈwenz.deɪ/` مقابل `D IY0` | ARPAbet → `W EH1 N Z D EY2`؛ variant `/ˈwenz.di/` |
| m05-002 | hour | IPA `/aʊr/` مقطع واحد مقابل `AW1 ER0` مقطعان | IPA → `/ˈaʊ.ɚ/`؛ variant `/aʊr/` |
| m05-003 | minute | IPA `/ˈmɪn.ɪt/` مقابل `AH0` | IPA → `/ˈmɪn.ət/`؛ variant `/ˈmɪn.ɪt/` |
| m06-005 | service | IPA `/ˈsɝ.vɪs/` مقابل `AH0` وبلا `ː` | IPA → `/ˈsɝː.vəs/`؛ variant `/ˈsɝː.vɪs/` |
| m03-002 | usually | IPA `/ˈjuː.ʒu.ə.li/` مقابل `ZH AH0 W AH0` | IPA → `/ˈjuː.ʒə.wə.li/`؛ variantان |
| m03-003 / m07-001 / m08-001 / m08-002 | work / passport / project / colleague | طول الحركة غير معلَّم | `/wɝːk/`, `/ˈpæs.pɔːrt/`, `/ˈprɑː.dʒekt/`, `/ˈkɑː.liːɡ/` |

**لم تُخترع أي transcription، ولم يُنفَّذ أي fetch خارجي، ولا يُدّعى اعتماد خبير نطق.** المدقق
صار يقرأ IPA مقطعًا مقطعًا ويقارنه بـARPAbet على 40 مدخلًا، فيمنع أي تناقض جديد آليًا.

### محاذاة التدريبات

القاعدة: التدريب يجب أن يدرّب **الكلمة المستهدفة نفسها**، أو صوتًا **تحتويه** الكلمة فعلًا.

| ID | الكلمة | التدريب القديم | بعد |
| --- | --- | --- | --- |
| m03-002 | usually | `record noun / record verb` — كلمة أخرى تمامًا | `USU-al-ly` + `usually / usual` |
| m04-005 | understand | `present noun / present verb` — كلمة أخرى | `un-der-STAND` + `understand — ˌʌn·dɚ·ˈstænd` |
| m05-001 | Wednesday | `weekday / weekend` — كلمتان أخريان، والوصف «word stress» بينما الميزة الحقيقية الـd الصامتة | contrast-buildup على الـd الصامتة والمقطعين |
| m04-003 | explain | `play / pay` — تدرّب `/pl/` في كلمة أخرى | بناء `ex + plain → explain` على وصلة `/kspl/` |
| m08-003 | comfortable | `comfortable / comfort` — كلتاهما بالضغط على الأول، فلا فرق ضغط | `COM-fort-a-ble` + تفصيل المقاطع المخففة |
| m03-003 | work | مصنّف `contrast-buildup` وهو ليس بناءً | `minimal-pair` على `/ɝː/` — `work / woke` يختلفان بفونيم واحد |

---

## 9. §15 — M08/B1 ممثَّلة كحقيقة

الجرد المعتمد على المستوى الدقيق **لم يتغير** عن QA-02:

| النوع | المعتمد على B1 داخل M08 |
| --- | --- |
| phrases | **0** / 4 مطلوبة |
| common_errors | **0** / 2 مطلوبة |
| vocabulary | 1 |
| pronunciation | 1 |
| dialogues | 1 |

**لم تُؤلَّف عناصر جديدة لإرضاء العداد.** بدل ذلك:

- `auditLessonCoverage()` يعيد الآن `live_tutor_eligible: false` مع
  `insufficient exact-level coverage: phrases is 0 at B1, so a live lesson would rest entirely on
  lower-level supporting review` — والمثل لـ`common_errors`.
- المدقق يفشل إذا تغيرت هذه الندرة دون تحديث ما يصفها، فلا يمكن أن تختفي بصمت.
- سياق مثل M01/A1 يحمل سبب حجب واحدًا فقط (التوقيع البشري)، فتبقى إشارة الندرة خاصة بـM08/B1.

الـ`shortfalls` في المكوّن ما زالت فارغة لأن supporting review يعوّض العدد — وهذا سلوك صحيح
للاختبار الداخلي، لكن صف التدقيق يمنع قراءته على أنه «M08 وحدة B1 مكتملة».

---

## 10. §16 / §17 — صدق مقاييس recycling و recycled_in

### المقياس

المقياس القديم اسمه `recycling` وكان يعدّ `target_item_ids` فقط، بينما يُقرأ على أنه «الكلمة
استُعملت». انقسم إلى مقياسين، كل واحد باسم ما يقيسه ومعه `definition` في المخرجات:

| المقياس | التعريف | phrase | dialogue | union |
| --- | --- | --- | --- | --- |
| `linked_word_coverage` | رابط تعليمي معلن في `target_item_ids` | 99.38% | 90.00% | **100%** (مفروض) |
| `textual_word_coverage` | الكلمة تظهر فعلًا في النص (مع التصريف المنتظم وجدول شواذ معلن) | 96.88% | 91.25% | 98.13% (مقاس) |

`linked_but_never_said` = `["vocab-m01-013", "vocab-m02-014", "vocab-m06-007"]` — country وage
وcolor، وكلها مربوطة بعبارة تؤدي وظيفتها دون نطق الكلمة (`Do you have this size in blue?`).
الفجوة معلنة في المخرجات بدل إخفائها خلف رقم واحد.

### روابط حُذفت لأنها metadata فقط

| العنصر | حُذف | لماذا |
| --- | --- | --- |
| dialogue-m02-002 | `vocab-m02-014` (age) | الكلمة لا تُنطق؛ الحوار يقول `How old is…` |
| dialogue-m02-002 | `phrase-m02-007` | لا ابن في المشهد، بل ابنة عمرها ست |
| dialogue-m06-002 | `vocab-m06-007` (color) | اللون يُسمّى `blue` ولا تُنطق `color` |
| dialogue-m04-003 | `phrase-m04-005` | الحوار لا يمارس `Why are you late?` |
| dialogue-m02-003 | `phrase-m02-011` | لا يُمارَس في المشهد |
| dialogue-m07-002 | `phrase-m07-006` | الكلمات المفردة فقط، لا العبارة |
| dialogue-m08-001 | `phrase-m08-001` | المعلم يعرّف بنفسه ولا «يبدأ الحصة» |

`dialogue_link_percent` نزل من 91.25 إلى 90.00 نتيجة الحذف — لم يُرفع صناعيًا.

### recycled_in

كان `["phrase-m01", "dialogue-m01"]` — بادئات وحدات لا تحلّ إلى أي عنصر. صار يُحسب في المولّد
من العلاقة العكسية الحقيقية: معرفات العبارات والحوارات التي تشير إلى العنصر فعلًا. المدقق يتحقق
أن كل مرجع موجود **وأنه يشير فعلًا إلى العنصر**، ويمنع عودة بادئة الوحدة.

---

## 11. §18 — manifest

| الحقل | قبل | بعد |
| --- | --- | --- |
| `version` | `1.1.0` | `1.2.0` |
| `stage` | `EXP-06A.1` | `EXP-08A.1` |
| `scope` | `evidence-harmonization-content-schema-validation-only` | `pre-human-review-content-remediation` |

أُضيف: `stage_history`، `pronunciation_convention`، `live_tutor_review_status_values`،
و`review_gate` (يشرح الفرق بين الحقول الثلاثة ويحمل `native_signoff_complete: false` و
`live_tutor_enabled: false` والعدادات و`outstanding_human_decisions`)، و`not_claimed`:

```json
["native-reviewed", "live-tutor-approved", "pronunciation-expert-approved", "production-ready"]
```

`counts` صارت مشتقة من المصفوفات المولَّدة لا مكتوبة يدويًا. `pack identity` (`id`) لم تتغير.

---

## 12. §19 — determinism وCRLF

### العيب الموروث

على checkout جديد مع `core.autocrlf=true` تصل ملفات الحزمة CRLF، بينما المولّد يكتب LF دائمًا.
فيفشل اختبار regeneration determinism في **أول** `npm test`، ثم يعيد الاختبار كتابة الملفات LF
فينجح التشغيل التالي — ويترك شجرة العمل معدّلة.

### الإصلاح — طبقتان

1. **سياسة newline معلنة:** `.gitattributes` جديد يثبّت `text eol=lf` على
   `knowledge/**` و`scripts/*.mjs` و`tests/*.mjs` و`lib/knowledge/*.ts` و`docs/handoffs/*.md`.
   الـblobs المخزّنة LF أصلًا، فهذا يغيّر سلوك الـcheckout فقط لا المحتوى (أُثبت بـ
   `git add --renormalize .` الذي لم ينتج أي فرق محتوى).
2. **اختبار محصَّن:** المقارنة تطبّع `\r\n` → `\n` فقط، ثم **تعيد كتابة البايتات الأصلية في
   `finally`**، فلا يترك الاختبار الشجرة معدّلة مهما كانت بيئة الـcheckout. التطبيع لا يخفي
   تغييرًا حقيقيًا: كل بايت آخر ما زال يجب أن يتطابق.

### اختبار first-run جديد

`EXP-08A.1 the first regeneration of a CRLF checkout is already deterministic` يبني شجرة مؤقتة
تحاكي الحالة الأصلية بالضبط — مولّد CRLF وحزمة CRLF — يشغّل المولّد **مرة واحدة**، ثم يثبت أن
الناتج يطابق الحزمة المعتمدة وأنه LF خالص. الشجرة المؤقتة تُحذف في `finally`.

### الإثبات

```
$ node --test "tests/*.test.mjs"   # مع مقارنة sha256 للشجرة قبل وبعد
TEST RUN LEFT THE TREE BYTE-IDENTICAL
$ git diff --check
(نظيف)
```

---

## 13. §20 — المولّد مصدر الحقيقة

كل تعديل في هذه المرحلة تم في `scripts/harmonize-english-foundations-pack.mjs`، ولا يوجد أي
patch يدوي على JSON. أُعيد التوليد بالمسار القانوني ثم أُعيد تصدير Fish:

```
node scripts/harmonize-english-foundations-pack.mjs
  → Harmonized English foundations pack: 384 core items, 0 signed off for live tutoring.
node scripts/export-fish-knowledge.mjs
  → Generated 8 files with 363 approved items.
```

المولّد يرمي خطأً عند غياب ترجمة مثال أو غياب مواصفة خطأ، فلا يمكن أن يعود قالب بصمت.

---

## 14. §21 — الحراس المضافة

في `scripts/validate-english-foundations-pack.mjs`:

- `example_ar` ليس placeholder، عربي فعلًا، بلا إنجليزية متبقية، **وفريد عبر 160 عنصرًا**.
- `error_type` داخل التصنيف المعتمد، و`grammar` ممنوع صراحة.
- `explanation_ar` **فريد عبر 48** — لا يمكن أن يعود قالب حسب النوع.
- `corrective_feedback` يجب أن يحتوي التصحيح الفعلي؛ `grounding_note` إجباري لكل خطأ معتمد.
- جدول توقعات ربط لعشرة أخطاء: روابط **يجب** أن تبقى وروابط **يجب** ألا تعود.
- لا متحدث واحد يخاطب اسمين مختلفين في أي حوار (H-1 كفئة لا كـID).
- `live_tutor_review_status` صالح على كل عنصر، وblocked إجباري لكل review_required.
- لا عنصر pending أو blocked يُعتبر live-tutor eligible؛ و`signed_off_count` في manifest
  يطابق البيانات؛ و24 حوارًا كلها `pending_native_review`.
- IPA/ARPAbet: تطابق عدد المقاطع وموضع الضغط الرئيسي على 40 مدخلًا + الأربعة المؤكدة بالاسم.
- كل تدريب يدرّب كلمته أو صوتًا تحتويه؛ وstress focus لا يستعمل `minimal_pairs`.
- manifest ليس `EXP-06A.1` / `1.1.0`، ويحتفظ بـ`not_claimed`، وcounts مشتقة.
- `recycled_in` يحلّ إلى عناصر حقيقية تشير فعلًا إلى العنصر.
- أسماء المقاييس تطابق تعريفاتها، وtextual لا يمكن أن يتجاوز linked.
- ندرة M08/B1 ممثَّلة، والـ19 الأصلية محفوظة، ولا عنصر معتمد يسرّب هدفًا محجوبًا.

**هذه الحراس لا تثبت naturalness البشرية.** تمنع رجوع عيب معروف، لا أكثر.

---

## 15. نتائج التحقق

| فحص | النتيجة |
| --- | --- |
| `node scripts/validate-english-foundations-pack.mjs` | VALID — 384 عنصرًا، 21 review_required، linked union 100% |
| `node scripts/harmonize-english-foundations-pack.mjs` | 384 عنصرًا، 0 signed off |
| `node scripts/export-fish-knowledge.mjs` | 8 ملفات، 363 عنصرًا معتمدًا |
| `npm exec -- tsc --noEmit` | 0 أخطاء |
| `npm run lint` | نظيف |
| `npm test` | **168 / 168** (كان 156؛ +12 اختبارًا جديدًا) |
| `npm run build` | نجح (ضمن `npm test`) |
| `git diff --check` | نظيف |
| EXP-06B knowledge runtime | يمر |
| EXP-06C lesson composer | يمر |
| EXP-06D grounded coach | يمر |
| EXP-06E grounded session | يمر |
| first-run CRLF determinism | يمر (اختبار مخصص) |
| clean tree بعد التشغيل | مؤكد بمقارنة sha256 |
| فحص الأسرار | لا شيء |
| اتصال خارجي | لا شيء |
| ملفات TTS/voice/fish | لم تُلمس |

ملاحظة تشغيلية: الـworktree لا يحتوي `node_modules`. رُبطت شجرة المستودع الرئيسي عبر junction
لتشغيل tsc/lint/build. **لم يُنفَّذ `npm install`** ولم يُعدَّل `package.json` ولا ملف القفل.

---

## 16. الدين المؤجل عمدًا (MEDIUM / LOW)

لم تُفتح حملة على كل MEDIUM/LOW كما تقتضي حدود المرحلة:

- `usage_note` و`pronunciation_note` متطابقان عبر 160 عنصرًا. **تحققت من الكود:** لا يقرأهما
  أي مسار runtime أو live feedback (`lib/`, `app/`, `scripts/` كلها خالية من أي إشارة إليهما)،
  فبقيا دَينًا ولم يُوسَّع النطاق.
- `explanation_ar_saudi` مكرر عبر 96 عبارة (نسخة من `meaning_ar`).
- `explanation_ar_saudi` في المفردات قالب واحد يذكر `meaning_ar` فقط.
- لا محتوى معتمد يمارس `There are` في M02، ولا ماضيًا بسيطًا في M03، ولا مبنيًا للمجهول في
  M05، ولا فاعلًا جمعًا مع `be` في M06، ولا `by + وسيلة تنقل` في M07 — خمسة أخطاء معتمدة تعتمد
  على تقابل موثق بدل ممارسة مباشرة.
- توازن مفردات M03/B1 وM04/A2 وM08/B1.
- `vocab-m08-012/017/018/019/020` تغطيتها المعتمدة من `dialogue-m08-003` فقط.
- `phrase_link_percent` عند 99.38 بسبب `goodbye` (مغطاة بالحوار).
- ثلاث كلمات linked-but-never-said (country / age / color).
- تنسيق `minimal_pairs` لأزواج الحذف (`world / word`, `left / let`, `next / nest`,
  `quick / kick`, `play / pay`): «فونيم واحد» يشملها بتعريف EXP-08A، ولم تُعَد تصنيفًا لأن ذلك
  تفضيل أسلوبي خارج نطاق هذه المرحلة.

---

## 17. الحكم

**READY_FOR_QA_03**

كل BLOCKER وGOVERNANCE BLOCKER في QA-02 عولج، والـHIGH الموضوعية عولجت أو حُجبت بسبب مكتوب،
وعيب CRLF الموروث أُغلق بطبقتين مع إثبات first-run، والبوابات الآلية كلها خضراء وdownstream
06B/06C/06D/06E تمر.

ما لا تدّعيه هذه المرحلة، صراحةً:

- **ليست** native-reviewed. صفر عنصر `signed_off`، و363 عنصرًا `pending_native_review`.
- **ليست** جاهزة للتكامل الصوتي. البوابة تفشل مغلقة عمدًا.
- الحراس المضافة regression guards لا أدلة طبيعية لغوية.
- M08/B1 ما زالت ناقصة على المستوى الدقيق، وهي الآن ممثَّلة كحقيقة لا مخفية.

QA-03 المستقل يجب أن يأتي قبل المراجعة البشرية للناطق الأصلي وقبل أي تكامل صوتي.
