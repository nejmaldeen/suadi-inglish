# EXP-02 — Text-to-Dialogue Hooks

تجربة مستقلة لتوليد مقطعين قصيرين للمحتوى والفيديو عبر ElevenLabs Text-to-Dialogue. لا تتصل بالتطبيق ولا تغيّر مسار المحادثة الحية.

## التشغيل الآمن

المتطلبات: Node.js 22.13 أو أحدث، وملف `.env.local` متجاهل في جذر worktree يحتوي `ELEVENLABS_API_KEY`. لا يطبع السكربت المفتاح ولا يحفظه في الأدلة.

```powershell
npm --prefix experiments/text-to-dialogue test
npm --prefix experiments/text-to-dialogue run validate
npm --prefix experiments/text-to-dialogue run generate:a
npm --prefix experiments/text-to-dialogue run generate:b
npm --prefix experiments/text-to-dialogue run verify
```

ضوابط الاستهلاك:

- لا توجد إعادة محاولة آلية؛ كل أمر توليد يستدعي `fetch` مرة واحدة فقط.
- سجل `generation-ledger.json` يُكتب قبل الاتصال، ويمنع أكثر من محاولتين قابلتين للفوترة. محاولتا `401` غير المدفوعتين محفوظتان كدليل، والسقف الإجمالي أربع اتصالات كي يبقى توليدا A وB ممكنين بعد استبدال الاعتماد.
- التحقق الجاف لا يتصل بالمزود.
- كل طلب يرفض النص فوق 2000 محرف، ويقبل فقط `eleven_v3` و`mp3_44100_128`.
- الوسوم محصورة في أمثلة دليل Eleven v3 الرسمي.

ملفا `scenarios/A.json` و`scenarios/B.json` هما المدخلان القابلان للمراجعة. يحتوي كل دور على `speaker` و`voiceId` و`text` و`order`، ويرتب السكربت الأدوار حسب `order` قبل الإرسال.
