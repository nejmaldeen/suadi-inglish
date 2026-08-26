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
