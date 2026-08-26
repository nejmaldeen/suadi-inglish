# تسليم WS-00 — INT-P01

## تعريف المهمة قبل التنفيذ

- الغرفة: INT-P01 — Fish TTS Structural Integration (مسار موازٍ لـ EXP-08A).
- الفرع: `int/p01-fish-tts-structural-integration`.
- مسار worktree: `C:\najm\suadi-inglish-worktrees\int-p01-fish-tts-structural-integration`.
- نقطة الأساس: `dca53f032e065b11bb935f1c4b8e550fdaa30a8a` من EXP-06E.
- مرجع القراءة فقط: `b82bfda6a26923098f2e63ffc51619ba9d89634a` من EXP-07A.1.
- الناتج القابل للاختبار: طبقة مزود TTS تفشل مغلقة فوق خط جلسات EXP-06E، وموصل Fish canonical واحد.
- اختبار القبول: `TTS_PROVIDER` مجهول يعيد 503 بلا أي fetch؛ رد Fish غير صوتي بحالة 200 يُرفض؛ عقد `scriptId` يبقى كما هو؛ لا مسار طلب يصل إلى موصلَين.
- أسباب الفشل المحتملة: fallback صامت إلى مزود مدفوع عند خطأ إملائي؛ تسليم جسم خطأ upstream كصوت؛ تسريب مفتاح؛ ازدواج transport؛ لمس محتوى EXP-08A.
- الفحوص الوقائية المقابلة: مصفوفة provider resolution، مصفوفة response validation، فحص بنيوي لرسم الاستيراد، حارس شبكة وقت التشغيل، وفحص عزل المحتوى مقابل الأساس.
- الملفات المتوقعة ضمن ملكية الغرفة: `lib/voice/**`، `app/api/tts/**`، `tests/*tts*`، `.env.example`، `docs/handoffs/**`، وأقل قدر من ملفات legacy Fish اللازمة لتوحيد الموصلات.
- طلبات تعديل ملفات خارج الملكية: لا يوجد. `lib/fish/tts.ts` و`lib/fish/audition.ts` عُدّلا داخل الاستثناء المصرّح به في البند 5 لتوحيد الموصلات فقط.

## الهوية والتسليم

| البند | القيمة |
| --- | --- |
| الفرع | `int/p01-fish-tts-structural-integration` |
| worktree | `C:\najm\suadi-inglish-worktrees\int-p01-fish-tts-structural-integration` |
| base SHA (EXP-06E) | `dca53f032e065b11bb935f1c4b8e550fdaa30a8a` |
| reference SHA (EXP-07A.1) | `b82bfda6a26923098f2e63ffc51619ba9d89634a` |
| GitHub | https://github.com/nejmaldeen/suadi-inglish/tree/int/p01-fish-tts-structural-integration |

الـ commits الثلاثة:

1. `feat(voice): integrate fail-closed TTS provider layer on EXP-06E`
2. `refactor(fish): unify every Fish TTS path onto one canonical transport`
3. `docs: hand off INT-P01 Fish TTS structural integration`

## الملفات المعدلة

| الملف | الحالة |
| --- | --- |
| `lib/voice/fish.ts` | جديد — الموصل canonical، منقول حرفيًا من 07A.1 ثم أُضيف إليه `postFishTtsAudio` |
| `lib/voice/provider.ts` | جديد — اختيار المزود، منقول حرفيًا من 07A.1 |
| `app/api/tts/route.ts` | معدّل — منقول حرفيًا من 07A.1 |
| `lib/fish/tts.ts` | معدّل — صار adapter رقيقًا فوق الموصل canonical |
| `lib/fish/audition.ts` | معدّل — صار adapter رقيقًا فوق الموصل canonical |
| `.env.example` | معدّل — ثلاثة مفاتيح اسمية فارغة |
| `tests/fish-tts-provider.test.mjs` | جديد — منقول من 07A.1 |
| `tests/tts-provider-selection.test.mjs` | جديد — منقول من 07A.1 |
| `tests/tts-route-fish.test.mjs` | جديد — منقول من 07A.1 |
| `tests/tts-transport-isolation.test.mjs` | جديد — فحوص INT-P01 البنيوية |

`lib/voice/fish.ts` و`lib/voice/provider.ts` و`app/api/tts/route.ts` نُقلت بحيث صار blob hash لكل منها مطابقًا تمامًا لنظيره في 07A.1، فالنقل مُتحقَّق منه بايتًا ببايت لا بإعادة كتابة.

## مصفوفة اختيار المزود

`resolveTtsProvider()` في `lib/voice/provider.ts`.

| `TTS_PROVIDER` | النتيجة | رد `/api/tts` | عدد fetch |
| --- | --- | --- | --- |
| غير معرّف | `elevenlabs` | 200 صوت | 1 |
| `""` أو فراغات | `elevenlabs` | 200 صوت | 1 |
| `mock` / ` Mock ` | `mock` | 200 بايتات ثابتة | 0 |
| `elevenlabs` | `elevenlabs` | 200 صوت | 1 |
| `fish` / `FISH` | `fish` | 200 صوت | 1 |
| `fihs`, `openai`, `azure`, `eleven labs`, `Fishh`, `elevenlabs2`, `-`, `0`, `null` | `invalid` | **503** | **0** |

سلوك الحالة `invalid` مثبت باختبار: يقع **قبل** قراءة الكاش و**قبل** أي fetch، لا يُعيد القيمة الخاطئة في الرد، لا fallback إلى ElevenLabs ولا إلى Fish، ولا يتسرب أي مفتاح.

## مصفوفة تحقق رد Fish

`postFishTtsAudio()` في `lib/voice/fish.ts` — النجاح ليس حالة HTTP 200 وحدها.

| رد upstream | النتيجة | رد `/api/tts` |
| --- | --- | --- |
| 200 + `audio/mpeg` + بايتات | قبول | 200 صوت |
| 200 + `audio/wav` / `audio/mp3` / `AUDIO/MPEG` / `audio/mpeg; charset=binary` | قبول | 200 صوت |
| 200 + `application/json` + جسم | رفض | 502 |
| 200 + `text/plain` + جسم | رفض | 502 |
| 200 + `text/html` | رفض | 502 |
| 200 + `application/octet-stream` | رفض | 502 |
| 200 + `audio` (بلا نوع فرعي) | رفض | 502 |
| 200 بلا `Content-Type` | رفض | 502 |
| 200 + `audio/mpeg` + جسم فارغ | رفض | 502 |
| 400 / 401 / 429 / 500 | رفض | 502 |
| انقطاع أو timeout | رفض | 502 |

رد الفشل دائمًا `{ "error": "Voice generation failed." }` بلا جسم upstream ولا رسالة مزود ولا مفتاح ولا stack. اختبار مخصص يرسل جسمًا متعمدًا:

```json
{ "error": "quota exceeded for server-only-fish-key" }
```

ويثبت أن الرد النهائي لا يحتوي `quota` ولا `server-only-fish-key`.

## كيف عولجت الموصلات

الأساس كان يحتوي **ثلاثة** تطبيقات HTTP مستقلة نحو `https://api.fish.audio/v1/tts`، لا اثنين كما ورد في التكليف:

| الموصل | نقطة الدخول | الوجهة | model | latency | timeout | reference_id |
| --- | --- | --- | --- | --- | --- | --- |
| `lib/voice/fish.ts` | `generateFishSpeech` | `/api/tts` | `s2.1-pro-free` | `balanced` | 20s | alias خادمي فقط |
| `lib/fish/tts.ts` | `generateFishExpressiveSpeech` | `/api/fish/tts` (EXP-04B) | `s2.1-pro` | `normal` | 60s | لا يوجد |
| `lib/fish/audition.ts` | `generateFishAuditionClip` | `/api/fish/tts/audition` (EXP-05) | `FISH_AUDITION_MODEL` | `normal` | 60s | يكتبه المشغّل |

الموصلان القديمان كانا يحملان نسختهما الأضعف من التحقق: كلاهما يعامل غياب `Content-Type` بأنه `audio/mpeg` افتراضًا، أي أن ردًا بحالة 200 بلا نوع محتوى كان **يُقبل**.

القرار: `lib/voice/fish.ts` هو الـ canonical transport، ولم يُحذف أي ملف legacy. أُضيف إليه `postFishTtsAudio()` الذي يملك وحده الوجهة، وربط abort/timeout، وتحقق الرد. الموصلان القديمان صارا adapters رقيقة: يحتفظان بشكل الطلب الخاص بهما — model وbody وtimeout صارت معاملات — ويفوّضان الطلب نفسه.

نتائج ذلك:

- الوجهة `/v1/tts` معلنة **مرة واحدة** في الشجرة كلها.
- موضع fetch واحد وموضع تحقق واحد.
- ثغرة `Content-Type` المفقود أُغلقت في المسارات الثلاثة دفعة واحدة.
- `lib/fish/tts.ts` لم يعد يقرأ جسم خطأ upstream إطلاقًا. الرسالة المستخرجة سابقًا لم تكن تُقرأ من أي route، فلا شيء فُقد، ومسار تسريب كامل اختفى؛ الحالة وحدها تعبر الحد.

### ما لم يُوحَّد عمدًا — blocker موثق

توحيد **أشكال الطلب** الثلاثة لم يُنفَّذ. السبب تقني ومحدد: EXP-05 يرسل `reference_id` يكتبه المستخدم، وتمرير ذلك عبر الموصل canonical يعيد إدخال قدرة «العميل يختار الصوت» التي وُجدت طبقة المزود أصلًا لمنعها، ويجبر الموصل canonical على قبول prosody وtemperature وtop_p وشكلَي إرجاع مختلفين. هذا توسيع كبير للنطاق ومخاطرة أمنية مباشرة، فتُرك وفق البند 8: transport واحد canonical، ومنع dual invocation صراحةً.

## endpoints التي تستخدم Fish بعد المهمة

| endpoint | الموصل | يصل إلى canonical |
| --- | --- | --- |
| `POST /api/tts` | `lib/voice/provider.ts` ← `lib/voice/fish.ts` | نعم |
| `POST /api/fish/tts` | `lib/fish/tts.ts` | نعم (تفويض) |
| `POST /api/fish/tts/audition` | `lib/fish/audition.ts` | نعم (تفويض) |

`lib/fish/adapter.ts` يخص `/v1/agent/sessions` و`/v1/asr` ولا علاقة له بـ TTS؛ لم يُمَس.

## إثبات أن الطلب الواحد لا يصل إلى موصلَين

`tests/tts-transport-isolation.test.mjs` يمشي على **رسم الاستيراد القيمي** انطلاقًا من كل route — لا على نص الملف — بعد إسقاط الاستيرادات النوعية، ثم يتحقق أن كل مسار يصل إلى موصل واحد بالضبط ولا يصل إلى الآخرين.

الفحص النوعي كان ضروريًا: `app/api/fish/tts/audition/route.ts` يستورد `FishTtsEnvironment` و`FishTtsFetcher` كـ types من `lib/fish/tts.ts`. مشاركة type alias ليست مسار طلب، والفحص الساذج بالنص كان سيعلن إنذارًا كاذبًا.

الفحوص تُثبت أنها ليست فارغة: عند حقن طفرة تجعل `app/api/fish/tts/route.ts` يستورد الموصل الثاني، يفشل الفحص برسالة `reaches two Fish connectors: lib/fish/tts.ts, lib/fish/audition.ts`. وعند جعل ملف legacy يعيد تعريف الوجهة، يفشل فحصان آخران. أُعيد كل شيء بعد التحقق.

## تغييرات `.env.example`

أُضيفت ثلاثة مفاتيح اسمية فارغة فقط:

```
TTS_PROVIDER=
FISH_TTS_MODEL=
FISH_TTS_REFERENCE_ID=
```

`FISH_API_KEY=` ومتغيرات ElevenLabs بقيت كما هي. لا مفتاح حقيقي ولا reference سري. القيم الافتراضية (`s2.1-pro-free`، `balanced`، 150، 20s، 2000 حرفًا) تبقى داخل كود الخادم كما ثبتها EXP-07A.

## النتائج

| الفحص | النتيجة |
| --- | --- |
| `npm exec -- tsc --noEmit` | نجح |
| `npm run lint` | نجح، صفر أخطاء وصفر تحذيرات |
| `npm run build` | نجح، وvalidate-artifact نجح |
| `npm test` (الحزمة الكاملة) | **183/183** |
| `git diff --check` | نظيف |

الاختبارات المحددة:

| الحزمة | النتيجة |
| --- | --- |
| `tts-provider-selection` | 10/10 |
| `fish-tts-provider` | 12/12 |
| `tts-route-fish` | 10/10 |
| `tts-route` (العقد القديم) | 4/4 |
| `tts-transport-isolation` | 8/8 |
| `fish-tts` (legacy EXP-04B) | 5/5 |
| `fish-audition` (legacy EXP-05) | 7/7 |
| `fish-experiment-04b` / `fish-experiment-05` / `fish-secret-history` | نجحت جميعًا |

خط الأساس قبل أي تعديل كان 143/143، فالإضافة 40 اختبارًا ولا انحدار. **لم يظهر فشل CRLF الموروث من EXP-06B**، وهو متوقع لأن قاعدة EXP-06E تحتوي إصلاحه؛ لم يُقبل أي فشل بوصفه موروثًا.

## الفحص الأمني

- لا مفاتيح API في المصدر. القيم الوحيدة الشبيهة بالمفاتيح هي تجهيزات اختبار متعمدة (`eleven-key`, `server-only-fish-key`)، و`tests/voice-security.test.mjs` يثبت أنها لا تظهر في `dist/client` ولا `public`.
- لا ملف `.env` حقيقي متتبَّع؛ `.env.example` وحده.
- لا تسريب جسم upstream: لا وجود لـ `response.json()` ولا `response.text()` في أي من الموصلات الثلاثة.
- لا fallback بين المزودات عند إعداد غير صالح، ولا عند فشل مزود.
- لا مسار طلب يصل إلى موصلَين.
- لا مخرجات بناء دخلت Git: صفر ملفات متتبَّعة تحت `dist/` أو `.next/` أو `.wrangler/`.

### إثبات عدم لمس المحتوى

`git diff --name-only dca53f0 -- knowledge/ lib/knowledge/ app/api/knowledge/ app/api/session/ app/api/coach/ scripts/ app/page.tsx package.json package-lock.json` يعيد **صفر ملفات**. ويُنفَّذ الفحص نفسه داخل الحزمة كاختبار دائم، فأي انزلاق مستقبلي نحو ملفات EXP-08A يفشل البناء.

### إثبات عدم تنفيذ اتصال خارجي

- كل اختبار يحقن fetcher صريحًا؛ لا اعتماد على الشبكة.
- حارس وقت تشغيل يستبدل `globalThis.fetch` بدالة ترمي، ثم يشغّل الموصلات الثلاثة، ويؤكد أن عدد التسريبات صفر وأن كل موصل أصدر طلبًا واحدًا عبر الـ fetcher المحقون.
- فحص ساكن يمنع `undici` و`node:http`/`node:https`/`node:net` داخل حزم TTS.
- لم يُستخدم curl ولا Fish API ولا ElevenLabs API في أي لحظة.

## ما لم يُنفَّذ عمدًا

- **Dynamic Grounded TTS Bridge** — لم يُبنَ. `/api/tts` ما زال يقبل `{ scriptId }` حصرًا؛ أي مفتاح إضافي يُرفض بـ 400 لا يُتجاهل. لا `text` حر، ولا session snapshot، ولا turn number، ولا coach response، ولا endpoint من الجلسة إلى TTS.
- **LLM حي** — لا Gemini ولا OpenAI.
- **STT** — لا ربط بالجلسة.
- **درس صوتي E2E** — لا STT ← session ← LLM ← coach ← TTS ← UI.
- **Fish Agent** و**Knowledge Base** — لا استيراد ولا websocket؛ اختبار يمنع ذلك في مسار الصوت.
- **تغييرات محتوى** — صفر.
- **واجهة المنتج** — `app/page.tsx` لم تُمَس، ولم تُنقل صفحة `app/exp-07a/**` لأنها خارج ملكية هذه الغرفة.
- لا merge ولا rebase ولا cherry-pick ولا PR ولا force push.

## ملاحظة معمارية للمرحلة التالية

بعد قبول EXP-08A وINT-P01 معًا، الخطوة التالية هي **Grounded Dynamic TTS Bridge**.

EXP-06E ينتج `coach_response.tts_text` داخل جلسة grounded، بينما `/api/tts` يعتمد `scriptId`. سد هذه الفجوة يجب أن يتم بحيث يكون النص **مُتحقَّقًا منه خادميًا** لا نصًا حرًا من العميل: العميل يشير إلى دور جلسة، والخادم يعيد اشتقاق النص من snapshot الجلسة ثم يمرره إلى الموصل canonical. الطبقة الحالية جاهزة لذلك: `postFishTtsAudio` هو نقطة الإدخال الوحيدة، وحدّ 2000 حرف والتحقق من نوع المحتوى قائمان بالفعل.

## بطاقة الإنجاز

- ما تم بناؤه: طبقة مزود TTS تفشل مغلقة فوق EXP-06E، وتوحيد ثلاثة موصلات Fish على transport canonical واحد، و40 اختبار انحدار وبنية.
- دليل الإنجاز: commits `46fcf08` و`909f664` وblob hashes مطابقة لـ 07A.1؛ الحزمة الكاملة 183/183.
- قيمته للمستخدم: خطأ إملائي في إعداد الخادم لم يعد قادرًا على تحويل الحركة بصمت إلى مزود مدفوع، ورسالة خطأ من Fish لم تعد قادرة على الوصول إلى المستمع كصوت.
- الاختبارات التي نجحت: TypeScript، lint، build، 183/183، `git diff --check`، فحوص النطاق والأسرار والشبكة.
- ما لم يكتمل: القائمة أعلاه، وكلها مقصودة ضمن النطاق.
- العوائق: واحد موثق — توحيد أشكال الطلب الثلاثة مرفوض لأسباب أمنية ونطاقية، مشروح أعلاه.
- الخطوة التالية الوحيدة: مراجعة WS-00، ثم الدمج مع بوابة المحتوى EXP-08A.

## فحص التسليم

- [x] القاعدة هي EXP-06E الصحيحة وHEAD طابق `dca53f03` قبل أي تعديل.
- [x] سلوك EXP-07A.1 الأمني موجود فوق EXP-06E.
- [x] `TTS_PROVIDER` مجهول يفشل مغلقًا بلا fetch.
- [x] رد Fish غير صوتي بحالة 200 يُرفض.
- [x] عقد `scriptId` بقي backward compatible.
- [x] لا arbitrary text TTS.
- [x] canonical transport محدد بوضوح.
- [x] لا مسار طلب يستخدم موصلَين.
- [x] `.env.example` يحتوي الإعداد الجديد بأمان.
- [x] لا ملف محتوى تغير.
- [x] TypeScript وlint وbuild والحزمة الكاملة تمر.
- [x] لا أسرار ولا اتصالات خارجية.
- [x] شجرة العمل وحالة الفرع موثقتان عند التسليم.
