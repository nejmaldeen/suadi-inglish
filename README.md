# سوالف — Saudi English Voice Showcase

نسخة عرض محلية لمحادثة قصيرة تساعد المتعلم السعودي على طلب القهوة بالإنجليزية، مع صوت ElevenLabs يولَّد من الخادم ومسارات صوت احتياطية عند تعذر الخدمة.

يحمل `main` أيضًا قاعدة بنيوية أوسع: حزمة محتوى `English Foundations`، وruntime المعرفة، ومؤلف الدروس، ومدرب وجلسة مؤسَّسين حتميين، وطبقة مزود صوت تفشل مغلقة. هذه الطبقات بنيوية فقط: لا صوت ديناميكي، ولا LLM حي، ولا STT، ولا اتصال بمزود ضمنها. العرض الأساسي `coffee-v1` لم يتغير.

## المتطلبات

- Node.js 22.13 أو أحدث
- npm
- Git

## التشغيل على جهاز جديد

```bash
git clone https://github.com/nejmaldeen/suadi-inglish.git
cd suadi-inglish
npm install
```

أنشئ ملفًا باسم `.env.local` في جذر المشروع اعتمادًا على `.env.example`، ثم أضف القيم يدويًا:

```dotenv
TTS_PROVIDER=
ELEVENLABS_API_KEY=
ELEVENLABS_VOICE_ID=t9akNmCDhz230CEXOYmn
ELEVENLABS_MODEL_ID=eleven_flash_v2_5
```

`.env.example` يحوي بقية الأسماء الاختيارية لمزودي المدرب وFish. `TTS_PROVIDER` يفشل مغلقًا: القيمة الفارغة تعطي المزود الافتراضي، وأي قيمة غير معروفة تعيد `503` قبل أي اتصال.

بعد إضافة مفتاح ElevenLabs شغّل المشروع:

```bash
npm run dev
```

افتح العنوان المحلي الذي يظهر في نافذة الأوامر، ثم اضغط زر المايك لتشغيل تسلسل العرض.

> ملف `.env.local` سري ولا يُرفع إلى GitHub. يجب إنشاؤه يدويًا على كل جهاز جديد، ولا ينبغي وضع مفتاح ElevenLabs داخل ملفات TypeScript أو JavaScript أو مجلد `public`.

## مسار الصوت

عند وصول العرض إلى حالة `speaking` ترسل الواجهة `scriptId` ثابتًا إلى `POST /api/tts`. يتصل الخادم بـElevenLabs ويعيد ملف MP3، مع cache داخل الذاكرة لتجنب تكرار الاستهلاك أثناء تشغيل الخادم. عند فشل الخدمة ينتقل التطبيق إلى ملف الصوت المحلي، ثم `speechSynthesis`، ثم المؤقت الاحتياطي.

عقد `POST /api/tts` هو `{ scriptId }` فقط. أي مفتاح إضافي — صوت أو نموذج أو `reference_id` — يُرفض ولا يُتجاهل، ولا يصل نص عميل حر إلى مزود مدفوع.

## القاعدة البنيوية

- `knowledge/domain-packs/english-foundations-v1` — 384 عنصرًا و13 مصدرًا، تُولَّد وتُدقَّق بسكربتات المستودع.
- `GET /api/knowledge/lesson-context` و`POST /api/knowledge/lesson-plan` — سياق الدرس وخطته الحتمية لكل من 24 تركيبة وحدة/مستوى.
- `POST /api/coach` بوضع `knowledge-grounded-v1` — مدرب مؤسَّس حتمي بمزود محلي فقط.
- `POST /api/session/grounded` — جلسة نصية stateless متعددة الأدوار حتى الملخص.
- `lib/voice/**` و`lib/fish/**` — طبقة مزود وtransport واحد canonical لـ`/v1/tts`.

### بوابة المدرّس الحي

المحتوى ينتظر مراجعة ناطق أصلي، والمدرّس الحي غير مفعّل:

```
signed_off            = 0
pending_native_review = 363
blocked               = 21
live_tutor_enabled    = false
```

`isLiveTutorEligible()` في `lib/knowledge/runtime.ts` هو مصدر الحقيقة الوحيد للأهلية.

## التحقق

```bash
node scripts/validate-english-foundations-pack.mjs
npm exec -- tsc --noEmit
npm run lint
npm test
npm run build
```

سكربتات `lint` و`build` تستخدم Bash لأنها جزء من بيئة Vinext/Cloudflare Sites.
