# تسليم WS-00 — EXP-06B

## تعريف المهمة قبل التنفيذ

- الغرفة: EXP-06B — Knowledge Runtime Integration Lab
- الفرع: `exp/06b-knowledge-runtime-integration`
- مسار worktree: `C:\najm\suadi-inglish-worktrees\exp-06b-knowledge-runtime-integration`
- نقطة الأساس: `05897c314ebc6f87e2edd2feb5fbc65652561be3` من `exp/06a1-evidence-harmonization`
- الناتج المرئي أو القابل للاختبار: صفحة `/exp-06b` وواجهة `GET /api/knowledge/lesson-context` وتصدير Markdown محلي حتمي.
- اختبار القبول: بناء `LessonContext` لكل M01-M08 وA1/A2/B1، استبعاد 19 عنصر مراجعة، وإنتاج 8 ملفات تحتوي 365 عنصرًا معتمدًا.
- أسباب الفشل المحتملة، بحد أقصى ثلاثة:
  - كسر روابط `source_ids` أو `target_item_ids`.
  - تسرب عناصر `review_required` إلى runtime أو export.
  - اختلاف إعادة التوليد أو تجاوز حجم ملفات المعرفة.
- الفحوص الوقائية المقابلة:
  - تحقق startup وفهارس typed مع اختبارات العلاقات.
  - بوابة استبعاد دفاعية واختبار قائمة العناصر الـ19.
  - مقارنة byte-for-byte وSHA-256 وحد 1 MB وUTF-8.
- الملفات المتوقعة ضمن ملكية الغرفة: `lib/knowledge/**` و`app/api/knowledge/**` و`app/exp-06b/**` و`knowledge/exports/fish/**` والسكربت والاختبارات وهذه البطاقة.
- طلبات تعديل ملفات خارج الملكية: لا يوجد؛ لم تتغير الحزمة المصدر أو package/lock/config.

## بطاقة الإنجاز

- ما تم بناؤه: محمّل server-side من JSON القانوني، فهارس حسب id/module/level/type، عقد `LessonContext`، API صارمة، صفحة مختبر مستقلة، ومصدّر Fish Knowledge محلي فقط مع manifest أحجام وSHA-256.
- دليل الإنجاز: `e1b9b5d` للتنفيذ و`f3f0b4a` للاختبارات؛ smoke محلي أعاد 200 لـM01/A1 وM08/B1 و400 لـM09 و200 للصفحة.
- قيمته للمستخدم: تحويل الحزمة القانونية إلى سياق درس قابل للاستهلاك محليًا وإلى ملفات معرفة جاهزة مستقبلًا دون رفع أو تكلفة أو اعتماد خارجي.
- الاختبارات التي نجحت: TypeScript، lint بلا أخطاء، build، `npm test` بعدد 111/111، validator للحزمة 384/13/19، واختبارات EXP-06B بعدد 6/6.
- ما لم يكتمل: لم تُرفع ملفات Fish ولم يُرفق أي Agent ولم يُنفذ Preview Call، تنفيذًا لحدود المهمة. لا صوت ضمن EXP-06B.
- العوائق: لا يوجد. فشل WSL المحلي أولًا ثم نجحت الأوامر نفسها عبر Git Bash المحلي.
- الملفات المعدلة: `app/api/knowledge/lesson-context/route.ts`، `app/exp-06b/*`، `lib/knowledge/*`، `scripts/export-fish-knowledge.mjs`، `knowledge/exports/fish/english-foundations-v1/*`، `tests/knowledge-runtime.test.mjs`، وهذه البطاقة.
- commit: `e1b9b5d`, `f3f0b4a`, ثم commit بطاقة التسليم.
- الخطوة التالية الوحيدة: مراجعة WS-00 للتسليم؛ لا دمج ولا رفع خارجي ضمن هذه الغرفة.

## فحص التسليم

- [x] المهمة واحدة وقابلة للإغلاق.
- [x] الناتج موجود وواضح.
- [x] اختبار القبول ناجح ومذكور بنتيجته الفعلية.
- [x] الدليل قابل للمراجعة: commits ونتائج اختبار واستجابات API محلية.
- [x] لم تُعرض أسرار ولم تُرفع ملفات محلية أو مخرجات بناء.
- [x] التغييرات داخل ملكية الغرفة، ولا يوجد طلب ملف خارجي.
- [x] ذُكرت القيمة للمستخدم وما لم يكتمل بوضوح.
- [x] شجرة العمل وحالة branch موثقتان عند التسليم.
