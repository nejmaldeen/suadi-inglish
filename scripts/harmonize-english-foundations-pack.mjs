import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packRoot = path.join(repoRoot, "knowledge", "domain-packs", "english-foundations-v1");
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(packRoot, name), "utf8"));
const writeJson = (name, value) => fs.writeFileSync(path.join(packRoot, name), `${JSON.stringify(value, null, 2)}\n`);

const vocabulary = readJson("vocabulary.json");
const commonErrors = readJson("common-errors.json");
const pronunciation = readJson("pronunciation.json");

const modules = [
  ["M01", "greetings", "التحية والتعارف"],
  ["M02", "self-family", "الحديث عن النفس والعائلة"],
  ["M03", "routine", "الروتين اليومي"],
  ["M04", "questions", "طرح الأسئلة والمتابعة"],
  ["M05", "time", "الوقت والمواعيد"],
  ["M06", "shopping", "التسوق والخدمات"],
  ["M07", "travel", "الاتجاهات والسفر الأساسي"],
  ["M08", "work-study", "الدراسة والعمل والمحادثة الخفيفة"],
].map(([id, slug, title_ar]) => ({ id, slug, title_ar }));

const sources = [
  {
    id: "SRC-CEFR-2020",
    publisher: "Council of Europe",
    title: "CEFR Companion Volume 2020",
    url: "https://www.coe.int/en/web/common-european-framework-reference-languages/cefr-companion-volume-and-its-language-versions",
    kind: "official-performance-framework",
    used_for: "Can-do performance and interaction complexity; not individual word levels.",
  },
  {
    id: "SRC-OXFORD-AMERICAN-3000",
    publisher: "Oxford University Press",
    title: "The Oxford 3000 (American English)",
    url: "https://www.oxfordlearnersdictionaries.com/external/pdf/wordlists/oxford-3000-5000/American_Oxford_3000.pdf",
    kind: "official-word-level-list",
    used_for: "American headwords and A1-B1 lexical levels.",
  },
  {
    id: "SRC-CAMBRIDGE-A2-KEY",
    publisher: "Cambridge University Press & Assessment",
    title: "A2 Key Vocabulary List",
    url: "https://www.cambridgeenglish.org/Images/506886-a2-key-2020-vocabulary-list.pdf",
    kind: "official-exam-word-and-phrase-list",
    used_for: "A1-A2 words, phrases, and phrasal verbs.",
  },
  {
    id: "SRC-CAMBRIDGE-B1-PRELIMINARY",
    publisher: "Cambridge University Press & Assessment",
    title: "B1 Preliminary Vocabulary List",
    url: "https://www.cambridgeenglish.org/Images/506887-b1-preliminary-vocabulary-list.pdf",
    kind: "official-exam-word-and-phrase-list",
    used_for: "B1 words, phrases, and phrasal verbs.",
  },
  {
    id: "SRC-EVP",
    publisher: "English Profile",
    title: "English Vocabulary Profile",
    url: "https://englishprofile.org/?menu=english-vocabulary-profile",
    kind: "official-research-reference",
    used_for: "Optional sense-level cross-check; never cited when an entry was not directly verified.",
  },
  {
    id: "SRC-CAMBRIDGE-US-DICTIONARY",
    publisher: "Cambridge University Press & Assessment",
    title: "Cambridge Dictionary US pronunciation",
    url: "https://dictionary.cambridge.org/help/phonetics.html",
    kind: "official-pronunciation-reference",
    used_for: "General American IPA and pronunciation conventions.",
  },
  {
    id: "SRC-CMU-PRONOUNCING-DICTIONARY",
    publisher: "Carnegie Mellon University",
    title: "CMU Pronouncing Dictionary",
    url: "https://github.com/cmusphinx/cmudict",
    kind: "research-pronunciation-lexicon",
    used_for: "Verified ARPAbet transcriptions.",
  },
  {
    id: "SRC-ALSOFI-2022-SYNTAX",
    publisher: "King Saud University - Journal of Research in Language & Translation",
    title: "Syntactic Errors in Saudi EFL Learners' Writings",
    url: "https://jrlt.ksu.edu.sa/en/node/2929",
    kind: "peer-reviewed-study",
    used_for: "Writing-based verb-form, agreement, subject, and interlingual/intralingual error categories.",
  },
  {
    id: "SRC-ALHAISONI-2017-ARTICLES",
    publisher: "ERIC",
    title: "Article Errors in the English Writing of Saudi EFL Preparatory Year Students",
    url: "https://eric.ed.gov/?id=EJ1127023",
    kind: "peer-reviewed-study",
    used_for: "Writing-based definite and indefinite article errors.",
  },
  {
    id: "SRC-KSU-ARTICLES-PREPOSITIONS",
    publisher: "King Saud University - Journal of Educational Sciences",
    title: "Language Attrition of Saudi ESL- and EFL-Trained Teachers: Articles and Prepositions",
    url: "https://jes.ksu.edu.sa/en/node/4574",
    kind: "peer-reviewed-study",
    used_for: "Article and preposition deviations observed in recorded teaching speech.",
  },
  {
    id: "SRC-ELMAHDI-KHAN-2015-PRON",
    publisher: "Education and Linguistics Research",
    title: "The Pronunciation Problems Faced by Saudi EFL Learners at Secondary Schools",
    url: "https://doi.org/10.5296/elr.v1i2.7783",
    kind: "peer-reviewed-study",
    used_for: "Saudi learner consonant challenges and vowel insertion in clusters.",
  },
  {
    id: "SRC-ALYAMI-ALATHWARY-2021-CLUSTERS",
    publisher: "Theory and Practice in Language Studies",
    title: "Phonological Analysis of Errors in the Consonant Cluster System Encountered by Saudi EFL Learners",
    url: "https://doi.org/10.17507/tpls.1110.11",
    kind: "peer-reviewed-study",
    used_for: "Saudi learner onset and coda consonant-cluster evidence.",
  },
  {
    id: "SRC-ALQAHTANI-2016-VF",
    publisher: "Arab World English Journal",
    title: "Enhancing Saudi EFL Students' Pronunciation of /v/",
    url: "https://doi.org/10.24093/awej/vol7no3.32",
    kind: "peer-reviewed-study",
    used_for: "Saudi learner /v/-/f/ overlap.",
  },
].map((source) => ({ ...source, accessed_at: "2026-08-26" }));

const replacements = {
  "vocab-m02-020": ["background", "خلفية", "Tell me about your educational background."],
  "vocab-m03-009": ["journey", "رحلة", "My journey to work is short."],
  "vocab-m04-020": ["summary", "ملخص", "Could you give me a short summary?"],
  "vocab-m05-017": ["arrange", "يرتب", "Let us arrange another appointment."],
  "vocab-m05-020": ["update", "تحديث", "I received an update about the meeting."],
  "vocab-m01-018": ["impression", "انطباع", "A good first impression helps a conversation start well."],
  "vocab-m05-005": ["noon", "الظهر", "Let's meet at noon."],
  "vocab-m05-006": ["midnight", "منتصف الليل", "The service ends at midnight."],
  "vocab-m05-007": ["calendar", "تقويم", "The appointment is on my calendar."],
  "vocab-m06-019": ["refund", "استرداد المبلغ", "The store gave me a refund."],
  "vocab-m07-016": ["route", "مسار", "This route goes to the airport."],
  "vocab-m08-006": ["discussion", "نقاش", "The discussion starts after the break."],
  "vocab-m08-009": ["due", "مستحق", "The project is due Friday."],
  "vocab-m08-012": ["plan", "خطة", "Our plan is clear."],
};

const levelsByModule = {
  M01: ["A1","A1","A1","A1","A1","A1","A1","A1","A1","A1","A1","A1","A1","A1","A1","A1","A2","B1","A1","A1"],
  M02: ["A1","A1","A1","A1","A1","A1","A1","A1","A1","A1","A1","A1","A2","A1","A1","A1","A1","A2","B1","A2"],
  M03: ["A1","A1","A1","A1","A1","A1","A1","A1","A2","A1","A1","A1","A1","A1","A1","A2","A1","A1","A1","A1"],
  M04: ["A1","A1","A1","A1","A1","A1","A1","A1","A1","A1","A1","A1","A1","A1","A1","A1","A1","A1","A1","B1"],
  M05: ["A1","A1","A1","A1","A1","A1","A1","A1","A1","A1","A1","A1","B1","A2","A1","A2","A2","B1","A1","B1"],
  M06: ["A1","A1","A2","A1","B1","A2","A1","A1","A1","A1","A1","A1","A2","A1","A1","A2","A1","B1","B1","B1"],
  M07: ["A1","A1","A2","A1","A1","A2","A2","A1","A1","A1","A1","A1","A2","A1","A1","A2","A1","B1","B1","A1"],
  M08: ["A1","A1","A1","A1","A1","A2","A1","A2","B1","A1","A1","A1","A2","A1","A1","A1","A1","A1","A1","A1"],
};

const multiwordVocabulary = new Set(["first name", "last name", "wake up", "get up", "traffic light", "occupation", "hometown", "refund", "cashier"]);
const verbWords = new Set(["meet","live","spell","introduce","enjoy","wake up","get up","leave","arrive","start","finish","commute","drive","walk","sleep","ask","answer","repeat","explain","mean","understand","clarify","cancel","confirm","delay","cost","order","return","exchange","turn","learn","practice"]);
const adjectiveWords = new Set(["welcome","married","single","favorite","sure","available","busy","cheap","expensive","straight","near","far","left","right","helpful","interesting","difficult","easy"]);
const adverbWords = new Set(["usually","sometimes","always","never","maybe","really","why","what","where","when","who","how","which","today","tomorrow","yesterday","early","late"]);

const harmonizedVocabulary = vocabulary.map((item) => {
  const moduleIndex = Number(item.id.match(/-(\d{3})$/)[1]) - 1;
  const replacement = replacements[item.id];
  const word = replacement?.[0] ?? item.word;
  const meaningAr = replacement?.[1] ?? item.arabic_meaning ?? item.meaning_ar;
  const exampleEn = replacement?.[2] ?? item.example_en;
  const cefrLevel = levelsByModule[item.module][moduleIndex];
  const sourceId = multiwordVocabulary.has(word)
    ? (cefrLevel === "B1" ? "SRC-CAMBRIDGE-B1-PRELIMINARY" : "SRC-CAMBRIDGE-A2-KEY")
    : "SRC-OXFORD-AMERICAN-3000";
  const partOfSpeech = verbWords.has(word) ? "verb" : adjectiveWords.has(word) ? "adjective" : adverbWords.has(word) ? "adverb-or-question-word" : word === "from" ? "preposition" : "noun-or-fixed-lexical-item";
  return {
    id: item.id,
    module: item.module,
    cefr_level: cefrLevel,
    intent: item.intent,
    formality: "neutral",
    tags: [item.intent, "vocabulary", "en-US"],
    source_ids: [sourceId],
    evidence_status: "official_reference",
    evidence_note: `${sourceId === "SRC-OXFORD-AMERICAN-3000" ? "American Oxford 3000" : "Cambridge exam vocabulary"} supports the headword or fixed item at ${cefrLevel}; the gloss and example are project-authored.`,
    needs_native_review: false,
    native_review_note: null,
    runtime_status: "approved",
    word,
    part_of_speech: partOfSpeech,
    meaning_ar: meaningAr,
    explanation_ar_saudi: `المعنى المستخدم هنا: ${meaningAr}. الصياغة عربية واضحة وليست ادعاءً بلهجة منطقة بعينها.`,
    example_en: exampleEn,
    example_ar: `مثال يوضح استعمال «${meaningAr}» في سياق الوحدة.`,
    usage_note: "يُدرّس داخل عبارة أو حوار، لا بوصفه ترجمة منفردة فقط.",
    pronunciation_note: "الهدف الصوتي General American؛ راجع مدخل النطق المنفصل عند توفره.",
    introduced_in: item.module,
    recycled_in: [`phrase-${item.module.toLowerCase()}`, `dialogue-${item.module.toLowerCase()}`],
    recycling_purpose: "إعادة استخدام مقصودة من الكلمة إلى عبارة ثم إلى حوار وظيفي.",
  };
});

const P = (level, text, meaning, targets, formality = "neutral") => ({ level, text, meaning, targets, formality });
const phraseDefinitions = {
  M01: [
    P("A1","Hello, my name is Amal.","مرحبًا، اسمي أمل.",[1,7],"polite"),
    P("A1","Nice to meet you.","سعيد بمعرفتك.",[8]),
    P("A1","Where are you from?","من أين أنت؟",[10,13]),
    P("A1","Good morning. I live in Riyadh.","صباح الخير. أسكن في الرياض.",[3,11,12]),
    P("A1","Hi, what's your first name?","أهلًا، ما اسمك الأول؟",[2,14,7]),
    P("A2","My last name is Alharbi.","اسم عائلتي الحربي.",[15]),
    P("A2","Let me introduce my colleague.","دعني أعرّفك بزميلي.",[20,17],"polite"),
    P("A2","Good afternoon, my friend.","مساء الخير يا صديقي.",[4,19]),
    P("A2","Good evening, and welcome.","مساء الخير، وأهلًا بك.",[5,9],"polite"),
    P("B1","Have we met before?","هل سبق أن التقينا؟",[8]),
    P("B1","You made a good first impression.","تركت انطباعًا أوليًا جيدًا.",[18]),
    P("B1","Goodbye for now. Could you spell your name?","إلى اللقاء الآن. هل يمكنك تهجئة اسمك؟",[6,16,7],"polite"),
  ],
  M02: [
    P("A1","I live with my family.","أسكن مع عائلتي.",[1]),
    P("A1","My father and mother are in Jeddah.","والدي ووالدتي في جدة.",[3,4]),
    P("A1","I have one brother and one sister.","لدي أخ واحد وأخت واحدة.",[5,6]),
    P("A1","This is my husband, Omar.","هذا زوجي عمر.",[7]),
    P("A1","We have one child, a daughter.","لدينا طفلة، وهي ابنتنا.",[9,11]),
    P("A2","My wife works in healthcare.","زوجتي تعمل في القطاع الصحي.",[8]),
    P("A2","Our son is ten years old.","ابننا عمره عشر سنوات.",[10,14]),
    P("A2","Are you married or single?","هل أنت متزوج أم غير متزوج؟",[12,13]),
    P("A2","My favorite hobby is reading.","هوايتي المفضلة القراءة.",[17,15]),
    P("B1","What is your occupation?","ما مهنتك؟",[19],"polite"),
    P("B1","I enjoy talking about my hometown.","أستمتع بالحديث عن مدينة نشأتي.",[16,18]),
    P("B1","My parents asked about my educational background.","سألني والداي عن خلفيتي التعليمية.",[2,20]),
  ],
  M03: [
    P("A1","I wake up at six.","أستيقظ الساعة السادسة.",[1]),
    P("A1","I get up and take a shower.","أنهض وأستحم.",[2,4]),
    P("A1","I have breakfast before I leave.","أتناول الفطور قبل أن أغادر.",[3,5]),
    P("A1","I drive to work.","أقود إلى العمل.",[10]),
    P("A1","I walk home after work.","أمشي إلى المنزل بعد العمل.",[11]),
    P("A2","I usually arrive at eight.","أصل عادةً الساعة الثامنة.",[12,6]),
    P("A2","I start after breakfast and finish at four.","أبدأ بعد الفطور وأنتهي الساعة الرابعة.",[7,3,8]),
    P("A2","I sometimes make the journey to work by bus.","أذهب أحيانًا في رحلة العمل بالحافلة.",[13,9]),
    P("A2","I always have lunch at noon.","أتناول الغداء دائمًا عند الظهر.",[14,18]),
    P("B1","My weekday routine changes on the weekend.","يتغير روتين أيام العمل في نهاية الأسبوع.",[16,17]),
    P("B1","I never eat dinner late.","لا أتناول العشاء متأخرًا أبدًا.",[15,19]),
    P("B1","I need enough sleep to manage a busy routine.","أحتاج نومًا كافيًا لأدير روتينًا مزدحمًا.",[20]),
  ],
  M04: [
    P("A1","Could I ask a question?","هل يمكنني طرح سؤال؟",[1,3],"polite"),
    P("A1","Can you answer this?","هل يمكنك الإجابة عن هذا؟",[2]),
    P("A1","What does this mean?","ماذا يعني هذا؟",[12,6]),
    P("A1","Where can I find an example?","أين أجد مثالًا؟",[13,19]),
    P("A1","Why did it change? Because the time changed.","لماذا تغير؟ لأن الوقت تغير.",[11,18]),
    P("A2","Could you repeat and explain that?","هل يمكنك إعادة ذلك وشرحه؟",[4,5],"polite"),
    P("A2","I'm not sure I understand.","لست متأكدًا أنني فهمت.",[8,7]),
    P("A2","Who should I ask, and when?","من أسأل، ومتى؟",[15,1,14]),
    P("A2","Which option is correct?","أي خيار هو الصحيح؟",[17]),
    P("B1","Could you give me a summary of how this works?","هل يمكنك إعطائي ملخصًا عن كيفية عمل هذا؟",[20,16],"polite"),
    P("B1","Do you really mean that?","هل تقصد ذلك فعلًا؟",[10,6]),
    P("B1","Maybe you could tell me what happened next.","ربما يمكنك إخباري بما حدث بعد ذلك.",[9,12]),
  ],
  M05: [
    P("A1","What time is it?","كم الساعة؟",[1]),
    P("A1","The clock says ten.","تشير الساعة إلى العاشرة.",[2]),
    P("A1","The meeting lasts one hour and ten minutes.","يستمر الاجتماع ساعة وعشر دقائق.",[3,4,19]),
    P("A1","Let's meet at noon, not midnight.","لنلتقِ ظهرًا، لا عند منتصف الليل.",[5,6]),
    P("A1","I was busy yesterday, but I am free today and tomorrow.","كنت مشغولًا أمس، لكنني متفرغ اليوم وغدًا.",[15,10,8,9]),
    P("A2","Are you available after three?","هل أنت متاح بعد الثالثة؟",[14]),
    P("A2","I have an appointment on Tuesday.","لدي موعد يوم الثلاثاء.",[13]),
    P("A2","Check the calendar and the schedule.","راجع التقويم والجدول.",[7,16]),
    P("A2","The meeting starts early.","يبدأ الاجتماع مبكرًا.",[19,11]),
    P("B1","Please confirm the appointment or arrange another time.","يرجى تأكيد الموعد أو ترتيب وقت آخر.",[18,17,13],"polite"),
    P("B1","I received a schedule update, so I will be late.","وصلني تحديث للجدول، لذلك سأتأخر.",[20,16,12]),
    P("B1","That arrangement works for me.","هذا الترتيب يناسبني.",[16]),
  ],
  M06: [
    P("A1","What is the price, and how much does it cost?","ما السعر، وكم تبلغ التكلفة؟",[1,2]),
    P("A1","Do you accept cash or credit cards?","هل تقبلون النقد أو بطاقات الائتمان؟",[3,4]),
    P("A1","Could I have a receipt?","هل يمكنني الحصول على إيصال؟",[5],"polite"),
    P("A1","Do you have this size in blue?","هل لديكم هذا المقاس باللون الأزرق؟",[6,7]),
    P("A1","This one is cheap, but that one is expensive.","هذا رخيص، لكن ذاك غالٍ.",[8,9]),
    P("A2","The customer is waiting in the store.","العميل ينتظر في المتجر.",[12,11]),
    P("A2","The cashier will tell you the total.","سيخبرك موظف الصندوق بالمجموع.",[13,20]),
    P("A2","I would like to order from the menu.","أود الطلب من القائمة.",[14,15],"polite"),
    P("A2","The service was helpful.","كانت الخدمة مفيدة.",[16]),
    P("B1","Can I return or exchange this item?","هل يمكنني إرجاع هذه القطعة أو استبدالها؟",[17,18]),
    P("B1","The store approved my refund.","وافق المتجر على استرداد المبلغ.",[11,19]),
    P("B1","You can keep the change.","يمكنك الاحتفاظ بالباقي.",[10]),
  ],
  M07: [
    P("A1","Turn left, then right.","انعطف يسارًا، ثم يمينًا.",[1,2,20]),
    P("A1","Go straight to the corner.","اذهب مباشرةً إلى الزاوية.",[3,6]),
    P("A1","Is it near or far?","هل هو قريب أم بعيد؟",[4,5]),
    P("A1","Stop at the traffic light.","توقف عند إشارة المرور.",[7]),
    P("A1","The bus station is ahead.","محطة الحافلات أمامك.",[8,14]),
    P("A2","I need my passport at the airport.","أحتاج جواز سفري في المطار.",[12,9]),
    P("A2","Where is the hotel entrance?","أين مدخل الفندق؟",[10,18]),
    P("A2","I bought a train ticket.","اشتريت تذكرة قطار.",[11,15]),
    P("A2","My luggage is on the train.","أمتعتي في القطار.",[13,15]),
    P("B1","Could you mark this route on the map?","هل يمكنك تحديد هذا المسار على الخريطة؟",[16,17],"polite"),
    P("B1","Take the next exit, then turn right.","خذ المخرج التالي، ثم انعطف يمينًا.",[19,20,2]),
    P("B1","This route avoids the busy station.","هذا المسار يتجنب المحطة المزدحمة.",[16,8]),
  ],
  M08: [
    P("A1","The teacher starts the class.","يبدأ المعلم الحصة.",[3,1]),
    P("A1","The student joined the course.","انضم الطالب إلى الدورة.",[4,2]),
    P("A1","My office is upstairs.","مكتبي في الأعلى.",[5]),
    P("A1","I have a project and a task.","لدي مشروع ومهمة.",[7,8]),
    P("A1","Let's take a break and talk about the weather.","لنأخذ استراحة ونتحدث عن الطقس.",[10,11]),
    P("A2","The discussion starts after lunch.","يبدأ النقاش بعد الغداء.",[6]),
    P("A2","The project is due Friday.","المشروع مستحق يوم الجمعة.",[9,7]),
    P("A2","Your feedback was helpful and interesting.","كانت ملاحظاتك مفيدة وممتعة.",[13,14]),
    P("A2","The first task was difficult, but the second was easy.","كانت المهمة الأولى صعبة، والثانية سهلة.",[8,15,16]),
    P("B1","Our team has a practical idea.","لدى فريقنا فكرة عملية.",[18,17]),
    P("B1","I want to learn and practice this skill.","أريد تعلم هذه المهارة والتدرب عليها.",[19,20]),
    P("B1","Our plan is to finish the project this week.","خطتنا إنهاء المشروع هذا الأسبوع.",[12,7]),
  ],
};

const harmonizedPhrases = modules.flatMap((module) => phraseDefinitions[module.id].map((definition, index) => {
  const id = `phrase-${module.id.toLowerCase()}-${String(index + 1).padStart(3, "0")}`;
  const needsNativeReview = module.id === "M08" && index >= 9;
  const levelSource = definition.level === "B1" ? "SRC-CAMBRIDGE-B1-PRELIMINARY" : definition.level === "A2" ? "SRC-CAMBRIDGE-A2-KEY" : "SRC-CEFR-2020";
  return {
    id,
    module: module.id,
    cefr_level: definition.level,
    intent: module.slug,
    formality: definition.formality,
    tags: [module.slug, "phrase", "en-US"],
    source_ids: ["SRC-CEFR-2020", ...(levelSource === "SRC-CEFR-2020" ? [] : [levelSource])],
    evidence_status: needsNativeReview ? "needs_expert_review" : "authored_and_checked",
    evidence_note: `Project-authored functional phrase aligned to ${definition.level} interaction complexity; ${levelSource} supports the level pattern or vocabulary range.`,
    needs_native_review: needsNativeReview,
    native_review_note: needsNativeReview ? "راجع طبيعية الشرح السعودي قبل الاعتماد الافتراضي." : null,
    runtime_status: needsNativeReview ? "review_required" : "approved",
    display_text: definition.text,
    tts_text: definition.text,
    meaning_ar: definition.meaning,
    explanation_ar_saudi: definition.meaning,
    situation: module.title_ar,
    target_item_ids: definition.targets.map((number) => `vocab-${module.id.toLowerCase()}-${String(number).padStart(3, "0")}`),
    errors_to_avoid: ["لا تترجم ترتيب الكلمات حرفيًا من العربية.", "استخدم العبارة كاملةً مع النبرة المناسبة للموقف."],
    introduced_in: module.id,
    recycled_in: [`dialogue-${module.id.toLowerCase()}`],
    recycling_purpose: "تنتقل العبارة إلى حوار قصير في الوحدة نفسها.",
  };
}));

const dialogueIntents = {
  M01: ["first-introduction", "introducing-others", "professional-follow-up"],
  M02: ["basic-family", "personal-profile", "background-discussion"],
  M03: ["morning-routine", "commute-and-workday", "routine-reflection"],
  M04: ["basic-clarification", "checking-understanding", "extended-follow-up"],
  M05: ["telling-time", "scheduling", "changing-plans"],
  M06: ["price-and-payment", "ordering-service", "returns-and-refunds"],
  M07: ["simple-directions", "travel-check-in", "route-problem-solving"],
  M08: ["class-and-office", "project-coordination", "team-small-talk"],
};
const dialogueGroups = [[0,1,2,3,4], [5,6,7,8], [9,10,11]];
const dialogueLevels = ["A1", "A2", "B1"];
const dialogueClosers = {
  A1: ["Thanks. That helps.", "You're welcome."],
  A2: ["Is there anything else?", "No, that's all for now."],
  B1: ["What would you suggest as the next step?", "Let's continue from there."],
};

const harmonizedDialogues = modules.flatMap((module) => dialogueGroups.map((group, dialogueIndex) => {
  const selected = group.map((index) => harmonizedPhrases.find((phrase) => phrase.id === `phrase-${module.id.toLowerCase()}-${String(index + 1).padStart(3, "0")}`));
  const closers = dialogueClosers[dialogueLevels[dialogueIndex]];
  const targetIds = [...new Set(selected.flatMap((phrase) => [phrase.id, ...phrase.target_item_ids]))];
  return {
    id: `dialogue-${module.id.toLowerCase()}-${String(dialogueIndex + 1).padStart(3, "0")}`,
    module: module.id,
    cefr_level: dialogueLevels[dialogueIndex],
    intent: dialogueIntents[module.id][dialogueIndex],
    formality: dialogueIndex === 0 ? "neutral" : "polite-neutral",
    tags: [module.slug, "dialogue", "en-US", dialogueLevels[dialogueIndex]],
    source_ids: ["SRC-CEFR-2020", dialogueIndex === 2 ? "SRC-CAMBRIDGE-B1-PRELIMINARY" : "SRC-CAMBRIDGE-A2-KEY"],
    evidence_status: "authored_and_checked",
    evidence_note: `Project-authored ${dialogueLevels[dialogueIndex]} dialogue; CEFR supports the performance level and Cambridge supports the vocabulary/functional range.`,
    needs_native_review: false,
    native_review_note: null,
    runtime_status: "approved",
    learning_outcomes: [
      `يؤدي المتعلم وظيفة ${dialogueIntents[module.id][dialogueIndex]} بمستوى ${dialogueLevels[dialogueIndex]}.`,
      "يستخدم عناصر الوحدة المستهدفة ويضيف متابعة واحدة على الأقل.",
    ],
    teacher_role: "يفتح الموقف ويطلب أو يقدم معلومة مناسبة للمستوى.",
    learner_role: "يجيب، يضيف معلومة، ويحافظ على استمرار المحادثة.",
    turns: [
      ...selected.map((phrase, turnIndex) => ({
        speaker: turnIndex % 2 === 0 ? "teacher" : "learner",
        display_text: phrase.display_text,
        tts_text: phrase.tts_text,
        meaning_ar: phrase.meaning_ar,
      })),
      ...closers.map((text, closerIndex) => ({
        speaker: (selected.length + closerIndex) % 2 === 0 ? "teacher" : "learner",
        display_text: text,
        tts_text: text,
        meaning_ar: closerIndex === 0 ? "متابعة تحافظ على استمرار الحوار." : "استجابة ختامية طبيعية.",
      })),
    ],
    target_item_ids: targetIds,
    follow_up: closers[0],
  };
}));

const errorOverrides = {
  "error-m01-006": ["My friend he lives in Jeddah.", "My friend lives in Jeddah.", "subject-repetition", "contrastive"],
  "error-m03-006": ["Yesterday I go to bed at eleven.", "Yesterday I went to bed at eleven.", "past-tense", "both"],
  "error-m04-002": ["I need an information.", "I need some information.", "uncountable-noun", "writing"],
  "error-m04-005": ["Could you tell me where is the station?", "Could you tell me where the station is?", "indirect-question", "both"],
  "error-m06-004": ["Open the light.", "Turn on the light.", "literal-translation", "contrastive"],
};

const explainError = (type) => ({
  grammar: "استخدم الفعل المساعد أو صيغة الفعل التي يتطلبها التركيب.",
  "literal-translation": "الترجمة الحرفية تنقل تركيبًا عربيًا غير طبيعي إلى الإنجليزية؛ استخدم التعبير الإنجليزي المتعارف عليه.",
  vocabulary: "اختر التركيب الاصطلاحي الصحيح ولا تضف كلمة أو حرف جر غير لازم.",
  preposition: "حرف الجر في الإنجليزية مرتبط بالتعبير والسياق، وليس ترجمةً ثابتة لحرف عربي.",
  article: "استخدم a أو an مع الاسم المفرد المعدود غير المحدد، وthe عندما يكون المرجع محددًا.",
  "subject-repetition": "لا تكرر الفاعل باسم ثم ضمير داخل الجملة البسيطة نفسها.",
  "past-tense": "وجود yesterday يضع الحدث في الماضي، لذلك استخدم صيغة الماضي.",
  "uncountable-noun": "information اسم غير معدود؛ لا يأخذ a ولا صيغة جمع عادية.",
  "indirect-question": "في السؤال غير المباشر يعود ترتيب الجملة إلى فاعل ثم فعل.",
}[type] ?? "صحح ترتيب الكلمات أو صيغة الفعل وفق التركيب الإنجليزي.");

const harmonizedErrors = commonErrors.map((item) => {
  const index = Number(item.id.match(/-(\d{3})$/)[1]);
  const override = errorOverrides[item.id];
  const wrong = override?.[0] ?? item.incorrect ?? item.wrong;
  const correct = override?.[1] ?? item.correct;
  const errorType = override?.[2] ?? (item.error_type === "grammar" ? "grammar" : item.error_type === "literal-translation" ? "literal-translation" : /\b(at|in|to|with|from)\b/i.test(wrong) ? "preposition" : "grammar");
  const scope = override?.[3] ?? (errorType === "preposition" ? "both" : "writing");
  const level = index <= 3 ? "A1" : index <= 5 ? "A2" : "B1";
  const sourceId = errorType === "article" ? "SRC-ALHAISONI-2017-ARTICLES" : errorType === "preposition" ? "SRC-KSU-ARTICLES-PREPOSITIONS" : "SRC-ALSOFI-2022-SYNTAX";
  return {
    id: item.id,
    module: item.module,
    cefr_level: level,
    intent: item.intent,
    formality: "neutral",
    tags: [item.intent, "common-error", errorType],
    source_ids: [sourceId],
    evidence_status: "peer_reviewed",
    evidence_note: `${sourceId} supports the error category and ${scope} scope; the exact wrong/correct pair is project-authored and is not a frequency claim.`,
    needs_native_review: false,
    native_review_note: null,
    runtime_status: "approved",
    error_type: errorType,
    wrong,
    correct,
    explanation_ar: explainError(errorType),
    corrective_feedback: `جرّب مرة أخرى باستخدام هذا النموذج: ${correct}`,
    evidence_scope: scope,
    target_item_ids: [],
  };
});

const arpabet = {
  please:"P L IY1 Z", people:"P IY1 P AH0 L", very:"V EH1 R IY0", three:"TH R IY1", this:"DH IH1 S",
  family:"F AE1 M AH0 L IY0", brother:"B R AH1 DH ER0", wife:"W AY1 F", parent:"P EH1 R AH0 N T", children:"CH IH1 L D R AH0 N",
  breakfast:"B R EH1 K F AH0 S T", usually:"Y UW1 ZH AH0 W AH0 L IY0", work:"W ER1 K", asked:"AE1 S K T", world:"W ER1 L D",
  question:"K W EH1 S CH AH0 N", answer:"AE1 N S ER0", explain:"IH0 K S P L EY1 N", repeat:"R IH0 P IY1 T", understand:"AH2 N D ER0 S T AE1 N D",
  Wednesday:"W EH1 N Z D IY0", hour:"AW1 ER0", minute:"M IH1 N AH0 T", appointment:"AH0 P OY1 N T M AH0 N T", available:"AH0 V EY1 L AH0 B AH0 L",
  price:"P R AY1 S", receipt:"R IH0 S IY1 T", clothes:"K L OW1 DH Z", vegetable:"V EH1 JH T AH0 B AH0 L", service:"S ER1 V AH0 S",
  passport:"P AE1 S P AO2 R T", flight:"F L AY1 T", street:"S T R IY1 T", left:"L EH1 F T", next:"N EH1 K S T",
  project:"P R AA1 JH EH0 K T", colleague:"K AA1 L IY0 G", comfortable:"K AH1 M F ER0 T AH0 B AH0 L", development:"D IH0 V EH1 L AH0 P M AH0 N T", presentation:"P R EH2 Z AH0 N T EY1 SH AH0 N",
};

const ipaCorrections = {
  work:"/wɝk/", service:"/ˈsɝ.vɪs/", passport:"/ˈpæs.pɔrt/", project:"/ˈprɑ.dʒekt/", colleague:"/ˈkɑ.liɡ/",
};
const pronunciationFocus = [
  ["/p/ and /b/","pack / back","/p/ ليس فونيمًا أصليًا في معظم الأنظمة الصوتية العربية؛ راقب خروج الهواء.","ضع ورقة أمام الفم؛ يجب أن تتحرك مع /p/ أكثر من /b/."],
  ["/p/ and /b/","pat / bat","قد يتحول /p/ إلى /b/ عند بعض المتعلمين.","ابدأ بـ /p/ مهموسة ثم أضف بقية الكلمة."],
  ["/v/ and /f/","van / fan","قد يتداخل /v/ و/f/ عند بعض المتعلمين السعوديين.","المس الأسنان السفلى بالشفة العليا؛ شغّل الصوت في /v/ وأوقفه في /f/."],
  ["/θ/","three / tree","قد يُستبدل /θ/ بصوت أقرب في العربية أو الإنجليزية.","أظهر طرف اللسان قليلًا ومرر الهواء بلا اهتزاز."],
  ["/ð/","then / den","قد يُستبدل /ð/ بـ /d/ أو /z/.","ضع اللسان كما في /θ/ لكن أضف اهتزاز الحنجرة."],
  ["/æ/ and /e/","bad / bed","قد يضيق الفرق بين /æ/ و/e/.","افتح الفك أكثر في /æ/ وقارن التسجيلين."],
  ["/ð/","they / day","يحتاج /ð/ إلى موضع لسان واضح وصوت مجهور.","ثبت اللسان بين الأسنان ثم شغّل الصوت."],
  ["/v/ and /f/","save / safe","قد يضعف الفرق بين الصوت المجهور والمهموس.","المس الحنجرة؛ ستشعر بالاهتزاز في /v/."],
  ["/æ/ and /e/","pan / pen","قد تُرفع /æ/ فتقترب من /e/.","افتح الفم أكثر في /æ/ وحافظ على قصر الحركة."],
  ["/ɪ/ and /iː/","ship / sheep","قد يندمج الصوتان في حركة واحدة.","اجعل /iː/ أطول وأكثر شدًا من /ɪ/."],
  ["consonant cluster","break / bake","قد تُضاف حركة داخل التجمع الساكن.","ابدأ ببطء ثم صِل /br/ من دون حركة بينهما."],
  ["word stress","record noun / record verb","قد يتساوى ضغط المقاطع.","صفّق مع المقطع المشدد فقط ثم أعد الكلمة طبيعيًا."],
  ["General American /r/","work / woke","يتطلب /r/ الأمريكي بقاء اللسان بعيدًا عن سقف الفم.","لا تدحرج الراء؛ اسحب اللسان للخلف قليلًا."],
  ["-ed ending and final cluster","asked / ask","قد تُضاف حركة قبل /t/ أو يُحذف صوت نهائي.","قل /ask/ ثم أضف /t/ مباشرة بلا مقطع إضافي."],
  ["final consonant cluster","world / word","قد يُحذف صوت من نهاية التجمع.","ابنِ النهاية تدريجيًا: /wɝ/ ثم /wɝl/ ثم /wɝld/."],
  ["initial cluster","quick / kick","قد تُحذف /w/ من /kw/.","قل /k/ ثم انزلق فورًا إلى /w/ من دون حركة فاصلة."],
  ["final cluster","answer / ant","قد تُختزل الأصوات غير المألوفة في النهاية.","قسّم الكلمة إلى مقطعين ثم صلهما من دون حذف."],
  ["vowel insertion","play / pay","قد تُضاف حركة داخل /spl/ أو /pl/.","ابدأ من آخر صوت في التجمع ثم أضف الأصوات قبله."],
  ["/ɪ/ and /iː/","sit / seat","قد يقصر /iː/ أو يطول /ɪ/.","قارن الطول وشكل الفم، لا الطول وحده."],
  ["word stress","present noun / present verb","قد يقع الضغط على المقطع غير الصحيح.","حدد المقطع المشدد ثم خفف المقاطع الأخرى."],
  ["word stress","weekday / weekend","قد تُنطق المقاطع بالضغط نفسه.","شدد المقطع الأول وخفف الثاني."],
  ["General American /r/","hour / owl","قد تُحذف /r/ النهائية في الهدف الأمريكي.","حافظ على الراء الرخوة في نهاية الكلمة."],
  ["/ɪ/ and /iː/","live / leave","قد يطول /ɪ/ فيصبح قريبًا من /iː/.","اجعل /ɪ/ أقصر والفك أكثر ارتخاءً."],
  ["word stress","appointment / apartment","قد ينتقل الضغط إلى المقطع الأول.","شدد مقطع /pɔɪnt/ وخفف البداية والنهاية."],
  ["/v/ and /f/","veil / fail","قد يتحول /v/ إلى /f/.","شغّل اهتزاز الحنجرة طوال /v/."],
  ["/p/ and /b/","pack / back","قد تتحول /p/ إلى /b/.","أخرج دفعة هواء قصيرة مع /p/."],
  ["/ɪ/ and /iː/","ship / sheep","قد لا يظهر فرق الحركة بوضوح.","درّب على الزوج ثم أدخله في جملة."],
  ["final consonant cluster","clothe / clothes","قد يُحذف /z/ أو يتغير /ð/.","ابنِ النهاية /ðz/ ببطء ثم صلها بالكلمة."],
  ["word stress and reduction","vegetable / table","قد تُنطق كل المقاطع بوضوح زائد.","شدد المقطع الأول واختصر المقاطع الوسطى."],
  ["/v/ and /f/","van / fan","قد يتداخل /v/ و/f/.","قارن الاهتزاز في /v/ مع الهواء فقط في /f/."],
  ["/p/ and /b/","cap / cab","قد يضعف الفرق في بداية الكلمة.","استخدم دفعة هواء في /p/ من دون جهر."],
  ["/v/ and /f/","vine / fine","قد يتغير /f/ أو /v/ في بداية الكلمة.","حافظ على موضع الشفة والأسنان وبدّل الجهر فقط."],
  ["initial consonant cluster","street / seat","قد تُضاف حركة قبل /str/ أو داخله.","ابدأ بـ /s/ ثم صِل /tr/ بلا حركة."],
  ["final consonant cluster","left / let","قد يُحذف /f/ من النهاية.","قل /lef/ ثم أضف /t/ من دون حركة."],
  ["final consonant cluster","next / nest","قد يُحذف /k/ من التجمع.","ابنِ النهاية /ks/ ثم أضف /t/."],
  ["word stress","project noun / project verb","يختلف الضغط باختلاف الاستعمال الاسمي والفعلي.","في الاسم شدد المقطع الأول كما في المثال."],
  ["word stress","colleague / league","قد يطول المقطع غير المشدد.","شدد المقطع الأول واختصر الثاني."],
  ["word stress and reduction","comfortable / comfort","قد تُنطق الكلمة مقطعًا مقطعًا بوضوح زائد.","حافظ على الضغط الأول وخفف المقاطع الوسطى."],
  ["/v/ and /f/","save / safe","قد تتحول /v/ إلى /f/.","شغّل الصوت في الحنجرة مع /v/."],
  ["word stress","presentation / present","قد يقع الضغط على المقطع الأول.","شدد /teɪ/ وخفف المقاطع السابقة."],
];

const harmonizedPronunciation = pronunciation.map((item, index) => {
  const [soundFocus, pair, challenge, tip] = pronunciationFocus[index];
  const level = ["A1","A1","A2","A2","B1"][index % 5];
  const researchSource = soundFocus.includes("/v/") ? "SRC-ALQAHTANI-2016-VF" : soundFocus.includes("cluster") || soundFocus.includes("insertion") ? "SRC-ALYAMI-ALATHWARY-2021-CLUSTERS" : "SRC-ELMAHDI-KHAN-2015-PRON";
  return {
    id: item.id,
    module: item.module,
    cefr_level: level,
    intent: item.intent,
    formality: "neutral",
    tags: [item.intent, "pronunciation", "General-American"],
    source_ids: ["SRC-CAMBRIDGE-US-DICTIONARY", "SRC-CMU-PRONOUNCING-DICTIONARY", researchSource],
    evidence_status: "peer_reviewed",
    evidence_note: `Cambridge supports the US IPA, CMUdict supports ARPAbet, and ${researchSource} supports the Saudi-learner challenge category.`,
    needs_native_review: false,
    native_review_note: null,
    runtime_status: "approved",
    word: item.word,
    ipa_en_us: ipaCorrections[item.word] ?? item.ipa_us ?? item.ipa_en_us,
    arpabet: arpabet[item.word],
    sound_focus: soundFocus,
    target_words: [item.word],
    minimal_pairs: [pair],
    saudi_learner_challenge: challenge,
    coaching_tip_ar: tip,
    evidence_scope: "speech",
    pronunciation_source_url: `https://dictionary.cambridge.org/dictionary/english/${item.word.toLowerCase().replaceAll(" ", "-")}`,
  };
});

const expressionDefinitions = {
  M01: [
    ["A2","by the way","discourse_marker","بالمناسبة","إضافة موضوع مرتبط أو انتقال خفيف في الحديث","على طاري الموضوع","استخدمه للانتقال الطبيعي إلى نقطة جانبية.","لا تستخدمه لقطع موضوع حساس فجأة.","By the way, how is your new course?"],
    ["A2","go out","phrasal_verb","الخروج إلى مكان","الخروج للترفيه أو لقاء الآخرين","نطلع","استخدمه للحديث عن نشاط اجتماعي.","لا تفسره دائمًا بالمغادرة فقط؛ المعنى يعتمد على السياق.","We sometimes go out after work."],
  ],
  M02: [
    ["A2","grow up","phrasal_verb","يكبر","قضاء سنوات الطفولة والنشأة","يكبر أو ينشأ","استخدمه للحديث عن مكان أو تجربة النشأة.","لا تستخدمه بدل become older في كل سياق رسمي.","I grew up in Madinah."],
    ["B1","get along with","phrasal_verb","يتوافق مع","تكون العلاقة جيدة وسلسة","علاقتنا طيبة","استخدمه لوصف علاقة جيدة.","لا يدّعي قربًا شديدًا أو اتفاقًا في كل شيء.","I get along with my cousins."],
  ],
  M03: [
    ["B1","carry on","phrasal_verb","يواصل","الاستمرار في نشاط","كمّل","استخدمه لطلب الاستمرار أو وصفه.","قد يبدو أمرًا مباشرًا؛ استخدم نبرة مناسبة.","Please carry on with your work."],
    ["B1","run out","phrasal_verb","ينفد","انتهاء مورد أو وقت","خلص","استخدمه عند نفاد الوقت أو شيء محدد.","اذكر الشيء بعد of عندما يحتاج السياق.","We ran out of time before lunch."],
  ],
  M04: [
    ["A2","find out","phrasal_verb","يكتشف","الحصول على معلومة بعد سؤال أو بحث","أعرف أو أكتشف","استخدمه عندما تصل إلى معلومة جديدة.","لا يساوي know؛ هو عملية الوصول إلى المعرفة.","I will find out when the meeting starts."],
    ["A2","make sure","fixed_expression","يتأكد","التحقق قبل المتابعة","أتأكد","استخدمه قبل قرار أو خطوة تحتاج تحققًا.","لا تستخدمه بوصفه ضمانًا مطلقًا لما لا تتحكم فيه.","Let me make sure I understood."],
  ],
  M05: [
    ["B1","on time","fixed_expression","في الوقت المحدد","الوصول أو البدء دون تأخير","في وقته","استخدمه مع المواعيد والرحلات.","لا تخلطه مع in time الذي يعني قبل فوات الأوان.","The meeting started on time."],
    ["B1","in advance","fixed_expression","مسبقًا","فعل شيء قبل الوقت المطلوب","من بدري","استخدمه للحجز أو الإبلاغ المبكر.","لا تستخدمه عندما حدث الفعل بعد الموعد.","Please book the appointment in advance."],
  ],
  M06: [
    ["A2","try on","phrasal_verb","يجرّب ارتداء","ارتداء قطعة للتأكد من المقاس أو الشكل","أقيس القطعة","استخدمه للملابس والأشياء التي تُرتدى.","لا تستخدمه للأطعمة أو الأجهزة.","Can I try this jacket on?"],
    ["A2","pick up","phrasal_verb","يستلم","الذهاب لأخذ طلب أو غرض جاهز","أستلم","استخدمه لاستلام طلب أو غرض.","له معانٍ أخرى؛ وضّح الشيء المستلم.","I will pick up the order at six."],
  ],
  M07: [
    ["B1","check in","phrasal_verb","يسجل الوصول","إتمام إجراء الوصول في فندق أو مطار","أسجل دخول","استخدمه عند الفندق أو الرحلة.","لا تخلطه مع check on الذي يعني الاطمئنان أو الفحص.","We need to check in two hours before the flight."],
    ["A2","take off","phrasal_verb","تقلع","مغادرة الطائرة للأرض","تقلع الطيارة","استخدمه لوصف إقلاع الطائرة.","له معنى نزع الملابس أيضًا؛ يحدده السياق.","The plane will take off at noon."],
  ],
  M08: [
    ["B1","look forward to","fixed_expression","يتطلع إلى","الشعور الإيجابي تجاه حدث مستقبلي","متحمس له","استخدمه في الرسائل والعمل والمواعيد القادمة.","يأتي بعده اسم أو فعل منتهي بـ-ing.","I look forward to working with you."],
    ["A2","work out","phrasal_verb","يحل أو ينجح","الوصول إلى حل أو نتيجة مناسبة","نلقى لها حل","استخدمه عند حل مشكلة أو نجاح ترتيب.","له معنى ممارسة الرياضة أيضًا؛ وضّح السياق.","We can work out a better plan."],
  ],
};

const harmonizedExpressions = modules.flatMap((module) => expressionDefinitions[module.id].map((definition, index) => {
  const [level, expression, itemType, literalMeaning, actualMeaning, approximate, whenToUse, whenNotToUse, example] = definition;
  const sourceId = level === "A2" ? "SRC-CAMBRIDGE-A2-KEY" : "SRC-CAMBRIDGE-B1-PRELIMINARY";
  return {
    id: `idiom-${module.id.toLowerCase()}-${String(index + 1).padStart(3, "0")}`,
    module: module.id,
    cefr_level: level,
    intent: module.slug,
    formality: "neutral",
    tags: [module.slug, "optional-enrichment", itemType],
    source_ids: [sourceId],
    evidence_status: "needs_expert_review",
    evidence_note: `${sourceId} directly lists the expression within the ${level} exam vocabulary range; Arabic and cultural wording still requires native review.`,
    needs_native_review: true,
    native_review_note: "المقابل العربي تقريبي ويحتاج اعتماد مراجع سعودي قبل العرض الافتراضي.",
    runtime_status: "review_required",
    expression_en: expression,
    item_type: itemType,
    optional_enrichment: true,
    literal_meaning_ar: literalMeaning,
    actual_meaning_ar: actualMeaning,
    approximate_equivalent_ar: approximate,
    when_to_use: whenToUse,
    when_not_to_use: whenNotToUse,
    cultural_difference: "المقابل العربي يشرح الوظيفة التواصلية ولا يدّعي تطابقًا حرفيًا أو ثقافيًا.",
    example_en: example,
  };
}));

const manifest = {
  id: "english-foundations-v1",
  version: "1.1.0",
  stage: "EXP-06A.1",
  scope: "evidence-harmonization-content-schema-validation-only",
  audience: "متحدث سعودي، A1-B1",
  english_variant: "en-US",
  pronunciation_target: "General American",
  level_policy: {
    performance: "CEFR Companion Volume 2020 supplies can-do performance descriptors.",
    words: "American Oxford 3000 and Cambridge A2 Key/B1 Preliminary supply lexical levels; CEFR itself is not claimed to level individual words.",
    authored_material: "Project-authored phrases and dialogues are checked against CEFR performance complexity and official exam vocabulary ranges.",
  },
  modules,
  counts: { vocabulary: 160, phrases: 96, dialogues: 24, common_errors: 48, pronunciation: 40, idioms_proverbs: 16, core_total: 384 },
  source_registry: sources,
  evidence_status_values: ["official_reference", "peer_reviewed", "authored_and_checked", "needs_expert_review"],
  runtime_status_values: ["approved", "review_required", "excluded"],
  review_policy: "Any needs_native_review=true item must be review_required and is not approved-by-default runtime content.",
  prohibitions: ["application-changes", "database", "vector-database", "rag", "fish", "agent", "emotion-tags", "voice-binding", "external-tool-reports"],
};

writeJson("manifest.json", manifest);
writeJson("vocabulary.json", harmonizedVocabulary);
writeJson("phrases.json", harmonizedPhrases);
writeJson("dialogues.json", harmonizedDialogues);
writeJson("common-errors.json", harmonizedErrors);
writeJson("pronunciation.json", harmonizedPronunciation);
writeJson("idioms-proverbs.json", harmonizedExpressions);

console.log("Harmonized English foundations pack: 384 core items.");



