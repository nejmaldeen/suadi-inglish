# EXP-07A — Fish TTS Provider Integration

## تعريف المهمة قبل التنفيذ

- الغرفة: EXP-07A
- الفرع: `exp/07a-fish-tts-provider-integration`
- مسار worktree: `C:\najm\suadi-inglish-worktrees\exp-07a-fish-tts-provider-integration`
- القاعدة: `exp/06b-knowledge-runtime-integration` عند `a5624fe3179ee83dc2767159f1552ee8a5ee06fc`
- الناتج المرئي أو القابل للاختبار: صفحة `/exp-07a` التشخيصية + مزود Fish خلف `POST /api/tts`
- اختبار القبول: `TTS_PROVIDER=fish` يبني طلب Fish الصحيح بـ Voice E وموديل `s2.1-pro-free`، وElevenLabs يبقى الافتراضي دون تغيير في العقد
- أسباب الفشل المحتملة:
  1. تسريب `FISH_API_KEY` إلى المتصفح أو إلى رسالة خطأ.
  2. سماح العميل باختيار الصوت أو النموذج عبر جسم الطلب.
  3. كسر عقد `/api/tts` أو مسار ElevenLabs القائم.
- الفحوص الوقائية المقابلة:
  1. `voice-security.test.mjs` + تأكيدات إخفاء المفتاح في `fish-tts-provider.test.mjs` و`exp-07a-page.test.mjs`.
  2. رفض أي مفتاح إضافي في جسم الطلب، وحل الصوت من جدول أسماء مستعارة خادمي فقط.
  3. `tts-route.test.mjs` القائم يمر دون تعديل، ويُكمّله `tts-route-fish.test.mjs`.
- الملفات المتوقعة ضمن ملكية الغرفة: `lib/voice/**`، `app/api/tts/**`، `app/exp-07a/**`، اختبارات TTS الجديدة، هذه البطاقة.
- طلبات تعديل ملفات خارج الملكية: لا شيء. لم تُلمس `lib/knowledge/**` ولا `lib/coach/**` ولا `app/api/coach/**` ولا `app/api/knowledge/**` ولا `app/exp-06c/**` ولا `app/exp-06d/**` ولا `app/page.tsx` ولا `package.json` ولا lockfile.

## شكل الموصل

`lib/voice/fish.ts` يفصل **بناء الطلب** عن **إرساله**، ليتمكن الاختبار من فحص الشكل السلكي دون أي شبكة:

| الجانب | القيمة |
| --- | --- |
| Endpoint | `POST https://api.fish.audio/v1/tts` |
| Model | `s2.1-pro-free` (افتراضي) — يُتجاوز بـ `FISH_TTS_MODEL` |
| Voice | الاسم المستعار `voice-e` → `484c034fdef64ec38fe3f5b7ce5a5543` — يُتجاوز بـ `FISH_TTS_REFERENCE_ID` |
| Format | `mp3` |
| Latency | `balanced` |
| Chunk length | `150` |
| Timeout | 20 ثانية عبر `AbortController` |
| حد النص | 2000 حرف، والنص الفارغ مرفوض |

`lib/voice/provider.ts` يختار المزود من `TTS_PROVIDER=mock|elevenlabs|fish`. الافتراضي يبقى `elevenlabs`،
وأي قيمة غير معروفة ترجع إلى الافتراضي. لا يوجد fallback تلقائي بين مزودين مدفوعين: فشل المزود المختار يُبلَّغ كما هو.

مفتاح الذاكرة المؤقتة يجمع: `scriptId | provider | voice | model | طول النص | النص`.

### مثال الطلب المتوقع (المفتاح مخفي)

```http
POST https://api.fish.audio/v1/tts
Authorization: Bearer [redacted]
Accept: audio/mpeg
Content-Type: application/json
model: s2.1-pro-free

{
  "text": "<نص السكربت من الخادم>",
  "format": "mp3",
  "latency": "balanced",
  "chunk_length": 150,
  "normalize": true,
  "reference_id": "484c034fdef64ec38fe3f5b7ce5a5543"
}
```

## إعدادات البيئة

| المتغير | الوصف |
| --- | --- |
| `TTS_PROVIDER` | `mock` أو `elevenlabs` (افتراضي) أو `fish` |
| `FISH_API_KEY` | مفتاح Fish، خادمي فقط، لا يصل المتصفح أبدًا |
| `FISH_TTS_MODEL` | تجاوز اختياري للنموذج |
| `FISH_TTS_REFERENCE_ID` | تجاوز اختياري لمعرّف صوت `voice-e` |

> `.env.example` خارج ملكية EXP-07A فلم يُعدَّل. عند التكامل يلزم إضافة هذه المفاتيح الأربعة إليه.

## بطاقة الإنجاز

- ما تم بناؤه: موصل Fish TTS خلف `/api/tts` مع بقاء ElevenLabs افتراضيًا، ووضع `mock`، وصفحة `/exp-07a` التشخيصية.
- قيمته للمستخدم: مسار صوت بديل جاهز للتقييم دون أي إنفاق أو مخاطرة تشغيلية، وبعقد API غير متغيّر.
- الاختبارات التي نجحت: 45 اختبارًا جديدًا وقائمًا يخص TTS، ضمن 147 من 148 في الحزمة الكاملة.
- ما لم يكتمل: لم يُنفَّذ أي اتصال حي بـ Fish — هذا مقصود وهو شرط المهمة.
- العوائق: `knowledge-runtime.test.mjs` يفشل في هذا worktree لسبب سابق خارج الملكية (انظر أدناه).
- الملفات المعدلة: `app/api/tts/route.ts` فقط. البقية ملفات جديدة.
- الخطوة التالية الوحيدة: مرحلة تكامل تدمج EXP-07A مع EXP-06D وتحدّث `.env.example`.

## فحص التسليم

- [x] المهمة واحدة وقابلة للإغلاق.
- [x] الناتج موجود وواضح: `/exp-07a` يُبنى ويُصيَّر.
- [x] اختبار القبول ناجح ومذكور بنتيجته الفعلية.
- [x] الدليل قابل للمراجعة: commit ونتائج الاختبارات والبناء.
- [x] لم تُعرض أسرار ولم تُرفع ملفات محلية أو مخرجات بناء.
- [x] التغييرات داخل ملكية الغرفة بالكامل، ويحرسها `exp-07a-isolation.test.mjs`.
- [x] القيمة للمستخدم وما لم يكتمل مذكوران.
- [x] شجرة العمل وحالة branch موثقتان.

## ملاحظة على فشل خارج الملكية

`tests/knowledge-runtime.test.mjs` — «the committed export and manifest exactly match deterministic
regeneration» — يفشل في هذا worktree. السبب سطور CRLF: الكائنات المودعة في
`knowledge/exports/fish/english-foundations-v1/*.md` تحتوي CRLF، بينما
`scripts/export-fish-knowledge.mjs` يولّد LF، فتفشل المقارنة البايتية.

هذا الفشل لا علاقة له بـ EXP-07A:

- مدخلات الاختبار هي `knowledge/**` و`scripts/export-fish-knowledge.mjs` و`lib/knowledge/**` فقط.
- `git status` يثبت أن EXP-07A لم يعدّل أيًا منها.
- الإصلاح يقع داخل ملكية Codex (`.gitattributes` أو إعادة توليد الصادرات)، ولذلك تُرك دون مساس.

بقية الحزمة تمر بالكامل: 147 من 148.

---

# EXP-07A.1 — Provider Fail-Closed Safety Corrections

تصحيح محدود فوق `49dc852`، داخل الفرع وworktree نفسيهما.

## التصحيح الأول: المزود المجهول يفشل بأمان

كان `resolveTtsProvider` يرجع إلى ElevenLabs عند أي قيمة غير معروفة. هذا يعني أن خطأً إملائيًا
مثل `TTS_PROVIDER=fihs` يشغّل مزودًا مدفوعًا لم يقصده أحد. أُلغي هذا السلوك.

السياسة الجديدة:

| قيمة `TTS_PROVIDER` | النتيجة |
| --- | --- |
| غير موجودة أو فارغة أو مسافات | ElevenLabs — الافتراضي القديم كما هو |
| `mock` / `elevenlabs` / `fish` | تُستخدم كما هي (غير حساسة لحالة الأحرف والمسافات) |
| أي قيمة أخرى | **إعداد خادم غير صالح** |

عند القيمة غير الصالحة يرجع `resolveTtsProvider` القيمة `"invalid"`، فيرد `/api/tts` بـ `503`
«Voice service is unavailable.» قبل قراءة الذاكرة المؤقتة وقبل أي `fetch`. لا سقوط تلقائي إلى
ElevenLabs ولا إلى Fish، ولا تُعاد القيمة المخالفة ولا أي سر في الاستجابة.

اختيار `"invalid"` بدل `null` مقصود: صفحة `/exp-07a` تعرض القيمة مباشرة، فتظهر الحالة الخاطئة
صراحةً بدل خانة فارغة — دون الحاجة لتعديل الصفحة.

## التصحيح الثاني: التحقق من نوع استجابة Fish

`200` وجسم غير فارغ لم يكونا كافيين. Fish قد يعيد خطأ بصيغة JSON أو نص تحت حالة نجاح، وتمريره
كصوت يعني تشغيل خطأ مُصوَّر أو تسريب رسالة المزود. أُضيف `isAudioContentType` ويُفحص
`Content-Type` قبل قراءة البايتات:

| الاستجابة | النتيجة |
| --- | --- |
| `200` + `audio/mpeg` + بايتات | ✅ نجاح |
| `200` + `application/json` + جسم | ❌ `FishTtsProviderError` → `502` |
| `200` + `text/plain` + جسم | ❌ `FishTtsProviderError` → `502` |
| `200` + `audio/mpeg` + جسم فارغ | ❌ `FishTtsProviderError` → `502` |
| `401` / `429` / `500` | ❌ رفض آمن دون تسريب |
| بلا `Content-Type` | ❌ رفض — لا تخمين |

في كل حالات الرفض يعيد `/api/tts` خطأ `502` عامًا لا يحمل جسم المزود ولا المفتاح ولا تفاصيل حساسة.

## قرار الموصلَين

يوجد الآن موصلان لخدمة Fish نفسها:

- `lib/fish/tts.ts` — سابق من EXP-04B/05، موديل `s2.1-pro`، latency `normal`. **لم يُلمس في EXP-07A.1.**
- `lib/voice/fish.ts` — موصل EXP-07A، موديل `s2.1-pro-free`، latency `balanced`، chunk 150.

القرار:

1. الموصلان **لا يجوز أن يبقيا معًا بعد التكامل**.
2. مرحلة التكامل تختار موصلًا قانونيًا واحدًا أو توحدهما في واحد.
3. **لا يُستدعى الموصلان للطلب نفسه**: `/api/tts` يستدعي `lib/voice/fish.ts` حصرًا،
   و`/api/fish/tts` و`/api/fish/tts/audition` تبقى على الموصل القديم. لا تقاطع في أي مسار طلب.
4. حتى التكامل، أي تعديل على `lib/fish/tts.ts` خارج ملكية EXP-07A.

## نتائج التحقق (EXP-07A.1)

- TypeScript: نظيف.
- ESLint: نظيف.
- اختبارات EXP-07A: 41/41 — منها `tts-route.test.mjs` القديم **دون تعديل**.
- Build و`validate-artifact`: نجحا.
- الحزمة الكاملة: 153/154.
- `git diff --check`: نظيف. فحص الأسرار: نظيف.

الفشل الوحيد يبقى `knowledge-runtime.test.mjs` (CRLF) الموروث من قاعدة EXP-06B. لم تُعدَّل ملفات
المعرفة ولا اختبارها، وهو موثق أعلاه كما هو.
