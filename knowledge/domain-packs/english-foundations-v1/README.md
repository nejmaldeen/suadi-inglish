# English Foundations v1

حزمة محتوى مستقلة للإنجليزية اليومية للمتحدث السعودي من A1 إلى B1. تحافظ `EXP-06A.1` على 384 عنصرًا وتضيف بوابة أدلة وجودة دون ربط بالتطبيق أو بمزود صوت.

## السياسة

- `english_variant: en-US` و`pronunciation_target: General American`.
- CEFR يحدد تعقيد الأداء والتفاعل، لا مستوى كل كلمة.
- مستويات الكلمات من American Oxford 3000 وقائمتي Cambridge A2 Key وB1 Preliminary.
- العبارات والحوارات أصلية للمشروع ومضبوطة على تعقيد الأداء والنطاق المعجمي الرسمي.
- اختلاف `display_text` و`tts_text` يتطلب `tts_adjustment_reason`؛ لا توجد وسوم مشاعر.
- `needs_native_review: true` يفرض `runtime_status: review_required`.
- التعابير الستة عشر `optional_enrichment: true` وليست معتمدة افتراضيًا.

## إعادة الاستخدام

قبل التصحيح لم توجد روابط IDs من الكلمات إلى العبارات أو الحوارات، فكان القياس البنيوي 0%. بعد التصحيح ترتبط 160/160 كلمة بعبارة و160/160 بحوار، ولا توجد كلمات غير مستخدمة. لا يُعد `example_en` وحده إعادة تدوير تعليمية.

## التحقق

```bash
node scripts/validate-english-foundations-pack.mjs
node --test tests/english-foundations-pack.test.mjs
```

يفحص المدقق JSON والأعداد وIDs والمصادر والمستويات والحوارات والإنجليزية الأمريكية والـruntime والروابط والتكرار والأسرار ووسوم المشاعر. لا تبدأ هذه المرحلة EXP-06B ولا توصل الحزمة بالتطبيق.
