/**
 * The house's Arabic, made checkable.
 *
 * Built from reading the economics desks of الشرق الأوسط, الاقتصادية, الشرق بلومبرغ, CNBC عربية,
 * العربية, الجزيرة and أرقام on 2026-09-11, and the Arabic press style manuals: what the desks
 * cut, what betrays translation, and what betrays a machine. Two uses: `styleIssues()` feeds the
 * newsroom's revision loop with concrete, quoted problems, and `BANNED` is shared with the copy
 * desk so the same phrases are hunted everywhere. Rules that need judgement live in the prompts.
 *
 * 2026-09-23: an audit of the published paper (27 stories read closely, 126 counted; the owner: "editorial
 * work still needs a lot of work to bring the language to be as human as possible") found the giveaway had
 * moved from vocabulary to structure. The newest stories passed every rule above and still read as
 * translation: English sentences in Arabic words, one fact told in the dek, the lede, the first paragraph
 * and the box, a source tag on sentence after sentence, the same stock joints. The second half of this
 * file checks those.
 */
import { normalizeDigits } from "./util.mjs";
import { unplacedActors, untradedActors } from "./regions.mjs";
import { NAMED_EXAMPLE } from "./lesson.mjs";

// Letters and their marks only. The whole Arabic block, which stood here and in every word boundary of the newsroom until
// 2026-12-25, holds «،» «؛» «؟» too, so a word before a comma was no whole word: «جون وليامز، رئيس…» kept its old spelling
// in four stories, «حاسم،» passed, and the copy desk's guard did not count «القرارين،».
const AR = "\u0620-\u065F\u0670-\u06D3";

/** Phrases the desks cut, each with the fix a sub-editor would make. `hard` forces a revision. */
export const BANNED = [
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:حاسم|حافل|مصيري|صادم|كارثي|ملحمي|جنوني|يشتعل|تشتعل|(?<!(?:لم|لن|لا) )(?:ينفجر|تنفجر)|زلزال|تسونامي)(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "صفة تقييمية من عند الكاتب؛ احذفها واذكر الرقم أو الفعل الذي في المصدر", hard: true },
  { re: /يفهم القارئ|من خلال هذا المقال|في هذا المقال (?:سوف|سن)|دعونا نستكشف/g, fix: "اذكر المعلومة مباشرة بدلاً من وصف المقال أو مخاطبة القارئ", hard: true },
  // A piece that describes itself («يتتبع هذا الشرح الطرح العام الأولي…», an explainer's dek, 2026-10-19): a dek states
  // the point, it never announces the article. One instance in 280 pieces, none of them a false alarm.
  { re: /(?:يتتبع|يشرح|يستعرض|يتناول|يوضح|يبين|يبيّن|يجيب|يعرض|يقدم|يقدّم|تتتبع|تشرح|تستعرض|تتناول|توضح|تبين|تبيّن|تجيب|تعرض|تقدم|تقدّم) (?:هذا|هذه) (?:الشرح|الدليل|التقرير|التحليل|المقال|المادة|القراءة|الورقة|المقالة)/g, fix: "النص يصف نفسه؛ قل الفكرة نفسها مباشرة («يُحدَّد سعر الطرح بالتفاوض بين…»)", hard: true },
  // The site quoting itself («في قراءة خازندار، تهمّ الورقة…»): nine hub pieces of 2026-10-23 did, because the briefs
  // asked for "Khazendar's reading" to be marked. A reading is marked by its hedge; a reporter never cites his paper.
  { re: /(?:في|بحسب|وفق(?:اً)?) قراءة خازندار|(?:ترى|تقرأ|تقدّر|تقدر|ترجّح|ترجح|تتوقع) خازندار/g, fix: "الموقع لا يقتبس نفسه؛ علّم القراءة بتحوّط واحد («قد»، «يُرجَّح») ثم اكتبها مباشرة", hard: true },
  // A job title translated word for word: "senior economist" is «كبير الاقتصاديين» on the Arab desks, never «الاقتصادي
  // الأول في …» (seven stories by 2026-10-28, against fifteen in the desks' form). Only before «في»/«لـ»/«لدى»/«بـ», where
  // it is a title, and after a name's comma: «المحلل الأول الذي توقع…» is a first analyst, «الشريك الاقتصادي الأول للصين»
  // a top partner.
  // "Senior researcher/fellow" the same way («تيم صن، الباحث الأول في مجموعة…», three stories by 2026-10-30).
  { re: /(?<=[،,]\s*)(?:ال)?(?:اقتصادي|اقتصادية|محلل|محللة|خبير|خبيرة|استراتيجي|استراتيجية|باحث|باحثة)(?:\s+(?:ال)?(?:اقتصادي|اقتصادية))?\s+(?:ال)?(?:أول|أولى)(?=\s+(?:في|لدى)(?![\u0620-\u065F\u0670-\u06D3])|\s+[لب][؀-ۿ])/g, fix: "لقب وظيفي مترجم حرفياً؛ اكتب «كبير الاقتصاديين في…» أو «كبير المحللين لدى…» أو «كبير الباحثين في…» أو «كبيرة الاقتصاديين…» كما تكتبه الصحف", hard: true },
  // "Pipelines that bypass the strait" as «أنابيب تتجاوز مضيق هرمز» (three stories by 2026-10-30): «تتجاوز» reads
  // "exceed" or "go beyond"; the desks write «تتفادى» or «تلتف على».
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:ت|ي)تجاوز(?:ان)? (?:ال)?مضيق/g, fix: "«تتجاوز المضيق» تُقرأ «تفوقه»؛ اكتب «تتفادى مضيق…» أو «تلتف على مضيق…»" },
  // "Low single digit" as «بنسبة أحادية منخفضة» (ADNOC Drilling's guidance, 2026-10-28): the desks give the range.
  { re: /أحادية (?:منخفضة|متوسطة|مرتفعة)/g, fix: "تعبير مترجم حرفياً؛ اكتب المعنى بالأرقام («أقل من 5%»، «بين 5% و9%») أو «نمواً محدوداً»" },
  // "Weigh on inflation" as «ينعكس سلباً على التضخم» (the ECB story, 2026-10-29: tighter financing would dampen
  // inflation, and the sentence read as worse inflation). An effect on prices says its direction.
  { re: /(?:ي|ت|س[يت])?(?:نعكس|ؤثر|أثر|انعكس)\s+(?:ذلك\s+)?(?:سلباً|سلبًا|سلبا)\s+على\s+(?:التضخم|الأسعار|معدل التضخم)/g, fix: "«سلباً على التضخم» تُقرأ تضخماً أسوأ؛ قل الاتجاه: «يكبح التضخم» أو «يدفعه إلى الارتفاع»" },
  // A market's proper name translated word for word: the Dutch gas benchmark, the Title Transfer Facility, ran as «عقد
  // «مرفق تحويل الملكية» (TTF)» (2026-10-27); the Arabic desks write «عقود TTF الهولندية».
  { re: /مرفق (?:تحويل|نقل) الملكية/g, fix: "اسم المؤشر مترجم حرفياً؛ اكتب «عقود TTF الهولندية» أو «مؤشر TTF الهولندي» كما تكتبه الصحف", hard: true },
  // Significance asserted instead of shown (Wikipedia's «Signs of AI writing», 1.1, said the Arabic way): the fact that
  // makes a thing matter is written, not a sentence saying that it does. Rare here (six in 335 pieces), so a warning.
  { re: /يكتسب(?:ان)? أهمية|تكتسب أهمية|يحمل(?: في طياته)? دلالات|تحمل(?: في طياتها)? دلالات|محطة (?:مفصلية|فارقة)|دور(?:اً|ا)? محوري(?:اً|ا)?|نقلة نوعية/g, fix: "عبارة تقول إن الأمر مهم بدل أن تذكر ما يجعله مهماً؛ اكتب الواقعة أو الرقم واحذف العبارة" },
  // fillers and machine connectors
  { re: /في هذا السياق/g, fix: "احذفها أو ابدأ بـ«و»", hard: true },
  { re: /تجدر الإشارة(?: إلى)?|من الجدير بالذكر|جدير بالذكر|يُذكر أن|يذكر أن|هذا وقد|لا يخفى على أحد|لا يمكن إنكار/g, fix: "احذفها؛ ابدأ الفقرة بـ«وكان» أو بالواقعة نفسها", hard: true },
  { re: /في عالم اليوم|من المهم ملاحظة أن|من المهم الإشارة|في نهاية المطاف|في كثير من الأحيان/g, fix: "احذفها", hard: true },
  { re: /بالإضافة إلى ذلك|علاوة على ذلك|إضافة إلى ذلك/g, fix: "«كما» أو «و»", hard: true },
  { re: /من ناحية أخرى|على الجانب الآخر/g, fix: "«وفي المقابل» إن كان تضاداً حقيقياً، وإلا «و»", hard: true },
  { re: /على الرغم من ذلك/g, fix: "«لكن» أو «ورغم»", hard: true },
  { re: /بناءً? على ذلك/g, fix: "«ولذلك»", hard: true },
  // calques of English (each read through the attached و/ف a paragraph joint adds: «وتم رفع» is «تم رفع»)
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?تم(?:ت)? (?:ال)?[؀-ۿ]+/g, fix: "فعل مبني للمجهول أو فعل مع فاعله («اختُرق» لا «تم اختراق»)", hard: true },
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?(?:يتم|تتم|سيتم|ستتم)(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "الفعل المبني للمجهول أو الفعل مع فاعله («تُراقَب الإمدادات» لا «يتم مراقبة الإمدادات»)", hard: true },
  // «من قبل» + its agent is the calque («رُفع من قبل البنك»); «من قبل» at a clause's end or before «أن/ذلك» is good Arabic
  // for "before" («لم تبلغه من قبل»), which the desk cannot "fix", so it once cost a whole analysis (2026-10-18). Nor does a word
  // that names nobody follow an agent's «من قبل»: «صار يشتري أقل مما كان يشتريه من قبل بالراتب نفسه» (a lesson of 2026-12-23).
  { re: /من قِ?بَ?لِ?(?=\s+(?!(?:(?:و|ف)?(?:أن|إن|ذلك|هذا|هذه|في|على|إلى|عن|مع|حتى|منذ|عند|عندما|حين|حينما|خلال|بل|لكن|لكنه|لكنها|ثم|أو|لا|لم|لن|ما|إلا|قد|كما|كان|كانت|صار|صارت|إذا|لو|هو|هي)|ب(?:ال|نفس|كثير|قليل|راتب|سعر)[؀-ۿ]*)(?![\u0620-\u065F\u0670-\u06D3]))[؀-ۿ«])/g, fix: "اجعل الفاعل فاعلاً: «رفع البنك» لا «رُفع من قبل البنك»", hard: true },
  // From a word's start: «الأرقام بعد» is no «قام ب», and the matcher that read it as one threw away a mend that had put
  // right both faults its critic named (2PointZero, 2026-10-30; the audit of 31 October). The future and purpose forms
  // stay caught («سيقوم ب», «لتقوم بدور», «سيلعب دوراً»: a review of 2026-10-31 found the anchor had let them through).
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?(?:س|ل)?(?:يقوم|تقوم|قام|قامت|يقومون) ب/g, fix: "الفعل نفسه («زار» لا «قام بزيارة»)", hard: true },
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?(?:س|ل)?(?:يلعب|تلعب|لعب|لعبت|يلعبون) دور/g, fix: "«يؤدي دوراً»", hard: true },
  // A close is recorded, never reached: "falls 2.3% to its lowest close since 2021" word for word (the owner, 2026-10-23,
  // on «الأسهم السعودية تهبط 2.3% إلى أدنى إغلاق منذ 2021»: "reading this headline is not smooth"). The story's own
  // sources wrote «لتسجل أدنى إغلاق» (الشرق الأوسط) and «يسجل أدنى مستوى» (اندبندنت عربية); no other story carried it.
  { re: /إلى (?:أدنى|أعلى) (?:إغلاق|إقفال)/g, fix: "الإغلاق يُسجَّل ولا يُهبط إليه: «وتسجل أدنى إغلاق منذ…» أو «إلى أدنى مستوى منذ…»", hard: true },
  // A sell-off squeezed into a headline (the owner, 2026-11-22, on «…مع امتداد بيع «وول ستريت»»: he reads «مع امتداد
  // البيع في «وول ستريت»»). Its source wrote «مع امتداد موجة بيع "وول ستريت" إلى الخليج»; the headline dropped «موجة»
  // and the place it reached, and a bare «بيع» + a name reads as that thing being sold. The critic had said so and
  // nothing held it. Two headlines of 660 pieces; only after «امتداد/اتساع», since «استمرار بيع الأصول» is a real sale.
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ب|ل)?(?:امتداد|اتساع) بيع(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "«بيع» وحدها تُقرأ بيعاً للشيء نفسه؛ اكتب «امتداد البيع في…» أو «امتداد موجة البيع في… إلى…»", hard: true },
  // "The median stock fell 3.32%", the same story's dek: a statistician's word. A warning, not a refusal: in the body,
  // explained («أي أن الضغط على غالبية الأسهم فاق…»), it is honest reporting; in a headline or a dek, say what it shows.
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?(?:ال)?وسيط (?:ال)?(?:تراجع(?:ات)?|ارتفاع(?:ات)?|تغير(?:ات)?|تغيّر(?:ات)?|عوائد|عائد|خسائر|مكاسب)(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "مصطلح إحصائي منقول؛ في العنوان والوصف قل ما يعنيه («وأغلب الأسهم تتراجع بأكثر من المؤشر»)، وفي المتن اشرحه", hard: false },
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?(?:بشكل|بصورة) (?:ال)?[؀-ۿ]+/g, fix: "الرقم نفسه، أو الحال («سريعاً»، «أساساً»، «رسمياً»)، لا «بشكل/بصورة» + صفة", hard: true },
  { re: /على صعيد/g, fix: "«في»", hard: true },
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?(?:يعتبر|تعتبر|يُعتبر|تُعتبر)(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "اذكر الواقعة مباشرة، أو «يُعد» عند الضرورة", hard: true },
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?بمثابة(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "«هو»", hard: true },
  { re: /(?:يسلط|تسلط|سلط|سلطت) الضوء/g, fix: "«يبيّن»", hard: true },
  { re: /(?:يمهد|تمهد|مهد|مهدت) الطريق/g, fix: "قل ما الذي سيحدث فعلاً", hard: true },
  { re: /نقطة تحول|تحول جذري|تحولاً جذرياً/g, fix: "التغير الملموس نفسه", hard: true },
  { re: /مما يعكس|مما يشير/g, fix: "«في مؤشر على»، أو قل الدلالة بفعل صريح", hard: true },
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف|ب|ل)?حوالي(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "«نحو»", hard: false },
  { re: /في نفس (?:الوقت|السياق|الفترة)/g, fix: "«في الوقت نفسه»", hard: false },
  { re: /كافة (?:ال)[؀-ۿ]+/g, fix: "الاسم أولاً ثم «كافة» («القطاعات كافة»)", hard: false },
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف|ب|ل|ك)?(?:ال)?مدراء(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "«مديرو»", hard: false },
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?(?:ساهم|ساهمت|يساهم|تساهم)(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "«أسهم»", hard: false },
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?(?:ال)?هام(?:ة|ا|اً)?(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "«مهم»", hard: false },
  { re: /أكد على/g, fix: "«أكد» بلا حرف جر", hard: false },
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?(?:يعمل|تعمل|عمل|عملت) ك(?=[؀-ۿ])(?!(?:ذلك|ما|ل(?:ه|ها|هم|هن|تا|تي|اهما)?|بير|بيرة|بار|برى|ثير|ثيرة|ثيرا|امل|املة|املا|وريا|ندا|ينيا|وبا|رواتيا|ولومبيا|ازاخستان|ردستان|هرباء)[\u064B-\u0652]*(?![\u0620-\u065F\u0670-\u06D3]))/g, fix: "الحال لا الكاف («يعمل مستشاراً»)", hard: false },
  // Sentence openers (the start of the text, of a line, or after a full stop), with or without the joining و/ف.
  { re: /(?<=^|\n|\.\s)\s*(?:و|ف)?هناك /g, fix: "ابدأ بالفعل («ارتفع» لا «هناك ارتفاع في»)", hard: true },
  { re: /(?<=^|\n|\.\s)\s*(?:و|ف)?(?:شهد|شهدت) [؀-ۿ]+ (?:ارتفاعاً|تراجعاً|انخفاضاً|زيادة|نمواً|هبوطاً|قفزة|صعوداً)/g, fix: "الفعل مباشرة («ارتفع النفط» لا «شهد النفط ارتفاعاً»)", hard: true },

  // English sentences in Arabic words (audit of 2026-09-23)
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?ما إذا (?:كان|كانت|كانوا)(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "«هل» («تدرس هل تحتمل…»)، لا «ما إذا كان»", hard: true },
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])و?ك(?:جزء|وحدة|مؤشر|مرجع|عامل|مصدر|كتلة|بديل|أداة)(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "«بوصفه» أو أعد بناء الجملة؛ «كـ» + اسم ترجمة لـ as a", hard: true },
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?(?:كان|كانت|كانوا) (?:سي|ست|سن)[؀-ۿ]{2,}/g, fix: "«كان مقرراً أن» أو «كان يُفترض أن»، لا «كان سيـ»", hard: false },
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])من حيث(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "فعل صريح بدل «من حيث»", hard: false },
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])على (?:ال)?مستوى(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "«في» أو الحال («عالمياً»)؛ هي أخت «على صعيد»", hard: false },
  { re: /(?<=^|\n|[.؟!]\s)\s*(?:و|ف)?بالنسبة (?:ل|إلى)/g, fix: "«أما … فـ»", hard: false },
  // idioms and trade terms translated word for word
  { re: /على نطاق صناعي|جواهر التاج|حراس(?:اً)? صارم|نقطة تشويقية|توقفاً أرضياً|توقف أرضي|العقود المحددة المدة|على نحو مفاجئ|الآثار المتأخرة|على أساس التداول اللحظي|عملاقة جداً|تحت (?:ال)?اختبار|إشارات? مختلطة|عن طريق الخطأ/g, fix: "تعبير إنجليزي منقول بألفاظه؛ اكتب معناه كما تكتبه الصحف («ضوابط صارمة»، «علّقت الرحلات»، «أقوى من المتوقع»، «الآثار اللاحقة»، «خلال الجلسة»، «إشارات متضاربة»، «خطأً»)", hard: true },
  // attribution
  { re: /(?:وفقاً|وفق|بحسب|حسب)\s+(?:(?:للمصدر|المصدر) (?:نفسه|ذاته)|(?:لنفس|نفس) المصدر)/g, fix: "اذكر المصدر مرة في رأس الفقرة، ثم «وأضاف» أو «وأوضح»", hard: true },
  // stock joints
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?(?:يأتي|تأتي|جاء|جاءت) ذلك(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "احذفها؛ الخلفية في جملة مستقلة تبدأ بـ«وكان … قد»", hard: true },
  { re: /(?<=^|\n|[.؟!]\s)\s*(?:و|ف)?(?:يأتي|تأتي|جاء|جاءت) (?:[؀-ۿ«»]+ ){1,3}(?:في وقت|في ظل|وسط)/g, fix: "الخلفية في جملة مستقلة تبدأ بـ«وكان … قد»، لا «ويأتي القرار في وقت…»", hard: true },
  { re: /، إذ (?:ذكر|ذكرت|قال|قالت|أفاد|أفادت|أشار|أشارت|أوضح|أوضحت|أورد|أوردت|نقل|نقلت)(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "«إذ» للتعليل لا قبل فعل إسناد: «…؛ فقد قفز…، بحسب…»", hard: true },
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?في خطوة(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "احذفها وابدأ بالفعل", hard: true },
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?في إطار(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "احذفها أو قل الغرض بفعل («لتمويل…»)", hard: false },
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?(?:وهو )?ما يعكس(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "احذفها أو قل الدلالة بفعل صريح", hard: false },
  // stock templates and machine rhetoric
  { re: /السؤال الحقيقي|معادلة صعبة|أمام اختبار صعب|(?<![\u0620-\u065F\u0670-\u06D3])ليس(?:ت)? مجرد|من يربح هو|من يخسر هو/g, fix: "قالب جاهز؛ قل الفكرة مباشرة", hard: true },
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف|ب|ل)?(?:ال)?(?:حاد|حادة|حاداً|انهيار|تاريخي|تاريخية|تاريخياً|الاستراتيجي|الاستراتيجية|جداً)(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "صفة تهويل؛ لا تُستعمل إلا بجوار الرقم الذي يبررها", hard: false },
  // leftovers of the machine
  { re: /[一-鿿぀-ヿЀ-ӿ]+/g, fix: "حروف صينية أو يابانية أو روسية تسربت من النموذج؛ اكتب الكلمة العربية", hard: true },
  // «أدنى مستوى في المادة عند 97.55» (the first في العمق piece, 2026-09-24): the writer's input named as a
  // place; «في المادة 5» (a law's article) and «المادة الخام» are Arabic and pass.
  { re: /(?:المادة|المواد) (?:المرفقة|المتاحة|المقدمة)|(?:تشير|تُشير|تذكر) المادة|المادة لا (?:تشير|تُشير|تذكر|تقول|تحدد)|(?:في|وفق|بحسب) الملاحظات(?![\u0620-\u065F\u0670-\u06D3])|(?<![\u0620-\u065F\u0670-\u06D3])(?:في|من|وفق|بحسب|ضمن) (?:المادة|المواد)(?=\s*(?:[،.؛:]|$|(?:عند|إلى|على|من|في|حين|مع|خلال|بين)(?![\u0620-\u065F\u0670-\u06D3])))/gm, fix:"لغة التعليمات تسربت إلى المقال («المادة»، «الملاحظات»)؛ اذكر المصدر نفسه", hard: true },
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?(?:ي|ت)تسوى(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "«تتوصل إلى تسوية»", hard: true },
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:ما )?بين \d[\d.,]*%? (?:[؀-ۿ]+ )?إلى \d/g, fix: "«بين 4 و5» أو «من 4 إلى 5»", hard: true },
  // the site calls itself a paper (the owner, 2026-09-23: an online news website, not an online newspaper)
  { re: /صحيفتنا|جريدتنا|(?<![\u0620-\u065F\u0670-\u06D3])(?:في )?هذا العدد(?! من)|عدد اليوم(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "خازندار موقع إخباري لا صحيفة: سمّه «خازندار»", hard: true },
  { re: /[؀-ۿ»)]\s[—–]\s|\s[—–]\s[؀-ۿ«(]/g, fix: "شرطة بين جملتين علامة إنجليزية؛ الفاصلة أو «؛» أو القوسان", hard: false },
  // dates the way a database writes them
  { re: /\b20\d\d-\d\d-\d\d\b/g, fix: "اكتب التاريخ كما تكتبه الصحف (اليوم أو الشهر)، لا 2026-09-19", hard: true },
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?بتاريخ(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "اليوم أو الشهر مباشرة («الجمعة»، «في 19 سبتمبر»)", hard: true },
  // --- the owner, 2026-10-19: "is the arabic language used natural or robotic and scream ai? i want ... financial
  // times level". Read beside the day's stories: a sentence that sums up in abstract nouns and adds no fact
  // («وتتباين الاحتمالات التي تواجهها السوق بين…»), and an English intensifier carried into reported speech. ---
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?(?:تتباين|تتعدد|تتداخل|تتشابك|تتضافر|تتقاطع|تتنوع)\s+(?:ال)?(?:احتمالات|عوامل|سيناريوهات|تحديات|فرص|ضغوط|مخاوف|رهانات|اعتبارات|حسابات|قراءات|مسارات)(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "جملة تلخّص بأسماء مجردة ولا تضيف واقعة؛ احذفها أو اذكر الواقعة نفسها (من يربح، ومن يتضرر، وبكم)", hard: true },
  { re: /(?:يطرح|تطرح|يثير|تثير)\s+(?:ال)?(?:تساؤلات|أسئلة|علامات استفهام)(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "حشو صحفي؛ إن طرح أحدٌ السؤال فسمّه، وإلا احذف الجملة", hard: false },
  { re: /(?<![\u0620-\u065F\u0670-\u06D3])(?:لا|لن|لم) [؀-ۿ]+(?: [؀-ۿ]+){0,4} أبداً(?![\u0620-\u065F\u0670-\u06D3])/g, fix: "«أبداً» توكيد إنجليزي (in no way, at all) في كلام منقول؛ النفي وحده يكفي", hard: false },
];

/**
 * A story that tells the reader what its sources do not say. The Egypt exports story of 2026-10-19 spent a paragraph
 * on it («ولم تتضمن تصريحاته المنشورة مقارنة… لذلك يبيّن الرقم… لكنه لا يكشف وحده اتجاه نموها»), the clearest sign
 * of a machine the owner was shown: a reporter finds the missing figure or says nothing. The house style itself had
 * asked for it ("if a figure is missing, say the source did not disclose it"). What stays is the wires' one clause
 * about a material term the ACTOR withheld («لم تكشف الشركة قيمة الصفقة»): its subject is the company, not a document.
 */
const ABSENCE = [
  /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?(?:لم|لا) (?:تتضمن|يتضمن|تتضمّن|يتضمّن|تذكر|يذكر|تحدد|يحدد|توضح|يوضح|تكشف|يكشف|تقدّم|يقدّم|تقدم|يقدم|تتطرق|يتطرق|تشر|يشر|تُشر|يُشر|تورد|يورد|تتناول|يتناول|تفصّل|يفصّل|تفصل|يفصل|تعرض|يعرض|تتضمنها|يحمل|تحمل)\s+(?:[؀-ۿ]+\s+)?(?:تصريحات|التصريحات|البيان|بيانه|بيانها|بيان|التقرير|تقرير|التقارير|المصادر|المصدر|ما نُشر|ما نشر|الأرقام المنشورة|المعلومات المنشورة|الإعلان|إعلان|الوثيقة|الرواية|الملخص|المادة)/,
  // «يقدّر/يقيس» since 2026-10-24: a paper reading's box closed «فهو لا يقدّر وحده عدد الوظائف المعرضة للزوال» (none in the archive).
  /(?<![\u0620-\u065F\u0670-\u06D3])(?:لا|لن) (?:يكشف|تكشف|يبيّن|يبين|تبيّن|تبين|يوضح|توضح|يحسم|تحسم|يحدد|تحدد|يقول|تقول|يقدّر|يقدر|تقدّر|تقدر|يقيس|تقيس)(?: [؀-ۿ]+){0,2} (?:وحده|وحدها|بمفرده|بمفردها)(?![\u0620-\u065F\u0670-\u06D3])/,
  /(?<![\u0620-\u065F\u0670-\u06D3])(?:وحده|وحدها|بمفرده|بمفردها) (?:لا|لن) (?:يكشف|تكشف|يبيّن|يبين|تبيّن|تبين|يوضح|توضح|يحسم|تحسم|يحدد|تحدد|يقول|تقول|يقدّر|يقدر|تقدّر|تقدر|يقيس|تقيس)(?![\u0620-\u065F\u0670-\u06D3])/,
];
export function absenceNotes(text) {
  return sentencesOf(text).filter((s) => ABSENCE.some((re) => re.test(s)));
}

/**
 * The turns that say what a thing is not (2026-10-31): «لا X، بل Y» in one sentence; a contrast tail «…، لا Y»; a sentence
 * that opens on «لا/ليس»; a bare «لا.» answering a question; «ما الذي لا يقيسه…». Never «لا يزال»، «لا سيما»، «لا بد»،
 * «لا يقل عن»، «لا يتجاوز»، «لا يُستبعد»، «لا يمكن»، «لا يوجد». Each match is returned with a few words around it.
 */
const NOT_EXCEPT = "(?!سيما|سيّما|بد|يزال|تزال|يزالون|يقل|تقل|يتجاوز|تتجاوز|يُستبعد|يستبعد|تُستبعد|يمكن|يُمكن|تستطيع|يستطيع|توجد|يوجد)";
const NEGATIVE_TURNS = [
  new RegExp(`(?:^|[\\s«(])(?:و|ف)?(?:لا|ليس|ليست|لم|لن)\\s${NOT_EXCEPT}[^.؟!\\n]{1,140}?\\s(?:بل|وإنما|إنما)\\s`, "gu"),
  new RegExp(`[،,]\\s*(?:لا|وليس|ليس|لا أن)\\s${NOT_EXCEPT}`, "gu"),
  /(?:^|\n)\s*(?:لا|كلا)[.،]/gu,
  new RegExp(`(?:^|[.؟!:]\\s+|\\n)(?:و|ف)?(?:لا|ليس|ليست)\\s${NOT_EXCEPT}`, "gu"),
  /ما (?:الذي )?لا (?:يقيس|يقول|يعني|يكشف|يظهر|يُظهر|تقيس|تقول|تعني)/gu,
];
export function negativeTurns(text) {
  const t = String(text ?? "");
  return NEGATIVE_TURNS.flatMap((re) => [...t.matchAll(re)].map((m) => t.slice(m.index, m.index + 50).replace(/\s+/g, " ")));
}

/**
 * A paragraph that opens by pointing back at the one before («ولتطوير هذه الحلول، …»، «إلى جانب الأدوات التقنية، …»،
 * «ووضع الوزير ذلك في تصور أوسع»): the bridge a model builds between its notes, which a desk does not write. A
 * paragraph that opens with its own actor, figure or date needs no bridge. Time phrases («هذا العام») are not one.
 */
const BRIDGE_START = /^(?:و|ف)?(?:إلى جانب|فضلاً عن|بالتوازي مع|بعيداً عن|بالإضافة إلى|علاوة على|ومن هنا|من هنا|وانطلاقاً من|انطلاقاً من|وفي ضوء|في ضوء)(?![\u0620-\u065F\u0670-\u06D3])/;
const BACK_POINTER = /(?<![\u0620-\u065F\u0670-\u06D3])(?:هذه|هذا|ذلك|تلك|هذين|هاتين|هؤلاء)(?![\u0620-\u065F\u0670-\u06D3])(?!\s+(?:العام|الشهر|الأسبوع|الربع|السنة|العامين|اليوم|الأسبوعين|الشهرين|الصيف|الشتاء|الخريف|الربيع|المرحلة|الفترة)(?![\u0620-\u065F\u0670-\u06D3]))/;
/** A real contrast with what came before («ورغم هذا الصعود»، «لكن هذا التحسن») is Arabic, not a bridge. */
const CONTRAST_START = /^(?:و|ف)?(?:رغم|برغم|لكن|ولكن|غير أن|إلا أن|بيد أن)(?![\u0620-\u065F\u0670-\u06D3])/;
export function bridgeOpenings(body) {
  return String(body ?? "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p && !p.startsWith("#") && !CONTRAST_START.test(p))
    .filter((p) => {
      if (BRIDGE_START.test(p)) return true;
      // The pointer must sit in the opening (six words, before the first comma); the words after it decide whether
      // it is a time phrase («عبر المضيق هذا الشهر»).
      const words = p.split(/[،,؛.:]/)[0].split(/\s+/);
      const m = words.slice(0, 9).join(" ").match(BACK_POINTER);
      return Boolean(m) && m.index < words.slice(0, 6).join(" ").length;
    })
    .map((p) => p.split(/\s+/).slice(0, 7).join(" "));
}

/**
 * الوصل: Arabic prose is joined. A paragraph that carries on from the one before opens with «و» and its verb («وقال»،
 * «وارتفعت»، «وكانت … قد»، «وفي الربع الثالث») or with «لكن»، «أما … فـ»; a bare opening is for the start of a section and
 * for a real turn. The owner, 2026-11-12: "did the news writing style (eloquence, high quality arabic language) has
 * improved". The grammar had; the prose read as a list of separate statements, the English way. Measured: follow-on
 * paragraphs opening with no connective were 10% of our news before 19 October, 25% in the two weeks after the rule
 * of that day («paragraphs open on their own actor, figure or date», written against filler bridges and obeyed by
 * dropping the «و» too) and 17% since; Asharq Al-Awsat's and Anadolu's economy desks, 16 stories read that day, 7-9%,
 * and no story of theirs at half or more. The first paragraph and one right under a subhead are fresh starts.
 */
const JOINED = /^(?:و|ف(?:قد|إن|ال)|لكن|أما\s|ثم\s|كما\s|إذ\s|بل\s|غير أن|إلا أن|بيد أن|كذلك|في المقابل|مع ذلك|رغم ذلك|لذلك|لهذا|هكذا|إلى ذلك|بدوره|بدورها)/;
export const UNJOINED = { minParagraphs: 4, share: 0.5 };
export function unjoinedParagraphs(body) {
  const follow = [];
  let fresh = true;
  for (const block of String(body ?? "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)) {
    if (block.startsWith("#")) fresh = true;
    else if (!/^[-*|>]/.test(block)) {
      if (!fresh) follow.push(block);
      fresh = false;
    }
  }
  const bare = follow.filter((p) => !JOINED.test(p));
  if (follow.length < UNJOINED.minParagraphs || bare.length / follow.length < UNJOINED.share) return null;
  return { bare: bare.length, of: follow.length, first: bare[0].split(/\s+/).slice(0, 5).join(" ") };
}

/**
 * «المستشار الألماني فريدريش ميرتس قال عند تسلّم التقرير إنه…»: the subject before its verb of saying, the English order.
 * Arabic news puts the verb first («وقال المستشار…»); after «لكن»، «إن»، «أما» the subject rightly leads, and a relative
 * clause («الشركة التي أعلنت…») is no speech. Only a sentence that opens on a definite noun or a title is read, since a
 * first word in «و» may be a word («وزير») or a joint.
 */
const SAID = "(?:قال|قالت|أضاف|أضافت|أوضح|أوضحت|أعلن|أعلنت|أكد|أكدت|أكّد|أكّدت|صرّح|صرّحت|صرح|صرحت|أفاد|أفادت)";
const SUBJECT_OPENS = "(?:ال[\\u0621-\\u064A]+|رئيس|رئيسة|وزير|وزيرة|محافظ|محافظة|مدير|مديرة|كبير|كبيرة|نائب|نائبة|محلل|محللة|محللو|مسؤول|مسؤولة|مسؤولو|مصدر|مصادر)";
const SUBJECT_FIRST = new RegExp(`^${SUBJECT_OPENS}\\s(?:(?!(?:الذي|التي|الذين|اللذين|اللتين|أن|إن|لم|لن|لا|ما|قد|كان|كانت)\\s)[^\\s،.:؛«»]+\\s){1,7}${SAID}\\s`);
export function subjectFirstSpeech(text) {
  return sentencesOf(text).filter((s) => SUBJECT_FIRST.test(s)).map((s) => s.split(/\s+/).slice(0, 7).join(" "));
}

/**
 * A speaker's exhortations told one by one («ودعا… وشدد… وأكد أهمية… وأشاد…»): how a thin event was stretched to
 * the news floor (the Egypt exports story, 2026-10-19: a minister's general remarks at a bell-ringing filled 400 words).
 */
const EXHORTATION = /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?(?:دعا|دعت|يدعو|تدعو|شدد|شددت|شدّد|شدّدت|يشدد|تشدد|أشاد|أشادت|يشيد|تشيد|حث|حثت|حثّ|حثّت|يحث|تحث|ناشد|ناشدت)(?![\u0620-\u065F\u0670-\u06D3])|(?:أكد|أكدت|أكّد|أكّدت|يؤكد|تؤكد)\s+(?:على\s+)?(?:أهمية|ضرورة|حرص|التزام)/;
export function exhortations(text) {
  return sentencesOf(text).filter((s) => EXHORTATION.test(s));
}

/**
 * Arab news outlets as a story names them between «». The desks do not cite one another for public facts, so
 * the checker flags such a tag and the copy desk's guard lets it leave the story: a tag is not a fact.
 */
export const ARAB_OUTLET_NAMES = ["الشرق الأوسط", "الجزيرة", "الجزيرة نت", "العربية", "العربية نت", "سكاي نيوز عربية", "اندبندنت عربية", "البورصة", "بي بي سي عربي", "الشرق بلومبرغ", "العربي الجديد", "الخليج", "الرياض", "جريدة الرياض", "اليوم السابع", "مصراوي", "هسبريس"];

/**
 * Faults only a writer with the sources in hand can mend. Asked to stop comparing two outlets' figures, the copy
 * desk (which sees the draft, not the sources, and must keep every figure) kept both and invented a time for the
 * second set («وعند التسوية»، 2026-09-24). Choosing between sources is the writer's job; the desk is never asked.
 */
export const WRITER_ONLY = /يقارن بين ما أوردته المصادر|^البناء:/;

/**
 * Faults of construction (the owner, 2026-11-11: "check some new articles … if their arabic and journalism style is
 * good or needs improving"). The newest 45 pieces were clean on every word-level check; what read as a machine was how
 * they were built, each a limit the writers' briefs already state and no code held:
 * - a news story chopped under subheads: the schema allows "one or two if the piece is long", and the long stories went
 *   from 0.67 subheads each before 18 October to 2.2 since 1 November: 11 of 100 with four or more, 27 with a subhead over
 *   one short paragraph (a 299-word story under four);
 * - a document read out item by item («جاء في أحد الآراء… وذهب رأي آخر… ودعا رأي ثالث…», fifteen unnamed opinions of
 *   the Bank of Japan's summary in 549 words): one story of 592, from a source added two days before, and every such
 *   summary or set of minutes will read the same;
 * - an analysis that wanders: "at most three subheads" in its schema, yet 4 of the 16 since that rule ran four or five,
 *   and each of the four was a tour of the week's stories (the Saudi ports analysis of 9 November went on to the Suez
 *   Canal and the Gulf railway; the Egyptian gas one to the reserves and a gas discovery); 5 of 29 ledes ran past 75
 *   words where the schema asks for two or three sentences.
 * They are warnings that open with STRUCTURE: the newsroom hands them to the revision (run.mjs), never to the copy
 * desk, whose guard refuses a changed subhead count, and none can reject a piece by itself.
 */
export const STRUCTURE = "البناء:";
export const structural = (warnings) => (warnings ?? []).map(String).filter((w) => w.startsWith(STRUCTURE));
const ITEM_BY_ITEM = new RegExp(`(?<![${AR}])(?:رأي|عضو|مشارك|بند)\\s+(?:آخر|ثالث|رابع|خامس|سادس|غيره)(?![${AR}])|(?<![${AR}])(?:أحد|إحدى)\\s+(?:الآراء|البنود)(?![${AR}])`, "g");
const wordsIn = (text) => String(text ?? "").trim().split(/\s+/).filter(Boolean).length;

/**
 * A table read out in the text (2026-11-11; open since the rule of 2026-10-30 in NEWS_DEPTH, which names it and never held
 * it): a news story whose only readable source is a statistics release or a results statement fills its floor with the
 * release's rows («ارتفعت الواردات من … 4.9% … إلى 62.9 مليار يورو… وزادت الواردات من خارج الاتحاد 3.6% إلى…»). A
 * paragraph is a row read out when it carries five figures or more (a year and a day of the month are not figures) and
 * no cause and no speaker; a story is caught with two such paragraphs making a quarter of its body or more. Calibrated on
 * the 488 long news stories published to 11 November: 36 had two such paragraphs, 24 (4.9%) at a quarter or more, and the
 * eight since 25 October were each a read-out on reading (Germany's and Morocco's trade, Egypt's and Saudi Arabia's
 * budgets, euro-area GDP, the results of Elm, IHC and FAB); those just under the bar (Emaar, Egypt's inflation, the Fed,
 * 13-24%) were sound. The desk notes' tallies could not tell these stories from sound ones (NEWS_MIN_EXPLAINING passed
 * the German story), so the check reads the written text, and the newsroom lets the revision run such a story short when
 * what is left cannot carry a developed report (run.mjs, READOUT).
 */
const READOUT_MONTHS = "يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر";
const READOUT_SPEAKER = new RegExp(`(?<![${AR}])(?:و|ف)?(?:قال|قالت|أضاف|أضافت|أوضح|أوضحت|صرّ?ح|صرّ?حت|ذكر|ذكرت|أكّ?د|أكّ?دت|أشار|أشارت|يرى|ترى|رأى|رأت|توقّ?ع|توقّ?عت|يتوقع|تتوقع|حذّ?ر|حذّ?رت|عزا|عزت|أرجع|أرجعت|نقلت|اعتبر|اعتبرت|أفاد|أفادت|كتب|كتبت|بحسب|حسب|وفق|وفقاً)(?![${AR}])`);
const READOUT_CAUSE = new RegExp(`(?<![${AR}])(?:و|ف)?(?:بسبب|نتيجة|جراء|جرّاء|بفعل|بدعم|مدعوم(?:اً|ة|ا)?|مدفوع(?:اً|ة|ا)?|بفضل|لأن|لأنّ|إذ|بعدما|بعد أن|على خلفية|وسط|في ظل|نظراً|يعود|تعود|يرجع|ترجع|نتج|نتجت|أدى|أدت|دفع|دفعت|ساهم|ساهمت|أسهم|أسهمت|انعكس|انعكست|بضغط|تحت ضغط|مع (?:ارتفاع|تراجع|انخفاض|صعود|هبوط|زيادة|تسارع|تباطؤ|تحسن|استمرار|عودة|توقف|تعطل)|عقب|إثر|ما (?:أدى|دفع|رفع|خفض)|مما)(?![${AR}])`);
/** The figures of a paragraph, years and the day of a month left out. */
export function figureCount(text) {
  const t = normalizeDigits(String(text ?? "")).replace(new RegExp(`\\d{1,2}\\s+(?:${READOUT_MONTHS})`, "g"), " ");
  return (t.match(/\d[\d.,]*\d|\d/g) ?? []).filter((n) => !/^(?:19|20)\d{2}$/.test(n)).length;
}
/** The body's paragraphs that read a table out, and the share of the body's words they make. */
export function tableReadout(body) {
  const paras = String(body ?? "").split(/\n{2,}/).map((p) => p.trim()).filter((p) => p && !/^##\s/.test(p) && !/^[-*|]/.test(p));
  const total = paras.reduce((n, p) => n + wordsIn(p), 0);
  const rows = paras.filter((p) => figureCount(p) >= 5 && !READOUT_CAUSE.test(p) && !READOUT_SPEAKER.test(p));
  const rowWords = rows.reduce((n, p) => n + wordsIn(p), 0);
  const share = total ? rowWords / total : 0;
  return { rows, rowWords, share, caught: rows.length >= 2 && share >= 0.25 };
}
/**
 * The words a story would keep once its rows give way to the two or three sentences that say what the table shows
 * (READOUT_SUMMARY_WORDS). The newsroom decides from this, in code, whether the revision is long or short: offered the
 * choice, the reviser kept the 300-word floor both times by padding to it (a dry run of 2026-11-12: the German trade story
 * came back at 309 and 301 words, the second with Destatis's method note put back in).
 */
export const READOUT_SUMMARY_WORDS = 40;
export function wordsWithoutRows({ lede, body }) {
  return wordsIn(lede) + wordsIn(String(body ?? "").replace(/^##\s.*$/gm, "")) - tableReadout(body).rowWords + READOUT_SUMMARY_WORDS;
}
/** How the read-out finding opens: the newsroom finds it by this (run.mjs). */
export const READOUT = `${STRUCTURE} المتن يسرد صفوف جدول`;
/**
 * Where a long story carrying the read-out finding goes (run.mjs, at the revision and again at the mend): `send` the
 * finding, revised `short` when about `left` words would remain without the rows (under `floor`) and the day has `room`
 * for a short story; with no room, the finding goes only when the rows can go without taking the story under the floor,
 * and is otherwise `withheld` (the story revised as before, its rows kept).
 */
export function readoutRoute(draft, warnings, { floor, room }) {
  if (!(warnings ?? []).some((w) => String(w).startsWith(READOUT))) return { send: false, short: false, withheld: false, left: 0 };
  const left = wordsWithoutRows(draft);
  const short = left < floor && room;
  const send = left >= floor || short;
  return { send, short, withheld: !send, left };
}

/**
 * A long story the desk could not keep over the floor (2026-12-29): with what repeats cut, its body came to fewer words
 * than a developed report and was refused, so the padding stayed. Egypt's factory output of 28 December: 16 facts, the
 * desk's text 289 words, refused twice; the revision filled the floor with sums on the figures it had, and the critic gave
 * 7 twice, naming the filler. Its revision is then the short story's, as after a table read out (readoutRoute()), and only
 * where the story is going to a revision anyway: one the critic passes as it stands goes out as it stands.
 */
export const thinRoute = ({ thin, floor, room, short }) => Boolean(!short && room && thin && thin < floor);

/**
 * An essay chopped into statements (2026-12-24; the owner, on the Coase piece of «الفكر الاقتصادي»: "feels machine written").
 * Counted against 20 columns of الشرق الأوسط and 7 Arabic essays of the IMF's «التمويل والتنمية»: short sentences are no
 * fault (18% and 22% of theirs run to 12 words or fewer), the missing long ones are. Sentences of 25 words or more, which
 * carry a thought with its reason, are 56% and 25% of theirs and 15% of that piece's; sentences opening on a condition
 * 0% and 0%, and 12% of its. The copy desk joins what it can; the reviser is sent it too.
 *
 * Read for the explainers and the analyses too since 2026-12-25 (the owner: "Fix them too"), at the same bar: none of 12
 * explainers and analyses of the Arabic desks read that day falls under it (their middle one has 60%, the lowest of the
 * seven on economics 20%), 13 of our 99 before 22 December did, and 10 of the 12 since.
 */
export const PROSE = "النثر:";
export const PROSE_LONG = { words: 25, share: 0.2 };
export const PROSE_CONDITIONS = { count: 4, share: 0.08 };
export function choppedProse(body) {
  const sentences = sentencesOf(String(body ?? "").replace(/^##\s.*$/gm, ""));
  if (sentences.length < 12) return [];
  const size = (s) => s.split(/\s+/).length;
  const long = sentences.filter((s) => size(s) >= PROSE_LONG.words).length;
  // An invented example keeps its conditions in front («ولو باع السند…»), which is how the checks know its amounts from
  // reported ones (verify.mjs exampleIn): its paragraph and the one after it are left out of the count.
  const lines = String(body ?? "").split("\n").filter((line) => line.trim());
  const its = lines.map((line) => NAMED_EXAMPLE.test(line));
  const conditions = lines.flatMap((line, i) => (/^##\s/.test(line) || its[i] || its[i - 1] ? [] : sentencesOf(line))).filter((s) => CONDITION_OPENER.test(s));
  const out = [];
  if (long / sentences.length < PROSE_LONG.share) out.push(`${PROSE} مقطّع إلى جمل متجاورة: ${long} من ${sentences.length} جملة فقط تبلغ ${PROSE_LONG.words} كلمة أو تزيد، وهي في مقالات الصحف العربية وشروحها أكثر من ثلث الجمل؛ صِل الجمل المتتالية التي تحمل فكرة واحدة بسببها أو شرطها أو نتيجتها («لأن»، «حتى»، «بعد أن»، «الذي»، «غير أن») في جملة لا تتجاوز 45 كلمة، وأبقِ القصيرة حيث تحسم الفكرة، ولا تحذف حقيقة ولا تضف كلاماً لتطويل الجملة.`);
  if (conditions.length >= PROSE_CONDITIONS.count && conditions.length / sentences.length >= PROSE_CONDITIONS.share) out.push(`${PROSE} ${conditions.length} جمل تبدأ بشرط («${conditions[0].split(/\s+/).slice(0, 5).join(" ")}…»)، فيُقرأ النص برهاناً يُحلّ خطوة خطوة؛ أدخل الشرط في الجملة التي يحكمها، أو قل ما وقع في القصة بدل ما قد يقع، واترك جمل المثال المفترض كما هي.`);
  return out;
}

/** The most words a lesson runs, lede and body (its brief asks for 400-600; structureFaults()). */
export const LESSON_MAX_WORDS = 650;
/** An analysis's (its brief asks for 500-700). */
export const ANALYSIS_MAX_WORDS = 780;
/** A word's root, near enough to tell whether two sentences speak of one thing. */
const rootOf = (w) => w.replace(/^[وفبلك](?=.{4})/, "").replace(/(?:ها|هم|ات|ون|ين|ان|ية|ة|ه|ي)$/, "").slice(0, 4);
export const rootsOf = (text) => new Set(contentWords(text).map(rootOf));
const ASKING = /^(?:لماذ|كيف|ماذا|متى|أين|هل|كم)/;

/**
 * A published news headline an analysis's headline says again, or null: half the words of the shorter, five or more. Over
 * the 24 analyses since 30 October it finds four, each the news story of the day before; at four words it also paired Saudi
 * Arabia's oil revenue with a software company's profit.
 */
export function titleEcho(title, newsTitles) {
  const mine = rootsOf(title);
  let best = null;
  for (const t of newsTitles ?? []) {
    const theirs = rootsOf(t);
    const shared = [...mine].filter((w) => theirs.has(w)).length;
    const share = shared / Math.max(1, Math.min(mine.size, theirs.size));
    if (shared >= 5 && share >= 0.5 && (!best || share > best.share)) best = { t, share };
  }
  return best?.t ?? null;
}

/** A size said in words: «عُشر قيمة بضاعته», «ضعفي ما كان» answer «كم» as a figure does. */
const SIZE_WORD = /(?<![\p{L}\p{M}])(?:و|ف|ب|ل|ك)?(?:ال)?(?:نصف|ثلث|ثلثا|ثلثي|ثلثَي|ربع|خُمس|خمس|خُمسي|سدس|سُدس|ثُمن|عُشر|عشر|ضعف|ضعفا|ضعفي|ضعفَي|ضعفين|أضعاف|مثلي|مثلَي|أمثال)(?![\p{L}\p{M}])/u;

/**
 * How a lesson is built (2026-12-22; the owner: "was it too wordy?", and of the lesson of 17 December, "says too little or just
 * recites news again"). Measured over the 34 since 23 October: 470 words in the middle one before the textbook rebuild of
 * 8 November, 740 after it; 9 of the 11 sections of 17-20 December opened on a question; and a last paragraph that shares at
 * most one word with the headline, 10 of the 30 newest, in seven of the ten read stopped on an analyst, a tanker fire or a
 * release calendar where the answer should stand (Iran's «فكم هوى نفطها؟» among them). An idea piece keeps its own length.
 */
function lessonFaults({ title, lede, body, idea }) {
  const found = [];
  const blocks = body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const paras = blocks.filter((p) => !/^#/.test(p));
  const total = wordsIn(lede) + paras.reduce((n, p) => n + wordsIn(p), 0);
  if (!idea && total > LESSON_MAX_WORDS) found.push(`${STRUCTURE} الشرح ${total} كلمة وحدّه 600؛ احذف ما لا يحتاجه الجواب: تعريف لا يستعمله، وطريقة قياس لا يقوم عليها، وحدود التشبيه، ومثال ثانٍ على الفكرة نفسها، وتحفظ على رقم من أرقامنا، وفقرة من الخبر. احذف الجملة ولا تختصرها، وأبقِ الخطوة التي تصل السبب بالنتيجة.`);
  const openers = blocks.filter((p, i) => !/^#/.test(p) && (i === 0 || /^#/.test(blocks[i - 1])) && /؟/.test(p.split(/(?<=[.؟!])\s+/).slice(0, 2).join(" ")));
  if (openers.length >= 2) found.push(`${STRUCTURE} ${openers.length} أقسام تبدأ بسؤال («${openers[0].split(/\s+/).slice(0, 7).join(" ")}…»)، فيُقرأ الشرح قائمة أسئلة وأجوبة؛ ابدأ كل قسم بجملة تكمل ما قبلها وتحمل جوابه، ولا يبقَ في المتن كله أكثر من سؤال واحد.`);
  const last = paras.at(-1) ?? "";
  const asked = [...rootsOf(title)].filter((w) => !ASKING.test(w));
  const met = asked.filter((w) => rootsOf(last).has(w)).length;
  const size = /(?<![\p{L}\p{M}])(?:و|ف)?كم(?![\p{L}\p{M}])/u.test(title);
  if (last && asked.length >= 5 && (met <= 1 || (size && !/\d/.test(normalizeDigits(last)) && !SIZE_WORD.test(last)))) found.push(`${STRUCTURE} الفقرة الأخيرة («${last.split(/\s+/).slice(0, 8).join(" ")}…») لا تجيب عن سؤال العنوان؛ اختم بجوابه في جملتين أو ثلاث بكلمات السؤال نفسها${size ? "، ومعه الرقم الذي يسأل عنه وما يقوم عليه من افتراض" : ""}، ولا يأتِ بعده رأي ولا موعد ولا خبر.`);
  return found;
}

/**
 * An analysis made of guesses (2026-12-23): more than one hedge in a hundred words, or a section of three sentences or more
 * opening on a condition («إذا رُبطت… وإذا رُبطت… أما إذا بقيت…»). Of the 45 published it finds the first in 15 and the second in
 * 5, that night's among them; of 432 long pieces of the Arabic desks read since September, the first in 6 and the second in none.
 * The way out is said, since the cheap one, a guess rewritten as a fact, is worse than the fault.
 */
// «وقد نما»، «فقد تراجع»، «قد تجاوزت» tell what happened: only a verb in the present is a guess, and one opening on تـ is that
// unless it is a past form (تفعّل، تفاعل، or a feminine ending); where the letters serve both («تحدث»), it is not counted.
const GUESS = /(?<![\p{L}\p{M}])(?:و|ف)?(?:قد(?= (?:ي|ت(?!\p{L}*ت(?!\p{L})|(?:راجع|جاوز|قلص|باطأ|سارع|ضاعف|صاعد|وسع|وقف|وقع|عهد|أخر|أثر|بين|حسن|حول|غير|عافى|زايد|مكن|أسس|فاقم|ضمن|أرجح|قدم|علق|عرض|لقى|سلم|جدد|ولى|حدث|كرر|حقق|فوق|خلى|بنى|طور|عثر|شكل|راكم|داول|دهور|خطى|صدر|جمع|حرك|عزز|وصل|زامن|فاوت|نوع|ركز|دخل|سبب|دفق|فق|م)(?:وا|ا)?(?!\p{L}))))|ربما|يرجح|الأرجح|(?:من )?المرجح|يحتمل|(?:من )?المحتمل|يبدو)(?![\p{L}\p{M}])/gu;
const CONDITION_OPENER = /^(?:و|ف)?(?:أما )?(?:إذا|إن(?= (?:كان|كانت|لم|بقي|بقيت|ارتفع|ارتفعت|هبط|هبطت|زاد|زادت|بلغ|بلغت|تكرر|تكررت|تقارب|استمر|استمرت|عاد|عادت|طال|طالت|صح|نجح|نجحت|تعذر)(?!\p{L}))|لو)(?![\p{L}\p{M}])/u;
function guesswork(text, total) {
  const plain = text.replace(/إذ(?:اً|ًا)/g, "إذن").replace(/إنّ/g, "أن").replace(/[\u064B-\u0652]/g, "");
  const guesses = plain.match(GUESS) ?? [];
  const forks = Math.max(0, ...plain.split(/^##\s.*$/m).map((s) => sentencesOf(s).filter((q) => CONDITION_OPENER.test(q)).length));
  const out = [];
  if (guesses.length >= 6 && guesses.length / total > 0.01) out.push(`${STRUCTURE} ${guesses.length} عبارات ترجيح («قد»، «ربما»، «يُرجَّح») في ${total} كلمة، فالحجة قائمة على الظن لا على الأرقام؛ احذف كل جملة لا تقول إلا ما قد يحدث، وضع مكان الباقي رقماً أو واقعة من القصص تُظهره. لا تحوّل ترجيحاً إلى جزم، وإن قصر التحليل فهو أفضل.`);
  if (forks >= 3) out.push(`${STRUCTURE} قسم من ${forks} جمل تبدأ بشرط («إذا… وإذا… أما إذا…»)، وهو تعداد احتمالات لا خطوة في الحجة؛ أبقِ الاحتمال الذي تسنده القصص في جملة واحدة مع ما يتوقف عليه، واحذف البقية وعنوانها.`);
  return out;
}

function structureFaults({ kind, title = "", lede, body, idea = false, roundup = false }) {
  const found = [];
  if (kind === "explainer") return lessonFaults({ title, lede, body, idea });
  const heads = [...body.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1].trim());
  const ledeWords = wordsIn(lede);
  if (kind === "news") {
    if (heads.length) {
      const total = ledeWords + wordsIn(body.replace(/^##\s.*$/gm, ""));
      const sections = body.split(/^##\s.*$/m).slice(1).map(wordsIn);
      const thin = sections.findIndex((w) => w < 60);
      // One subhead for every 150 words at the very most, three in all, and none over a section under 60 words: at 170
      // words a head the check fired on 47 of the 100 long stories since 1 November, sound two-section stories among them.
      if (heads.length > Math.min(3, Math.floor(total / 150)) || thin >= 0) {
        found.push(`${STRUCTURE} ${heads.length} عناوين فرعية في ${total} كلمة${thin >= 0 ? `، وتحت «${heads[thin]}» فقرة قصيرة واحدة` : ""}؛ العنوان الفرعي يعلو قسماً من فقرتين أو أكثر في خبر طويل، بنحو عنوان لكل 200 كلمة وثلاثة على الأكثر. ادمج كل قسم قصير في الذي يتصل به، وسمِّ ما يبقى بما تقوله فقراته كلها، أو احذف العناوين إن قصر الخبر.`);
      }
    }
    const items = `${lede}\n${body}`.match(ITEM_BY_ITEM) ?? [];
    if (items.length >= 5) found.push(`${STRUCTURE} الخبر يسرد بنود الوثيقة واحداً واحداً («${[...new Set(items)].slice(0, 2).join("»، «")}»… ${items.length} مرات)؛ اجمعها بحسب ما تقوله: كم منها في كل اتجاه كما تعدّها المصادر، وأقوى ما في كل اتجاه في جملة أو جملتين، وما يعنيه ميزانها للقرار المقبل إن قالته المصادر، واحذف ما يكرر غيره.`);
  }
  // A reading too since 2026-12-16: one of a Fed note on Europe's gas carried 36 figures (years apart) in 678 words, three of
  // its paragraphs rows of the note's tables, 37% of the body; none of the 11 published readings is caught (1 to 20
  // figures each, at most 14% of a body in such rows).
  if (kind === "news" || kind === "paper") {
    const readout = tableReadout(body);
    if (readout.caught) found.push(`${READOUT} المصدر رقماً رقماً: ${readout.rows.length} فقرات في كل منها خمسة أرقام أو أكثر بلا سبب ولا متحدث، ${Math.round(readout.share * 100)}% من المتن (أولها يبدأ «${readout.rows[0].split(/\s+/).slice(0, 6).join(" ")}…»)؛ النص يقول ما يُظهره الجدول في جملتين أو ثلاث: الأكبر، والشاذ، والتحول، والمقارنة التي تغيّر قراءة الرقم الرئيسي، ويترك الصفوف للجدول أو الرسم. لا يبقى صف لبلوغ عدد الكلمات.`);
  }
  // The week's review is read as an analysis is, but it tells many events under its own three heads: the rules of one
  // argument's size and opening are not its (2026-12-23, a review told its limit was an analysis's 700 words).
  if (kind === "analysis" && roundup) found.push(...guesswork(`${lede}\n\n${body}`, ledeWords + wordsIn(body.replace(/^##\s.*$/gm, ""))));
  if (kind === "analysis" && !roundup) {
    if (heads.length > 3) found.push(`${STRUCTURE} ${heads.length} عناوين فرعية، والتحليل حجة واحدة من ثلاث خطوات على الأكثر؛ القسم الذي يروي خبراً آخر من أخبار الأسبوع وليس خطوة في حجة العنوان يُحذف، ويبقى من وقائعه ما تحتاجه الحجة في جملة حيث تحتاجه.`);
    const total = ledeWords + wordsIn(body.replace(/^##\s.*$/gm, ""));
    if (total > ANALYSIS_MAX_WORDS) found.push(`${STRUCTURE} التحليل ${total} كلمة وحدّه 700؛ احذف ما لا يخطو بالحجة إلى عنوانها: تفصيل من خبر منشور، أو قول ثانٍ في المعنى نفسه، أو خلفية يعرفها من قرأ الخبر.`);
    found.push(...guesswork(`${lede}\n\n${body}`, total));
    // An opening of the week's facts that leaves the argument to be guessed (2026-12-23): of the 47 read, 5 share a third of the
    // headline's words or less with it («وقّعت زين سورية رخصة… وجاء التوقيع بعد هبوط الدولار» under «صعود الليرة يرفع إيرادات زين
    // وكلفة إنفاقها»), and four of them say no argument at all.
    const claim = [...rootsOf(title)];
    const told = rootsOf(lede);
    if (claim.length >= 6 && claim.filter((w) => told.has(w)).length <= claim.length / 3) found.push(`${STRUCTURE} مقدمة التحليل تنقل وقائع الأسبوع ولا تقول ما وجده التحليل؛ أبقِ منها واقعة واحدة، واجعل جملتها الأخيرة حجة العنوان بكلمات عادية: من يربح أو يدفع، وكم أو لماذا.`);
    if (ledeWords > 75) found.push(`${STRUCTURE} مقدمة التحليل ${ledeWords} كلمة؛ هي جملتان أو ثلاث بأقل من 60 كلمة تقول الحجة مسنودة بواقعتها الأولى، وما زاد ينتقل إلى أول المتن.`);
  }
  // A reading opens on what was found (PAPER_CREDIT, write.mjs): all 11 published to November printed their authors' names in
  // two scripts in the lede, 6 of them before the finding, and 6 of those ledes ran to 63 words or more.
  if (kind === "paper") {
    const named = lede.match(/\(\p{Lu}[\p{L}\p{M}.'’-]*(?:\s+[\p{L}\p{M}.'’-]+){1,4}\)/u);
    if (named || ledeWords > 60) {
      found.push(`${STRUCTURE} مقدمة القراءة ${[named ? `تحمل أسماء الباحثين بالعربية واللاتينية («${named[0]}»)` : "", ledeWords > 60 ? `تبلغ ${ledeWords} كلمة` : ""].filter(Boolean).join(" و")}؛ اجعلها النتيجة وحدها في نحو 40 كلمة، والباحثون فيها عدد وجهة، وانقل أسماءهم جميعاً بأصلها اللاتيني إلى أول فقرة بعدها، في جملة تقول ما تتبّعوه أو قاسوه، ولا تحذف اسماً ولا تُعد جهة ذكرتها المقدمة.`);
    }
  }
  return found;
}

/** What «لماذا يهمّ» must never say: the region as a formula, the reader addressed, a chain of maybes. */
const BOX_BANNED = /القارئ العربي|للقارئ العربي|للمواطنين العرب|(?<![\u0620-\u065F\u0670-\u06D3])يجب على|بما في ذلك الشرق الأوسط|المنطقة العربية الأوسع|ما قد يعيد تشكيل/g;
const BOX_OPENER = /^(?:و|ف)?(?:يعكس|تعكس|يمثل|تمثل|يُمثّل|يُعدّ|يعد|تعد|تُعد|يُعد)(?![\u0620-\u065F\u0670-\u06D3])/;
/**
 * A box that takes its inference back or argues against a claim nobody made: the Fed story of 2026-10-28 closed
 * «…سيحدد ثمن كل منهما، من دون أن يحسم وحده اتجاه القرار», and five more of the published boxes say what a thing does
 * not do «وحده» («لا يضمن وحده»، «وحده لا يحدد»). Six of some 300 boxes, every one this construction; a warning, since
 * the copy desk can say the limit as what does decide without touching a fact.
 */
// Since 2026-10-29 also the contrast with a claim nobody made, «، لا بـ…» («يتحدد صفقة بصفقة، لا بإعلان التأسيس»،
// «لا بزخم يوم الإدراج»، «لا بنمو الأرباح وحده»): the same correction of no one, said without «وحده».
const BOX_TAKEBACK = new RegExp(`(?:(?:من\\s+)?دون أن|(?<![${AR}])(?:لا|لن)) (?:ي|ت)[${AR}]+(?: [${AR}]+){0,2} (?:وحده|وحدها|بمفرده|بمفردها)(?![${AR}])|(?<![${AR}])(?:وحده|وحدها|بمفرده|بمفردها) (?:لا|لن) (?:ي|ت)[${AR}]+|،\\s*لا ب(?!د(?![${AR}])|ل(?![${AR}]))[${AR}]+(?: [${AR}]+){0,4}`);

const SENTENCE_SPLIT = /[.؟!]\s+|\n+/;

/** The English of a research paper carried into its reading (see styleIssues, kind "paper"). */
const PAPER_ENGLISH = [
  { re: /(?<![\p{L}\p{M}])(?:و|ف)?(?:تجد|وجدت|يجد|وجد|تنطلق|انطلقت)\s+(?:الورقة|الدراسة|البحث|المذكرة)(?![\p{L}\p{M}])/gu, fix: "الجملة عن الورقة لا عمّا وجدته (the paper finds)؛ اكتب ما وُجد، والدراسة إسناد: «وخلص الباحثون إلى أن»، «وبحسب الدراسة»" },
  { re: /(?<![\p{L}\p{M}])(?:و|ف|ب|ل)?قابلية\s+ال[\p{L}\p{M}]+/gu, fix: "اسم منحوت من الإنجليزية (-ability)؛ قل ما يعنيه («المهام التي يمكن تفويضها»)" },
  { re: /(?<![\p{L}\p{M}])بأن جعل(?![\p{L}\p{M}])/gu, fix: "ترجمة لـ by having؛ «كلّف … بـ» أو جملة بفعلها" },
  { re: /(?<![\p{L}\p{M}])(?:مقيّ?مون|مقيّ?مين)\s+بشري(?:ون|ين)(?![\p{L}\p{M}])|(?<![\p{L}\p{M}])تقييم(?:ات)?\s+بشري(?:ة)?(?![\p{L}\p{M}])/gu, fix: "ترجمة لـ human raters؛ «أشخاص»، أو «خبراء» إن وصفتهم الورقة بذلك" },
  { re: /(?<![\p{L}\p{M}])سقف(?:اً|ا)?\s+أعلى(?![\p{L}\p{M}])/gu, fix: "ترجمة لـ upper bound؛ «حدّ أقصى»" },
  { re: /،\s*(?:مقيساً|مقيسة|مقاساً|مقاسة|مقيسا|مقاسا)\s+ب/gu, fix: "جملة اعتراضية على الطريقة الإنجليزية (, measured by …,)؛ اجعلها جملة مستقلة" },
  { re: /(?<![\p{L}\p{M}])إضافة\s+(?:المؤشر|مؤشره|مؤشرهما|مؤشرهم|الورقة|الدراسة|البحث)(?![\p{L}\p{M}])/gu, fix: "ترجمة لـ contribution؛ «ما يضيفه المؤشر»" },
  { re: /(?<![\p{L}\p{M}])(?:سجّ?لها|سجّ?لهما|سجّ?له|سجّ?لاها|المسجّ?لة|المسجّ?ل)\s+(?:مسبقاً|مسبقا|سلفاً|سلفا)(?![\p{L}\p{M}])/gu, fix: "ترجمة لـ preregistered؛ «حدّدها قبل أن يبدأ»" },
  { re: /(?<![\d.,])\d+\.0(?!\d)\s?%/gu, fix: "صفر عشري لا يقرؤه أحد؛ «31%» لا «31.0%»" },
];
const sentencesOf = (text) => String(text ?? "").split(SENTENCE_SPLIT).map((s) => s.trim()).filter((s) => s.split(/\s+/).length >= 3);
/** A sentence that opens by pointing back at a figure: «لكن هذا الرقم…»، «وهذه النسبة…». */
const BACK_REFERENCE = new RegExp(`^(?:(?:لكن|ولكن|غير أن|إلا أن|و|ف)\\s*)?(?:هذا|هذه)\\s+(?:الرقم|النسبة|المعدل|المستوى|التراجع|الارتفاع|الانكماش|النمو|الزيادة|الانخفاض|السعر)(?![${AR}])`);

/**
 * The joints that stitch a second event into a news story (ONE STORY, in styleIssues below; shared with the last cut,
 * lib/verify.mjs cutToSources). Letters only as edges: the Arabic comma that follows the joint («وفي التاريخ نفسه،») is
 * in the same Unicode block.
 */
export const STITCH = /(?<![ء-ٟٮ-ۓۺ-ۿ])(?:و|ف)?(?:في تطور منفصل|في سياق منفصل|في سياق آخر|في مجال آخر|على صعيد آخر|على صعيد منفصل|في شأن آخر|في خبر آخر|في تطور آخر|في أخبار أخرى|في ملف آخر|في التاريخ نفسه)(?![ء-ٟٮ-ۓۺ-ۿ])/;

const STOP = new Set(["في", "من", "إلى", "الى", "على", "عن", "مع", "بعد", "قبل", "أن", "إن", "التي", "الذي", "الذين", "هذا", "هذه", "ذلك", "تلك", "كان", "كانت", "قد", "ما", "لا", "لم", "لن", "أو", "ثم", "كما", "بين", "حتى", "منذ", "خلال", "عند", "وفق", "وفقاً", "بحسب", "حسب", "نحو", "أي", "كل", "بعض", "غير", "أكثر", "أقل", "إذ", "فيما", "بينما", "مما", "حيث", "قال", "قالت", "إنه", "إنها", "أنه", "أنها", "هو", "هي", "هم", "لها", "له", "بها", "به", "فيه", "فيها", "منه", "منها", "عليه", "عليها", "اليوم", "أيضاً"]);
/** The content words of a text, the joining letters and the article stripped, for measuring repetition. */
export function contentWords(text) {
  // Arabic letters and marks only: the Arabic comma, semicolon and question mark (U+060C, U+061B, U+061F)
  // sit inside the Arabic block, and a word read with its comma («البنك،») would not match itself.
  return (String(text ?? "").match(/[ء-يً-ْٰ-ۓ]+/g) ?? [])
    .map((w) => w.replace(/[ً-ْ]/g, "").replace(/^(?:وال|بال|فال|كال|لل|ال)/, ""))
    .map((w) => (w.length > 4 && /^[وف]/.test(w) ? w.slice(1) : w))
    .filter((w) => w.length >= 3 && !STOP.has(w));
}
/** The figures of a text as the copy desk's guard reads them: digits, thousands separators dropped. */
export function figuresOf(text) {
  const t = normalizeDigits(String(text ?? "")).replace(/٬/g, ",").replace(/٫/g, ".");
  return (t.match(/\d[\d.,]*\d|\d/g) ?? []).map((n) => n.replace(/[.,]+$/, "").replace(/,(?=\d{3}(?!\d))/g, ""));
}
/** The share of a text's content words that another text already carries. */
function covered(words, seen) {
  return words.length ? words.filter((w) => seen.has(w)).length / words.length : 0;
}
/** Word 4-grams, for telling a recap from a new sentence. */
function grams(words, n = 4) {
  const out = new Set();
  for (let i = 0; i + n <= words.length; i++) out.add(words.slice(i, i + n).join(" "));
  return out;
}
/**
 * The first run of `n` words two of the fields share word for word (subheads aside, marks and the hamza's forms folded):
 * { fields: [the two names], words } or null. `fields` is a list of [name, text].
 */
function sharedRun(fields, n) {
  const words = (t) => String(t ?? "").replace(/^#.*$/gm, " ").replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").match(/[\p{L}\p{N}%]+(?:\.\d+)?/gu) ?? [];
  const runs = fields.map(([name, text]) => [name, grams(words(text), n)]);
  for (let i = 0; i < runs.length; i++) {
    for (let j = i + 1; j < runs.length; j++) {
      for (const g of runs[i][1]) if (runs[j][1].has(g)) return { fields: [runs[i][0], runs[j][0]], words: g };
    }
  }
  return null;
}

/** The counted nouns whose number the desks keep: 3 to 10 take the plural, 11 to 99 and decimals the singular. */
const COUNTED = [["مليار", "مليارات"], ["مليون", "ملايين"], ["ألف", "آلاف"], ["دولار", "دولارات"]];
function agreementSlips(text) {
  const slips = [];
  const forms = COUNTED.flat().join("|");
  for (const m of normalizeDigits(String(text ?? "")).matchAll(new RegExp(`(?<![\\d.,])(\\d[\\d,]*(?:\\.\\d+)?)\\s+(${forms})(?![${AR}])`, "g"))) {
    const [raw, num, noun] = m;
    const plural = COUNTED.some(([, p]) => p === noun);
    if (num.includes(".")) {
      if (plural) slips.push(raw);
      continue;
    }
    const n = Number(num.replace(/,/g, ""));
    const r = n % 100;
    if (r >= 3 && r <= 10 && !plural) slips.push(raw);
    else if ((r >= 11 || (r === 0 && n >= 100)) && plural) slips.push(raw);
  }
  return slips;
}

/**
 * A dual subject before its verb takes a dual verb: «اثنتان من السفن عبرتا»، «الشركتان أعلنتا». The first
 * في العمق piece printed «واثنتان فقط من السفن السبع عبرت» (the owner caught it, 2026-09-24); a scan of
 * every published story found no other. Read: the numeral (with «فقط» and a «من…» phrase of up to three
 * words), or a dual noun in «ـتان» directly before the verb, then a feminine singular past verb (ending in
 * «ت», not «ات» or «تا»).
 */
const DUAL_BEFORE_VERB = [
  /(?<![\p{L}\p{M}])[وف]?(?:اثنتان|اثنان)(?: فقط)?(?: من(?: [\p{L}\p{M}]+){1,3}?)? ([\p{L}\p{M}]+(?<!ا)ت)(?![\p{L}\p{M}])/gu,
  /(?<![\p{L}\p{M}])[وف]?(?:ال)?\p{L}{2,}تان ([\p{L}\p{M}]+(?<!ا)ت)(?![\p{L}\p{M}])/gu,
];
function dualSlips(text) {
  return DUAL_BEFORE_VERB.flatMap((re) => [...String(text ?? "").matchAll(re)].map((m) => m[0].trim()));
}

/**
 * A woman named by a family name that is also a man's given name, alone (the owner, 2026-11-01, on «وقالت يوسف» for
 * Nahed Youssef, head of Egypt's Industrial Development Authority: "treating a masculine name as feminine"). It is the
 * English wires' "Youssef said": that story's English source wrote "Youssef added", its Arabic one «وأوضحت ناهد يوسف».
 * Two readings. A woman introduced by her full name (a feminine verb right before it, a feminine title before it with
 * only the title's own words between, a feminine title or «التي» right after it, or a feminine title right before the
 * family name) whose family name later follows a feminine verb, or «بحسب»/«حسب»/«وفق» before a comma or a particle,
 * alone. And a feminine verb of saying right before such a name that stands alone, introduced or not. A woman's first
 * name is never one of these names, so «قالت الهيئة إن محمد يوسف…» introduces no one. Returns [{ surname, name, at }].
 * Over the 472 pieces then published it found the two that did it (Nahed Youssef three times, Mary Salem once).
 */
const MAN_GIVEN = [
  "يوسف", "محمد", "أحمد", "محمود", "علي", "حسن", "حسين", "إبراهيم", "مصطفى", "خالد", "عمر", "عثمان", "سعيد", "سامي", "كمال",
  "فريد", "جمال", "عادل", "سمير", "طارق", "هشام", "شريف", "أشرف", "أيمن", "وليد", "ياسر", "ماهر", "رامي", "فؤاد", "منصور",
  "صالح", "سالم", "فهمي", "لطفي", "رشدي", "شوقي", "حمدي", "فتحي", "مجدي", "حلمي", "زكي", "رمزي", "نبيل", "عاطف", "عصام",
  "عماد", "رضا", "صلاح", "سليمان", "إسماعيل", "موسى", "عيسى", "يحيى", "زكريا", "رمضان", "حامد", "راشد", "ناصر", "فيصل",
  "فهد", "ماجد", "منير", "بشير", "جابر", "عزت", "رأفت", "مدحت", "ممدوح", "عوض", "غانم", "مراد", "توفيق", "رشيد", "حسني",
  "مختار", "خليل", "سليم", "جورج", "ميشال", "إلياس", "حنا", "بطرس", "جرجس", "نجيب", "شكري", "عزيز", "وديع", "جبران",
].join("|") + "|عبد ?ال[\\p{L}\\p{M}]+";
const LETTER = "[\\p{L}\\p{M}]";
const SHE_SAYS = "(?:قالت|أضافت|أوضحت|أكدت|ذكرت|دعت|أشارت|رأت|ترى|توقعت|تتوقع|حذرت|لفتت|شددت|طالبت|أعلنت|كشفت|بيّنت|بينت|تابعت|اعتبرت|نبهت|أفادت|صرحت|تقول|أردفت|ختمت|اختتمت)";
const HER_TITLE = "(?:(?:ال)?(?:رئيسة|وزيرة|مديرة|نائبة|مستشارة|عضوة|سفيرة|محللة|خبيرة|باحثة|متحدثة|دكتورة|مهندسة|سيدة|أستاذة|شيخة|أميرة|محامية|كاتبة)|كبيرة (?:ال)?(?:اقتصاديين|محللين|باحثين|خبراء|مستشارين))";
const NOT_A_NAME = `(?!(?:${MAN_GIVEN}|${HER_TITLE}|(?:ال)?(?:أمير|شيخ|ملك|رئيس|سيد|دكتور|مهندس|وزير)|ولي|العهد|بن|ابن|أبو|آل|إن|أن|قد|لقد|التي|الذي|الذين|و|في|من|على|إلى|عن|مع|كما|بعد|قبل|إنه|إنها|أنه|أنها)(?!${LETTER}))`;
/** A woman's first name: never one of the names above, never with the article («أكدت الوزارة حسن سير العمل»). */
const FIRST = `(?!ال)${NOT_A_NAME}${LETTER}{2,}`;
const WOMAN_INTRODUCED = [
  new RegExp(`(?<!${LETTER})[وف]?${SHE_SAYS}\\s+(${FIRST})\\s+(${MAN_GIVEN})(?!${LETTER})`, "gu"),
  new RegExp(`(?<!${LETTER})[وفبل]?${HER_TITLE}(?:\\s+${NOT_A_NAME}${LETTER}+){0,5}?\\s+(${FIRST})\\s+(${MAN_GIVEN})(?!${LETTER})`, "gu"),
  new RegExp(`(?<!${LETTER})(${FIRST})\\s+(${MAN_GIVEN})\\s*[،,]?\\s*(?:${HER_TITLE}|التي|وهي)(?!${LETTER})`, "gu"),
  new RegExp(`(?<!${LETTER})[وفبل]?(${HER_TITLE})\\s+(${MAN_GIVEN})(?!${LETTER})`, "gu"),
];
/** What may follow a family name standing alone: a comma or a full stop, or a particle. */
const STANDS_ALONE = `(?=\\s*[،,.:؛]|\\s*$|\\s+(?:إن|أن|بأن|إنه|إنها|في|من|على|إلى|عن|خلال|أمام|فإن)(?!${LETTER}))`;
// A verb that can take a person as its object («ودعت خالد إلى زيارة القاهرة»: she invited Khaled) is read only after a
// woman of that family name has been introduced; standing alone, the name after it may be its object (the review of
// 2026-11-06).
const SHE_SAYS_ALONE = "(?:قالت|أضافت|أوضحت|أكدت|ذكرت|أشارت|رأت|ترى|توقعت|تتوقع|لفتت|شددت|أعلنت|كشفت|بيّنت|بينت|أفادت|صرحت|تقول|أردفت|ختمت|اختتمت)";
export function womenBySurname(text) {
  // Read without marks: «وحذّرت سالم» and «وشدّدت يوسف» were missed for their shadda (the review of 2026-11-06).
  const t = String(text ?? "").replace(/\p{M}/gu, "");
  const hits = [];
  const seen = new Set();
  const add = (surname, name, at) => {
    if (seen.has(at)) return;
    seen.add(at);
    hits.push({ surname, name, at });
  };
  for (const re of WOMAN_INTRODUCED) {
    for (const m of t.matchAll(re)) {
      const [first, surname] = [m[1], m[2]];
      const rest = t.slice(m.index + m[0].length);
      // «وبحسب يوسف،» as well as «بحسب يوسف،» (66 «وبحسب» in the archive; the review of 2026-11-06).
      const later = new RegExp(`(?<!${LETTER})(?:[وف]?${SHE_SAYS}\\s+${surname}(?!${LETTER})|[وف]?(?:بحسب|حسب|وفق)\\s+${surname}${STANDS_ALONE})`, "gu");
      for (const b of rest.matchAll(later)) add(surname, `${first} ${surname}`, b[0]);
    }
  }
  for (const m of t.matchAll(new RegExp(`(?<!${LETTER})[وف]?${SHE_SAYS_ALONE}\\s+(${MAN_GIVEN})${STANDS_ALONE}`, "gu"))) add(m[1], null, m[0]);
  return hits;
}

/**
 * A person the headline gives by title alone («رئيس فيدرالي نيويورك: …») and the dek by name alone («تصريحات جون ويليامز
 * في فرانكفورت…»): a reader of the card sees a second person he cannot place (the owner, 2026-11-07: "who is john
 * williams?"). A word is a person's family name when the story uses it alone after a verb of saying («وتحدث ويليامز»،
 * «وقال رايت»); one that opens with the article is left to the writer and the desk, since «وقال البنك»، «وذكر التقرير» read
 * the same. Its title beside it in the dek, before or after, is the desks' form. Over the 472 published news stories it
 * finds this one and «وزير الطاقة الأمريكي: …» over «رايت: …». Returns the bare name, or null.
 */
const CARD_ROLE = `(?:رئيس|رئيسة|وزير|وزيرة|محافظ|محافظة|حاكم|حاكمة|مدير|مديرة|نائب|نائبة|متحدث|متحدثة|عضو|عضوة|أمين|أمينة|سفير|سفيرة|قائد|ملك|أمير|ولي|مستشار|مستشارة|زعيم|زعيمة|نظير|نظيره|نظيرته|نظيرها|محلل|محللة|خبير|خبيرة|كبير|كبيرة|مؤسس|مؤسسة|ملياردير|مستثمر|التنفيذي|التنفيذية|مسؤول|مسؤولة|مصدر)`;
const CARD_SAYS = "(?:قال|قالت|أضاف|أضافت|أوضح|أوضحت|تابع|تابعت|أكد|أكدت|أشار|أشارت|لفت|لفتت|ذكر|ذكرت|رأى|رأت|يرى|ترى|حذر|حذرت|توقع|توقعت|تحدث|تحدثت|شدد|شددت|اعتبر|اعتبرت|يقول|تقول)";
export function bareNameInDek({ title = "", subtitle = "", body = "" } = {}) {
  const plain = (s) => String(s ?? "").replace(/\p{M}/gu, "");
  const [head, dek, text] = [plain(title), plain(subtitle), plain(body)];
  const role = new RegExp(`(?<!${LETTER})[وبلف]?(?:ال)?${CARD_ROLE}(?!${LETTER})`, "u");
  if (!role.test(head)) return null;
  const words = dek.match(new RegExp(`${LETTER}+`, "gu")) ?? [];
  for (const [i, word] of words.entries()) {
    if (word.length < 3 || /^ال/.test(word) || head.includes(word) || role.test(word)) continue;
    if (!new RegExp(`(?<!${LETTER})[وف]?${CARD_SAYS}\\s+${word}(?!${LETTER})`, "u").test(text)) continue;
    if (role.test([...words.slice(Math.max(0, i - 6), i), ...words.slice(i + 1, i + 4)].join(" "))) continue;
    return word;
  }
  return null;
}

/**
 * Checks a draft against the rulebook. Returns { issues[], warnings[] } in the newsroom's Arabic
 * issue style: each issue quotes the offending text and says what to do.
 * `sources`: the names the story's sources go by (Arabic and English), to count how often each is named.
 * `latin: false` leaves untranslated English words to the caller (verify.mjs has its own, broader check).
 */
export function styleIssues(draft, { kind = "news", sources = [], latin = true, roundup = false } = {}) {
  const issues = [];
  const warnings = [];
  const title = String(draft.title ?? "");
  const dek = String(draft.subtitle ?? "");
  const body = String(draft.body ?? "");
  const lede = String(draft.lede ?? "");
  const box = String(draft.whyItMatters ?? "");
  const prose = [title, dek, lede, body, box].join("\n");
  const processAttribution = prose.match(/(?:وفق(?:اً)?|بحسب|حسب|طبقاً)\s+(?:تعريف\s+)?(?:المرجع|المادة|النص المرفق|المصادر المرفقة|المعلومات المتاحة)(?![\p{L}\p{M}])/u);
  if (processAttribution) issues.push(`إسناد مبهم إلى عملية الإعداد («${processAttribution[0]}»)؛ اشرح التعريف بلغة مباشرة وأبقِ مرجعه في المصادر، أو سمّ الجهة صاحبة الادعاء الذي يحتاج إلى إسناد.`);
  const news = kind === "news";

  for (const rule of BANNED) {
    const hits = [...new Set((prose.match(rule.re) ?? []).map((h) => h.trim()))];
    if (!hits.length) continue;
    const line = `عبارة مترجمة أو حشو: «${hits.slice(0, 3).join("»، «")}»؛ ${rule.fix}.`;
    if (rule.hard) issues.push(line);
    else warnings.push(line);
  }

  // The October 17 Brent headline passed every vocabulary check but omitted what the fear concerned.
  // Keep this narrow: «مخاوف المستثمرين» names whose fears they are and is perfectly good Arabic.
  if (news && /(?<![\u0620-\u065F\u0670-\u06D3])مخاوف\s+(?:الإمدادات|المعروض|سلاسل التوريد)(?![\u0620-\u065F\u0670-\u06D3])/.test(title)) {
    issues.push('العنوان يختزل المعنى في «مخاوف الإمدادات» أو ما يشبهها؛ اذكر ما يخشاه المتعاملون بصلة كاملة («مخاوف من تعطل الإمدادات» أو «مخاوف بشأن الإمدادات») وفق ما يثبته المصدر، ولا تحوّل الاحتمال إلى واقعة.');
  }
  if (news && /^\s*(?:[-*+•]|\d+[.)])\s+\S/m.test(body)) {
    issues.push('متن الخبر قائمة نقطية أو مرقمة؛ حرره في فقرات مترابطة، تجمع كل منها الوقائع المتصلة بنقطة واحدة، مع إبقاء الأرقام والإسناد. صندوق الأرقام مكانه المنفصل.');
  }

  // The lede: one breath, under 45 words, and never a scene-setter.
  const ledeWords = lede.trim().split(/\s+/).filter(Boolean).length;
  if (news && ledeWords > 55) issues.push(`المقدمة طويلة (${ledeWords} كلمة)؛ اجعلها جملتين إلى ثلاث بأقل من 45 كلمة: الفعل، الفاعل، الرقم، السبب.`);

  // The card's second line and the box, each one breath (2026-12-22): on 17-20 December a dek ran 31 words round a contract's
  // terms and four boxes 61 to 79; a count of seven digits or more is read by no one («5,430,421,875 سهماً»), and the desks
  // round it. The desk's trade: its guard knows a rounded count for the same fact.
  if (news) {
    const dekWords = dek.trim().split(/\s+/).filter(Boolean).length;
    if (dekWords > 26) warnings.push(`السطر التمهيدي ${dekWords} كلمة؛ جملة واحدة بأقل من 24 تقول أهم ما يكمل العنوان، وما زاد مكانه المتن إن لم يكن فيه.`);
    const boxWords = box.trim().split(/\s+/).filter(Boolean).length;
    if (boxWords > 60) warnings.push(`«لماذا يهمّ» ${boxWords} كلمة؛ نتيجة واحدة في جملتين أو ثلاث بأقل من 55 كلمة، ولا تُعد فيها وقائع قالها المتن.`);
    const raw = [...new Set(normalizeDigits(`${lede}\n${body}`).match(/(?<![\d.,])\d{1,3}(?:,\d{3}){2,}(?![\d,])/g) ?? [])];
    if (raw.length) warnings.push(`عدد بخاناته كلها («${raw.slice(0, 2).join("»، «")}») لا يُقرأ؛ قرّبه بكلمة مقياسه («نحو 5.43 مليار سهم»)، وإن كان يعيد عدداً مقرّباً ذُكر قبله فاحذفه.`);
  }

  // Sentences that run past forty words are translation, not Arabic news.
  const sentences = sentencesOf(body);
  const long = sentences.filter((s) => s.split(/\s+/).length > 45);
  if (long.length) issues.push(`جمل طويلة جداً (${long.length}): «${long[0].split(/\s+/).slice(0, 12).join(" ")}…»؛ ${kind === "explainer" || kind === "analysis" ? "اقسم كل جملة تتجاوز 45 كلمة حيث ينتهي معنى ويبدأ آخر، ولا تقطّع ما بقي" : "اقسم كل جملة تتجاوز 40 كلمة إلى جملتين، فكرة واحدة في كل جملة"}.`);

  // A paragraph of five or more sentences is a wall; the desks write one to three.
  const paragraphs = body.split(/\n\s*\n/).map((p) => p.trim()).filter((p) => p && !p.startsWith("## "));
  const walls = paragraphs.filter((p) => p.split(SENTENCE_SPLIT).filter((s) => s.trim().split(/\s+/).length >= 3).length >= 5);
  if (walls.length) warnings.push(`فقرات طويلة (${walls.length}) من خمس جمل أو أكثر؛ الفقرة في الصحافة العربية جملة إلى ثلاث.`);

  // «هذا الرقم» right after two sentences that each give a figure: a reader takes the nearer one. The Saudi growth explainer
  // of 2026-11-01 put Brent's close between the contraction and «لكن هذا الرقم يقيس الناتج المحلي الحقيقي» (a review that
  // day). Over the 469 pieces then published it fired there alone.
  const told = sentencesOf(`${lede}\n${body}`);
  const unclear = told.find((s, i) => i >= 2 && BACK_REFERENCE.test(s) && /\d/.test(told[i - 1]) && /\d/.test(told[i - 2]));
  if (unclear) warnings.push(`إشارة ملتبسة: «${unclear.split(/\s+/).slice(0, 4).join(" ")}» تأتي بعد جملتين في كل منهما رقم، فيفهمها القارئ على أقربهما؛ سمِّ الرقم المقصود أو قدّم جملته.`);

  // An isolated short paragraph is normal. A run of three tiny, separately attributed dispatches is
  // a prompt for editorial judgement, not a reason to reject an otherwise sound brief automatically.
  const dispatch = (p) => /^(?:و|ف)?(?:قال|قالت|أفاد|أفادت|أضاف|أضافت|أوضح|أوضحت|أعلن|أعلنت)(?![\u0620-\u065F\u0670-\u06D3])/.test(p) && sentencesOf(p).length === 1 && p.split(/\s+/).length <= 35;
  if (news && paragraphs.some((p, i) => i >= 2 && [paragraphs[i - 2], paragraphs[i - 1], p].every(dispatch))) {
    warnings.push('ثلاث فقرات قصيرة متتالية تبدأ بأفعال إسناد منفصلة؛ راجع هل تحوّل الخبر إلى برقيات متجاورة. اجمع الوقائع المتصلة في فقرة تطور فكرة واحدة، ونوّع الإيقاع مع حفظ المتحدث والزمن، دون اختراع سبب أو رابط.');
  }

  // Every paragraph opening with the same «و» reads as a machine; the desks vary the joint («ويأتي» and «وجاء» are stock joints, not variety).
  const wawOpeners = paragraphs.filter((p) => /^و(?!كان|في|رغم|قال|قالت|أضاف|أضافت|أشار|أشارت|أوضح|أوضحت|بحسب|وفق)/.test(p)).length;
  const wawReporting = /^و(?:قال|أضاف|أوضح|استند|أشار|أكد|توقع|أفاد|بلغ|سجّل|ارتفع|انخفض|بحسب|وفق|كان|ترى|تقول|يعني|يقول|لكن|هو|هي|في|رغم|أن|من|مع)/;
  if (news && paragraphs.length >= 4 && paragraphs.every((p) => wawReporting.test(p))) warnings.push('كل فقرات المتن تبدأ بالواو وأفعال الإسناد أو الوصل؛ راجع ترتيب الأفكار وإيقاعها. قد تبدأ فقرة التعريف بمصطلحها أو المقارنة برقمها، مع حفظ الإسناد. لا تستبدل أدوات الربط آلياً ولا تختلق تقابلاً لتنويع الافتتاح.');
  // 0.6 until 2026-11-12: four of sixteen stories of Asharq Al-Awsat's and Anadolu's desks read that day passed it, and
  // the warning, with the rule against bridges, had taught the writer to open paragraphs with nothing at all.
  else if (paragraphs.length >= 5 && wawOpeners / paragraphs.length > 0.85) warnings.push(`الفقرات كلها تقريباً تبدأ بالواو وفعل جديد؛ أبقِ الوصل ونوّع المفاصل حيث يصح المعنى: «وكان … قد»، «فقد»، «لكن»، «أما … فـ»، «وقال».`);

  // الوصل (unjoinedParagraphs()): a news story whose paragraphs mostly open with no connective reads as a list of statements.
  const unjoined = news ? unjoinedParagraphs(body) : null;
  if (unjoined) warnings.push(`${unjoined.bare} من ${unjoined.of} فقرات تتابع ما قبلها تبدأ بلا رابط (أولها «${unjoined.first}…»)؛ النثر العربي موصول: الفقرة التي تكمل ما قبلها تبدأ بالواو وفعلها («وقال»، «وارتفعت»، «وكانت … قد»، «وفي الربع الثالث») أو بـ«لكن» و«أما … فـ»، ويبقى البدء المقطوع لأول القسم ولانتقال حقيقي في الموضوع. صِل الفقرات بالواو وحدها، بلا جسر حشو («إلى جانب ذلك»، «وفي هذا السياق») وبلا تغيير في واقعة أو رقم.`);
  const subjectFirst = subjectFirstSpeech(`${lede}\n${body}`);
  if (subjectFirst.length) warnings.push(`جملة تبدأ بالفاعل ثم فعل القول («${subjectFirst[0]}…») على ترتيب الإنجليزية؛ الخبر العربي يقدّم الفعل: «وقال المستشار الألماني فريدريش ميرتس…»، ويتقدّم الفاعل بعد «لكن» و«إن» و«أما» فقط.`);

  // Speech: قال takes إن, never أن.
  const qalAn = prose.match(/(?:قال|قالت|وقال|وقالت)\s+[^.،\n]{0,40}?\s+أن\s/g) ?? [];
  if (qalAn.length) warnings.push(`«قال … أن» (${qalAn.length}): بعد «قال» تأتي «إن» لا «أن».`);

  // --- the audit of 2026-09-23 ---

  // A source named once where its information enters; not a tag on every sentence.
  const story = [lede, ...sentences];
  const storySentences = sentencesOf(`${lede}\n${body}`);
  const tagged = storySentences.filter((s) => /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?(?:وفق(?:اً)?|بحسب|حسب|نقلاً عن)(?![\u0620-\u065F\u0670-\u06D3])/.test(s)).length;
  if (news && storySentences.length >= 6 && tagged / storySentences.length > 1 / 3) issues.push(`الإسناد في كل جملة تقريباً (${tagged} من ${storySentences.length} جملة فيها «وفقاً/بحسب»)؛ اذكر كل مصدر مرة حيث تدخل معلومته، ثم «وأضاف» أو «وأوضح»، أو إسناداً واحداً في رأس الفقرة.`);
  const names = [...new Set(sources.map((s) => String(s ?? "").trim()).filter((s) => s.length >= 3))];
  const storyText = story.join("\n");
  for (const name of names) {
    const count = storyText.split(name).length - 1;
    if (count > 3) issues.push(`المصدر «${name}» مذكور ${count} مرات؛ اذكره مرة حيث تدخل معلومته، ولا يُذكر مصدر واحد أكثر من ثلاث مرات.`);
  }

  // --- beside الشرق الأوسط's economy desk, 2026-09-24 (the owner: "can we reach its sophistication level and
  // high quality editorial output?"): the same day's stories read side by side. Three habits no desk has. ---

  // Sources that disagree are the desk's problem, never the reader's. The Treasury-yields story printed «أما
  // «الشرق الأوسط» فأوردت أرقاماً أدنى للجلسة نفسها»: one figure, the latest-timed or the institution's own.
  const compared = prose.match(/(?:أوردت|أورد|رصدت|رصد|ذكرت|ذكر|نقلت|نشرت|أعطت|قدمت|قدّمت)\s+[^.؟!\n]{0,60}?(?:أرقاماً|أرقام|رقماً|تقديرات|قراءات|أسعاراً)\s+(?:أدنى|أعلى|أقل|أكبر|مختلفة|مغايرة)|(?:تباينت|تختلف|اختلفت|تتباين|تفاوتت)\s+(?:الأرقام|التقديرات|المصادر|القراءات|البيانات)\s+(?:بين|في)/g) ?? [];
  if (compared.length) issues.push(`المقال يقارن بين ما أوردته المصادر («${compared[0].slice(0, 50)}…»)؛ الصحف لا تعرض اختلاف المصادر على القارئ: رقم واحد، الأحدث توقيتاً أو الصادر عن الجهة نفسها، مع توقيته إن ذكره المصدر.`);

  // The Arab desks do not quote one another for public facts: a rate decision, a published figure or a price is
  // the institution's or the agency's, and an Arab outlet is named only for its own exclusive (its sources, its
  // interview). The same story tagged the Fed's own hike «بحسب «الشرق الأوسط»».
  if (news) {
    const ARAB_OUTLET = new RegExp(`«(?:${ARAB_OUTLET_NAMES.join("|")})»|(?<![\u0620-\u065F\u0670-\u06D3])(?:سكاي نيوز عربية|اندبندنت عربية|بي بي سي عربي|الجزيرة نت|قناة الجزيرة|قناة العربية|العربية نت|(?:جريدة|صحيفة) (?:الرياض|الخليج|الشرق الأوسط)|اليوم السابع|مصراوي|هسبريس)(?![\u0620-\u065F\u0670-\u06D3])`);
    const EXCLUSIVE = /مصادر|مقابلة|حوار|تصريحات|علمت|اطلعت|حصلت|انفردت|لـ\s?«|(?<![\u0620-\u065F\u0670-\u06D3])ل«/;
    // Where an analyst works is who he is, no source of a public fact: «محمد زيدان، المحلل المالي الأول في «الشرق بلومبرغ»»
    // (2026-12-27) was sent back, and its mend had to choose between the name and the rule. His title in full and nothing else
    // before the outlet: «تقرير اقتصادي في «الشرق الأوسط»» and «الخبر الرئيسي في «العربية»» are the outlet cited.
    const EMPLOYER = /(?<![\u0620-\u065F])(?:ال(?:محلل|خبير|معلق|باحث|استراتيجي)(?:ة|ين|ون)?|(?:كبير|كبيرة|كبيري|رئيس|رئيسة)\s+(?:ال)?(?:محللي|خبراء|باحثي|اقتصاديي|استراتيجيي)(?:ن)?|(?:محلل|محللة|خبير|خبيرة|استراتيجي|استراتيجية)(?=\s+ال)|(?:محلل|محللة)(?:\s+(?:أول|أولى|مالي|مالية|أسواق)){1,2})(?:\s+ال[\u0621-\u065F]+){0,3}\s+(?:في|لدى)\s+(?:(?:قناة|صحيفة|جريدة|شبكة|موقع|منصة)\s+)?«[^»]{2,30}»/g;
    const cited = sentencesOf(`${lede}\n${body}\n${box}`).filter((s) => ARAB_OUTLET.test(s.replace(EMPLOYER, " ")) && !EXCLUSIVE.test(s));
    if (cited.length) issues.push(`وسيلة إعلام عربية مذكورة مصدراً لواقعة عامة («${cited[0].slice(0, 60)}…»)؛ الصحف العربية لا ينقل بعضها عن بعض الوقائع العامة: احذف اسم الوسيلة وانسب الواقعة إلى الجهة التي أعلنتها أو إلى الوكالة إن ذكرها المقال أو المصدر، أو اتركها بلا إسناد إن كانت علنية، ولا تخترع مصدراً؛ ولا تُسمّى الوسيلة إلا لما انفردت به (مصادرها، مقابلتها).`);
  }

  // Large counts the way the desks write them in the headline, the dek and the lede: «نحو 456 ألف مستثمر», never
  // «455758 مستثمراً» (the Turkish-funds story, beside الشرق الأوسط's «… يمتد إلى 456 ألف مستثمر»). Index levels keep their digits.
  const longCounts = (text) =>
    [...normalizeDigits(String(text ?? "")).matchAll(/(?<![\d.,])(\d{1,3}(?:,\d{3})+|\d{5,})(?![\d.,])(?!\s*(?:نقطة|نقاط))/g)]
      .map((m) => m[1])
      .filter((n) => Number(n.replace(/,/g, "")) >= 10000);
  const headCounts = [...new Set([title, dek, lede].flatMap(longCounts))];
  if (headCounts.length) issues.push(`رقم كبير بخاناته كاملة في العنوان أو الوصف أو المقدمة («${headCounts[0]}»)؛ الصحف تكتبه بالآلاف أو الملايين («نحو 456 ألف مستثمر»، «1.5 مليون برميل»)، والرقم الكامل مرة واحدة في المتن إن لزم.`);

  // Straight quotation marks carry translated speech; the house reports it.
  const straight = prose.match(/"[^"\n]{2,}"|'[^'\n]{2,}'/g) ?? [];
  if (straight.length) issues.push(`علامات تنصيص إنجليزية («${straight[0].slice(0, 40)}»)؛ الكلام المترجم يُنقل بصيغة «قال إن» بلا علامات تنصيص، و«» للاقتباس العربي الحرفي وحده.`);

  // English words left in the Arabic (parenthesised Latin originals of names and web addresses such as
  // Investing.com are allowed; «موcha» is not).
  if (latin) {
    const bare = prose.replace(/\([^)]*\)/g, " ").replace(/\b[\w-]+\.(?:com|net|org|co|io|info|gov)\b/gi, " ");
    const leaked = [...new Set(bare.match(/(?<![A-Za-z])[a-z][a-z-]{2,}(?![A-Za-z])/g) ?? [])];
    if (leaked.length) issues.push(`كلمات إنجليزية تُركت في النص العربي: ${leaked.slice(0, 6).join(", ")}؛ اكتب معناها بالعربية.`);
  }

  // A headline that says a word twice («…ويخلفه ابنه هوارد يخلفه»). The same word, letter for letter, outside
  // «» blocks; a repeated root is a warning, since parallels («ترفع توقعات… وتخفض توقعات») can be deliberate.
  // Units and the letters of a rating («3 مليارات يورو بتقييم 21 مليار يورو»، «إيه+/إيه-1») repeat by nature.
  const UNITS = /^(?:دولار|دولارات|دولاراً|يورو|جنيه|ريال|درهم|دينار|ين|يوان|مليار|مليارات|مليون|ملايين|ألف|آلاف|تريليون|نقطة|نقاط|برميل|طن|إيه|بي|سي|دي|إس|إن|إم)$/;
  const surface = (title.replace(/«[^»]*»/g, " ").match(/[؀-ۿ]+/g) ?? []).filter((w) => w.length >= 3 && !UNITS.test(w) && !STOP.has(w));
  const twice = surface.filter((w, i) => surface.indexOf(w) !== i);
  const roots = contentWords(title.replace(/«[^»]*»/g, " ")).filter((w) => !UNITS.test(w));
  const rootTwice = roots.filter((w, i) => roots.indexOf(w) !== i);
  if (twice.length) issues.push(`كلمة مكررة في العنوان («${twice[0]}»)؛ العنوان يقول الكلمة مرة.`);
  else if (rootTwice.length) warnings.push(`الكلمة نفسها مرتين في العنوان («${rootTwice[0]}»)؛ أعد صياغته بلا تكرار إن أمكن.`);
  // Who the headline's actors are (lib/regions.mjs unplacedActors): the story gives «أكوا» its country, the headline
  // and the dek leave it out, and a reader of the card cannot tell where the news happened.
  const unplaced = news ? unplacedActors({ title, subtitle: dek, lede, body }) : [];
  if (unplaced.length) {
    const named = unplaced.map((a) => `«${a.name}» ${a.nisba}`);
    issues.push(`العنوان والوصف يسمّيان ${unplaced.map((a) => `«${a.name}»`).join(" و")} دون بلدها، والخبر نفسه يقول ${named.join(" و")}؛ الصحف تعرّف في العنوان من قد لا يعرفه القارئ ببلده («"جي إي فيرنوفا" الأميركية تضخ 9 مليارات دولار…»، «أرباح "البحري" السعودية…»): اكتب ${named[0]} في العنوان، أو في أول الوصف إن ضاق العنوان.`);
  }
  // And what it does (untradedActors()): the story says «هيوماين» للذكاء الاصطناعي, the card does not.
  const untraded = news ? untradedActors({ title, subtitle: dek, lede, body }) : [];
  if (untraded.length) {
    issues.push(`العنوان والوصف يسمّيان ${untraded.map((a) => `«${a.name}»`).join(" و")} دون ما تعمله، والخبر نفسه يقول ${untraded.map((a) => a.phrase).join(" و")}؛ الصحف تقول في العنوان ما تعمله شركة قد لا يعرفها القارئ («… بشركة معدات كهرباء ألمانية»): اكتب ${untraded[0].phrase} في العنوان، أو في أول الوصف إن ضاق العنوان.`);
  }
  // A nationality is the country's adjective, never one coined from a city or an emirate (the owner, 2026-10-30, on
  // «مجموعة «2 بوينت زيرو» الأبوظبية»: "weird arabic"). The city itself takes no article («سوق أبوظبي»), so «الأبوظبي…»
  // with it is the coined adjective; «الظبياني»، «الدبوي» likewise.
  const coined = `${title}\n${dek}\n${lede}\n${body}`.match(new RegExp(`(?<![${AR}])[وفبل]?(?:الأبو ?ظبي|الابو ?ظبي|(?:ال)?ظبياني|(?:ال)?دبوي|(?:ال)?دبياني|(?:ال)?شارقي)(?:ة|ون|ين|ان)?(?![${AR}])`));
  if (coined) issues.push(`«${coined[0]}» صفة منحوتة من اسم مدينة لا تكتبها الصحف؛ الصفة صفة البلد («الإماراتية»)، والمدينة تُذكر مكاناً («ومقرها أبوظبي»).`);
  // A woman called by a family name that is a man's given name, alone («وقالت يوسف»): womenBySurname() above.
  const woman = womenBySurname([title, dek, lede, body, box].join("\n"))[0];
  if (woman) issues.push(`«${woman.at}»: «${woman.surname}» وحده يُقرأ اسمَ رجل، والمقصودة امرأة${woman.name ? ` (${woman.name})` : ""}؛ سمِّها باسمها كاملاً أو بلقبها في كل ذكر بعد الأول كما تكتب الصحف العربية («وقالت ناهد يوسف»، «وأضافت رئيسة الهيئة»)، لا باسم العائلة وحده.`);
  // A person the headline gives by title alone, named in the dek without it (bareNameInDek() above).
  const bare = news ? bareNameInDek({ title, subtitle: dek, body: `${lede}\n${body}` }) : null;
  if (bare) issues.push(`الوصف يسمّي «${bare}» وحده، والعنوان لا يذكره إلا بلقبه، فيظنه قارئ البطاقة شخصاً آخر؛ ضع في الوصف اللقب الذي في العنوان بجانب الاسم، أو امضِ في الوصف دون الاسم.`);
  // A dek is a statement of its own, never a reply to its headline: an explainer's «…فهل الفارق بهذا الحجم فعلاً؟» over
  // «لا، فالرقم الأمريكي معدل سنوي…» read as a chat answer (the owner, 2026-10-30: "weird").
  const reply = dek.trim().match(/^(?:لا|نعم|بلى|كلا|أجل|الجواب|الإجابة|باختصار)\s*[،,:؛.]/);
  if (reply) issues.push(`الوصف الفرعي يبدأ بردّ على العنوان («${reply[0]}»)؛ الوصف جملة خبرية قائمة بذاتها تقول ما الصحيح، مثل «الرقم الأمريكي معدل سنوي يعادل نحو 0.8% في الربع، أي قرابة ضعف نمو منطقة اليورو».`);
  // An explainer is titled with the question it answers (the owner, 2026-09-24, on «عائد السند يرتفع كلما انخفض
  // سعره والعكس صحيح»: "i would opt in giving the headline as question").
  if (kind === "explainer" && !/؟\s*$/.test(title.trim())) issues.push(`عنوان الشرح سؤال واحد واضح ينتهي بـ«؟» يجيب عنه النص (مثل «لماذا يرتفع عائد السند كلما انخفض سعره؟»)، لا جملة خبرية ولا عنوان بنقطتين.`);

  // The explainers' and paper readings' machine template (the owner, 2026-10-23, on four of them: "looks like ai badly
  // written topics with bad headlines"). Of the 24 explainers then published, 23 carried the same label subheads
  // («ما X؟ / مثال توضيحي / أخطاء شائعة وما يُراقب») and ended on a list of indicators to watch, 9 opened on a dictionary
  // definition and 2 priced their example in «وحدات نقدية»; the paper readings averaged eight «، أي…» glosses and used
  // an academic paper's own section labels. None of the 293 news stories carried any of these.
  if (kind === "explainer" || kind === "paper") {
    const labels = [...body.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1].trim()).filter((h) =>
      /أخطاء شائعة|سوء (?:ال)?فهم|مفاهيم خاطئة|مثال (?:توضيحي|افتراضي|بالأرقام)|ما (?:الذي )?(?:يجب|ينبغي|تجب|يستحق|يُ?ستحق) (?:متابعته|مراقبته|المتابعة|المراقبة)|ما يُ?راقَ?ب|ما يُ?تابَ?ع|^(?:ال)?تعريف(?![\p{L}\p{M}])|^(?:ال)?سؤال$|^البيانات والطريقة$|^(?:ال)?منهج(?:ية)?$|^النتائج$|^الحدود$|القارئ العربي/u.test(h));
    if (labels.length) issues.push(`عناوين فرعية من قالب جاهز («${labels.slice(0, 3).join("»، «")}»)؛ العنوان الفرعي سؤال يطرحه القارئ بعد الفقرة السابقة بكلماته («من يدفع الفرق؟») أو جملة تقول شيئاً، وأغلب القطع لا تحتاج إلا إلى عنوانين أو لا شيء.`);
    const glosses = (`${lede}\n${body}`.match(/[،,]\s*أي\s/g) ?? []).length;
    if (glosses > 3) issues.push(`شرح المصطلحات بسلسلة «، أي…» (${glosses} مرات)؛ اشرح المصطلح الذي يحتاجه القارئ مرة واحدة في جملة مستقلة حيث يحتاجه أول مرة، واحذف ما لا يحتاجه لفهم النتيجة.`);
  }
  // A paper reading translated rather than reported (the owner, 2026-10-24, on the AI-agents reading: "sounds robotic
  // and less human"): its writer had the paper's English in front of it and followed the abstract sentence by sentence.
  // Each pattern is a leftover found in that piece; over the archive they fired in 3 of the 5 readings and in none of
  // 302 news stories, 13 analyses and 25 explainers.
  if (kind === "paper") {
    for (const rule of PAPER_ENGLISH) {
      const hits = [...new Set((prose.match(rule.re) ?? []).map((h) => h.trim()))];
      if (hits.length) issues.push(`إنجليزية الورقة منقولة إلى العربية: «${hits.slice(0, 2).join("»، «")}»؛ ${rule.fix}.`);
    }
    // A statistic the reader does not need: a test rewrite of 2026-10-24 printed the paper's regression slope («7.23 نقطة
    // مئوية مع كل نقطة لوغاريتمية»); the archive has these words in 2 readings and nothing else.
    const stats = prose.match(/(?:نقطة|نقاط) لوغاريتمية|(?<![\p{L}\p{M}])(?:ال|ب|و)?لوغاريتم[\p{L}\p{M}]*|(?:تحليل|معادلة|نموذج|معامل) (?:ال)?انحدار|(?<![\p{L}\p{M}])بالانحدار(?![\p{L}\p{M}])|معامل (?:ال)?ارتباط|دلالة إحصائية|(?<![\p{L}\p{M}])كابا(?![\p{L}\p{M}])/u);
    if (stats) issues.push(`إحصاء لا يحتاجه القارئ («${stats[0]}»)؛ قل ما يُظهره بكلمات عادية («تتسع الحصة كلما ارتفع دخل البلد») واحذف الرقم ومصطلحه.`);
    // What the paper cannot tell, which its writer is told never to write, box included (a rewrite of 2026-10-24 closed
    // its «لماذا يهمّ» on «فهو لا يقدّر وحده عدد الوظائف المعرضة للزوال»).
    const unsaid = absenceNotes(`${lede}\n${body}\n${box}`);
    if (unsaid.length) issues.push(`جملة عمّا لا تقوله الورقة أو لا يقيسه رقمها وحده («${unsaid[0].slice(0, 70)}…»)؛ القراءة تقول ما وجدته الورقة وحدود ما تقيسه كما تذكرها، ولا تشرح ما «لا يكشفه» الرقم وحده: احذف الجملة.`);
  }
  // The analyses' four fixed labels: all 12 published analyses carried them and closed on «نراقب» (an audit of 2026-10-23).
  if (kind === "analysis") {
    const labels = [...body.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1].trim()).filter((h) => /^(?:ما الذي تغيّ?ر|من يربح ومن يخسر|السيناريوهات|ما الذي نراقبه)\s*؟?$/u.test(h));
    if (labels.length) issues.push(`عناوين فرعية من قالب جاهز («${labels.join("»، «")}»)؛ العنوان الفرعي خطوة من الحجة تقول شيئاً أو سؤال القارئ التالي، ويُختم التحليل بالموعد التالي أو بآخر ما تحتاجه الحجة، لا بقائمة لما نراقبه.`);
  }
  // «رفع الدعم» is the removal of a subsidy in the Arab economics desks' usage; raised to a level it reads backwards
  // (2026-10-23: «يُرجَّح ألا يُموَّل رفع الدعم الاجتماعي إلى مثليه», meaning its doubling, four times in one analysis).
  // Up to three words and a «من …» between them since 2026-10-28: «رفع الدعم الاجتماعي المباشر من 500 إلى 600 درهم»
  // passed; «إلى جانب» joins, it raises nothing. Raised TO A LEVEL only, a figure or a multiple, and never across «عن»,
  // which marks the removal («رفع الدعم عن البنزين أدى إلى…»، «ويقود رفع الدعم عن الكهرباء التضخم إلى مستويات أعلى»
  // were sent back as hard faults; the review of 2026-10-30).
  const subsidy = prose.match(/رفع (?:ال)?دعم(?:\s+(?!عن(?![\p{L}\p{M}]))[\p{L}\p{M}]+){0,3}(?:\s+من\s+[\d.,]+(?:\s+[\p{L}\p{M}]+)?)?\s+إلى\s+(?:نحو\s+|حوالي\s+)?(?:[\d.,]+|مثلي|مثليه|مثليها|مثليهما|ضعف|ضعفي|أضعاف|ثلاثة أمثال)/u);
  if (subsidy) issues.push(`«${subsidy[0]}» تقرأ إلغاءً للدعم؛ «رفع الدعم» في لغة الاقتصاد يعني إلغاءه، وللزيادة «زيادة الدعم» أو «مضاعفته».`);
  if (kind === "explainer") {
    // A reader asks his question after the news, never about a definition: the lede opens on what happened.
    // «X هو/هي…» as the main clause of the opening: the copula within the first eight words, with no «إن/أن» or figure
    // before it («قال المركزي إن الفائدة هي أداته» reports the news).
    const opening = lede.trim().split(/\s+/);
    const copula = opening.findIndex((w, i) => i > 0 && i < 8 && /^(?:هو|هي|هما)$/.test(w));
    const defines = copula > 0 && !opening.slice(0, copula).some((w) => /^(?:و|ف)?(?:إن|أن|بأن|لأن|التي|الذي)$|\d/.test(normalizeDigits(w)));
    if (defines || /^(?:يُقصد|يقصد|يُعرَّف|يعرّف|يعرف|يطلق|يُطلق)(?![\p{L}\p{M}])/u.test(opening[0] ?? "")) issues.push("المقدمة تبدأ بتعريف («X هو…»)؛ الشرح يبدأ بالخبر الذي أثار السؤال، برقمه وتاريخه كما في القصة، ثم يجيب.");
    else if (!/\d|(?:السبت|الأحد|الاثنين|الثلاثاء|الأربعاء|الخميس|الجمعة|يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر)/.test(normalizeDigits(lede)) && !draft.lessonPlan?.idea) issues.push("المقدمة لا تذكر الخبر الذي أثار السؤال؛ ابدأ بالواقعة من القصص المرفقة، برقمها أو تاريخها، ثم أجب.");
    const units = prose.match(/وحد(?:ة|ات|تين|تان) (?:نقدية|محلية)/);
    if (units) issues.push(`مثال بعملة مخترعة («${units[0]}»)؛ احسب بالعملة الحقيقية وبالأرقام التي في القصص المرفقة، أو بالدولار إن كان الموضوع عالمياً.`);
    const last = body.split(/\n\s*\n/).map((p) => p.trim()).filter((p) => p && !p.startsWith("## ")).pop() ?? "";
    if (/^(?:و|ف)?(?:للمتابعة|أفضل ما يُ?تابَ?ع|ما يُ?تابَ?ع|ما يجب (?:متابعته|مراقبته)|من يريد (?:الحكم|متابعة|تقدير)|ومن يريد|يبقى على (?:القارئ|المتابع))/.test(last)) issues.push("الشرح يُختم بقائمة مؤشرات للمتابعة؛ اختمه بآخر ما يحتاجه القارئ من الجواب، أو بالموعد التالي الذي تذكره القصص.");
    // A list of questions and answers (the owner, 2026-10-31, on the China factory explainer: "feels like this article is
    // badly written"): every subhead a question, in 32 of the 33 explainers published, as the schema had asked.
    // A lesson has at most three steps under their subheads (the schema's rule): the record-reserves explainer's test
    // lesson ran five, two of them the cabinet plan's terms, which is news (2026-11-08).
    // 15 of the 41 published explainers ran more: five or more is sent back, four warned (a send-back the revision could
    // not mend would lose the day's explainer).
    const subheads = [...body.matchAll(/^##\s+(.+)$/gm)].length;
    if (subheads > 3) (subheads > 4 ? issues : warnings).push(`${subheads} عناوين فرعية، والشرح درس من ثلاث خطوات على الأكثر؛ اجمع الخطوات واحذف ما ليس خطوة في الجواب، وأولها تفاصيل الخبر نفسه (من قرر ماذا وبأي شروط).`);
    const questions = [...body.matchAll(/^##\s+(.+)$/gm)].filter((m) => /[؟?]\s*$/.test(m[1])).length;
    if (questions >= 2) issues.push(`${questions} عناوين فرعية كلها أسئلة، فصار الشرح قائمة أسئلة وأجوبة؛ العنوان الفرعي جملة قصيرة بفعلها يفهمها القارئ قبل أن يقرأ القسم («السوق تحسب موعد إعادة البراميل»)، وسؤال واحد على الأكثر.`);
    // The dek says what the answer is, never what it is not («القراءة تقيس انتشار التراجع بين المصانع، لا مقدار انكماش
    // إنتاجها», the same explainer).
    const dekTurn = negativeTurns(dek);
    if (dekTurn.length) issues.push(`الوصف الفرعي يقول ما ليس عليه الجواب («${dekTurn[0].trim()}…»)؛ قل الجواب نفسه في جملة مثبتة.`);
  }
  // Built on what things are not: «لا يأتي… بل…»، «…، لا مقدار…»، «لا يقيس…»، «لا.» (one of the signs of machine writing on
  // the list the owner sent on 2026-10-23). Over the 451 pieces of 2026-10-31, four or more such turns stood in 7 of 33
  // explainers (the China factory explainer seven) and in the "robotic" AI-agents reading, and in no news story or analysis.
  const turns = negativeTurns(`${dek}\n${lede}\n${body}`);
  if (turns.length >= 4) issues.push(`${turns.length} جمل تقول ما ليس عليه الشيء («${turns.slice(0, 2).map((t) => t.trim()).join("»، «")}…»)؛ قل ما هو: جملة نفي واحدة على الأكثر، حيث يخطئ القارئ دونها، والباقي مثبت.`);

  // Dates the desks write: the weekday this week, the month this year, the year only when it is not this one.
  const year = new Date().getUTCFullYear();
  if (news && new RegExp(`(?:يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر) ${year}`).test(lede)) warnings.push(`المقدمة تذكر السنة الحالية (${year})؛ الصحف تكتب اليوم أو الشهر وحده في أخبار السنة الجارية.`);
  if (news && /(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف|ب|ل)?اليوم(?![\u0620-\u065F\u0670-\u06D3])/.test(`${lede}\n${body}`)) warnings.push(`«اليوم» في نص محفوظ يصبح خطأ في اليوم التالي؛ اكتب اسم اليوم («الاثنين»).`);
  const digitOpeners = sentencesOf(`${lede}\n${body}`).filter((s) => /^(?:و|ف)?\d/.test(s));
  if (digitOpeners.length) warnings.push(`جملة تبدأ برقم («${digitOpeners[0].slice(0, 30)}…»)؛ ابدأ بكلمة.`);

  // Hedges: said once, varied, never two sentences in a row, never a «يرجّح أن» that nobody says.
  const HEDGE_OPENER = /^(?:و|ف)?(?:يرجّح|يُرجّح|يُرجَّح|يرجح|من المحتمل|من المرجح|قد|ربما|يبدو|لا يُستبعد|لا يستبعد|كما قد)(?![\u0620-\u065F\u0670-\u06D3])/;
  const all = sentencesOf(`${lede}\n${body}`);
  const hedgeRuns = all.filter((s, i) => i > 0 && HEDGE_OPENER.test(s) && HEDGE_OPENER.test(all[i - 1])).length;
  if (hedgeRuns) warnings.push(`جملتان متتاليتان تبدآن بتحوّط («يرجّح»، «قد»، «من المحتمل»)؛ تحوّط واحد في الفقرة، ونوّعه («والأرجح أن»، «يبدو»، «لا يُستبعد»).`);
  if (all.some((s) => /^(?:و|ف)?(?:يرجّح|يُرجّح|يُرجَّح|يرجح) أن/.test(s))) warnings.push(`«يرجّح أن» بلا فاعل؛ سمِّ من يرجّح، أو اكتب «والأرجح أن».`);

  // Joints with a job: «مما» once, «حيث» for a place, «، إذ» to explain, no second development slipped into the dek.
  const count = (re) => (prose.match(re) ?? []).length;
  if (count(/(?<![\u0620-\u065F\u0670-\u06D3])مما(?![\u0620-\u065F\u0670-\u06D3])/g) > 1) warnings.push(`«مما» مكررة (${count(/(?<![\u0620-\u065F\u0670-\u06D3])مما(?![\u0620-\u065F\u0670-\u06D3])/g)} مرات)؛ مرة واحدة في المقال على الأكثر، والباقي جملة مستقلة أو «فـ».`);
  if (count(/(?<![\u0620-\u065F\u0670-\u06D3])حيث(?![\u0620-\u065F\u0670-\u06D3])/g) > 2) warnings.push(`«حيث» مكررة؛ هي للمكان، والتعليل «إذ» أو «فـ».`);
  if (count(/، إذ(?![\u0620-\u065F\u0670-\u06D3])/g) > 2) warnings.push(`«، إذ» مكررة (${count(/، إذ(?![\u0620-\u065F\u0670-\u06D3])/g)} مرات)؛ للتعليل وحده، والباقي جمل مستقلة.`);
  // An analysis's dek says its finding, so a second development glued on is sent back there: three of the 27 published
  // analyses, each two ideas («…، فيما تدخل براميلها سوقاً قد يعيد إليها اتفاقٌ مع طهران الخامَ الإيراني», which the owner
  // found hard to understand, 2026-11-07); a news story's stays a warning.
  // «، أما … فـ» does the same work (the analysis of 2026-11-09, two days after the rule above: «نمو مناولة الحاويات 14%
  // يتزامن مع…، أما تعافي قناة السويس فيرافق…»; 2 of the 29 analyses, each two things side by side). «لكن» is left: the
  // three deks that turn on it state one finding as a contrast.
  const second = kind === "analysis" ? /(?<![\u0620-\u065F\u0670-\u06D3])(?:فيما|بينما)(?![\u0620-\u065F\u0670-\u06D3])|[،؛]\s*و?أما(?![\u0620-\u065F\u0670-\u06D3])/ : /(?<![\u0620-\u065F\u0670-\u06D3])(?:فيما|بينما)(?![\u0620-\u065F\u0670-\u06D3])/;
  if (second.test(dek)) (kind === "analysis" ? issues : warnings).push(kind === "analysis" ? `الوصف الفرعي يضيف فكرة ثانية بـ«فيما/بينما» أو «أما… فـ»؛ وصف التحليل جملة واحدة تقول خلاصته: من يربح أو يخسر وماذا.` : `الوصف الفرعي يضيف تطوراً ثانياً بـ«فيما/بينما»؛ الوصف الفرعي جملة واحدة عن الخبر نفسه.`);
  // How the piece is built (structureFaults() above): handed to the revision, never to the desk.
  warnings.push(...structureFaults({ kind, title, lede, body, idea: Boolean(draft.lessonPlan?.idea), roundup }));
  // Not the week's review («roundup»), whose own brief asks for short sentences, one idea each (2026-12-25).
  if (kind === "explainer" || (kind === "analysis" && !roundup)) warnings.push(...choppedProse(body));
  // The same hedge again and again («والأرجح… والأرجح… فالأرجح»): 8 of the 27 published analyses said «الأرجح» three times
  // or more, against one news story of 478; the critic asks a reading to be framed as one, and the hedge rule above offered
  // «والأرجح أن» as the alternative. The desk keeps every hedge (its guard) but words each one differently.
  const likely = count(/(?<![\u0620-\u065F\u0670-\u06D3])[وف]?الأرجح(?![\u0620-\u065F\u0670-\u06D3])/g);
  if (likely > 2) warnings.push(`«الأرجح» ${likely} مرات؛ الاستنتاج يُقال مرة حيث يقوم عليه التحليل، وكل تحوّط آخر بصيغته («قد»، «يُتوقع أن»، «يرى محللون»)، أو يُدمج في جملة واحدة.`);
  if (count(/(?<![\u0620-\u065F\u0670-\u06D3])و?نراقب(?![\u0620-\u065F\u0670-\u06D3])/g) > 2) warnings.push(`«نراقب… ونراقب…» مكررة؛ اجمعها في جملة أو فقرة واحدة.`);
  if (count(/(?<![\u0620-\u065F\u0670-\u06D3])و(?:ال)?ثاني(?:ة)?(?![\u0620-\u065F\u0670-\u06D3])/g) > 1) warnings.push(`أكثر من تعداد «الأول… والثاني» في المقال؛ واحد على الأكثر.`);

  // Numbers that do not agree with their noun («3 مليار»، «108.1 دولارات»).
  const slips = agreementSlips(`${title}\n${dek}\n${lede}\n${body}\n${box}`);
  if (slips.length) warnings.push(`العدد لا يطابق معدوده («${slips.slice(0, 3).join("»، «")}»)؛ من 3 إلى 10 جمع («5 مليارات»)، ومن 11 إلى 99 والكسور مفرد («50 مليار»، «108.1 دولار»).`);
  // A dual subject before its verb takes a dual verb («اثنتان منها عبرتا»).
  const duals = dualSlips(`${title}\n${dek}\n${lede}\n${body}\n${box}`);
  if (duals.length) warnings.push(`المثنى قبل فعله يُثنّى الفعل معه («${duals.slice(0, 3).join("»، «")}»)؛ قل «اثنتان منها عبرتا»، «الشركتان أعلنتا».`);

  // Each field adds something: the dek, the first paragraph and the box never retell the lede.
  // Eight words running word for word in two of dek, lede and body are one sentence printed twice (2026-10-28: «غداة
  // هجومين قتلا أربعة أشخاص في المنطقة الشرقية» in Aramco's dek and lede; 18 of the 129 news stories since 18 October,
  // each a real repeat on reading; six words fired on 49, catching set phrases).
  if (news) {
    const run = sharedRun([["الوصف", dek], ["المقدمة", lede], ["المتن", body]], 8);
    if (run) warnings.push(`عبارة مكررة حرفياً بين ${run.fields.join(" و")} («${run.words}»)؛ قلها مرة واحدة، وليحمل كل حقل معلومة لا يحملها غيره.`);
  }
  const ledeFigures = new Set(figuresOf(lede));
  const dekShared = [...new Set(figuresOf(dek))].filter((f) => ledeFigures.has(f));
  if (news && dekShared.length >= 2) warnings.push(`الوصف الفرعي يكرر أرقام المقدمة (${dekShared.join("، ")})؛ ليحمل ثاني أهم معلومة لا رقم المقدمة.`);
  const first = paragraphs[0] ?? "";
  const ledeSeen = new Set(contentWords(`${title}\n${dek}\n${lede}`));
  if (news && first && covered(contentWords(first), ledeSeen) > 0.6) warnings.push(`الفقرة الأولى من المتن تتداخل مع المقدمة («${first.slice(0, 50)}…»)؛ راجع هل تضيف شرحاً أو مقارنة أو شرطاً ضرورياً. احذف إعادة المعنى وحدها، وأبقِ التفصيل الذي يوضح الخبر؛ تكرار المصطلح أو الرقم لهذا الغرض ليس عيباً بذاته.`);
  if (box) {
    if (news && /^(?:و|ف)?(?:يرى|ترى|قال|قالت|يقول|تقول|بحسب|وفق(?:اً)?)(?![\p{L}\p{M}])/u.test(box.trim())) issues.push('«لماذا يهمّ» تبدأ بإسناد أو رأي منقول؛ هي قراءة خازندار للمعنى الاقتصادي الأوسع من الوقائع، وليست ملخصاً أو نقلاً عن محلل. أبقِ آراء المحللين في المتن، واربط مقدمات الخبر بنتيجة محدودة بشروطها.');
    const bodyGrams = grams(contentWords(`${lede}\n${body}`));
    const recaps = sentencesOf(box).filter((s) => {
      const g = [...grams(contentWords(s))];
      return g.length >= 2 && g.filter((x) => bodyGrams.has(x)).length / g.length > 0.6;
    });
    // The house's limit of 35 words was read in the body alone: since 10 November 43 of 111 boxes carried a longer sentence
    // (20 of 221 before 17 October), against 8% of the body's sentences, each a fact, its inference and a condition in one.
    const breath = sentencesOf(box).map((s) => s.split(/\s+/).length).find((n) => n > 35);
    if (breath) warnings.push(`«لماذا يهمّ» فيها جملة من ${breath} كلمة؛ اقسمها حيث ينتهي ما حدث ويبدأ ما يترتب عليه، وصِل الثانية بالأولى، وأبقِ الشرط مع نتيجته والأرقام كما هي، ولا تضف شيئاً.`);
    if (recaps.length) warnings.push(`«لماذا يهمّ» تعيد جملة من المتن («${recaps[0].slice(0, 50)}…»)؛ هي نتيجة واحدة ملموسة لا يقولها المتن، لا ملخص.`);
    const boxHits = [...new Set(box.match(BOX_BANNED) ?? [])];
    if (boxHits.length) issues.push(`«لماذا يهمّ» تستعمل قالباً («${boxHits.join("»، «")}»)؛ اذكر بلداً عربياً أو شركة أو سعراً فقط إن ربطه مصدر بالخبر، وإلا قل ما يغيّره الحدث في سوقه، ولا تخاطب القارئ.`);
    if (BOX_OPENER.test(box.trim())) issues.push(`«لماذا يهمّ» تبدأ بـ«يعكس/يمثل/يُعدّ»؛ ابدأ بالنتيجة نفسها.`);
    const takeback = box.match(BOX_TAKEBACK);
    if (takeback) warnings.push(`«لماذا يهمّ» تنفي ما لم يقله أحد أو تسحب نتيجتها («${takeback[0]}»)؛ قل الحد بما يحسم فعلاً («القرار الفعلي بيد شركات الطيران»)، واذكر الشرط مرة في «إذا»، واختم بالنتيجة.`);
    if ((box.match(/(?<![\u0620-\u065F\u0670-\u06D3])(?:و|ف)?قد(?![\u0620-\u065F\u0670-\u06D3])/g) ?? []).length > 2) warnings.push(`«لماذا يهمّ» سلسلة من «قد يؤدي… مما قد…»؛ نتيجة واحدة يذكرها مصدر أو تنتج عن أرقام الخبر.`);
  }

  // ONE STORY, in code as well as in the critic's brief: the audit of 2026-09-27 found seventeen published stories
  // carrying a second, unrelated event, most brought in by one of these joints («وفي تطور منفصل، جمعت شركة بورينغ…»،
  // «في مجال آخر، جمعت شركة كلاي…»، «وفي التاريخ نفسه، أعلنت جوجل…»), and their dek, box, «لماذا يهمّ» and tags followed it.
  if (news) {
    const stitched = sentencesOf(`${lede}\n${body}`).find((s) => STITCH.test(s));
    if (stitched) issues.push(`خبر ثانٍ ملحق بالخبر («${stitched.slice(0, 60)}…»)؛ الخبر حدث واحد: احذف الحدث المنفصل من المتن، ومن الوصف والأرقام و«لماذا يهمّ» إن ظهر فيها، فله خبره المستقل.`);
  }

  // --- the owner, 2026-10-19 ("is the arabic ... robotic and scream ai?"): three habits of a machine read in the day's
  // stories, each calibrated on the 245 published news stories before it was switched on. ---
  if (news) {
    // What the sources do not say: four published stories; the one that explains what a figure "does not reveal on its
    // own" is never a reporter's sentence. A single clause about what a document left out is the wires' form when the
    // term is material, so it is a warning (write it with the actor: «لم تكشف الحكومة حجم موارد الصندوق»).
    const absent = absenceNotes(`${lede}\n${body}`);
    const verdict = absent.find((s) => !ABSENCE[0].test(s));
    if (verdict || absent.length >= 2) issues.push(`المقال يخبر القارئ بما لم تقله مصادره («${(verdict ?? absent[0]).slice(0, 70)}…»)؛ المحرر يأتي بالمقارنة الناقصة من المصادر أو يسكت عنها، ولا يشرح ما «لا يكشفه الرقم وحده». احذف الجملة، وإن كان البند المحجوب جوهرياً (قيمة صفقة، سعر) فاذكره في عبارة واحدة فاعلها الجهة: «لم تكشف الشركة قيمة الصفقة».`);
    else if (absent.length) warnings.push(`جملة عمّا لم تذكره الوثيقة أو التقارير («${absent[0].slice(0, 60)}…»)؛ أبقِها فقط إن كان البند المحجوب جوهرياً، واجعل فاعلها الجهة لا الوثيقة («لم تكشف الشركة…»)، وإلا فاحذفها.`);
    // Paragraphs joined by pointing back: one is Arabic, two or more is the model stitching its notes together
    // (three stories of 245: the Egypt exports story, a UAE–Germany story, none of them read as a desk wrote them).
    const bridges = bridgeOpenings(body);
    if (bridges.length >= 2) issues.push(`فقرات تبدأ بجسر يشير إلى الفقرة السابقة («${bridges.slice(0, 2).join("…»، «")}…»)؛ صِل الفقرة بما قبلها بالواو وفعلها («وقال»، «وارتفعت») لا بعبارة تشير إلى الوراء، وأعد ترتيب الوقائع بحيث لا تحتاج إلى «إلى جانب ذلك» أو «ولتطوير هذه…» لتتصل.`);
    // One attribution formula said over and over: the China growth story of 2026-10-19 used «في تصريحات أوردتها» four
    // times (the only story of 245 with three or more), with one analyst quoted four times through two outlets.
    const relayed = (`${lede}\n${body}`.match(/في (?:تصريحات|مقابلة|حديث|تعليقات) (?:أوردتها|أوردها|نقلتها|نقلها|مع|لـ|ل«|لشبكة|لوكالة|لصحيفة)/g) ?? []).length;
    if (relayed >= 3) issues.push(`صيغة الإسناد نفسها ${relayed} مرات («في تصريحات أوردتها…» أو «في مقابلة مع…»)؛ صوتان أو ثلاثة يقولون أشياء مختلفة خير من ستة يتكرر بعضهم، فاجمع أقوال المحلل الواحد، ونوّع صيغة الإسناد مع حفظ مصدر كل تصريح.`);
    // A speaker's exhortations, one per sentence: only the Egypt exports story of 245 has four or more.
    const urged = exhortations(`${lede}\n${body}`);
    if (urged.length >= 4) issues.push(`${urged.length} جمل من الدعوات والتشديد والإشادة («${urged[0].slice(0, 50)}…»)؛ الدعوة العامة ليست خبراً: أبقِ منها ما يحمل قراراً أو رقماً أو موعداً أو التزاماً، واجمع الباقي في جملة واحدة أو احذفه.`);
  }

  // A key fact names what is measured, where and when; a weekday, a date or a source in brackets is not a fact.
  if (Array.isArray(draft.keyFacts)) {
    const labels = draft.keyFacts.map((f) => String(f?.label ?? "").trim());
    if (labels.some((l) => !l)) issues.push(`رقم رئيسي بلا عنوان؛ كل رقم يحمل عنواناً يسمّي ما يقيسه.`);
    const bracketed = labels.filter((l) => news && l.includes("("));
    if (bracketed.length) warnings.push(`عنوان رقم رئيسي يحمل المصدر بين قوسين («${bracketed[0]}»)؛ العنوان يسمّي ما يُقاس وأين ومتى، والمصدر في المتن.`);
    const dated = labels.filter((l) => /^(?:ال)?(?:تاريخ|موعد)/.test(l));
    if (dated.length) warnings.push(`رقم رئيسي هو تاريخ أو موعد («${dated[0]}»)؛ اليوم أو التاريخ ليس رقماً رئيسياً.`);
  }

  return { issues, warnings };
}
