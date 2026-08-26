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
  "vocab-m07-011": ["ticket", "تذكرة", "I need a round-trip ticket."],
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
    P("B1","Before you go, could you spell your name?","قبل أن تذهب، هل يمكنك تهجئة اسمك؟",[16,7],"polite"),
  ],
  M02: [
    P("A1","I live with my family.","أسكن مع عائلتي.",[1]),
    P("A1","My father and mother are in Jeddah.","والدي ووالدتي في جدة.",[3,4]),
    P("A1","I have one brother and one sister.","لدي أخ واحد وأخت واحدة.",[5,6]),
    P("A1","This is my husband, Omar.","هذا زوجي عمر.",[7]),
    P("A1","We have one child, a daughter.","لدينا طفلة، وهي ابنتنا.",[9,11]),
    P("A2","My wife works in healthcare.","زوجتي تعمل في القطاع الصحي.",[8]),
    P("A2","Our son is ten years old.","ابننا عمره عشر سنوات.",[10,14]),
    P("A2","My brother is married, and my sister is single.","أخي متزوج، وأختي غير متزوجة.",[12,13]),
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
    P("A2","I sometimes take the bus to work.","أحيانًا آخذ الحافلة إلى العمل.",[13]),
    P("A2","I always have lunch at noon.","أتناول الغداء دائمًا عند الظهر.",[14,18]),
    P("B1","My weekday routine changes on the weekend.","يتغير روتين أيام العمل في نهاية الأسبوع.",[16,17]),
    P("B1","I never eat dinner late.","لا أتناول العشاء متأخرًا أبدًا.",[15,19]),
    P("B1","I need enough sleep before a long journey.","أحتاج نومًا كافيًا قبل رحلة طويلة.",[20,9]),
  ],
  M04: [
    P("A1","Could I ask a question?","هل يمكنني طرح سؤال؟",[1,3],"polite"),
    P("A1","Can you answer this?","هل يمكنك الإجابة عن هذا؟",[2]),
    P("A1","What does this mean?","ماذا يعني هذا؟",[12,6]),
    P("A1","Where can I find an example?","أين أجد مثالًا؟",[13,19]),
    P("A1","Why are you late? Because the traffic is bad.","لماذا تأخرت؟ لأن الزحام شديد.",[11,18]),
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
    P("A2","The service was fast and friendly.","كانت الخدمة سريعة ولطيفة.",[16]),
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
const dialogueLevels = ["A1", "A2", "B1"];

// EXP-08A: dialogues are authored as coherent single-situation interactions.
// They are no longer assembled by concatenating unrelated module phrases, which was
// the structural cause of the QA-01 dialogue BLOCKERs. Every target id listed below is
// an item the dialogue genuinely practices; ids are never added to inflate a recycling
// percentage.
const T = (speaker, en, ar) => ({ speaker, display_text: en, tts_text: en, meaning_ar: ar });

const dialogueDefinitions = {
  M01: [
    {
      situation: "لقاء أول بين شخصين في مركز لغة: تعارف مباشر ثم تبادل بلد ومدينة السكن.",
      teacher_role: "تبدأ التعارف وتسأل أسئلة تعريف بسيطة.",
      learner_role: "يعرّف بنفسه، يجيب عن مكانه، ويبادل السؤال.",
      outcomes: [
        "يقدّم المتعلم نفسه ويسأل عن اسم الطرف الآخر ومكانه بمستوى A1.",
        "يبادل المتعلم السؤال نفسه بدل الاكتفاء بالإجابة.",
      ],
      turns: [
        T("teacher", "Hello. My name is Amal.", "مرحبًا. اسمي أمل."),
        T("learner", "Hi, Amal. I'm Faisal.", "أهلًا أمل. أنا فيصل."),
        T("teacher", "Nice to meet you, Faisal. Where are you from?", "سعيدة بلقائك يا فيصل. من أين أنت؟"),
        T("learner", "I'm from Riyadh. And you?", "أنا من الرياض. وأنت؟"),
        T("teacher", "I'm from Jeddah, but I live in Riyadh now.", "أنا من جدة، لكنني أسكن في الرياض الآن."),
        T("learner", "Welcome. It's a big city.", "أهلًا بك. إنها مدينة كبيرة."),
        T("teacher", "Thank you. See you in class tomorrow.", "شكرًا. أراك في الحصة غدًا."),
        T("learner", "Goodbye, Amal.", "إلى اللقاء يا أمل."),
      ],
      phrases: [1, 2, 3],
      vocab: [1, 2, 6, 7, 8, 9, 10, 11, 12],
      follow_up: "See you in class tomorrow.",
    },
    {
      situation: "تقديم زميل في المكتب: المتعلم يعرّف زميله ثم يتهجى اسم العائلة.",
      teacher_role: "تستقبل الزميل الجديد وتطلب تهجئة اسم العائلة.",
      learner_role: "يقدّم زميله، يتهجى الاسم، ويوضح من أين هو.",
      outcomes: [
        "يقدّم المتعلم شخصًا ثالثًا بصيغة مهذبة بمستوى A2.",
        "يتهجى المتعلم اسم العائلة عند الطلب.",
      ],
      turns: [
        T("teacher", "Good afternoon, Faisal. Is this your colleague?", "مساء الخير يا فيصل. هل هذا زميلك؟"),
        T("learner", "Yes. Let me introduce my colleague, Nasser.", "نعم. دعيني أعرّفك بزميلي ناصر."),
        T("teacher", "Nice to meet you, Nasser. Could you spell your last name?", "سعيدة بلقائك يا ناصر. هل يمكنك تهجئة اسم عائلتك؟"),
        T("learner", "My last name is Alharbi. A-L-H-A-R-B-I.", "اسم عائلتي الحربي. أ-ل-ح-ر-ب-ي."),
        T("teacher", "Thank you. Are you from Riyadh too?", "شكرًا. هل أنت من الرياض أيضًا؟"),
        T("learner", "No, I'm from Dammam, but I live in Riyadh now.", "لا، أنا من الدمام، لكنني أسكن في الرياض الآن."),
        T("teacher", "Welcome. I hope you like the city.", "أهلًا بك. أتمنى أن تحب المدينة."),
      ],
      phrases: [2, 6, 7],
      vocab: [4, 8, 9, 10, 11, 12, 15, 16, 17, 20],
      follow_up: "I hope you like the city.",
    },
    {
      situation: "لقاء ثانٍ مسائي في فعالية عمل: التعرف على شخص سبق لقاؤه ثم طلب تهجئة الاسم قبل الانصراف.",
      teacher_role: "تتذكر اللقاء السابق وتطلب معلومة أخيرة قبل نهاية الحديث.",
      learner_role: "يؤكد اللقاء السابق، يعلّق على تجربة سابقة، ويستجيب لطلب التهجئة.",
      outcomes: [
        "يدير المتعلم لقاءً مهنيًا متابعًا ويشير إلى حدث سابق بمستوى B1.",
        "ينهي المتعلم الحديث بعد تلبية طلب أخير بدل قطعه فجأة.",
      ],
      turns: [
        T("teacher", "Good evening. Have we met before?", "مساء الخير. هل سبق أن التقينا؟"),
        T("learner", "Yes, we met at the training day in March. I'm Faisal.", "نعم، التقينا في يوم التدريب في مارس. أنا فيصل."),
        T("teacher", "Of course. You made a good first impression that day.", "بالطبع. تركت انطباعًا أوليًا جيدًا ذلك اليوم."),
        T("learner", "Thank you. I remember your talk was very clear.", "شكرًا. أتذكر أن حديثك كان واضحًا جدًا."),
        T("teacher", "That's kind. Are you still working with the same colleague?", "هذا لطف منك. هل ما زلت تعمل مع الزميل نفسه؟"),
        T("learner", "Yes, Nasser and I still work together. He says hello.", "نعم، ما زلت أعمل مع ناصر. يبلغك السلام."),
        T("teacher", "Please say hello back. Before you go, could you spell your name?", "أبلغه سلامي. قبل أن تذهب، هل يمكنك تهجئة اسمك؟"),
        T("learner", "Of course. F-A-I-S-A-L.", "بالطبع. ف-ي-ص-ل."),
      ],
      phrases: [10, 11, 12],
      vocab: [1, 5, 7, 8, 16, 17, 18],
      follow_up: "Could you spell your name?",
    },
  ],
  M02: [
    {
      situation: "حديث بسيط عن أفراد العائلة ومكان سكنهم.",
      teacher_role: "تسأل أسئلة مباشرة عن العائلة.",
      learner_role: "تجيب عن عدد الإخوة ومكان الوالدين وتضيف معلومة واحدة.",
      outcomes: [
        "تصف المتعلمة أفراد عائلتها وأماكنهم بمستوى A1.",
        "تضيف المتعلمة معلومة تفصيلية واحدة دون أن تُسأل عنها.",
      ],
      turns: [
        T("teacher", "Nora, do you live with your family?", "نورة، هل تسكنين مع عائلتك؟"),
        T("learner", "Yes, I live with my family in Jeddah.", "نعم، أسكن مع عائلتي في جدة."),
        T("teacher", "How many brothers and sisters do you have?", "كم أخًا وأختًا لديك؟"),
        T("learner", "I have one brother and one sister.", "لدي أخ واحد وأخت واحدة."),
        T("teacher", "Are your parents in Jeddah too?", "وهل والداك في جدة أيضًا؟"),
        T("learner", "My father and mother are in Jeddah. My brother lives in Riyadh.", "والدي ووالدتي في جدة. أخي يسكن في الرياض."),
        T("teacher", "That's a nice family.", "عائلة جميلة."),
      ],
      phrases: [1, 2, 3],
      vocab: [1, 2, 3, 4, 5, 6],
      follow_up: "Do your parents visit you often?",
    },
    {
      situation: "التعليق على صورة عائلية: الزوج والابنة وعمرها ثم الهوايات.",
      teacher_role: "تسأل عن الأشخاص في الصورة وعن الهوايات.",
      learner_role: "تعرّف بأفراد أسرتها، تذكر العمر، وتضيف هوايتها المفضلة.",
      outcomes: [
        "تعرّف المتعلمة بأسرتها المباشرة وتذكر الأعمار بمستوى A2.",
        "تربط المتعلمة الحديث بهواية مفضلة ضمن الموقف نفسه.",
      ],
      turns: [
        T("teacher", "Nora, is this a photo of your family?", "نورة، هل هذه صورة عائلتك؟"),
        T("learner", "Yes. This is my husband, Omar, and this is our daughter.", "نعم. هذا زوجي عمر، وهذه ابنتنا."),
        T("teacher", "How old is your daughter?", "كم عمر ابنتك؟"),
        T("learner", "She is six years old. She is our only child.", "عمرها ست سنوات. هي طفلتنا الوحيدة."),
        T("teacher", "Does she have a favorite hobby?", "هل لديها هواية مفضلة؟"),
        T("learner", "She loves drawing. My favorite hobby is reading.", "تحب الرسم. أما هوايتي المفضلة فهي القراءة."),
        T("teacher", "Reading is a good hobby for the whole family.", "القراءة هواية جيدة للعائلة كلها."),
      ],
      phrases: [4, 5, 7, 9],
      vocab: [1, 7, 9, 11, 14, 15, 17],
      follow_up: "Which book are you reading now?",
    },
    {
      situation: "حديث عن مدينة النشأة والمهنة والخلفية التعليمية مع سبب واضح.",
      teacher_role: "تسأل عن الخلفية والمهنة وتطلب السبب.",
      learner_role: "تشرح خلفيتها، تعطي سببًا، وتقيّم تجربتها.",
      outcomes: [
        "تشرح المتعلمة خلفيتها ومهنتها وتعطي سببًا بمستوى B1.",
        "تقيّم المتعلمة تجربتها بعبارة فيها موازنة.",
      ],
      turns: [
        T("teacher", "Nora, is Jeddah your hometown?", "نورة، هل جدة مدينة نشأتك؟"),
        T("learner", "No, my hometown is Abha. I moved to Jeddah for work.", "لا، مدينة نشأتي أبها. انتقلت إلى جدة للعمل."),
        T("teacher", "What is your occupation now?", "ما مهنتك الآن؟"),
        T("learner", "I'm a nurse. My parents asked about my educational background before I chose it.", "أنا ممرضة. سألني والداي عن خلفيتي التعليمية قبل أن أختارها."),
        T("teacher", "Why did they ask about that?", "لماذا سألا عن ذلك؟"),
        T("learner", "Because they wanted me to finish my studies first.", "لأنهما أرادا أن أنهي دراستي أولًا."),
        T("teacher", "And do you enjoy the work?", "وهل تستمتعين بالعمل؟"),
        T("learner", "Yes, I enjoy it. It is difficult, but it matters.", "نعم، أستمتع به. إنه صعب، لكنه مهم."),
      ],
      phrases: [10, 11, 12],
      vocab: [2, 16, 18, 19, 20],
      follow_up: "Would you go back to Abha one day?",
    },
  ],
  M03: [
    {
      situation: "سؤال وجواب عن روتين الصباح بالترتيب الزمني.",
      teacher_role: "يسأل عن خطوات الصباح بالترتيب.",
      learner_role: "يصف خطواته الصباحية بجمل قصيرة مترابطة.",
      outcomes: [
        "يصف المتعلم روتين صباحه بالترتيب بمستوى A1.",
        "يربط المتعلم خطوتين بأداة ربط زمنية بسيطة.",
      ],
      turns: [
        T("teacher", "What time do you wake up?", "متى تستيقظ؟"),
        T("learner", "I wake up at six.", "أستيقظ الساعة السادسة."),
        T("teacher", "And then?", "ثم ماذا؟"),
        T("learner", "I get up and take a shower.", "أنهض وأستحم."),
        T("teacher", "Do you eat before work?", "هل تأكل قبل العمل؟"),
        T("learner", "Yes, I have breakfast before I leave.", "نعم، أتناول الفطور قبل أن أغادر."),
        T("teacher", "That is a good start to the day.", "بداية جيدة لليوم."),
      ],
      phrases: [1, 2, 3],
      vocab: [1, 2, 3, 4, 5],
      follow_up: "What do you eat for breakfast?",
    },
    {
      situation: "الحديث عن وسيلة التنقل إلى العمل وساعات الدوام.",
      teacher_role: "يسأل عن وسيلة التنقل وأوقات البدء والانتهاء.",
      learner_role: "يوضح عادته الغالبة والاستثناء، ويذكر أوقاته.",
      outcomes: [
        "يميّز المتعلم بين العادة الغالبة والاستثناء باستخدام ظروف التكرار بمستوى A2.",
        "يذكر المتعلم أوقات البدء والانتهاء ضمن الموقف نفسه.",
      ],
      turns: [
        T("teacher", "How do you get to work?", "كيف تصل إلى العمل؟"),
        T("learner", "I usually drive to work.", "عادةً أقود إلى العمل."),
        T("teacher", "Do you always drive?", "هل تقود دائمًا؟"),
        T("learner", "No, I sometimes take the bus to work.", "لا، أحيانًا آخذ الحافلة إلى العمل."),
        T("teacher", "What time do you arrive?", "متى تصل؟"),
        T("learner", "I usually arrive at eight. I start after breakfast and finish at four.", "أصل عادةً الساعة الثامنة. أبدأ بعد الفطور وأنتهي الساعة الرابعة."),
        T("teacher", "And after four?", "وبعد الرابعة؟"),
        T("learner", "I walk home after work.", "أمشي إلى المنزل بعد العمل."),
      ],
      phrases: [4, 5, 6, 7, 8],
      vocab: [6, 7, 8, 10, 11, 12, 13],
      follow_up: "Is the bus faster than driving?",
    },
    {
      situation: "مقارنة روتين أيام العمل بنهاية الأسبوع مع سبب حقيقي.",
      teacher_role: "يسأل عن الفرق ويطلب السبب.",
      learner_role: "يقارن، يشرح عادته، ويعطي سببًا مرتبطًا بخطط نهاية الأسبوع.",
      outcomes: [
        "يقارن المتعلم بين روتينين ويعلل اختياره بمستوى B1.",
        "يربط المتعلم عادته الليلية بسبب عملي واضح.",
      ],
      turns: [
        T("teacher", "Does your routine change on the weekend?", "هل يتغير روتينك في نهاية الأسبوع؟"),
        T("learner", "Yes. My weekday routine changes on the weekend.", "نعم. يتغير روتين أيام العمل في نهاية الأسبوع."),
        T("teacher", "In what way?", "بأي طريقة؟"),
        T("learner", "On weekdays I always have lunch at noon, but on the weekend we eat later.", "في أيام العمل أتناول الغداء دائمًا عند الظهر، لكن في نهاية الأسبوع نأكل متأخرين."),
        T("teacher", "Do you stay up late then?", "وهل تسهر إذًا؟"),
        T("learner", "No. I never eat dinner late, and I go to bed early.", "لا. لا أتناول العشاء متأخرًا أبدًا، وأنام مبكرًا."),
        T("teacher", "Why is that important to you?", "لماذا هذا مهم بالنسبة لك؟"),
        T("learner", "Because I need enough sleep before a long journey. We often drive to Taif on Fridays.", "لأنني أحتاج نومًا كافيًا قبل رحلة طويلة. غالبًا نقود إلى الطائف يوم الجمعة."),
      ],
      phrases: [9, 10, 11, 12],
      vocab: [9, 14, 15, 16, 17, 18, 19, 20],
      follow_up: "How long is the drive to Taif?",
    },
  ],
  M04: [
    {
      situation: "داخل الحصة: المتعلم يستأذن بسؤال ثم يستوضح معنى كلمة ويطلب مثالًا.",
      teacher_role: "يفتح الدرس، يأذن بالسؤال، يشرح، ثم يختبر الفهم.",
      learner_role: "يستأذن، يسأل عن المعنى، يطلب مثالًا، ثم يجيب.",
      outcomes: [
        "يستأذن المتعلم بالسؤال ويستوضح معنى كلمة بمستوى A1.",
        "يجيب المتعلم عن سؤال المعلم بجملة مكتملة.",
      ],
      turns: [
        T("teacher", "Today we will practice new words.", "اليوم سنتدرب على كلمات جديدة."),
        T("learner", "Could I ask a question?", "هل يمكنني طرح سؤال؟"),
        T("teacher", "Yes, please ask.", "نعم، تفضل بالسؤال."),
        T("learner", "What does this word mean?", "ماذا تعني هذه الكلمة؟"),
        T("teacher", "It means 'not free'.", "تعني «غير متفرغ»."),
        T("learner", "Where can I find an example?", "أين أجد مثالًا؟"),
        T("teacher", "There is one on page ten. Can you answer this question now?", "يوجد مثال في صفحة عشرة. هل يمكنك الإجابة عن هذا السؤال الآن؟"),
        T("learner", "Yes. 'I am busy this morning.'", "نعم. «أنا مشغول هذا الصباح.»"),
      ],
      phrases: [1, 2, 3, 4],
      vocab: [1, 2, 3, 6, 12, 13, 19],
      follow_up: "Can you answer this question now?",
    },
    {
      situation: "المتعلم لم يفهم تعليمات المعلم فيطلب الإعادة والتوضيح ثم يتأكد من طريقة السؤال لاحقًا.",
      teacher_role: "يعطي تعليمات، يعيدها بوضوح، ويحدد قناة السؤال لاحقًا.",
      learner_role: "يطلب الإعادة، يعلن عدم تأكده، ثم يسأل عن الشخص والوقت المناسبين.",
      outcomes: [
        "يطلب المتعلم الإعادة والتوضيح بصيغة مهذبة بمستوى A2.",
        "يتحقق المتعلم من الشخص والوقت المناسبين لطرح سؤال لاحق.",
      ],
      turns: [
        T("teacher", "Please open the book and read the first line.", "افتح الكتاب واقرأ السطر الأول من فضلك."),
        T("learner", "I'm sorry. Could you repeat and explain that?", "عذرًا. هل يمكنك إعادة ذلك وشرحه؟"),
        T("teacher", "Of course. Open the book, then read the first line.", "بالطبع. افتح الكتاب، ثم اقرأ السطر الأول."),
        T("learner", "I'm not sure I understand. Which line is first?", "لست متأكدًا أنني فهمت. أي سطر هو الأول؟"),
        T("teacher", "The line under the title.", "السطر الذي تحت العنوان."),
        T("learner", "Now I understand. Who should I ask, and when, if I have another question?", "الآن فهمت. من أسأل، ومتى، إذا كان لدي سؤال آخر؟"),
        T("teacher", "Ask me after class, or send a message any time.", "اسألني بعد الحصة، أو أرسل رسالة في أي وقت."),
      ],
      phrases: [6, 7, 8],
      vocab: [1, 4, 5, 7, 8, 14, 15, 17],
      follow_up: "Who should I ask, and when?",
    },
    {
      situation: "تغيّر جدول الحصص: المتعلم يسأل عن السبب ثم يطلب ملخصًا ويتحقق من التفاصيل.",
      teacher_role: "يعلن التغيير، يعطي السبب، ويلخص الترتيب الجديد.",
      learner_role: "يسأل عن السبب، يطلب ملخصًا، يتحقق، ثم يطلب متابعة.",
      outcomes: [
        "يستفسر المتعلم عن سبب تغيير ويطلب ملخصًا منظمًا بمستوى B1.",
        "يتحقق المتعلم من معلومة ثم يطلب متابعة مستقبلية.",
      ],
      turns: [
        T("teacher", "We changed the class schedule this week.", "غيّرنا جدول الحصص هذا الأسبوع."),
        T("learner", "Why did it change?", "لماذا تغير؟"),
        T("teacher", "Because the building is closed for repairs on Sunday.", "لأن المبنى مغلق للصيانة يوم الأحد."),
        T("learner", "I see. Could you give me a summary of how this works now?", "فهمت. هل يمكنك إعطائي ملخصًا عن كيفية سير الأمر الآن؟"),
        T("teacher", "We meet online on Sunday and in class on Tuesday.", "نلتقي عبر الإنترنت يوم الأحد وفي الحصة يوم الثلاثاء."),
        T("learner", "Do you really mean every week?", "هل تقصد فعلًا كل أسبوع؟"),
        T("teacher", "Yes, every week until the repairs finish.", "نعم، كل أسبوع حتى تنتهي الصيانة."),
        T("learner", "Maybe you could tell me what happens after that.", "ربما يمكنك إخباري بما يحدث بعد ذلك."),
        T("teacher", "I will send the new schedule as soon as it is ready.", "سأرسل الجدول الجديد فور جهوزه."),
      ],
      phrases: [5, 10, 11, 12],
      vocab: [9, 10, 11, 12, 16, 18, 20],
      follow_up: "Maybe you could tell me what happens after that.",
    },
  ],
  M05: [
    {
      situation: "سؤال عن الوقت الحالي ثم تحديد وقت الاجتماع ومدته.",
      teacher_role: "يسأل عن الساعة وعن موعد الاجتماع ومدته.",
      learner_role: "يقرأ الساعة، يحدد اليوم والوقت، ويذكر المدة.",
      outcomes: [
        "يقرأ المتعلم الوقت ويحدد موعدًا بمستوى A1.",
        "يذكر المتعلم مدة زمنية بالساعات والدقائق.",
      ],
      turns: [
        T("teacher", "Faisal, what time is it?", "فيصل، كم الساعة؟"),
        T("learner", "The clock says ten.", "تشير الساعة إلى العاشرة."),
        T("teacher", "Is the meeting today or tomorrow?", "هل الاجتماع اليوم أم غدًا؟"),
        T("learner", "It is today, at noon.", "اليوم، عند الظهر."),
        T("teacher", "How long is it?", "كم يستغرق؟"),
        T("learner", "The meeting lasts one hour and ten minutes.", "يستمر الاجتماع ساعة وعشر دقائق."),
        T("teacher", "Then we finish early.", "إذًا سننتهي مبكرًا."),
      ],
      phrases: [1, 2, 3],
      vocab: [1, 2, 3, 4, 5, 8, 9, 11, 19],
      follow_up: "Should we start now?",
    },
    {
      situation: "ترتيب موعد خلال الأسبوع بمراجعة التقويم والجدول.",
      teacher_role: "يقترح وقتًا، يراجع التقويم، ويثبت الموعد.",
      learner_role: "يوضح ارتباطاته، يقترح يومًا بديلًا، ويوافق.",
      outcomes: [
        "ينسق المتعلم موعدًا ويوضح توفره بمستوى A2.",
        "يقترح المتعلم بديلًا عندما لا يناسبه الوقت الأول.",
      ],
      turns: [
        T("teacher", "Are you available after three?", "هل أنت متاح بعد الثالثة؟"),
        T("learner", "Not today, I am busy. I have an appointment on Tuesday too.", "ليس اليوم، أنا مشغول. لدي موعد يوم الثلاثاء أيضًا."),
        T("teacher", "Let me check the calendar and the schedule.", "دعني أراجع التقويم والجدول."),
        T("learner", "Is Wednesday free?", "هل الأربعاء متاح؟"),
        T("teacher", "Yes, Wednesday at four is open.", "نعم، الأربعاء الساعة الرابعة متاح."),
        T("learner", "That works for me. I am free tomorrow as well, if you prefer.", "هذا يناسبني. أنا متفرغ غدًا أيضًا إن كنت تفضل."),
        T("teacher", "Wednesday is better. I will put it in the schedule.", "الأربعاء أفضل. سأضعه في الجدول."),
      ],
      phrases: [6, 7, 8],
      vocab: [7, 9, 13, 14, 15, 16],
      follow_up: "I will put it in the schedule.",
    },
    {
      situation: "تأخر أحد الطرفين بسبب تحديث الجدول واتخاذ قرار بشأن الموعد.",
      teacher_role: "يبلغ بالتأخير ويطلب تثبيت الموعد.",
      learner_role: "يستفسر عن مدة التأخير، يعرض بديلين، ثم يقرر.",
      outcomes: [
        "يتعامل المتعلم مع تغيير في الموعد ويعرض بديلين بمستوى B1.",
        "يتخذ المتعلم قرارًا واضحًا بعد معرفة مدة التأخير.",
      ],
      turns: [
        T("teacher", "I received a schedule update, so I will be late.", "وصلني تحديث للجدول، لذلك سأتأخر."),
        T("learner", "How late will you be?", "كم ستتأخر؟"),
        T("teacher", "About twenty minutes.", "حوالي عشرين دقيقة."),
        T("learner", "That is fine. Should I confirm the appointment or arrange another time?", "لا بأس. هل أؤكد الموعد أم أرتب وقتًا آخر؟"),
        T("teacher", "Please confirm it. Twenty minutes will not change the plan.", "أكّده من فضلك. عشرون دقيقة لن تغير الخطة."),
        T("learner", "Then that arrangement works for me. I will wait in the office.", "إذًا هذا الترتيب يناسبني. سأنتظر في المكتب."),
        T("teacher", "Thank you. I will send an update if anything changes.", "شكرًا. سأرسل تحديثًا إذا تغير شيء."),
      ],
      phrases: [10, 11, 12],
      vocab: [4, 12, 13, 16, 17, 18, 20],
      follow_up: "I will send an update if anything changes.",
    },
  ],
  M06: [
    {
      situation: "شراء قطعة من متجر: السعر ثم طريقة الدفع ثم الإيصال.",
      teacher_role: "يعمل بائعًا: يعرض المساعدة، يذكر السعر، ويسلّم الإيصال.",
      learner_role: "يعمل عميلًا: يسأل عن السعر، يختار طريقة الدفع، ويطلب إيصالًا.",
      outcomes: [
        "ينفذ المتعلم عملية شراء كاملة من السعر إلى الإيصال بمستوى A1.",
        "يسأل المتعلم عن طرق الدفع المقبولة ويختار واحدة.",
      ],
      turns: [
        T("teacher", "Hello. Can I help you?", "مرحبًا. هل أساعدك؟"),
        T("learner", "Yes. How much does this shirt cost?", "نعم. كم يكلف هذا القميص؟"),
        T("teacher", "The price is sixty riyals.", "السعر ستون ريالًا."),
        T("learner", "Do you accept cash or credit cards?", "هل تقبلون النقد أو بطاقات الائتمان؟"),
        T("teacher", "We accept both.", "نقبل الاثنين."),
        T("learner", "I will pay in cash. Could I have a receipt?", "سأدفع نقدًا. هل يمكنني الحصول على إيصال؟"),
        T("teacher", "Here is your receipt, and here is your change.", "تفضل إيصالك، وهذا الباقي."),
      ],
      phrases: [1, 2, 3],
      vocab: [1, 2, 3, 4, 5, 10],
      follow_up: "Do you need a bag?",
    },
    {
      situation: "طلب مقاس ولون داخل المتجر نفسه ومقارنة سعرين قبل الشراء.",
      teacher_role: "يعمل بائعًا: يبحث عن المقاس واللون ويشرح فرق السعر.",
      learner_role: "يعمل عميلًا: يطلب المقاس واللون، يقارن السعرين، ويطلب القطعة.",
      outcomes: [
        "يطلب المتعلم مقاسًا ولونًا محددين ويقارن سعرين بمستوى A2.",
        "يطلب المتعلم توضيح سبب فرق السعر قبل اتخاذ القرار.",
      ],
      turns: [
        T("teacher", "Good afternoon. Can I help you find something?", "مساء الخير. هل أساعدك في إيجاد شيء؟"),
        T("learner", "Yes. Do you have this size in blue?", "نعم. هل لديكم هذا المقاس باللون الأزرق؟"),
        T("teacher", "We do. This one is blue, and it is the same size.", "نعم لدينا. هذا أزرق، وبالمقاس نفسه."),
        T("learner", "This one is cheap, but that one is expensive. Why?", "هذا رخيص، لكن ذاك غالٍ. لماذا؟"),
        T("teacher", "The second one is a different material.", "الثاني من خامة مختلفة."),
        T("learner", "I understand. I would like to order the blue one.", "فهمت. أود طلب الأزرق."),
        T("teacher", "Of course. The cashier will tell you the total.", "بالطبع. سيخبرك موظف الصندوق بالمجموع."),
      ],
      phrases: [4, 5, 7],
      vocab: [6, 7, 8, 9, 13, 14, 20],
      follow_up: "The cashier will tell you the total.",
    },
    {
      situation: "إرجاع قطعة بمقاس خاطئ في المتجر نفسه واختيار استرداد المبلغ.",
      teacher_role: "يعمل موظف خدمة: يسأل عن الإيصال ويعرض الاستبدال أو الاسترداد.",
      learner_role: "يعمل عميلًا: يشرح المشكلة، يختار الاسترداد، ويقيّم الخدمة.",
      outcomes: [
        "يطلب المتعلم إرجاعًا أو استبدالًا ويشرح السبب بمستوى B1.",
        "يختار المتعلم بين خيارين ويعلّق على جودة الخدمة.",
      ],
      turns: [
        T("teacher", "Good morning. How can I help?", "صباح الخير. كيف أساعدك؟"),
        T("learner", "I bought this last week. Can I return or exchange this item?", "اشتريت هذا الأسبوع الماضي. هل يمكنني إرجاع هذه القطعة أو استبدالها؟"),
        T("teacher", "Do you have the receipt?", "هل لديك الإيصال؟"),
        T("learner", "Yes, here it is. The size was wrong.", "نعم، تفضل. كان المقاس خطأ."),
        T("teacher", "Then you can exchange it, or we can give you a refund.", "إذًا يمكنك استبداله، أو نعطيك استرداد المبلغ."),
        T("learner", "I would prefer a refund, please.", "أفضل استرداد المبلغ من فضلك."),
        T("teacher", "No problem. I will process it now.", "لا مشكلة. سأنفذه الآن."),
        T("learner", "Thank you. The service was fast and friendly.", "شكرًا. كانت الخدمة سريعة ولطيفة."),
      ],
      phrases: [9, 10],
      vocab: [5, 6, 16, 17, 18, 19],
      follow_up: "The service was fast and friendly.",
    },
  ],
  M07: [
    {
      situation: "سؤال أحد المارة عن الطريق إلى محطة الحافلات.",
      teacher_role: "يعمل أحد المارة: يعطي اتجاهات متسلسلة وواضحة.",
      learner_role: "يسأل عن الطريق، يتحقق من المسافة، ويتأكد من نقطة التوقف.",
      outcomes: [
        "يسأل المتعلم عن الطريق ويتابع الاتجاهات خطوة بخطوة بمستوى A1.",
        "يتحقق المتعلم من المسافة ومن علامة مميزة في الطريق.",
      ],
      turns: [
        T("learner", "Excuse me, where is the bus station?", "عذرًا، أين محطة الحافلات؟"),
        T("teacher", "Go straight to the corner, then turn left.", "اذهب مباشرةً إلى الزاوية، ثم انعطف يسارًا."),
        T("learner", "Is it near or far?", "هل هي قريبة أم بعيدة؟"),
        T("teacher", "It is near. It is about five minutes on foot.", "قريبة. حوالي خمس دقائق مشيًا."),
        T("learner", "Do I stop at the traffic light?", "هل أتوقف عند إشارة المرور؟"),
        T("teacher", "Yes. Stop at the traffic light, then turn right. The bus station is ahead.", "نعم. توقف عند إشارة المرور، ثم انعطف يمينًا. محطة الحافلات أمامك."),
        T("learner", "Thank you very much.", "شكرًا جزيلًا."),
      ],
      phrases: [1, 2, 3, 4, 5],
      vocab: [1, 2, 3, 4, 5, 6, 7, 8, 14, 20],
      follow_up: "Is it near or far?",
    },
    {
      situation: "إجراءات المغادرة في المطار فقط: التذكرة وجواز السفر والأمتعة ثم الاتجاه إلى البوابة.",
      teacher_role: "يعمل موظف مطار: يطلب المستندات ويرشد إلى البوابة.",
      learner_role: "يسلّم المستندات، يذكر عدد الحقائب، ويسأل عن المدخل.",
      outcomes: [
        "ينفذ المتعلم إجراء مغادرة في المطار بمستوى A2.",
        "يسأل المتعلم عن اتجاه المدخل بعد استلام التعليمات.",
      ],
      turns: [
        T("teacher", "Good morning. May I see your ticket and passport?", "صباح الخير. هل يمكنني رؤية تذكرتك وجواز سفرك؟"),
        T("learner", "Here they are. This is my first time at this airport.", "تفضل. هذه أول مرة لي في هذا المطار."),
        T("teacher", "Thank you. How many bags do you have?", "شكرًا. كم حقيبة لديك؟"),
        T("learner", "One. My luggage is heavy.", "واحدة. أمتعتي ثقيلة."),
        T("teacher", "That is fine. Your gate is near the exit on the left.", "لا بأس. بوابتك قرب المخرج على اليسار."),
        T("learner", "Where is the entrance to the gate area?", "أين مدخل منطقة البوابات؟"),
        T("teacher", "Straight ahead, past the corner.", "مباشرةً إلى الأمام، بعد الزاوية."),
        T("learner", "Thank you. I will go there now.", "شكرًا. سأذهب إلى هناك الآن."),
      ],
      phrases: [6],
      vocab: [1, 3, 6, 9, 11, 12, 13, 18, 19],
      follow_up: "Where is the entrance to the gate area?",
    },
    {
      situation: "الطريق إلى الفندق مغلق فيتفق الطرفان على مسار بديل على الخريطة.",
      teacher_role: "يبلغ بإغلاق الطريق ويقترح مسارًا بديلًا على الخريطة.",
      learner_role: "يطلب تحديد المسار، يقارن بالطريق الرئيسي، ويقرر.",
      outcomes: [
        "يحل المتعلم مشكلة طريق مغلق باختيار مسار بديل بمستوى B1.",
        "يقارن المتعلم بين مسارين قبل اتخاذ القرار.",
      ],
      turns: [
        T("teacher", "The road to the hotel is closed today.", "الطريق إلى الفندق مغلق اليوم."),
        T("learner", "Could you mark this route on the map?", "هل يمكنك تحديد هذا المسار على الخريطة؟"),
        T("teacher", "Yes. Take the next exit, then turn right.", "نعم. خذ المخرج التالي، ثم انعطف يمينًا."),
        T("learner", "Is that faster than the main road?", "هل هذا أسرع من الطريق الرئيسي؟"),
        T("teacher", "It is. This route avoids the busy station.", "نعم. هذا المسار يتجنب المحطة المزدحمة."),
        T("learner", "Then I will take it. Where is the hotel entrance from that side?", "إذًا سآخذه. أين مدخل الفندق من تلك الجهة؟"),
        T("teacher", "It is near the corner, on the right.", "قرب الزاوية، على اليمين."),
        T("learner", "Thank you. That is much clearer now.", "شكرًا. صار الأمر أوضح بكثير."),
      ],
      phrases: [7, 10, 11, 12],
      vocab: [2, 4, 6, 8, 10, 16, 17, 18, 19],
      follow_up: "Where is the hotel entrance from that side?",
    },
  ],
  M08: [
    {
      situation: "طالب جديد في الدورة يتعرف على المعلم ومكان المكتب.",
      teacher_role: "يرحب بالطالب الجديد ويوضح مكان مكتبه.",
      learner_role: "يعرّف بنفسه كطالب جديد، يسأل عن المكتب، ويذكر أعماله.",
      outcomes: [
        "يعرّف المتعلم بنفسه في سياق دراسي ويسأل عن مكان بمستوى A1.",
        "يذكر المتعلم أعماله المطلوبة لهذا الأسبوع.",
      ],
      turns: [
        T("teacher", "Good morning. Are you a new student in this course?", "صباح الخير. هل أنت طالب جديد في هذه الدورة؟"),
        T("learner", "Yes. I joined the course last week.", "نعم. انضممت إلى الدورة الأسبوع الماضي."),
        T("teacher", "Welcome. I am the teacher for this class.", "أهلًا بك. أنا معلم هذه الحصة."),
        T("learner", "Where is your office?", "أين مكتبك؟"),
        T("teacher", "My office is upstairs, next to the library.", "مكتبي في الأعلى، بجانب المكتبة."),
        T("learner", "Thank you. I have a project and a task for this week.", "شكرًا. لدي مشروع ومهمة لهذا الأسبوع."),
        T("teacher", "Come to my office if you need help.", "تعال إلى مكتبي إذا احتجت مساعدة."),
      ],
      phrases: [1, 2, 3, 4],
      vocab: [1, 2, 3, 4, 5, 7, 8],
      follow_up: "Come to my office if you need help.",
    },
    {
      situation: "متابعة تقدم المشروع وتحديد موعد مراجعة الساعة العاشرة.",
      teacher_role: "يسأل عن تقدم المشروع، يذكّر بالموعد النهائي، ويثبت وقت المراجعة.",
      learner_role: "يبلّغ عن مهمة أنجزها، يقترح وقتًا للاجتماع، ويعلّق على الملاحظات السابقة.",
      outcomes: [
        "يبلّغ المتعلم عن عمل أنجزه ويقترح موعدًا بمستوى A2.",
        "يربط المتعلم موعد المراجعة بالموعد النهائي للمشروع.",
      ],
      turns: [
        T("teacher", "How is your project going?", "كيف يسير مشروعك؟"),
        T("learner", "It is going well. I've already finished the first task.", "يسير جيدًا. لقد أنهيت المهمة الأولى بالفعل."),
        T("teacher", "That is fast. The project is due Friday.", "هذا سريع. المشروع مستحق يوم الجمعة."),
        T("learner", "I know. Can we meet at ten tomorrow to check the rest?", "أعلم. هل يمكننا الاجتماع الساعة العاشرة غدًا لمراجعة الباقي؟"),
        T("teacher", "Yes, ten works. The discussion starts after lunch, so we will have time before it.", "نعم، العاشرة مناسبة. النقاش يبدأ بعد الغداء، لذا سيكون لدينا وقت قبله."),
        T("learner", "Good. Your feedback was helpful and interesting last time.", "جيد. كانت ملاحظاتك مفيدة وممتعة في المرة الماضية."),
        T("teacher", "Thank you. Bring your notes at ten.", "شكرًا. أحضر ملاحظاتك الساعة العاشرة."),
      ],
      phrases: [6, 7, 8],
      vocab: [6, 7, 8, 9, 13, 14],
      follow_up: "Can we meet at ten tomorrow to check the rest?",
    },
    {
      situation: "استراحة قصيرة في العمل: حديث خفيف ثم تقييم صعوبة المهام وخطة الأسبوع القادم.",
      teacher_role: "يقترح استراحة، يسأل عن صعوبة المهمة وعن الخطة القادمة.",
      learner_role: "يعلّق على الطقس، يقارن بين مهمتين، يعطي سببًا، ويعرض خطته.",
      outcomes: [
        "ينتقل المتعلم بين حديث خفيف وتقييم عمل بمستوى B1.",
        "يعطي المتعلم سببًا لصعوبة مهمة ويعرض خطة عملية للأسبوع القادم.",
      ],
      turns: [
        T("teacher", "You have been working since eight. Let's take a break.", "أنت تعمل منذ الثامنة. لنأخذ استراحة."),
        T("learner", "Good idea. The weather is much cooler today.", "فكرة جيدة. الطقس أبرد بكثير اليوم."),
        T("teacher", "It is. Was the first task difficult?", "نعم. هل كانت المهمة الأولى صعبة؟"),
        T("learner", "The first task was difficult, but the second was easy.", "كانت المهمة الأولى صعبة، والثانية سهلة."),
        T("teacher", "Why was the first one hard?", "لماذا كانت الأولى صعبة؟"),
        T("learner", "Because the instructions were not clear, so I asked the team for help.", "لأن التعليمات لم تكن واضحة، لذلك طلبت مساعدة الفريق."),
        T("teacher", "That was sensible. What is your plan for next week?", "كان تصرفًا حكيمًا. ما خطتك للأسبوع القادم؟"),
        T("learner", "I want to learn the new tool and practice it before Friday.", "أريد تعلم الأداة الجديدة والتدرب عليها قبل الجمعة."),
        T("teacher", "That is a practical idea.", "هذه فكرة عملية."),
      ],
      phrases: [5, 9],
      vocab: [8, 10, 11, 12, 15, 16, 17, 18, 19, 20],
      follow_up: "What is your plan for next week?",
    },
  ],
};

const harmonizedDialogues = modules.flatMap((module) => dialogueDefinitions[module.id].map((definition, dialogueIndex) => {
  const level = dialogueLevels[dialogueIndex];
  const moduleSlug = module.id.toLowerCase();
  const pad = (number) => String(number).padStart(3, "0");
  const targetIds = [
    ...definition.phrases.map((number) => `phrase-${moduleSlug}-${pad(number)}`),
    ...definition.vocab.map((number) => `vocab-${moduleSlug}-${pad(number)}`),
  ];
  return {
    id: `dialogue-${moduleSlug}-${pad(dialogueIndex + 1)}`,
    module: module.id,
    cefr_level: level,
    intent: dialogueIntents[module.id][dialogueIndex],
    formality: dialogueIndex === 0 ? "neutral" : "polite-neutral",
    tags: [module.slug, "dialogue", "en-US", level],
    source_ids: ["SRC-CEFR-2020", dialogueIndex === 2 ? "SRC-CAMBRIDGE-B1-PRELIMINARY" : "SRC-CAMBRIDGE-A2-KEY"],
    evidence_status: "authored_and_checked",
    evidence_note: `Project-authored ${level} dialogue; CEFR supports the interaction complexity and Cambridge supports the vocabulary/functional range. Turns are authored as one coherent situation, not assembled from unrelated module phrases.`,
    needs_native_review: false,
    native_review_note: null,
    runtime_status: "approved",
    learning_outcomes: definition.outcomes,
    situation: definition.situation,
    teacher_role: definition.teacher_role,
    learner_role: definition.learner_role,
    turns: definition.turns,
    target_item_ids: [...new Set(targetIds)],
    follow_up: definition.follow_up,
  };
}));

const errorOverrides = {
  "error-m01-006": ["My friend he lives in Jeddah.", "My friend lives in Jeddah.", "subject-repetition", "contrastive"],
  // EXP-08A: the previous pair claimed "I wake up usually." was ungrammatical. Both mid and
  // end position can be acceptable, so the pair now targets a placement that really is
  // ungrammatical: a frequency adverb wedged between the verb and its direct object.
  "error-m03-001": ["I have usually breakfast at seven.", "I usually have breakfast at seven.", "adverb-position", "both"],
  "error-m03-006": ["Yesterday I go to bed at eleven.", "Yesterday I went to bed at eleven.", "past-tense", "both"],
  "error-m04-002": ["I need an information.", "I need some information.", "uncountable-noun", "writing"],
  "error-m04-005": ["Could you tell me where is the station?", "Could you tell me where the station is?", "indirect-question", "both"],
  "error-m06-004": ["Open the light.", "Turn on the light.", "literal-translation", "contrastive"],
  // EXP-08A: "finished already -> already finished" was a misleading correction because both
  // orders can be correct depending on the sentence. The real, teachable error is the verb
  // form used to report completed work with "already".
  "error-m08-005": ["I already finish the task.", "I've already finished the task.", "present-perfect", "both"],
};

// EXP-08A: every approved common error is grounded in real instructional items from its own
// module. Links point at the item that actually practices the corrected structure or function.
// No id is added merely to satisfy the validator.
const errorTargets = {
  "error-m01-001": ["vocab-m01-007", "phrase-m01-001"],
  "error-m01-002": ["vocab-m01-010", "phrase-m01-003"],
  "error-m01-003": ["vocab-m01-008", "phrase-m01-002"],
  "error-m01-004": ["phrase-m01-003", "phrase-m01-010"],
  "error-m01-005": ["vocab-m01-007", "phrase-m01-005"],
  "error-m01-006": ["vocab-m01-011", "vocab-m01-019"],
  "error-m02-001": ["vocab-m02-014", "phrase-m02-007"],
  "error-m02-002": ["vocab-m02-005", "phrase-m02-003"],
  "error-m02-003": ["vocab-m02-001", "phrase-m02-001"],
  "error-m02-004": ["vocab-m02-012", "phrase-m02-008"],
  "error-m02-005": ["vocab-m02-008", "phrase-m02-006"],
  "error-m02-006": ["vocab-m02-016", "phrase-m02-011"],
  "error-m03-001": ["vocab-m03-012", "vocab-m03-003", "phrase-m03-006"],
  "error-m03-002": ["vocab-m03-010", "phrase-m03-004"],
  "error-m03-003": ["vocab-m03-001", "phrase-m03-001"],
  "error-m03-004": ["vocab-m03-003", "phrase-m03-003"],
  "error-m03-005": ["vocab-m03-011", "phrase-m03-005"],
  "error-m03-006": ["vocab-m03-020", "phrase-m03-012"],
  "error-m04-001": ["vocab-m04-006", "phrase-m04-003"],
  "error-m04-002": ["vocab-m04-019", "phrase-m04-004"],
  "error-m04-003": ["vocab-m04-011", "phrase-m04-005"],
  "error-m04-004": ["vocab-m04-013", "phrase-m04-004"],
  "error-m04-005": ["vocab-m04-012", "phrase-m04-012"],
  "error-m04-006": ["vocab-m04-005", "phrase-m04-006"],
  "error-m05-001": ["vocab-m05-013", "phrase-m05-007"],
  "error-m05-002": ["vocab-m05-005", "phrase-m05-004"],
  "error-m05-003": ["vocab-m05-007", "phrase-m05-007"],
  "error-m05-004": ["vocab-m05-013", "phrase-m05-007"],
  "error-m05-005": ["vocab-m05-019", "phrase-m05-009"],
  "error-m05-006": ["vocab-m05-009", "phrase-m05-005"],
  "error-m06-001": ["vocab-m06-001", "phrase-m06-001"],
  "error-m06-002": ["vocab-m06-014", "phrase-m06-008"],
  "error-m06-003": ["vocab-m06-003", "phrase-m06-002"],
  "error-m06-005": ["vocab-m06-009", "phrase-m06-005"],
  "error-m06-006": ["vocab-m06-017", "phrase-m06-010"],
  "error-m07-001": ["vocab-m07-009", "phrase-m07-006"],
  "error-m07-002": ["vocab-m07-001", "phrase-m07-001"],
  "error-m07-003": ["vocab-m07-003", "phrase-m07-002"],
  "error-m07-004": ["vocab-m07-004", "phrase-m07-003"],
  "error-m07-005": ["vocab-m07-014", "phrase-m07-005"],
  "error-m07-006": ["vocab-m07-013", "phrase-m07-009"],
  "error-m08-001": ["vocab-m08-007", "phrase-m08-007"],
  "error-m08-002": ["vocab-m08-006", "phrase-m08-004"],
  "error-m08-003": ["dialogue-m08-002"],
  "error-m08-004": ["vocab-m08-002", "phrase-m08-002"],
  "error-m08-005": ["vocab-m08-008", "dialogue-m08-002"],
};

// EXP-08A: these two corrections have no honest grounding inside their own module, so they are
// held back for human review instead of being wired to an unrelated item.
const errorReviewNotes = {
  "error-m06-004": "لا يوجد عنصر معتمد داخل M06 يمارس الفعل المركب turn on؛ العناصر الوحيدة التي تحمل أفعالًا مركبة في الوحدة (try on / pick up) ما زالت review_required. يحتاج التصحيح إلى عنصر تعليمي مناسب أو إعادة توطين في وحدة أخرى.",
  "error-m08-006": "التركيب المصحح (look forward to + اسم/فعل بصيغة ing) لا يمثله داخل M08 إلا idiom-m08-001 وهو review_required، وربط خطأ معتمد بعنصر تحت المراجعة غير مسموح.",
};

const explainError = (type) => ({
  grammar: "استخدم الفعل المساعد أو صيغة الفعل التي يتطلبها التركيب.",
  "literal-translation": "الترجمة الحرفية تنقل تركيبًا عربيًا غير طبيعي إلى الإنجليزية؛ استخدم التعبير الإنجليزي المتعارف عليه.",
  vocabulary: "اختر التركيب الاصطلاحي الصحيح ولا تضف كلمة أو حرف جر غير لازم.",
  preposition: "حرف الجر في الإنجليزية مرتبط بالتعبير والسياق، وليس ترجمةً ثابتة لحرف عربي.",
  article: "استخدم a أو an مع الاسم المفرد المعدود غير المحدد، وthe عندما يكون المرجع محددًا.",
  "subject-repetition": "لا تكرر الفاعل باسم ثم ضمير داخل الجملة البسيطة نفسها.",
  "past-tense": "وجود yesterday يضع الحدث في الماضي، لذلك استخدم صيغة الماضي.",
  "uncountable-noun": "information اسم غير معدود؛ لا يأخذ a ولا صيغة جمع عادية. قارنه بـ example وهو اسم معدود يأخذ an.",
  "indirect-question": "في السؤال غير المباشر يعود ترتيب الجملة إلى فاعل ثم فعل.",
  "adverb-position": "ظرف التكرار مثل usually يأتي قبل الفعل الرئيسي، ولا يُوضع بين الفعل ومفعوله. الموضع الأوسط هو المحايد في الجملة الخبرية العادية؛ ويبقى الموضع النهائي ممكنًا في سياق التوكيد أو المقابلة، فلا يوصف بأنه خطأ مطلق.",
  "present-perfect": "للإخبار عن عمل اكتمل قبل الآن مع already استخدم المضارع التام: have/has + التصريف الثالث. المشكلة في صيغة الفعل، لا في ترتيب already وحده؛ فكلا الترتيبين قد يصح حسب الجملة.",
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
  const reviewNote = errorReviewNotes[item.id];
  const targets = errorTargets[item.id] ?? [];
  return {
    id: item.id,
    module: item.module,
    cefr_level: level,
    intent: item.intent,
    formality: "neutral",
    tags: [item.intent, "common-error", errorType],
    source_ids: [sourceId],
    evidence_status: reviewNote ? "needs_expert_review" : "peer_reviewed",
    evidence_note: `${sourceId} supports the error category and ${scope} scope; the exact wrong/correct pair is project-authored and is not a frequency claim.`,
    needs_native_review: Boolean(reviewNote),
    native_review_note: reviewNote ?? null,
    runtime_status: reviewNote ? "review_required" : "approved",
    error_type: errorType,
    wrong,
    correct,
    explanation_ar: explainError(errorType),
    corrective_feedback: `جرّب مرة أخرى باستخدام هذا النموذج: ${correct}`,
    evidence_scope: scope,
    target_item_ids: targets,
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
// EXP-08A: drills are classified honestly. `minimal_pairs` now holds only true minimal pairs
// (one phoneme apart). Contrasts that are build-ups or segment additions live in
// `contrast_drills`, and stress-placement comparisons live in `stress_drills`, so a stress
// comparison is never presented to the learner as a minimal pair.
const F = (focus, kind, drills, challenge, tip) => ({ focus, kind, drills, challenge, tip });
const pronunciationFocus = [
  F("/p/ and /b/", "minimal", ["pack / back"], "/p/ ليس فونيمًا أصليًا في معظم الأنظمة الصوتية العربية؛ راقب خروج الهواء.", "ضع ورقة أمام الفم؛ يجب أن تتحرك مع /p/ أكثر من /b/."),
  F("/p/ and /b/", "minimal", ["pat / bat"], "قد يتحول /p/ إلى /b/ عند بعض المتعلمين.", "ابدأ بـ /p/ مهموسة ثم أضف بقية الكلمة."),
  F("/v/ and /f/", "minimal", ["van / fan"], "قد يتداخل /v/ و/f/ عند بعض المتعلمين السعوديين.", "المس الأسنان السفلى بالشفة العليا؛ شغّل الصوت في /v/ وأوقفه في /f/."),
  F("/θ/", "minimal", ["three / tree"], "قد يُستبدل /θ/ بصوت أقرب في العربية أو الإنجليزية.", "أظهر طرف اللسان قليلًا ومرر الهواء بلا اهتزاز."),
  F("/ð/", "minimal", ["then / den"], "قد يُستبدل /ð/ بـ /d/ أو /z/.", "ضع اللسان كما في /θ/ لكن أضف اهتزاز الحنجرة."),
  F("/æ/ and /e/", "minimal", ["bad / bed"], "قد يضيق الفرق بين /æ/ و/e/.", "افتح الفك أكثر في /æ/ وقارن التسجيلين."),
  F("/ð/", "minimal", ["they / day"], "يحتاج /ð/ إلى موضع لسان واضح وصوت مجهور.", "ثبت اللسان بين الأسنان ثم شغّل الصوت."),
  F("/v/ and /f/", "minimal", ["save / safe"], "قد يضعف الفرق بين الصوت المجهور والمهموس.", "المس الحنجرة؛ ستشعر بالاهتزاز في /v/."),
  F("/æ/ and /e/", "minimal", ["pan / pen"], "قد تُرفع /æ/ فتقترب من /e/.", "افتح الفم أكثر في /æ/ وحافظ على قصر الحركة."),
  F("/ɪ/ and /iː/", "minimal", ["ship / sheep"], "قد يندمج الصوتان في حركة واحدة.", "اجعل /iː/ أطول وأكثر شدًا من /ɪ/."),
  // EXP-08A fix (QA-01 HIGH): the drill used to target the initial /br/, but the real
  // difficulty in "breakfast" is the /kf/ juncture and the final /st/ cluster.
  F("consonant clusters: /kf/ juncture and final /st/", "contrast", ["break + fast → breakfast", "brek · fəst — مقطعان فقط بلا حركة زائدة"], "التحدي الأساسي ليس /br/ في البداية، بل التقاء /k/ و/f/ في وسط الكلمة والتجمع النهائي /st/؛ قد تُضاف حركة داخلهما أو يُحذف صوت من النهاية.", "قل brek ثم fəst ببطء، ثم صِلهما بلا حركة فاصلة، وحافظ على /st/ كاملة في النهاية."),
  F("word stress", "stress", ["record noun / record verb"], "قد يتساوى ضغط المقاطع.", "صفّق مع المقطع المشدد فقط ثم أعد الكلمة طبيعيًا."),
  F("General American /r/", "contrast", ["work / woke"], "يتطلب /r/ الأمريكي بقاء اللسان بعيدًا عن سقف الفم.", "لا تدحرج الراء؛ اسحب اللسان للخلف قليلًا."),
  F("-ed ending and final cluster", "contrast", ["asked / ask"], "قد تُضاف حركة قبل /t/ أو يُحذف صوت نهائي.", "قل /ask/ ثم أضف /t/ مباشرة بلا مقطع إضافي."),
  F("final consonant cluster", "minimal", ["world / word"], "قد يُحذف صوت من نهاية التجمع.", "ابنِ النهاية تدريجيًا: /wɝ/ ثم /wɝl/ ثم /wɝld/."),
  F("initial cluster", "minimal", ["quick / kick"], "قد تُحذف /w/ من /kw/.", "قل /k/ ثم انزلق فورًا إلى /w/ من دون حركة فاصلة."),
  // EXP-08A fix (QA-01 HIGH): "answer" has no final cluster, and answer/ant is not a minimal
  // pair. The real targets are the silent w and the medial /ns/ sequence.
  F("silent w and the medial /ns/ sequence", "contrast", ["answer → /ˈæn.sɚ/ بلا صوت /w/", "an · sɚ — مقطعان بلا حركة فاصلة"], "الحرف w في answer لا يُنطق، وقد يُقحم صوت /w/ أو تُضاف حركة داخل تتابع /ns/ في وسط الكلمة.", "انطقها مقطعين: /ˈæn/ ثم /sɚ/، بلا صوت /w/ وبلا حركة بين /n/ و/s/."),
  F("vowel insertion", "minimal", ["play / pay"], "قد تُضاف حركة داخل /spl/ أو /pl/.", "ابدأ من آخر صوت في التجمع ثم أضف الأصوات قبله."),
  F("/ɪ/ and /iː/", "minimal", ["sit / seat"], "قد يقصر /iː/ أو يطول /ɪ/.", "قارن الطول وشكل الفم، لا الطول وحده."),
  F("word stress", "stress", ["present noun / present verb"], "قد يقع الضغط على المقطع غير الصحيح.", "حدد المقطع المشدد ثم خفف المقاطع الأخرى."),
  F("word stress", "stress", ["weekday / weekend"], "قد تُنطق المقاطع بالضغط نفسه.", "شدد المقطع الأول وخفف الثاني."),
  F("General American /r/", "minimal", ["hour / owl"], "قد تُحذف /r/ النهائية في الهدف الأمريكي.", "حافظ على الراء الرخوة في نهاية الكلمة."),
  F("/ɪ/ and /iː/", "minimal", ["live / leave"], "قد يطول /ɪ/ فيصبح قريبًا من /iː/.", "اجعل /ɪ/ أقصر والفك أكثر ارتخاءً."),
  // EXP-08A fix (QA-01 HIGH): appointment/apartment differ in several phonemes, so this is a
  // stress-placement comparison, never a minimal pair.
  F("word stress on the second syllable", "stress", ["a-POINT-ment — الضغط على المقطع الثاني", "appointment / apartment — كلمتان مختلفتان تُقارنان لموضع الضغط فقط، وليستا minimal pair"], "قد ينتقل الضغط إلى المقطع الأول، وقد تُخلط الكلمة بـ apartment رغم أن الفرق بينهما ليس فونيمًا واحدًا.", "شدد المقطع الثاني /ˈpɔɪnt/ وخفف المقطع الأول والأخير: a-POINT-ment."),
  F("/v/ and /f/", "minimal", ["veil / fail"], "قد يتحول /v/ إلى /f/.", "شغّل اهتزاز الحنجرة طوال /v/."),
  F("/p/ and /b/", "minimal", ["pack / back"], "قد تتحول /p/ إلى /b/.", "أخرج دفعة هواء قصيرة مع /p/."),
  F("/ɪ/ and /iː/", "minimal", ["ship / sheep"], "قد لا يظهر فرق الحركة بوضوح.", "درّب على الزوج ثم أدخله في جملة."),
  F("final consonant cluster", "contrast", ["clothe / clothes"], "قد يُحذف /z/ أو يتغير /ð/.", "ابنِ النهاية /ðz/ ببطء ثم صلها بالكلمة."),
  F("word stress and reduction", "stress", ["vegetable / table"], "قد تُنطق كل المقاطع بوضوح زائد.", "شدد المقطع الأول واختصر المقاطع الوسطى."),
  F("/v/ and /f/", "minimal", ["van / fan"], "قد يتداخل /v/ و/f/.", "قارن الاهتزاز في /v/ مع الهواء فقط في /f/."),
  F("/p/ and /b/", "minimal", ["cap / cab"], "قد يضعف الفرق في نهاية الكلمة.", "استخدم دفعة هواء في /p/ من دون جهر."),
  F("/v/ and /f/", "minimal", ["vine / fine"], "قد يتغير /f/ أو /v/ في بداية الكلمة.", "حافظ على موضع الشفة والأسنان وبدّل الجهر فقط."),
  F("initial consonant cluster", "contrast", ["street / seat"], "قد تُضاف حركة قبل /str/ أو داخله.", "ابدأ بـ /s/ ثم صِل /tr/ بلا حركة."),
  F("final consonant cluster", "minimal", ["left / let"], "قد يُحذف /f/ من النهاية.", "قل /lef/ ثم أضف /t/ من دون حركة."),
  F("final consonant cluster", "minimal", ["next / nest"], "قد يُحذف /k/ من التجمع.", "ابنِ النهاية /ks/ ثم أضف /t/."),
  F("word stress", "stress", ["project noun / project verb"], "يختلف الضغط باختلاف الاستعمال الاسمي والفعلي.", "في الاسم شدد المقطع الأول كما في المثال."),
  // EXP-08A fix (QA-01 HIGH): colleague/league is a stress-and-syllable comparison, not a
  // minimal pair, and the entry is levelled to A2 to match the lexical item vocab-m01-017.
  F("word stress and the reduced second syllable", "stress", ["COL-league — الضغط على المقطع الأول", "colleague / league — تُقارنان لموضع الضغط وعدد المقاطع فقط، وليستا minimal pair"], "قد يُشدد المقطع الثاني أو يُنطق كاملًا دون تخفيف؛ الصواب تشديد الأول وتخفيف الثاني.", "شدد /ˈkɑ/ ثم خفف /liɡ/، ولا تطل المقطع الثاني."),
  F("word stress and reduction", "stress", ["comfortable / comfort"], "قد تُنطق الكلمة مقطعًا مقطعًا بوضوح زائد.", "حافظ على الضغط الأول وخفف المقاطع الوسطى."),
  F("/v/ and /f/", "minimal", ["save / safe"], "قد تتحول /v/ إلى /f/.", "شغّل الصوت في الحنجرة مع /v/."),
  F("word stress", "stress", ["presentation / present"], "قد يقع الضغط على المقطع الأول.", "شدد /teɪ/ وخفف المقاطع السابقة."),
];

// EXP-08A: pronunciation-m08-002 practises "colleague", whose lexical entry (vocab-m01-017) is
// an A2 item introduced in M01. The drill is levelled to A2 and documented as a cross-module
// review so it does not silently claim a new A1 target.
const pronunciationLevelOverrides = { "pronunciation-m08-002": "A2" };
const pronunciationReviewRoleNotes = {
  "pronunciation-m08-002": "مراجعة عبر الوحدات: الكلمة معجميًا vocab-m01-017 بمستوى A2 في M01، وتُستعاد هنا في سياق العمل بالمستوى نفسه.",
};

const harmonizedPronunciation = pronunciation.map((item, index) => {
  const { focus: soundFocus, kind, drills, challenge, tip } = pronunciationFocus[index];
  const level = pronunciationLevelOverrides[item.id] ?? ["A1", "A1", "A2", "A2", "B1"][index % 5];
  const researchSource = soundFocus.includes("/v/") ? "SRC-ALQAHTANI-2016-VF" : soundFocus.includes("cluster") || soundFocus.includes("insertion") ? "SRC-ALYAMI-ALATHWARY-2021-CLUSTERS" : "SRC-ELMAHDI-KHAN-2015-PRON";
  const roleNote = pronunciationReviewRoleNotes[item.id];
  return {
    id: item.id,
    module: item.module,
    cefr_level: level,
    intent: item.intent,
    formality: "neutral",
    tags: [item.intent, "pronunciation", "General-American"],
    source_ids: ["SRC-CAMBRIDGE-US-DICTIONARY", "SRC-CMU-PRONOUNCING-DICTIONARY", researchSource],
    evidence_status: "peer_reviewed",
    evidence_note: `Cambridge supports the US IPA, CMUdict supports ARPAbet, and ${researchSource} supports the Saudi-learner challenge category.${roleNote ? ` ${roleNote}` : ""}`,
    needs_native_review: false,
    native_review_note: null,
    runtime_status: "approved",
    word: item.word,
    ipa_en_us: ipaCorrections[item.word] ?? item.ipa_us ?? item.ipa_en_us,
    arpabet: arpabet[item.word],
    sound_focus: soundFocus,
    drill_type: kind === "minimal" ? "minimal-pair" : kind === "stress" ? "stress-placement" : "contrast-buildup",
    target_words: [item.word],
    minimal_pairs: kind === "minimal" ? drills : [],
    contrast_drills: kind === "contrast" ? drills : [],
    stress_drills: kind === "stress" ? drills : [],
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
    ["A2","work out","phrasal_verb","يتوصل إلى حل","التوصل إلى حل أو خطة بعد تفكير أو نقاش، ويأتي بعده مفعول به","نطلع لها حل","استخدمه عندما تتوصل إلى حل أو خطة بعد تفكير أو نقاش، ويأتي بعده مفعول به مثل a plan أو the details.","لا تستخدمه بهذا المعنى بلا مفعول به؛ فجملة It worked out تعني «انتهى الأمر على خير» وهو معنى مختلف، كما أن work out تعني ممارسة الرياضة في سياق آخر.","We can work out a better plan."],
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
