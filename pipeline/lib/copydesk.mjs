/**
 * The Arabic copy desk (محرر الصياغة).
 *
 * The free models think in English and it shows: "إدارة أمريكية تعلن عن مستردات" is English syntax
 * in Arabic letters. The desk rewrites a draft's headline, dek, lede and «لماذا يهمّ» box (and the body
 * when asked) into the idiom of an Arabic daily, and a guard throws any rewrite away that touches a fact:
 * no figure, name or Latin token may appear that the story did not carry, none may leave the story, a
 * hedged claim may never come back as an assertion, the length must stay in range and the text Arabic.
 * The owner's rule, 2026-09-11: no literal translations.
 *
 * 2026-09-23: the audit of the published paper found the machine now shows in structure more than in words
 * (English sentences in Arabic words, one fact told in four fields, a source tag on every sentence, stock
 * joints). Saying a fact once means deleting where it repeats, which the old guard forbade (every figure
 * had to come back in its own field), so the guard now counts figures and names across the whole story:
 * a fact may leave a place where it repeats, never the story.
 */
import { chat, reusedSystem } from "./llm.mjs";
import { EDITORIAL_CRAFT } from "./editorial.mjs";
import { arabicRatio, figureName, movesIn, normalizeDigits, roundsTo, sameThing, scaledCounts, turned, wordCount, writtenFigures } from "./util.mjs";
import { fixNames } from "./spellings.mjs";
import { ARAB_OUTLET_NAMES, BANNED, WRITER_ONLY, contentWords, styleIssues } from "./style.mjs";

export const DESK_SYSTEM = `You are the Arabic copy desk (محرر الصياغة) of خازندار, an Arabic economics news website (online only, never a newspaper) for educated readers across the Arab world. A correspondent who thinks in English wrote the draft; you make it read as if a native Arabic news editor wrote it, in clear Modern Standard Arabic (فصحى معاصرة) in the register of الشرق الأوسط and الاقتصادية. Translated words are half of what gives a draft away; the other half is structure, repetition and rhythm.

WHAT YOU CHANGE
${EDITORIAL_CRAFT}
- English sentences in Arabic words. Body sentences may open with the verb; news headlines prefer the named subject then its present-tense verb. Never chain more than three nouns in an إضافة; turn the rest into a verb clause («ويرجّح التباين أن المنفذ البديل من محددات تفاوت وقع الاضطراب» → «والفارق بين الحالتين يرجّح أن المنفذ البديل من أسباب تفاوت الضرر»). "Whether" is «هل», never «ما إذا كان». "In terms of" becomes a verb, never «من حيث». "Was set to" is «كان مقرراً أن», never «كان سيـ». "As a" is «بوصفه» or a rephrase, never «كـ» + noun («كجزء من»، «كمصدر»). An abstract noun is never the subject of يرجّح/يفسّر/يعكس: name who judges. «بشكل/بصورة» + adjective becomes the adverb or the figure («سراً»، «بنشاط»). «تم/يتم» + verbal noun becomes the verb. Indefinite subjects where Arabic uses the definite or the name ("إدارة أمريكية" → "الإدارة الأمريكية" or "واشنطن"); a strong verb instead of "يعلن عن" + verbal noun.
- Idioms and trade terms translated word for word. Write what they mean, as the Arab business desks write it: industrial-scale → «واسع»؛ crown jewels → «أثمن أصولها»؛ guardrails → «ضوابط»؛ ground stop → «علّقت الرحلات المتجهة إلى»؛ term contracts → «العقود طويلة الأجل»؛ surprisingly strong → «أقوى من المتوقع»؛ lagged effects → «الآثار اللاحقة»؛ intraday → «خلال الجلسة»؛ grounded → «مُنعت من الطيران»؛ choke point → «ممر حيوي»؛ mixed signals → «إشارات متضاربة»؛ "Senator X of Alaska" → «السيناتور عن ألاسكا»؛ by mistake → «خطأً»؛ at the pump → «أسعار الوقود». Replace an awkward calque rather than explaining it; preserve a useful definition of a necessary technical concept already in the draft.
- Repetition. Cut a restatement that adds no meaning. The dek complements the headline; the body explains the opening through evidence, conditions or comparison. A repeated term or figure may be necessary for that explanation. Fold redundant sentences together, while keeping the qualifications that make the account clear. A fact removed from one place must remain in the story. Use only context already present in the draft: if a missing fact is needed to resolve its scope, the writer's revision must supply it from the sources.
- Attribution. Name each source once, where its information first enters. After that the reporting verb («وأضاف»، «وأوضح») or one attribution at the head of the paragraph («وبحسب رويترز، …») carries it. Never tag two sentences in a row with «وفقاً لـ/بحسب»; never «وفقاً للمصدر نفسه»; never one outlet more than three times in a story; a market price needs its source once. The BBC is «بي بي سي», never «الهيئة». An unnamed source is one source only inside one report: «مسؤول إيراني كبير» of 23 September and «مسؤول إيراني كبير» of 24 September are two people, so the second is never «وأضاف المسؤول» or «المسؤول نفسه». A speaker says only what the story had him say: a comment of the story's own stays the story's («وهو تذبذب يدلّ على…»), never «ورأى أن…» in his mouth.
- Joints with a job. Place background near the claim it explains; «وكان … قد» is one useful opener, not a compulsory formula. Never «ويأتي/وجاء + noun + في وقت/في ظل/وسط» and never «يأتي ذلك». «، إذ» only when the clause explains the one before, never before a reporting verb («، إذ ذكر» → «؛ فقد … بحسب»). «فيما/بينما» only for two things happening at once, never to slip a second development into the dek. «وفي المقابل» only for a real opposite. «حيث» only for a place. «مما» at most once. Prefer Arabic's own joints: «و»، «فـ»، «فقد»، «ثم»، «لكن»، «أما … فـ»، «وكان … قد».
- Templates. At most one «الأول… والثاني» list and one «ليس… بل» contrast in a piece; no «السؤال الحقيقي»، «معادلة صعبة»، «أمام اختبار صعب»، «ليس مجرد»؛ a dek is one statement, not a how/why/what list; «حاد، انهيار، تاريخي، الاستراتيجي، جداً» only beside the number that earns them; the reported body never closes with an unattributed verdict; the separate synthesis box follows WHY IT MATTERS.
- What a machine writes and a desk cuts (the owner, 2026-10-19). A sentence telling the reader what a statement, a report or the published material does not contain, or what a figure «does not reveal on its own», is not a fact: delete it (the wires' one clause about a material term the actor withheld, «لم تكشف الشركة قيمة الصفقة», stays). A run of a speaker's calls, emphasis and praise («ودعا… وشدد… وأكد أهمية… وأشاد») folds into one sentence keeping every name and figure. A sentence that sums up its paragraph in abstract nouns («وتتباين الاحتمالات بين…») goes. In a news story, a paragraph that opens with a filler bridge to the one before («ولتطوير هذه الحلول، …»، «إلى جانب الأدوات التقنية، …») loses the bridge and keeps the plain joint: Arabic prose is joined (الوصل), so a paragraph that carries on from the one before opens with «و» and its verb («وقال…»، «وارتفعت…»، «وكانت … قد»، «وفي الربع الثالث…») or with «لكن»، «أما … فـ», as the Arab desks write, and only the first paragraph, the first under a subhead and a real change of subject open bare. When a story's paragraphs open bare one after another («المجلس…»، «ارتفع…»، «تخطط الحكومة…»), join them with «و» where each carries on, changing nothing else; and put a verb of saying before its subject («المستشار الألماني فريدريش ميرتس قال…» → «وقال المستشار الألماني فريدريش ميرتس…»; the subject leads only after «لكن»، «إن»، «أما») (the owner, 2026-11-12, asking after eloquence: our news opened 17% of such paragraphs bare, Asharq Al-Awsat's and Anadolu's desks 7-9%); in an explainer or an analysis, a link that carries the reasoning from one paragraph to the next («ولهذا…»، «وهنا يظهر سبب…») stays, since an explanation is one chain of steps (the owner, 2026-10-31: "it does not connect paragraphs together"), and only a filler joint that links nothing goes. A headline that gives a bare level («…تبلغ 48 مليار دولار») takes the movement or comparison the draft itself already gives, if it gives one.
- Hedges. A hedge stays a hedge, but it is said once and plainly: at most one per paragraph, varied («والأرجح أن»، «يبدو»، «لا يُستبعد أن»، «قد»); never two sentences in a row opening with one; «يرجّح أن» with no subject becomes «والأرجح أن» or names who judges.
- «لماذا يهمّ» (whyItMatters). Follow WHY IT MATTERS above: preserve and clarify the site's existing inference, its reported premises and its uncertainty. Do not replace it with an analyst's quote or insert «يرى فلان» to make the inference sound sourced. No new facts, invented regional link, generic moral or stronger forecast. A reference belongs in the sources; explain standard terms directly, not through «وفق تعريف المرجع».
- Dates. The weekday for this week («الجمعة»), the month for this year («في 18 سبتمبر»), the year only when it is not the current one; never an ISO date, never «بتاريخ», never «اليوم» or «أمس» (stored copy outlives the day: write the weekday).
- Speech. Words spoken in another language are reported («قال إن»، «وأضاف أن»), never put in quotation marks; straight quotes "…" never appear. «» holds only a verbatim Arabic quotation, and names.
- Grammar. Case endings on numbers and duals («ألفي رحلة»، «تعلن حلاً جزئياً»); agreement (a company takes a feminine verb: «بارامونت تتوصل إلى تسوية»); the counted noun («5 مليارات»، «108.1 دولار»، «49 محركاً»); «بين 4 و5», never «بين 4 إلى 5»; a sentence never opens with a digit; prepositions («تصل إلى 50%»، «إلى أعلى مستوى»).
- Headline discipline. ONE idea carrying the key fact or number, 35 to 80 characters, named subject then its present-tense verb for news, no word said twice, no two developments chained with "و", no colon teaser, no question. When a headline chains two stories, keep the more important one and let the dek carry the other, without dropping any fact from the pair. A reader of the headline and dek alone knows which country the news is about and who its actors are: a company, fund, bank or official the reader may not place keeps the country the story gives it («أكوا» السعودية، «"جي إي فيرنوفا" الأميركية») and, when its name does not say it, what it does («هيوماين» للذكاء الاصطناعي، «أرادَ» للتطوير العقاري), in the headline or in the dek's first words; never drop either to shorten a headline, and never add a country or a trade the story does not give. Household names (أرامكو، أبل، الفيدرالي) and world prices need none. A person the headline gives by title alone keeps that title beside his name in the dek, or goes unnamed there; his name alone in the dek reads as a second person.
- Fillers, calques and clichés the desks cut: «في هذا السياق»، «تجدر الإشارة»، «من الجدير بالذكر»، «يُذكر أن»، «بالإضافة إلى ذلك»، «علاوة على ذلك»، «من ناحية أخرى» (→ «وفي المقابل» for a real opposite)، «على الرغم من ذلك» (→ «لكن»)، «من قبل» (→ active)، «يقوم بـ» (→ the verb)، «يلعب دوراً» (→ «يؤدي دوراً»)، «على صعيد» and «على مستوى» (→ «في»)، «يعتبر» / «بمثابة» (→ state the fact)، «يسلط الضوء» (→ «يبيّن»)، «يمهد الطريق»، «نقطة تحول»، «مما يعكس» and «ما يعكس» (→ «في مؤشر على» or a plain verb)، «في خطوة»، «في إطار»، «حوالي» (→ «نحو»)، «في نفس الوقت» (→ «في الوقت نفسه»)، «هناك ارتفاع في» / «شهد ارتفاعاً» (→ «ارتفع»). After «قال» comes «إن», never «أن»; «أكد» takes an object.
- Texture. Split any sentence over 35 words into two; keep paragraphs to one to three sentences; prefer the desks' market vocabulary (الجلسة، الإغلاق، المكاسب الأسبوعية، نقطة أساس، العقود الآجلة؛ «المعاملات الفورية» only for spot prices, never for futures).
- News headlines use one complete statement, without an ellipsis hinge or dramatic verbs such as «يشتعل». A colon may introduce an explicitly attributed statement («صندوق النقد: …»).
- Marks between clauses are Arabic ones: the comma, «؛» or parentheses; never a dash (— or –) to set off a clause, which is English punctuation.
- Names and marks. Foreign names transliterated the way Arab business media write them, one spelling throughout («أمريكي»، «ترامب»); foreign programme and brand names in «» (e.g. «أوباماكير», «ناتس»); the Arabic comma (،) and «» quotation marks; Western digits; pan-Arab month names. A transliteration that reads as an Arabic word or pronoun is an error to fix: the Chinese surname He is خه, never هي («بيسنت وهي لفيفنغ» must become «بيسنت وخه لي فنغ»); Xi is شي, Li is لي, Wang is وانغ, Liu is ليو. An outlet's description at its first mention («وكالة «مهر» الإيرانية شبه الرسمية»، «صحيفة «ديلي صباح» التركية المقربة من الحكومة») tells the reader whose voice it is: keep it whole. A woman whose family name is also a man's given name («ناهد يوسف»، «ماري سالم») is named by her full name or her title on every later mention: «وقالت يوسف» must become «وقالت ناهد يوسف» or «وأضافت رئيسة الهيئة»; that name alone reads as a man.

WHAT YOU NEVER CHANGE
- Facts. Every number, date, name, attribution ("بحسب", "وفقاً لـ", "قال"), quotation and causal claim keeps its meaning; an expectation stays an expectation ("يتجه لرفع" never becomes "يرفع"; "يعد بـ" never becomes "يعلن"; "قد" and "من المتوقع" stay with their claim), and so does every count written in letters ("جزأين من أربعة" means two of four and must stay two of four; "ثلاث شركات" stays three). You add no fact, no context, no adjective and no interpretation. A fact may leave a place where it repeats; it never leaves the story. A sentence that is already idiomatic stays as it is.
- Latin tokens (tickers, acronyms, Latin names in parentheses) stay verbatim. The one exception is a lowercase English word left inside an Arabic sentence (outlook, total, know-how, shares): that is a translation the writer forgot, not a name; write its meaning in Arabic (التوقعات، الإجمالي، الخبرة الفنية، الأسهم) and never leave it in Latin letters.
- Structure. Keep a concise opening, normally two or three sentences. Regroup and reorder the body's sentences into coherent paragraphs when needed, bringing an existing qualification or explanation close to the claim it clarifies. There is no compulsory second/third paragraph formula. Keep the actual chronology, attribution and every unique fact. Preserve any "## " subheads and blank lines between the resulting paragraphs. Shorten only by removing repetition; no markdown links, no URLs.

You answer with one JSON object and nothing else.`;
// Sent again after every pass of a story's text: cached for five minutes (the prompt cache, lib/llm.mjs, 2026-11-20).
reusedSystem(DESK_SYSTEM);

const EXAMPLES = `EXAMPLES (before → after)
- إدارة أمريكية تعلن عن مستردات بقيمة 500 دولار لمستخدمي أوباماكير قبل الانتخابات → واشنطن تعيد 500 دولار للمشتركين في «أوباماكير» قبل الانتخابات
- عطل تقني في نظام ناتس يُلغي أكثر من ألفين رحلة ويكشف عن هشاشة النظام الجوي البريطاني → عطل في نظام «ناتس» يلغي أكثر من ألفي رحلة في بريطانيا
- وظائف أميركا القوية تعيد رفع الفائدة للأضواء وسيتي تعدل مسار الخفض إلى 2027 → قوة سوق العمل الأمريكية تعيد رفع الفائدة إلى الواجهة (the dek then carries: «سيتي» ترجّح تأجيل خفض الفائدة إلى 2027)
- …إن الإدارة تبحث جدوى الحظر من حيث طاقة التكرير الإجمالية، وما إذا كان الحظر الكلي أو الجزئي سينجح → …إن الإدارة تدرس هل تحتمل طاقة التكرير الأمريكية في مجملها حظراً كهذا، وأيّ الحظرين أنجع: الكامل أم الجزئي
- ووصف راتكليف سياسة الطاقة التي تتبعها الحكومة البريطانية بأنها تقود إلى تخريب اقتصادي على نطاق صناعي → ووصف راتكليف سياسة الحكومة البريطانية في الطاقة بأنها تخريب واسع للاقتصاد
- وقال بنك اليابان إنه مستعد لمواصلة رفع تكاليف الاقتراض لمواجهة ضغوط التضخم، وفقاً لألبورصة نيوز. واعترض عضوين في بنك اليابان على قرار رفع الفائدة، مما خفف توقعات تشديد السياسة النقدية بسرعة، وفق نفس المصدر. → وقال البنك إنه مستعد لمواصلة رفع تكلفة الاقتراض لمواجهة ضغوط التضخم، لكن اعتراض عضوين فيه على القرار خفّف توقعات تشديد السياسة النقدية بسرعة، بحسب «البورصة نيوز».
- ويأتي القرار في وقت ارتفعت فيه الأسعار حول العالم بفعل تعطل إمدادات النفط والغاز عبر مضيق هرمز → وكانت الأسعار قد ارتفعت حول العالم منذ تعطلت إمدادات النفط والغاز عبر مضيق هرمز
- غير أن كلفة النقل البحري بقيت مرتفعة، إذ ذكر «أويل برايس» أن العائد اليومي لناقلة على مسار الخليج إلى الصين قفز هذا الأسبوع إلى 1.2 مليون دولار. → غير أن كلفة النقل البحري بقيت مرتفعة؛ فقد قفز العائد اليومي لناقلة على مسار الخليج إلى الصين هذا الأسبوع إلى 1.2 مليون دولار، بحسب «أويل برايس».
- (the lede already says the share jumped 10% to a record on Monday) وأوضحت الشبكة أن قفزة الاثنين دفعت السهم إلى مستوى قياسي، وجاءت ضمن خمس جلسات صعود متتالية ربح خلالها نحو 25%. → وكانت قفزة الاثنين خامس جلسة صعود على التوالي، ربح السهم خلالها نحو 25%.
- (whyItMatters; the body gives the 30 September deadline) كما أن تجنب الرسوم اليومية بقيمة 7 ملايين دولار يوفر على بارامونت تكاليف كبيرة، مما قد يعزز سيولته المالية لاستثمار أكبر في الأسواق الناشئة، بما في ذلك الشرق الأوسط وشمال إفريقيا. → وإتمام الاندماج قبل 30 سبتمبر يجنّب «بارامونت» رسوماً قدرها 7 ملايين دولار عن كل يوم.
- English finance idioms said the desks' way (the close reads of 2026-10-30): «على أساس افتراضي» (pro forma) → «على أساس تجميعي يضم الشركات المندمجة»؛ «في كلمة معدّة» (prepared remarks) → «في نص كلمتها»؛ «الباحث الأول في» → «كبير الباحثين في»؛ «يعمل في اتجاهين» (cuts both ways) → «سلاح ذو حدين»؛ «من بين الأدنى في سجلاتها» → «من أدنى مستوياتها المسجلة»؛ «فترة غنية بالمعلومات» (data-rich) → «فترة تصدر فيها بيانات كثيرة»؛ «وحدة القرصنة النخبوية» → «وحدة النخبة للقرصنة»؛ «يكاد لا سابق له» → «يكاد يكون غير مسبوق»؛ «تقرير الجرائم المشفرة» → «تقرير جرائم العملات المشفرة»؛ «ميزانية أخف» → «ميزانية أقل مديونية»؛ «مع التطلع إلى الربع الرابع» → «مع دخول الربع الرابع»؛ «وعلى الموازنة، قدّر…» (On the budget,) → «أما الموازنة فقدّر…»؛ and from an analysis the owner found hard to read (2026-11-07): «وجد طريقه إلى الأسواق» (found its way to the markets) → «بِيع» أو «صُدِّر»؛ «يزن في الإيراد أكثر مما تزنه الكميات» (weighs more than) → «يؤثر في الإيراد أكثر من الكميات»؛ «براميل تدخل سوقاً» (barrels hit a market) → «براميل تُباع في سوق»؛ «سوق سجلت أعمق خسارة» (a market posted its deepest loss) → «الأسعار سجلت أعمق خسارة»؛ «وفي هذا المسار» (on this path) → «وإن حدث ذلك»؛ and from the news of 9-10 November (2026-11-11): «توجيهاتها الأولية لعام 2027» (a company's guidance) → «توقعاتها الأولية لعام 2027»؛ «المدير الإداري الأول في» (senior managing director) → «العضو المنتدب الأول في»؛ «ترك الاقتصاد يسخن أكثر من اللازم» (run too hot) → «ترك النشاط الاقتصادي يتجاوز طاقته»؛ «ينمو بوتيرة صحية» (a healthy pace) → «ينمو بوتيرة جيدة»؛ «يرسم حالتين لاجتماع ديسمبر» (two scenarios) → «يطرح احتمالين لاجتماع ديسمبر»؛ «زادت EBITDA في قطاع الغاز» (a Latin acronym as an Arabic noun) → «زادت هذه الأرباح في قطاع الغاز», the acronym standing once, in parentheses after its Arabic name; and from the news of 10-12 November (2026-11-12): a company's «توجيهات» (guidance) is its «توقعات» wherever it stands («ترفع توجيهاتها للمرة الرابعة» → «ترفع توقعاتها للمرة الرابعة»)؛ «قد تنتهي قريباً نسبياً» (relatively soon) → «قد تنتهي في وقت غير بعيد»؛ «الاجتماع المقبل للاحتياطي الفيدرالي من المقرر أن يُعقد يومي 8 و9 ديسمبر» (the subject, then "is scheduled to") → «ويعقد الاحتياطي الفيدرالي اجتماعه المقبل يومي 8 و9 ديسمبر»؛ «إجمالي صافي ربح المجموعة» (total net profit) → «صافي ربح المجموعة»؛ a measure's long name said in full again and again («الأرباح قبل الفوائد والضرائب والإهلاك والاستهلاك» five times in one results story) is said in full once and then «هذه الأرباح».`;

/** The clitic a count word, a dual or a hedge may carry attached (وثلاث، بألفي، لعامين، وقد): the guard reads through it. */
const CLITIC = "(?:و|ف|ب|ل|ك)?";
/** Quantities written in letters: a rewrite that turns "جزأين من أربعة" into "جزئي" has changed a fact. The word itself is group 1. */
const NUMBER_WORDS = new RegExp(`(?<![\u0620-\u065F\u0670-\u06D3])${CLITIC}(?:ال)?(واحد|واحداً|واحدًا|واحدا|واحدة|اثنان|اثنين|اثني|اثنتان|اثنتين|اثنتي|ثلاث|ثلاثة|أربع|أربعة|خمس|خمسة|ست|ستة|سبع|سبعة|ثماني|ثمانية|تسع|تسعة|عشر|عشرة|عشرون|عشرين|ثلاثون|ثلاثين|أربعون|أربعين|خمسون|خمسين|ستون|ستين|سبعون|سبعين|ثمانون|ثمانين|تسعون|تسعين|مئة|مائة|مئتان|مئتين|مئتي|مائتان|مائتين|مائتي|ألف(?:اً|ًا|ا)?|ألفي|ألفان|ألفين|آلاف|مليون(?:اً|ًا|ا)?|مليوني|مليونان|مليونين|ملايين|مليار(?:اً|ًا|ا)?|ملياري|ملياران|مليارين|مليارات|تريليون(?:اً|ًا|ا)?|تريليوني|تريليونان|تريليونين|تريليونات|نصف|ربع|ثلث|ثلثي|ثلثين|ثلثان|ضعف|ضعفي|ضعفين|ضعفان|أضعاف)(?![\u0620-\u065F\u0670-\u06D3])`, "g");
/** Count-bearing duals (جزأين، شركتين، عامين): a curated list, because the plural suffix ين looks the same. The word itself is group 1. */
const DUALS = new RegExp(`(?<![\u0620-\u065F\u0670-\u06D3])${CLITIC}(?:ال)?(جزأين|جزءان|جزءين|شركتين|شركتان|عامين|عامان|يومين|يومان|شهرين|شهران|أسبوعين|أسبوعان|ساعتين|ساعتان|سنتين|سنتان|مرتين|مرتان|ضعفين|ضعفان|نقطتين|نقطتان|بلدين|بلدان|دولتين|دولتان|ولايتين|ولايتان|مدينتين|مدينتان|قطاعين|قطاعان|مصنعين|مصنعان|بنكين|بنكان|طرفين|طرفان|جانبين|جانبان|مرحلتين|مرحلتان|جولتين|جولتان|صفقتين|صفقتان|اتفاقيتين|اتفاقيتان|خطوتين|خطوتان|حزمتين|حزمتان|سفينتين|سفينتان|ناقلتين|ناقلتان|محطتين|محطتان|مشروعين|مشروعان|عقدين|عقدان|فصلين|فصلان|ربعين|ربعان|نصفين|نصفان|ثلثين|ثلثان|رقمين|رقمان|سهمين|سهمان|منتجين|منتجان|مصدرين|مصدران|وزيرين|وزيران|رئيسين|رئيسان|قرارين|قراران|تقريرين|تقريران|حالتين|حالتان|سيناريوهين|سيناريوهان)(?![\u0620-\u065F\u0670-\u06D3])`, "g");

/**
 * One stem per quantity, whatever its case or gender: the desk's own grammar fixes (ألفين رحلة → ألفي رحلة,
 * ثلاثة شركات → ثلاث شركات) change no fact and must pass the guard; ألفين → ألف (a different count) must not.
 */
const NUMBER_STEMS = [
  [/^(?:واحد|واحداً|واحدًا|واحدا|واحدة)$/, "واحد"],
  [/^(?:اثنان|اثنين|اثني|اثنتان|اثنتين|اثنتي)$/, "اثنان"],
  [/^(?:ثلاث|ثلاثة)$/, "ثلاثة"],
  [/^(?:أربع|أربعة)$/, "أربعة"],
  [/^(?:خمس|خمسة)$/, "خمسة"],
  [/^(?:ست|ستة)$/, "ستة"],
  [/^(?:سبع|سبعة)$/, "سبعة"],
  [/^(?:ثماني|ثمانية)$/, "ثمانية"],
  [/^(?:تسع|تسعة)$/, "تسعة"],
  [/^(?:عشر|عشرة)$/, "عشرة"],
  [/^(?:عشرون|عشرين)$/, "عشرون"],
  [/^(?:ثلاثون|ثلاثين)$/, "ثلاثون"],
  [/^(?:أربعون|أربعين)$/, "أربعون"],
  [/^(?:خمسون|خمسين)$/, "خمسون"],
  [/^(?:ستون|ستين)$/, "ستون"],
  [/^(?:سبعون|سبعين)$/, "سبعون"],
  [/^(?:ثمانون|ثمانين)$/, "ثمانون"],
  [/^(?:تسعون|تسعين)$/, "تسعون"],
  [/^(?:مئة|مائة)$/, "مئة"],
  [/^(?:مئتان|مئتين|مئتي|مائتان|مائتين|مائتي)$/, "مئتان"],
  [/^ألف(?:اً|ًا|ا)?$/, "ألف"],
  [/^(?:ألفان|ألفين|ألفي)$/, "ألفان"],
  [/^مليون(?:اً|ًا|ا)?$/, "مليون"],
  [/^(?:مليونان|مليونين|مليوني)$/, "مليونان"],
  [/^مليار(?:اً|ًا|ا)?$/, "مليار"],
  [/^(?:ملياران|مليارين|ملياري)$/, "ملياران"],
  [/^تريليون(?:اً|ًا|ا)?$/, "تريليون"],
  [/^(?:تريليونان|تريليونين|تريليوني)$/, "تريليونان"],
  [/^(?:ثلثان|ثلثين|ثلثي)$/, "ثلثان"],
  [/^(?:ضعفان|ضعفين|ضعفي)$/, "ضعفان"],
];
function numberStem(word) {
  for (const [re, stem] of NUMBER_STEMS) if (re.test(word)) return stem;
  return word;
}
/** A quantity in letters and the same quantity in digits are one fact (سبع سفن / 7 سفن); fractions and multiples stay words. */
const NUMBER_VALUES = { واحد: "1", اثنان: "2", ثلاثة: "3", أربعة: "4", خمسة: "5", ستة: "6", سبعة: "7", ثمانية: "8", تسعة: "9", عشرة: "10", عشرون: "20", ثلاثون: "30", أربعون: "40", خمسون: "50", ستون: "60", سبعون: "70", ثمانون: "80", تسعون: "90", مئة: "100", مئتان: "200", ألف: "1000", ألفان: "2000", مليون: "1000000", مليونان: "2000000", مليار: "1000000000", ملياران: "2000000000", تريليون: "1000000000000", تريليونان: "2000000000000" };

/** A time, a sum or a measure: beside it «واحد» is a figure a rewrite may not bring in («10 أيام» for «يوم واحد» is a changed fact). */
const MEASURE = /^(?:ثانية|دقيقة|ساعة|يوم|ليلة|أسبوع|شهر|ربع|فصل|عام|سنة|عقد|قرن|جلسة|مرة|دفعة|نقطة|درجة|خانة|مئوية|أساس|مئة|مائة|ألف|مليون|مليار|تريليون|دولار|سنت|يورو|ريال|درهم|دينار|جنيه|ليرة|روبية|ين|يوان|روبل|برميل|طن|كيلوغرام|غرام|جرام|أونصة|لتر|متر|كيلومتر|ميل|قدم|فدان|هكتار|سهم|وحدة|صوت|عضو|شخص|قتيل|جريح)$/;
/** What may stand before a «واحد» that is a number of its own: no noun, so it agrees with none. */
const NO_NOUN = /^[وف]?(?:سوى|إلا|غير|فقط|كل|بينما|لكن|على|إلى|عن|حتى|من|في|مع|أو|أي|ثم|هو|هي|ما|لا|كان|كانت|منها|منهم|بينها|بينهم)$/u;
/** «واحدة من أكبر الشركات» is «إحدى أكبر الشركات»: no count. */
const ONE_OF_THE_MOST = /^\s+من\s+(?:بين\s+)?(?:ال)?(?:أكبر|أهم|أبرز|أقدم|أفضل|أسرع|أعلى|أكثر|أقوى|أغنى|أقل|أشد|أشهر|أوسع|أضخم|أحدث|أوائل|أسوأ|أدنى|أغلى|أصغر|أطول|كبرى|كبريات)(?![\p{L}\p{M}])/u;
/** A percentage, a scale, a compound («واحد وعشرون») or a share of a count («واحدة من خمس سفن»، «واحد من كل عشرة») makes «واحد» a number of its own. */
const ONE_COUNTED = /^\s*%|^\s+(?:من\s+(?:(?:كل|أصل|بين)\s|\d|(?:ال)?(?:اثن|ثلاث|أربع|خمس|ست|سبع|ثماني|تسع|عشر|مئ|مائ|ألف|آلاف|مليون|ملايين)[\p{L}]*(?![\p{L}\p{M}]))|و(?:عشر|ثلاث|أربع|خمس|ست|سبع|ثمان|تسع)(?:ون|ين)(?![\p{L}\p{M}])|ألف|مليون|مليار|تريليون|فاصل)/u;
/** The ways a word may stand in a text: as written, and without the clitics and the article it may carry. «بلد» is not «لد»، so every reading is kept and two words are one when any of theirs meet. */
function readingsOf(word) {
  const w = String(word).replace(/\p{M}/gu, "");
  const out = new Set([w]);
  for (const re of [/^[وف]/, /^[بلك]/, /^[وف][بلك]/, /^[وف]?[بك]?ال/, /^[وف]?لل/]) if (re.test(w)) out.add(w.replace(re, ""));
  for (const x of [...out]) if (/.{2}ا$/.test(x)) out.add(x.slice(0, -1));
  return new Set([...out].filter((x) => x.length >= 2));
}
const sameWord = (a, b) => [...readingsOf(a)].some((x) => readingsOf(b).has(x));
/** Whether a noun stands in a text in the singular «واحد» agreed with. */
const standsIn = (noun, text) => (String(text ?? "").match(/[\p{L}\p{M}]+/gu) ?? []).some((w) => sameWord(w, noun));
/**
 * What «واحد» is where it stands: "figure", a number of its own; null, no number at all («واحدة من أكبر الشركات»); or the
 * noun it agrees with. After a noun it says what the singular said already («في مدينة واحدة»، «للتر الواحد»), so a rewrite may
 * add or drop it, but only beside that singular: «ثلاث محطات» → «محطة واحدة» and «دولة واحدة» → «الدول» change the count
 * (oneChanged(), below). Read as a bare "1" since September, it refused six of the desk's 87 rewrites in the two days after
 * the move to Opus 5.6, nearly all «لماذا يهمّ» (2026-12-25); read as no number at all, the first cure let those two through
 * (the review of the same day). «واحداً» was read by nothing until then, and is `soft`: it holds a rewrite only where one and
 * many are plainly exchanged («مصنعاً واحداً» → «مصانع»), since most of its uses count nothing («ما زال واحداً من كبار…»).
 */
function oneIn(text, m) {
  const after = text.slice(m.index + m[0].length, m.index + m[0].length + 32);
  if (ONE_OF_THE_MOST.test(after)) return null;
  if (ONE_COUNTED.test(after)) return "figure";
  const soft = /ا$|اً$|ًا$/.test(m[1]);
  const noun = text.slice(Math.max(0, m.index - 40), m.index).match(/([\p{L}\p{M}]{2,})\s+$/u)?.[1];
  // «غرقت واحدة من السفن الثلاث»: a word ending in «ت» before «واحدة» is her verb, not her noun.
  if (soft) return noun && /(?:ا|اً|ًا|ء|ءً)$/.test(noun) && !NO_NOUN.test(noun) ? { noun, the: false, soft } : null;
  // «لليلة واحدة» is the name of a rate, overnight, and «الأثر واحد» says the same, not how many.
  if (/^[وف]?لليلة$/.test(noun ?? "")) return { noun: "ليلة", the: false, soft: true };
  if (!noun || NO_NOUN.test(noun) || (/ت$/.test(noun) && /ة$/.test(m[1]))) return "figure";
  // The adjective takes the article its noun takes: «أغرقت الحرب واحدة من السفن» counts a ship, not the war.
  const the = /^[وف]?(?:لل|[بك]?ال)/.test(noun);
  if (the && m[0] === m[1] && !/^\s+من(?![\p{L}\p{M}])/u.test(after)) return null;
  return the === /^ال/.test(m[0]) && (the || m[0] === m[1]) ? { noun, the } : "figure";
}
const isFigure = (text, m) => !/الاثنين$/.test(m[0]) && (numberStem(m[1]) !== "واحد" || oneIn(text, m) === "figure");
/** The nouns a text counts as one («يوم واحد»، «للتر الواحد»), each with where it stands. «في آن واحد»، «في وقت واحد» is "together". */
const onesOf = (text) =>
  [...normalizeDigits(String(text ?? "")).matchAll(NUMBER_WORDS)]
    .filter((m) => numberStem(m[1]) === "واحد")
    .map((m) => ({ ...oneIn(m.input, m), at: m.index }))
    .filter((o) => o.noun && !/^[وف]?(?:آن|وقت)$/.test(o.noun));
const ONE_IN_DIGITS = /(?<![\d١-٩.,٫])[1١](?![\d٠-٩]|[.,٫]\d)/u;
/** «إحدى الدول» and «واحدة من الدول» are one fact. */
const ONE_OF = /(?<![\p{L}\p{M}])[وفبلك]{0,2}(?:إحدى|أحد)\s+(?!عشر)/gu;
const oneOfs = (text) => (String(text ?? "").match(ONE_OF) ?? []).length;

/** Digits and number words of a text, as a list of tokens a rewrite may rearrange but never invent or lose. */
function numberTokens(text) {
  // "13 بالمئة" and "13%" are one figure: the percent phrase is a unit, not the quantity مئة.
  const t = normalizeDigits(String(text ?? ""))
    .replace(/٬/g, ",")
    .replace(/٫/g, ".")
    .replace(/\s*(?:بالمئة|بالمائة|في المئة|في المائة)(?![\u0620-\u065F\u0670-\u06D3])/g, "%");
  // A thousands separator is formatting, not fact: "4,000" and "4000" are one figure.
  const digits = (t.match(/\d[\d.,]*\d|\d/g) ?? []).map((n) => n.replace(/[.,]+$/, "").replace(/,(?=\d{3}(?!\d))/g, ""));
  const words = [...t.matchAll(NUMBER_WORDS)].filter((m) => isFigure(t, m)).map((m) => NUMBER_VALUES[numberStem(m[1])] ?? numberStem(m[1]));
  return [...digits, ...words];
}
/**
 * The desks' rounding of a large count: «نحو 456 ألف مستثمر» for 455758 (beside الشرق الأوسط's economy desk,
 * 2026-09-24). For every figure of 10,000 or more a story has, its value in thousands, millions or billions to
 * at most two decimals, each mapped to the figure it rounds. A rewrite may write one with its scale word
 * (ألف، مليون، مليار), and the rounding carries its figure: that is reporting, not a changed fact.
 */
function roundingsOf(numbers) {
  const out = new Map();
  for (const n of numbers) {
    const v = Number(n);
    // A scale word's own token («مليار» is "1000000000") is not a figure to round: it would make "1000" known.
    if (!Number.isFinite(v) || v < 10000 || SCALE_TOKENS.has(n)) continue;
    for (const d of [1e3, 1e6, 1e9]) {
      const s = v / d;
      if (s < 1) continue;
      for (const k of [0, 1, 2]) {
        const r = String(Number(s.toFixed(k)));
        if (!out.has(r)) out.set(r, n);
      }
    }
  }
  return out;
}
/** The tokens a scale word leaves (ألف is "1000"; the plurals have no single value). */
const SCALE_TOKENS = new Set(["1000", "1000000", "1000000000", "1000000000000", "آلاف", "ملايين", "مليارات", "تريليونات"]);

/**
 * A Latin token the guard protects is a name, a ticker, an acronym or a unit: it carries a capital
 * letter or a digit, or it is short. An all-lowercase English word of four letters or more (outlook,
 * total, know-how) is never a fact — it is a word the writer failed to translate — so the desk is
 * allowed to turn it into Arabic. 2026-09-21: ten of 68 articles carried one, and the guard was the
 * reason the copy desk could not fix them.
 */
function latinTokens(text) {
  return (String(text ?? "").match(/[A-Za-z][A-Za-z0-9&+.-]*[A-Za-z0-9]|[A-Za-z]/g) ?? [])
    .filter((w) => !/^[a-z][a-z-]{3,}$/.test(w))
    .map((w) => w.toLowerCase());
}
/**
 * The short «…» spans of a text: company, brand and programme names the story must keep. An Arab outlet's name
 * is a source tag, not a fact, and may leave (the desks do not cite one another for public facts, 2026-09-24).
 */
function quotedNames(text) {
  return [...String(text ?? "").matchAll(/«([^«»\n]{1,40})»/g)]
    .map((m) => m[1].trim())
    .filter((n) => n && n.split(/\s+/).length <= 4 && !BANNED.some((r) => r.hard && n.match(r.re)) && !ARAB_OUTLET_NAMES.includes(n));
}
/**
 * A text with every dash written one way, for looking a name up: «شرق–غرب» and «شرق-غرب»، «إيجيترانس – نوسكو» and
 * «إيجيترانس-نوسكو» are one name, and a desk that typed the other dash was refused for a lost fact (2026-12-25: three
 * rewrites in two days, an analysis's whole body among them).
 */
const oneDash = (text) => String(text ?? "").replace(/\s*[-‐‑‒–—−]\s*/g, "-");
/**
 * The duals a text holds, each read whatever its case: «شركتان» and «شركتين» are one fact, and a desk that put the case
 * right («مع شركتان» → «مع شركتين») was refused for a changed number (a review of 2026-11-01).
 */
// «المنتجين»، «المصدرين» with the article are producers and exporters, a plural of the same letters.
const dualsOf = (text) => [...String(text ?? "").matchAll(DUALS)].filter((m) => !/ال(?:منتج|مصدر)ين$/.test(m[0]) || /عن\s+$/.test(m.input.slice(0, m.index))).map((m) => m[1].replace(/^جزأ/, "جزء").replace(/ان$/, "ين"));

/** The days of the week a text names, each time it does. */
const dayList = (text) => [...String(text ?? "").replace(/\p{M}/gu, "").matchAll(/(?<![\p{L}])[وفبك]{0,2}(?:ال|لل)([أإا]حد|[إا]ثنين|ثلاثاء|[أا]ربعاء|خميس|جمعة|سبت)(?![\p{L}])/gu)].map((m) => m[1].replace(/^[أإ]/, "ا"));
const daysOf = (text) => new Set(dayList(text));

/** The same word twice in a row (the back-reference is the point: "يتوسعون يتوسعون"). */
const STUTTER = /(?<![\u0620-\u065F\u0670-\u06D3])([\u0620-\u065F\u0670-\u06D3]{3,})\s+\1(?![\u0620-\u065F\u0670-\u06D3])/;
/**
 * The hedges an expectation is written with, read through an attached clitic (وقد، ومن المتوقع), in two
 * kinds (see hedgeKind): what is uncertain and what is promised. A rewrite may say a hedge another way of
 * the same kind («يرجّح أن» → «والأرجح أن»), never drop it from its claim. "يعد" counts only in its promise
 * sense (يعد بخفض), never as "is considered". "قد" is a hedge only before a present-tense verb («قد يرفع»،
 * «قد تتراجع»); before a past verb it is emphasis («وقد ارتفع»، «فقد قفز»), and "لقد" never hedges. A verb in
 * «ن» after it is past in these stories («فقد نقلت»، and «فقد نحو 3%» is the verb "lost"), and so is one in
 * «ت» that ends in «ت» («وقد تراجعت»): on 2026-09-24 «فقد نقلت «ذا ناشونال»» read as a hedge refused every
 * desk rewrite of the first في العمق body. "يقدّر" and "تقديرات" leave a figure an estimate. Marks are
 * read through («يُتوقع» is «يتوقع»).
 */
// Word edges are letters and marks, not the Arabic block: «،» and «؛» sit inside it, and «والأرجح،» must count.
const HEDGES = new RegExp(`(?<![\\p{L}\\p{M}])${CLITIC}(?:ال)?(يتجه|تتجه|قد(?<!لقد)(?= (?:ي|ت(?![\\p{L}\\p{M}]*ت(?![\\p{L}\\p{M}]))))|من المتوقع|متوقع|متوقعة|مرشح|مرشحة|محتمل|محتملة|من المحتمل|أرجح|مرجح|يرجح|ترجح|ربما|يبدو|تبدو|يستبعد|يتوقع|تتوقع|توقعات|توقع|يقدر|تقدر|يقدرون|تقديرات|تعهد|تعهدت|يعد(?=(?: [؀-ۿ]+){0,2} ب[؀-ۿ])|تعد(?=(?: [؀-ۿ]+){0,2} ب[؀-ۿ])|وعد|وعدت|يعتزم|تعتزم|يخطط|تخطط|قريبا|إذا(?<!ما إذا)|في حالة|في حال|لو|افتراض|سيناريو|ما لم|ما دام|ما دامت|طالما|شريطة|بشرط)(?![\\p{L}\\p{M}])`, "gu");
// Three kinds: what is uncertain (a forecast or a possibility: «تتوقع المنظمة» may become «ترجّح المنظمة», both
// leave the claim open), what is promised (a pledge or a plan is not a likelihood), and what holds only on a condition
// (2026-10-29: the World Bank's 79 dollars «في ظل افتراض… عودة تدفقات النفط عبر الممرات البحرية» and 105 «إذا تعطلت
// إمدادات إضافية بنحو 5 ملايين برميل يومياً» went out bare; «إذا» may become «في حال», never nothing). «ما إذا» is
// "whether", no condition: the desk is told to write it «هل», and the guard had refused that very fix; «في حالة» and
// «لو» keep a condition as «في حال» does (the review of 2026-10-30).
function hedgeKind(word) {
  if (/^(?:تعهد|تعهدت|يعد|تعد|وعد|وعدت|يعتزم|تعتزم|يخطط|تخطط|قريبا)$/.test(word)) return "promised";
  if (/^(?:إذا|في حالة|في حال|لو|افتراض|سيناريو|ما لم|ما دام|ما دامت|طالما|شريطة|بشرط)$/.test(word)) return "conditional";
  return "uncertain";
}
// «كان … قد» is the pluperfect ("had"), never a hedge: a masculine past of the تفاعل and تفعّل forms opens with «ت» as a
// present does, so «وكان مؤشر ناسداك المركب قد تراجع 5.5%» read as one and the desk's plain «وتراجع المؤشر…» was
// refused for dropping it (2026-11-06), though the house style itself offers «وكان … قد» as an opener. «كان» must open
// the same clause as «قد», at most eight words before it, with no punctuation and no particle or conjunction that opens
// another clause between («وكان البنك يرى أنها قد تتراجع»، «وكانت الصادرات مستقرة لكنها قد تتراجع» keep their hedge);
// a «كان» inside a relative clause is not that clause's («الأسعار التي كانت مستقرة قد ترتفع» is "may rise"); and a verb
// in «تت» is a present («قد تتباطأ»), as one in «ي» is. The review of 2026-11-06 found those three let through.
const PLUPERFECT = /(?<![\p{L}\p{M}])(?<!(?:الذي|التي|الذين|اللذان|اللذين|اللتان|اللتين|اللواتي|اللاتي|اللائي|ما|من) )[وف]?(?:كان|كانت|كانوا|كانا|كانتا)(?: (?!(?:[وفلب]?[أإ]ن(?:ه|ها|هم|هما|هن|نا|ني)?|و?لكن(?:ه|ها|هم|هما|هن)?|بينما|فيما|حين|حينما|عندما|بعدما|لأن|إذ|ثم|حتى|كي|لكي|لو)(?![\p{L}\p{M}]))[^\s،؛.:؟!]+){0,8} $/u;
const hedgeKinds = (text) => {
  const plain = String(text ?? "").replace(/\p{M}/gu, "");
  const at = (m) => m.index + m[0].length;
  const pluperfect = (m) => m[1] === "قد" && plain.startsWith(" ت", at(m)) && !plain.startsWith(" تت", at(m)) && PLUPERFECT.test(plain.slice(0, m.index));
  return new Set([...plain.matchAll(HEDGES)].filter((m) => !pluperfect(m)).map((m) => hedgeKind(m[1])));
};
// «تُقدَّر قيمته بـ3.2 مليار» come back as «قيمته التقديرية 3.2 مليار» or «3.2 مليار تقديراً» is the estimate it was: the guard
// knew the verb alone and refused all three ways of saying it (Retal's project, a test of 2026-12-28). The adjective has to be
// new to the story: one that stood beside another figure covers no estimate turned into a fact.
const ESTIMATE_VERB = /^(?:يقدر|تقدر|يقدرون|تقديرات)$/;
const ESTIMATED = /(?<![\p{L}\p{M}])[وفبلك]?(?:ال)?(?:تقديري(?:ة|ا)?|تقديرا(?! ل)|مقدر(?:ة|ا)?(?= (?:ب|نحو|عند)))(?![\p{L}\p{M}])/gu;
const estimated = (text) => (String(text ?? "").replace(/\p{M}/gu, "").match(ESTIMATED) ?? []).length;
const onlyEstimates = (sentence) => [...String(sentence).replace(/\p{M}/gu, "").matchAll(HEDGES)].filter((m) => hedgeKind(m[1]) === "uncertain").every((m) => ESTIMATE_VERB.test(m[1]));
const sentencesOf = (text) => String(text ?? "").split(/(?<=[.؟!])\s+|\n+/).map((s) => s.trim()).filter((s) => s.split(/\s+/).length >= 3);

/**
 * Every hedged claim of the original that is still in the story must still be hedged. A claim is found by
 * its words (the rewritten sentence that carries most of them, and the one after it, since the desk may
 * split a sentence); a claim the desk cut as a repeat or as unsupported is no longer in the story and asserts
 * nothing. Returns the first claim that came back as an assertion, or null.
 */
function assertedClaim(before, after) {
  // The sentence after is read with it only inside the same paragraph: a split sentence stays in its paragraph,
  // and the next paragraph's own «قد» must not cover a forecast turned into a fact.
  const target = String(after ?? "")
    .split(/\n\s*\n/)
    .flatMap((para, p) => sentencesOf(para).map((s) => ({ s, p, words: new Set(contentWords(s)) })));
  const newlyEstimated = estimated(after) > estimated(before);
  for (const sentence of sentencesOf(before)) {
    const kinds = hedgeKinds(sentence);
    if (!kinds.size) continue;
    const words = contentWords(sentence);
    if (!words.length) continue;
    let best = -1;
    let score = 0;
    target.forEach((t, i) => {
      const share = words.filter((w) => t.words.has(w)).length / words.length;
      if (share > score) [best, score] = [i, share];
    });
    if (best < 0 || score < 0.34) continue;
    // A question asserts nothing, so it cannot turn a hedge into a claim: an explainer's hedged statement headline
    // («… قد تغيّر كلفته …») rewritten as the question it answers was refused here, while the checker demanded that
    // very question, and the explainer was thrown away (2026-10-18).
    if (/؟\s*$/.test(target[best].s)) continue;
    const next = target[best + 1]?.p === target[best].p ? target[best + 1].s : "";
    const kept = hedgeKinds(`${target[best].s} ${next}`);
    if (newlyEstimated && onlyEstimates(sentence) && estimated(target[best].s) > estimated(sentence)) kept.add("uncertain");
    if ([...kinds].some((k) => !kept.has(k))) return sentence;
  }
  return null;
}

/** Each list's words, once: a body is read against itself sentence by sentence. */
const WORDS_OF = new WeakMap();
/** The sentence of `list` that tells what `sentence` does, by the content words they share, or -1. */
function tellsSame(sentence, list) {
  const words = contentWords(sentence);
  let best = -1;
  let score = 0;
  if (!WORDS_OF.has(list)) WORDS_OF.set(list, list.map((s) => new Set(contentWords(s))));
  WORDS_OF.get(list).forEach((has, i) => {
    const share = words.filter((w) => has.has(w)).length / Math.max(1, words.length);
    if (share > score) [best, score] = [i, share];
  });
  return score >= 0.34 ? best : -1;
}
/** Two forms of one noun, singular and plural, by the consonants they share («بنك» and «بنوك»، «فرع» and «فروعه»). */
const bareNoun = (word) => String(word).replace(/\p{M}/gu, "").replace(/^[وف]?ل(?=لي(?:لة|ال))|^[وف]?[بك]?(?:ال|لل)|^[وف](?=.{4})/, "").replace(/(?<=.{3})(?:ه|ها|هم|ا)$/, "");
const rootOf = (word) => (/^أيام/.test(bareNoun(word)) ? "يوم" : bareNoun(word) === "يوم" ? "يوم" : bareNoun(word).replace(/(?:اء|ات|ون|ين|ان|ية|ة|ت|اً|ا)$/, "").replace(/[اويأإآىئؤء]/g, ""));
const kin = (a, b) => rootOf(a).length >= 2 && rootOf(a) === rootOf(b);
/** The plurals of a noun a text has («بنوك»، «أشهراً»، «مصانعها»، «دول» of «دولة»), by their form; never another word of its root («اتفاقية» beside «اتفاق»). */
const pluralsOf = (noun, text) =>
  (String(text).match(/[\p{L}\p{M}]+/gu) ?? []).filter((w) => {
    if (!kin(w, noun) || sameWord(w, noun)) return false;
    const bare = bareNoun(w).replace(/ا$/, "");
    return /^أ.+|(?:ات|ون|ين|اء)$|^.{2}[وا].{1,2}$|^.{2}ا.{3}$/.test(bare) || (/ة$/.test(noun) && bare.length === 3 && !/[ةت]$/.test(bare));
  });
/** «مصنعاً من مصانعها»، «مصنعاً من بين مصانعها» is one. */
const oneFrom = (noun, text) => [...String(text).matchAll(/([\p{L}\p{M}]+)\s+من\s+(?:بين\s+)?([\p{L}\p{M}]+)/gu)].some((m) => sameWord(m[1], noun) && pluralsOf(noun, m[2]).length);
/** «إحدى الدول» counts a country as «دولة واحدة» does; «أحد المحللين» counts none. */
const oneOfThem = (noun, text) => [...String(text).matchAll(/(?<![\p{L}\p{M}])[وفبلك]{0,2}(?:إحدى|أحد)\s+([\p{L}\p{M}]+)/gu)].some((m) => kin(m[1], noun));
/**
 * Whether a text has a noun as one of its kind: in the singular, without the article when `the` is false («ديون الشركة» is no
 * «شركة واحدة»); and, for a measure, as an amount and no name of a time («خلال عام»، «خسر دولاراً», never «يوم الثلاثاء»،
 * «عام 2026»، «كل يوم»), unless the name will do (`named`: «في يوم واحد» → «يوم الثلاثاء»).
 */
function singlyIn({ noun, the, named = false }, text) {
  const words = [...String(text).matchAll(/(?:([\p{L}\p{M}]+)\s+)?(?<![\p{L}\p{M}])(?=([\p{L}\p{M}]+)(?:\s+([\p{L}\p{M}\d]+))?)/gu)];
  const measure = !named && [...readingsOf(noun)].some((w) => MEASURE.test(w));
  return words.some(([, before, word, after]) =>
    sameWord(word, noun) && (the || !/^[وف]?(?:لل|[بك]?ال)/.test(word)) &&
    !(measure && (/^\d|^(?:ال(?:[أا]حد|[إا]ثنين|ثلاثاء|[أا]ربعاء|خميس|جمعة|سبت)|يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر)$/.test(after ?? "") || /^[وف]?(?:كل|أي|هذا|هذه)$/.test(before ?? ""))));
}
/**
 * The noun whose count a rewritten field changed by way of «واحد», or null. «واحد» says over again what a singular says, so it
 * may come or go beside that singular, for another word of the same count («تقدير واحد» → «رقم واحد»), or for «إحدى الدول».
 * It may not go where the noun goes plural («ناقلة واحدة» → «ناقلات»), nor come where the sentence had another count («ثلاث
 * محطات» → «محطة واحدة») or, in a story with no "one" of its own (`knownOne`), where nothing counted one. Read sentence by
 * sentence, with the ones beside it, since the desk splits and joins them: read over the whole story, any «أحد المحللين»
 * switched it off (the second review of 2026-12-25). A sentence that leaves the field is the whole story's to answer for
 * (judgeRewrite()).
 */
function oneChanged(was, now, knownOne) {
  const [old, fresh] = [sentencesOf(was), sentencesOf(now)];
  const near = (list, i) => list.slice(Math.max(0, i - 1), i + 2).join(" ");
  const counts = (text) => new Set([...numberTokens(text).filter((t) => t !== "1"), ...dualsOf(text)]);
  const same = (ones, { noun }) => ones.some((o) => sameWord(o.noun, noun));
  // As many of that noun as before, wherever a split or a join has put them.
  const times = (text, { noun }) => onesOf(text).filter((o) => sameWord(o.noun, noun)).length;
  // The noun's plural stands in the one text and not in the other, which has no «أحد» of them either: one and many were exchanged.
  const manyFor = ({ noun }, many, one) => pluralsOf(noun, many).length > 0 && !pluralsOf(noun, one).length && !oneOfThem(noun, many) && !oneFrom(noun, many);
  for (const [i, sentence] of fresh.entries()) {
    const ones = onesOf(sentence);
    if (!ones.length) continue;
    const at = tellsSame(sentence, old);
    const source = at >= 0 ? near(old, at) : was;
    for (const one of ones) {
      if (at >= 0 && times(now, one) > times(was, one) && manyFor(one, source, near(fresh, i))) return one.noun;
      const had = onesOf(source);
      if (one.soft || same(had, one) || had.length >= onesOf(at >= 0 ? near(fresh, i) : now).length || oneOfThem(one.noun, source) || singlyIn(one, source)) continue;
      if (!knownOne || (at >= 0 && [...counts(old[at])].some((t) => !counts(sentence).has(t)))) return one.noun;
    }
  }
  for (const [i, sentence] of old.entries()) {
    const ones = onesOf(sentence);
    const at = ones.length ? tellsSame(sentence, fresh) : -1;
    if (at < 0) continue;
    const around = near(fresh, at);
    const left = onesOf(around);
    for (const one of ones) {
      if (times(now, one) >= times(was, one)) continue;
      if (manyFor(one, around, near(old, i))) return one.noun;
      if (!one.soft && !same(left, one) && left.length < onesOf(near(old, i)).length && !oneOfThem(one.noun, around) && !singlyIn({ ...one, named: true }, around) && !numberTokens(around).includes("1")) return one.noun;
    }
  }
  return null;
}

/**
 * The day of the week a rewritten field put in another's place, or null. «الاثنين» had been read as "2" and the other six as
 * nothing, so «الثلاثاء» could come back as «الجمعة». A day may leave (the desk cuts a story's own day) and one may come in
 * for «اليوم» or a date, which the desk is asked to write: seven of the desk's rewrites in the history do. A day told
 * no more often than before has only moved with its fact, as when two sentences are joined; and one the story tells of
 * something else is a swap only in the place of the day that went, beside the same word («قبل اجتماع أوبك الخميس» may come in
 * where the story's own «الثلاثاء» left).
 */
const besideDay = (text, day) => {
  const words = String(text).replace(/\p{M}/gu, "").match(/[\p{L}\d]+/gu) ?? [];
  return words.flatMap((w, i) => (dayList(w)[0] === day ? [words[i - 1] === "يوم" ? words[i - 2] : words[i - 1], words[i + 1]] : [])).filter((w) => w && w.length > 2);
};
function daySwapped(was, now) {
  const old = sentencesOf(was);
  const fresh = sentencesOf(now);
  const times = (text, day) => dayList(text).filter((d) => d === day).length;
  for (const [i, sentence] of old.entries()) {
    const days = [...daysOf(sentence)];
    // «غداة قرار الأربعاء» is Thursday.
    const at = days.length && !/غداة|(?<![\p{L}])(?:اليوم|يوم)\s+(?:التالي|السابق|نفسه)|(?:قبل|بعد)\s+(?:ذلك\s+)?بيوم|أمس/u.test(sentence) ? tellsSame(sentence, fresh) : -1;
    if (at < 0) continue;
    const near = daysOf(fresh.slice(Math.max(0, at - 1), at + 2).join(" "));
    const came = [...daysOf(fresh[at])].find((d) => !days.includes(d) && times(now, d) > times(was, d));
    const gone = days.filter((d) => !near.has(d));
    if (came && gone.length && (!times(was, came) || gone.some((d) => besideDay(sentence, d).some((w) => besideDay(fresh[at], came).includes(w))))) return `ال${came}`;
  }
  return null;
}

/** The house writes tanween on the alef (اً), not before it (ًا); models mix the two. */
function houseTanween(text) {
  return String(text ?? "").replace(/ًا/g, "اً");
}

/** How far each field may shrink or grow; the body's floor is set per story by how much of it repeats. */
const BOUNDS = { title: [0.45, 1.6], subtitle: [0.5, 1.5], lede: [0.6, 1.5], whyItMatters: [0.35, 1.3], body: [0.8, 1.25] };

/**
 * Judges one rewritten field on its own: everything but the facts, which are counted over the whole story
 * (see `judgeRewrite`). Returns { ok, reason }. `floor` overrides the lower length bound.
 */
export function fieldGuard(field, before, after, { floor } = {}) {
  const a = String(before ?? "").trim();
  const b = String(after ?? "").trim();
  if (!b) return { ok: false, reason: "empty" };
  if (b === a) return { ok: false, reason: "unchanged" };
  if (/https?:\/\/|\]\(/.test(b)) return { ok: false, reason: "link introduced" };
  // A word repeated back to back ("يتوسعون يتوسعون") is a model stutter, never Arabic.
  if (STUTTER.test(b) && !STUTTER.test(a)) return { ok: false, reason: "a word was doubled" };
  const [lo0, hi] = BOUNDS[field] ?? [0.6, 1.5];
  const lo = floor ?? lo0;
  const ratio = b.length / Math.max(1, a.length);
  if (ratio < lo || ratio > hi) return { ok: false, reason: `length ${ratio.toFixed(2)}x` };
  if (arabicRatio(a) > 0.5 && arabicRatio(b) < 0.55) return { ok: false, reason: "not Arabic enough" };
  if (field === "body") {
    const heads = (t) => (t.match(/^## .*$/gm) ?? []).length;
    if (heads(a) !== heads(b)) return { ok: false, reason: "subheads changed" };
  }
  return { ok: true };
}

/** Words by which a sentence says a figure is a fall or below zero, so that its minus sign may go. */
const BELOW_ZERO = /خسار|خسائر|عجز|سالب|سلبي|دون الصفر|تحت الصفر/;
/** What a count in letters has after it when it is a figure: its scale, or the unit it is told in. */
const FIGURE_AFTER = /^\s+(?:[آأ]لاف|ألف|ملايين|مليون|مليارات|مليار|تريليونات|تريليون|نقاط|نقطة|دولار|يورو|ريال|درهم|دينار|جنيه|(?:في|ب)\s?الم(?:ئة|ائة))/u;
/** «خمسة ملايين» as «5 ملايين»: a count of one word before its scale or unit; a compound («خمسة وعشرين مليون») stays as it is. */
const inDigits = (text) =>
  String(text ?? "").replace(NUMBER_WORDS, (word, bare, ...rest) => {
    const [at, all] = rest.slice(rest.findIndex((x) => typeof x === "number"));
    const value = Number(NUMBER_VALUES[numberStem(bare)]);
    if (!(value > 1 && value < 1000) || !FIGURE_AFTER.test(all.slice(at + word.length))) return word;
    const last = all.slice(0, at).match(/([\p{L}\p{M}]+)\s+$/u)?.[1] ?? "";
    return NUMBER_VALUES[numberStem(last.replace(/^[وفبلك](?=.{3})/, ""))] || NUMBER_VALUES[numberStem(last)] ? word : `${word.slice(0, word.length - bare.length)} ${value}`;
  });

/**
 * A figure of the story that a rewrite gives another meaning, or null: the same digits as a percentage where the story
 * has points, in millions where it has none, with a minus it never had, or rising where the story has it only fall. The guard had read digits alone, so all of these passed (2026-12-23, found
 * beside Codex's report on the language fix). Each needs the story to say the contrary: a figure it prints anywhere without
 * a unit, or in sentences that go both ways, decides nothing.
 */
export function changedMeaning(before, after) {
  const told = writtenFigures(before);
  // A figure told in letters is told: «خمسة ملايين برميل» beside «5 مليارات دولار», which the desk wrote «5 ملايين برميل» as
  // the house does, was read as the billions turned into millions, and the story lost its whole rewritten body, twice
  // (Iraq's oil investments, 2026-12-26). It answers for a figure of its own scale and unit alone.
  const inLetters = writtenFigures(inDigits(before));
  // «ارتفعت المبيعات 20% وتراجعت الأرباح 10%» come back with the two figures in each other's place.
  const changedPlaces = (f, own) => own.every((o) => o.way * f.way < 0) && told.some((g) => g.kind === f.kind && g.value !== f.value && sameThing(g, f) && now.some((h) => h.value === g.value && own.some((o) => sameThing(h, o))));
  const clash = (f, o) => f.scale !== o.scale || (f.kind && o.kind && f.kind !== o.kind && !(/^(?:points|point|basis)$/.test(f.kind) && /^(?:points|point|basis)$/.test(o.kind) && [f.kind, o.kind].includes("point"))) || (f.whose && o.whose && f.whose !== o.whose);
  const now = writtenFigures(after);
  for (const f of now) {
    // «خسرت 5 ملايين دولار» came back as «ربحت 5 ملايين دولار» and passed: a profit is no word of rising (2026-12-28).
    const alike = f.side ? [...told, ...inLetters].filter((o) => o.value === f.value && o.scale === f.scale && (o.kind === f.kind || !o.kind || !f.kind)) : [];
    if ((f.kind || f.scale !== 1) && alike.length && alike.every((o) => o.side * f.side < 0)) return `${figureName(f)}: a ${f.side > 0 ? "loss" : "gain"} told as a ${f.side > 0 ? "gain" : "loss"}`;
    const own = told.filter((o) => o.value === f.value);
    if (!own.length) continue;
    own.push(...inLetters.filter((o) => o.value === f.value && o.scale === f.scale && o.kind === f.kind && !own.some((x) => x.scale === o.scale && x.kind === o.kind)));
    if ((f.kind || f.scale !== 1) && own.every((o) => (o.kind || o.scale !== 1) && clash(f, o))) return `${figureName(own[0])} → ${figureName(f)}`;
    if (f.minus && own.every((o) => !o.minus && o.way >= 0)) return `${figureName(own[0])} → ${figureName(f)}`;
    if ((f.kind || f.scale !== 1) && f.way && (own.every((o) => turned(o, f)) || changedPlaces(f, own))) return `${figureName(own[0])}: a ${f.way > 0 ? "fall" : "rise"} told as a ${f.way > 0 ? "rise" : "fall"}`;
  }
  for (const s of sentencesOf(after)) {
    const bare = writtenFigures(s).filter((f) => f.kind || f.scale !== 1).find((f) => !f.minus && told.some((o) => o.value === f.value) && told.filter((o) => o.value === f.value).every((o) => o.minus));
    if (bare && !movesIn(s).down && !BELOW_ZERO.test(s)) return `−${figureName(bare)} → ${figureName(bare)}`;
  }
  return null;
}

const STORY_FIELDS = ["title", "subtitle", "lede", "whyItMatters", "body"];
const storyText = (d) => STORY_FIELDS.map((f) => String(d[f] ?? "")).join("\n");

/** How much of the body only repeats what the headline, dek, lede or an earlier body sentence said: the share the desk may cut. */
function repeatedShare(draft) {
  const seen = new Set(contentWords(`${draft.title}\n${draft.subtitle}\n${draft.lede}`));
  let repeated = 0;
  let total = 0;
  for (const s of sentencesOf(draft.body)) {
    const words = contentWords(s);
    total += s.length;
    if (words.length && words.filter((w) => seen.has(w)).length / words.length >= 0.6) repeated += s.length;
    words.forEach((w) => seen.add(w));
  }
  return total ? repeated / total : 0;
}

/**
 * Accepts or refuses each rewritten field. A field is refused for its own faults (length, a stutter, a lost
 * subhead) or when it carries a figure, a Latin token or a dual the story did not have. Then the story as a
 * whole must keep every figure, «» name, Latin token and dual it had, and every hedged claim still in it
 * must still be hedged; a field that broke that goes back to its original, until the story holds.
 * Returns { accepted: {field: text}, rejected: [{field, reason, proposal}] }.
 */
/** A refusal for the story's length, and the words it would have kept. */
const FELL_UNDER = /^length: the story would fall to (\d+) words/;

export function judgeRewrite(draft, proposal, fields, { year = new Date().getUTCFullYear(), minFloor = 0.55, minWords = 0 } = {}) {
  const before = storyText(draft);
  // The current year is the one figure a rewrite may drop (the desks print the year only when it is not this
  // one); it is exempt from the loss check below, never from the invention check.
  const had = { numbers: new Set(numberTokens(before)), latin: new Set(latinTokens(before)), duals: new Set(dualsOf(before)), names: [...new Set(quotedNames(before))], ones: onesOf(before).filter((o) => !o.soft).map((o) => o.noun) };
  // The body may shrink by what repeats, never below 55% of itself unless the caller lowers that floor for a
  // story that is nearly all repetition (pipeline/copydesk.mjs --floor=…, reviewed by hand).
  const floor = minFloor < 0.55 ? minFloor : Math.max(0.55, Math.min(0.8, 1 - repeatedShare(draft) - 0.05));
  // A large count rounded the desks' way (455758 → «نحو 456 ألف») is the same fact; a scale word comes with it.
  const rounded = roundingsOf(had.numbers);
  // (a rounding may coincide with a figure the story has: «50 ألفاً في المئة» for 50000% beside «نحو 50 من أسهمه»)
  const known = (t, tokens, swapsOneOf, after) => had.numbers.has(t) || (t === "1" && (had.ones.length > 0 || (swapsOneOf && !ONE_IN_DIGITS.test(after)))) || rounded.has(t) || (SCALE_TOKENS.has(t) && tokens.some((x) => rounded.has(x)));
  const accepted = {};
  const rejected = [];
  for (const f of fields) {
    if (typeof proposal[f] !== "string") continue;
    const after = houseTanween(proposal[f]).trim();
    const local = fieldGuard(f, draft[f], after, f === "body" ? { floor } : {});
    if (!local.ok) {
      if (local.reason !== "unchanged") rejected.push({ field: f, reason: local.reason, proposal: f === "body" ? undefined : after });
      continue;
    }
    const tokens = numberTokens(after);
    // A rounding is the same fact under its own scale word alone: «نحو 456 مليون مستثمر» for 455758 passed, the 456
    // being a known rounding and its word unread (2026-11-22).
    const misScaled = scaledCounts(after).filter((c) => !had.numbers.has(c.token) && rounded.has(c.token) && ![...had.numbers].some((n) => roundsTo(c, Number(n)))).map((c) => c.token);
    const invented = [...misScaled, ...tokens.filter((t) => !known(t, tokens, oneOfs(draft[f]) > oneOfs(after), after)), ...latinTokens(after).filter((t) => !had.latin.has(t)), ...dualsOf(after).filter((t) => !had.duals.has(t))];
    if (invented.length) {
      rejected.push({ field: f, reason: `numbers changed (${[...new Set(invented)].slice(0, 4).join("، ")})`, proposal: f === "body" ? undefined : after });
      continue;
    }
    const one = oneChanged(String(draft[f] ?? ""), after, had.ones.length > 0 || had.numbers.has("1"));
    if (one) {
      rejected.push({ field: f, reason: `numbers changed (واحد: ${one})`, proposal: f === "body" ? undefined : after });
      continue;
    }
    const day = daySwapped(String(draft[f] ?? ""), after);
    if (day) {
      rejected.push({ field: f, reason: `the day changed (${day})`, proposal: f === "body" ? undefined : after });
      continue;
    }
    const turned = changedMeaning(before, after);
    if (turned) {
      rejected.push({ field: f, reason: `a figure changed its meaning (${turned})`, proposal: f === "body" ? undefined : after });
      continue;
    }
    accepted[f] = after;
  }
  // A news story the desk would cut under the publication floor keeps its own lede and body (2026-10-18: the floor
  // is a developed report's, and the desk's job is the Arabic, not the length).
  if (minWords && (accepted.body != null || accepted.lede != null)) {
    const words = (d) => wordCount(`${d.lede ?? ""}\n${d.body ?? ""}`);
    const now = words({ ...draft, ...accepted });
    if (now < minWords && now < words(draft)) {
      // Only what has to go back does (2026-12-29): both were refused for one of them, and a sound lede was lost to the
      // body's length. The body's rewrite is kept first, being most of the story's Arabic.
      const without = (f) => words({ ...draft, ...accepted, [f]: draft[f] });
      const back = ["lede", "body"].find((f) => accepted[f] != null && without(f) >= minWords);
      for (const f of (back ? [back] : ["body", "lede"]).filter((x) => accepted[x] != null)) {
        rejected.push({ field: f, reason: `length: the story would fall to ${now} words, under ${minWords}`, proposal: f === "body" ? undefined : accepted[f] });
        delete accepted[f];
      }
    }
  }
  // Nothing may leave the story, and no hedged claim may come back as an assertion.
  for (let round = 0; round < fields.length; round++) {
    const current = { ...draft, ...accepted };
    const now = storyText(current);
    const nums = new Set(numberTokens(now));
    const ones = onesOf(now).map((o) => o.noun);
    // Said another way, «واحدة من ثلاث» as «إحدى الثلاث»; a «شهراً واحداً» that stood there all along is no lost 1%.
    if (ones.length > onesOf(before).length || oneOfs(now) > oneOfs(before)) nums.add("1");
    const latin = new Set(latinTokens(now));
    const duals = new Set(dualsOf(now));
    const roundedNow = new Set([...rounded].filter(([r]) => nums.has(r)).map(([, n]) => n));
    const lost = [
      ...[...had.numbers].filter((t) => !nums.has(t) && t !== String(year) && !roundedNow.has(t)).map((t) => ["number", t]),
      ...[...had.latin].filter((t) => !latin.has(t)).map((t) => ["latin", t]),
      ...[...had.duals].filter((t) => !duals.has(t)).map((t) => ["dual", t]),
      ...had.names.filter((n) => !oneDash(now).includes(oneDash(n))).map((n) => ["name", n]),
      // «دولة واحدة» may leave its «واحدة» where «دولة» stays; with the singular gone, so is the count.
      ...had.ones.filter((n) => ones.length < had.ones.length && !(nums.has("1") && !had.numbers.has("1") && !ones.length) && !ones.some((x) => sameWord(x, n)) && !standsIn(n, now)).map((n) => ["one", n]),
    ];
    const asserted = assertedClaim(before, now);
    if (!lost.length && !asserted) break;
    // A field is to blame when its original carried what went missing and its rewrite does not. Tokens are
    // compared as tokens: the digit "1" is not carried by a field that only says "10%".
    const carries = (text, [type, t]) =>
      type === "number" ? numberTokens(text).includes(t) : type === "latin" ? latinTokens(text).includes(t) : type === "dual" ? dualsOf(text).includes(t) : type === "one" ? standsIn(t, text) : oneDash(text).includes(oneDash(t));
    const culprits = Object.keys(accepted).filter((f) => {
      const was = String(draft[f] ?? "");
      if (lost.some((x) => carries(was, x) && !carries(accepted[f], x))) return true;
      return asserted ? sentencesOf(was).includes(asserted) : false;
    });
    const reason = lost.length ? `a fact left the story (${lost.slice(0, 4).map(([, t]) => t).join("، ")})` : `a hedge was dropped («${asserted.slice(0, 60)}»)`;
    const undo = culprits.length ? culprits : Object.keys(accepted);
    for (const f of undo) {
      rejected.push({ field: f, reason, proposal: f === "body" ? undefined : accepted[f] });
      delete accepted[f];
    }
    if (!Object.keys(accepted).length) break;
  }
  return { accepted, rejected };
}

/** What the desk had written, for the log beside why it was refused: a wrong refusal could only be guessed at (2026-12-28). */
export const refusedLines = (rejected) => rejected.filter((r) => r.proposal).map((r) => `desk refused ${r.field}: «${r.proposal.slice(0, 260)}»`);

function validateDeskAnswer(fields) {
  return (d) => {
    if (!d || typeof d !== "object") throw new Error("desk answer is not an object");
    for (const k of fields) if (typeof d[k] !== "string") throw new Error(`desk answer lacks ${k}`);
  };
}

/** Which of the banned phrases a draft still carries (title, dek, lede, box, body). */
export function bannedIn(draft) {
  const prose = [draft.title, draft.subtitle, draft.lede, draft.whyItMatters, draft.body].map((x) => String(x ?? "")).join("\n");
  return BANNED.flatMap((r) => (prose.match(r.re) ?? []).map((h) => h.trim()));
}

// The house spelling table (`NAME_FIXES`, `fixNames()`) lives in spellings.mjs since 2026-11-20, shared with the search page.
export { fixNames } from "./spellings.mjs";

/**
 * Runs the desk over a draft. Returns { draft, changed, applied, rejected, changes, model }.
 * `draft` has title, subtitle, lede, whyItMatters and body (Markdown); only the fields the guard accepts change.
 * `sources`: the names the story's sources go by, so the checker can count how often each is named.
 * `problems`: faults found by checks the desk's own checker does not run (the newsroom's last pass hands over
 * what still blocks a finished story: a passage copied from an Arabic source, an English word left behind).
 */
export async function copyEdit({ draft, includeBody = false, role = "desk", kind = "news", sources = [], problems: handed = [], roundup = false, publishedAt = null, minFloor = 0.55, minWords = 0, log = () => {} }) {
  const year = new Date(publishedAt ?? Date.now()).getUTCFullYear();
  const fields = ["title", "subtitle", "lede", ...(String(draft.whyItMatters ?? "").trim() ? ["whyItMatters"] : []), ...(includeBody ? ["body"] : [])];
  const mechanical = [];
  for (const f of STORY_FIELDS) {
    if (draft[f] == null) continue;
    const after = fixNames(draft[f]);
    if (after !== String(draft[f])) mechanical.push(f);
  }
  if (mechanical.length) {
    draft = { ...draft, ...Object.fromEntries(mechanical.map((f) => [f, fixNames(draft[f])])) };
    log(`desk: spelling table fixed ${mechanical.join(", ")}`);
  }
  const input = Object.fromEntries(fields.map((f) => [f, draft[f] ?? ""]));
  // Without the body in hand the desk cannot act on the body's faults, so the checker reads only what it may rewrite.
  // «الفكر الاقتصادي» is an essay, desked as one (2026-12-24): its plan says so, and the checker reads its prose by it.
  const essay = kind === "explainer" && Boolean(draft.lessonPlan?.idea);
  const found = styleIssues(essay ? { ...input, lessonPlan: draft.lessonPlan } : input, { kind, sources, roundup });
  // A fault that needs the sources (which outlet's figure stands) is the writer's; the desk would invent a way round it.
  const problems = [...new Set([...handed.map(String), ...found.issues, ...found.warnings])].filter((p) => !WRITER_ONLY.test(p)).slice(0, 14);
  // The desk's headline rule says "no question", which is right for news and wrong for an explainer: the desk turned an
  // explainer's question into a statement, the checker sent it back for not being a question, and the piece was thrown
  // away (2026-10-18; no explainer had been published since 1 October).
  // An explainer and an analysis are read by the same rule for their prose (2026-12-25): the desk's own brief is news, and
  // an analysis had come to it with no word that it was none.
  const joined = "The «Texture» rule above is for news: here a sentence that carries a step of the reasoning with its cause, its condition or its result may run to 45 words and stays whole, and it is the row of short statements that gives a machine away. Join such a row where its sentences are one thought («لأن»، «حتى»، «بعد أن»، «الذي»، «غير أن»), with every fact kept and no word added to fill, and put a condition inside the sentence it governs where sentence after sentence opens on one, never in an invented example, whose sentences keep «ولو» or «وإذا» in front or say «في مثالنا». A short sentence that settles something stays short. Touch least: mend what is wrong, what is translated and what is said twice; a plain good sentence stays as its writer put it.";
  const kindNote = essay
    ? "\nTHIS PIECE IS AN ESSAY, «الفكر الاقتصادي», not news, and it is read for how it is written. Its headline is the question it answers, names whose idea it is and ends in «؟»: keep it a question, with the economist's name in it. The «Texture» rule above is for news: here a sentence that carries a thought with its reason or its condition may run to 45 words and stays whole, and it is the row of short statements that gives a machine away; join such a row where its sentences are one thought («لأن»، «حتى»، «بعد أن»، «الذي»، «غير أن»), with every fact kept and no word added to fill. Touch least: mend what is wrong, what is translated and what is said twice; a scene, a turn of phrase or a plain good sentence stays as its writer put it, and nothing is brought to the wires' register. A subhead may be reworded, never added or removed.\n"
    : kind === "explainer"
    ? `\nTHIS PIECE IS AN EXPLAINER. Its headline is the one question the piece answers and ends in «؟» (e.g. «لماذا يرتفع عائد السند كلما انخفض سعره؟»). Keep the headline a question; the rule against question headlines is for news. Its lede opens on the news fact that raised the question: keep that opening, never turn it into a definition. A subhead may be reworded, never added or removed: into a short sentence with its verb that the reader understands before he reads its section, in words he already has (nouns stacked without a verb, «عتبة 50 نقطة توازن بين الإجابات», read as a riddle; the owner, 2026-10-31). ${joined}\n`
    : kind === "paper"
      // The AI-agents reading of 2026-10-23, "robotic and less human" (the owner): its paper's English, carried over.
      ? `\nTHIS PIECE IS A READING OF AN ENGLISH RESEARCH PAPER, and what gives it away is the paper's English carried over: a sentence whose subject is the paper («تنطلق الورقة من»، «تجد الورقة أن») becomes one about what was found, the study entering as attribution («وخلص الباحثون إلى أن»، «وبحسب الدراسة»); a noun coined from English («قابلية التفويض») becomes what it means; an English sentence shape is rebuilt; one idea keeps one word, the one the box and the chart print (not «التسليم» here and «التفويض» there). Its headline states the finding (a colon only to name the institution); a subhead may be reworded, never added or removed. Before → after:
- تجد الورقة أن حصة التشغيل في المهام القابلة للتفويض ترتفع مع الدخل → وتتسع حصة العاملين في مهام يمكن تفويضها كلما ارتفع دخل البلد
- بنى الباحث مؤشره بأن جعل نموذجين لغويين يقيّمان 18,796 وصفاً لمهام العمل → ولبناء المؤشر كلّف الباحثان نموذجين لغويين بتقييم 18,796 مهمة
- وقيّم مقيّمون بشريون 300 مهمة دون أن يطّلعوا على أحكام النموذجين، فجاءت تقييماتهم متفقة معها إلى حد كبير → وعُرضت 300 مهمة على أشخاص لم يطّلعوا على أحكام النموذجين، فجاءت أحكامهم قريبة منها
- ولذلك يصفه الباحث بأنه سقف أعلى للتفويض تُقارن به بيانات الاستخدام → ولذلك يعدّه الباحثان حداً أقصى لما يمكن تفويضه، تُقارن به بيانات الاستخدام الفعلي
- ففي 101 دولة، يرتفع الاستخدام الفعلي، مقيساً بمعدل استخدام نموذج «كلود» للفرد، كلما اتسعت المهام القابلة للتفويض → ففي 101 دولة، كلما اتسعت المهام التي يمكن تفويضها زاد استخدام الفرد لنموذج «كلود»
`
      : kind === "analysis" && !roundup
      ? `\nTHIS PIECE IS AN ANALYSIS, not news: one argument, carried from paragraph to paragraph. ${joined} A figure the reader has already been given may be named instead of printed again, except in the paragraph of a result worked out from it, which needs both its figures. A subhead may be reworded, never added or removed.\n`
      : "";
  // The box and the chart are not the desk's to rewrite, but it must see them: a reading's desk made its body say «التفويض»
  // for one idea and left the box and the chart saying «التسليم» (2026-10-24), two words for one thing.
  const printed = [...(Array.isArray(draft.keyFacts) ? draft.keyFacts : []).map((f) => `- ${f.label}: ${f.value}`), ...(draft.chart?.title ? [`- (chart) ${draft.chart.title}`] : [])];
  const printedNote = printed.length ? `\nTHE BOX AND THE CHART AS PRINTED (read-only: you do not rewrite them, so where they name a thing, the fields you rewrite name it with the same word)\n${printed.join("\n")}\n` : "";
  const user = `${EXAMPLES}
${kindNote}${printedNote}${problems.length ? `
PROBLEMS THE CHECKER FOUND IN THIS DRAFT (fix every one):
${problems.map((x, i) => `${i + 1}. ${x}`).join("\n")}
` : ""}
DRAFT (JSON)
${JSON.stringify(input, null, 2)}

TASK
Rewrite what reads as translation, what repeats and what the problems above name; keep every fact exactly as it is. A fact may leave a place where it repeats, never the story. Return one JSON object in this shape:
{${fields.map((f) => `"${f}": "..."`).join(", ")}, "changes": ["<one short note in Arabic per change: what was wrong and what you did>"]}
If nothing needs changing, return the fields unchanged and an empty "changes" list.`;

  const bodyWords = includeBody ? String(draft.body ?? "").split(/\s+/).filter(Boolean).length : 0;
  const deskTimeout = !includeBody ? 240000 : bodyWords > 900 ? 900000 : 480000;
  const { data, model } = await chat({
    role,
    system: DESK_SYSTEM,
    user,
    temperature: 0.2,
    maxTokens: includeBody ? 8000 : 2400,
    // A whole story comes back in one answer; four minutes was not always enough for the body (2026-09-23), and
    // eight ran out on the 1,400-word body of «في العمق» (2026-09-24), whose retry took seven minutes fifty.
    timeoutMs: deskTimeout,
    log,
    validate: validateDeskAnswer(fields),
  });

  let { accepted, rejected } = judgeRewrite(draft, data, fields, { year, minFloor, minWords });
  // How many words the story is worth in the desk's hands, when its body was refused for falling under the floor: what
  // stands above that is repetition the desk would cut (`thin` in the answer; run.mjs, thinRoute()).
  const underFloor = (list) => Number(list.find((r) => r.field === "body")?.reason.match(FELL_UNDER)?.[1]) || null;
  let thin = underFloor(rejected);

  // A body the guard refused gets one second try, with the desk told exactly what it broke. The model is
  // stochastic and the guard is exact: on 2026-09-22 four bodies in ten were refused for a figure moved or
  // reworded, and the same story passed on the next call.
  const bodyRefusal = includeBody ? rejected.find((r) => r.field === "body" && /numbers|hedge|fact|length/.test(r.reason)) : null;
  if (bodyRefusal) {
    try {
      const { data: again } = await chat({
        role,
        system: DESK_SYSTEM,
        user: `Your rewrite of the BODY below was refused by the desk's guard: ${bodyRefusal.reason}. Rewrite the body once more. Change phrasing, and delete only sentences whose facts appear higher up in the story (headline, dek, lede). Every digit, figure, percentage, date, unit, currency, count written in words, dual, «» name and Latin token of the ORIGINAL must remain somewhere in the story; every hedged claim (قد، من المتوقع، يرجّح…) that you keep stays hedged; the subheadings stay as they are; the body keeps at least ${Math.round((minFloor < 0.55 ? minFloor : Math.max(0.55, Math.min(0.8, 1 - repeatedShare(draft) - 0.05))) * 100)}% of its length. Fix, as before, what the checker found:
${problems.map((x, i) => `${i + 1}. ${x}`).join("\n") || "(nothing)"}
Return one JSON object: {"body": "..."}

HEADLINE, DEK AND LEDE (as they now stand)
${accepted.title ?? draft.title}
${accepted.subtitle ?? draft.subtitle}
${accepted.lede ?? draft.lede}

ORIGINAL BODY
${draft.body}

REFUSED REWRITE
${data.body}
${kindNote}`,
        temperature: 0.1,
        maxTokens: 8000,
        timeoutMs: deskTimeout,
        log,
        validate: validateDeskAnswer(["body"]),
      });
      // A lede refused for the length of the body it came with is tried again beside this one (2026-12-29); where the two
      // together cost the body, the body is judged without it, as before.
      const waiting = rejected.filter((r) => r.field === "lede" && FELL_UNDER.test(r.reason)).map((r) => r.field);
      const judge = (extra) => judgeRewrite(draft, { ...accepted, ...Object.fromEntries(extra.map((f) => [f, data[f]])), body: again.body }, [...Object.keys(accepted), ...extra, "body"], { year, minFloor, minWords });
      let second = judge(waiting);
      let tried = waiting;
      if (waiting.length && !second.accepted.body) {
        second = judge([]);
        tried = [];
      }
      thin = second.accepted.body ? null : (underFloor(second.rejected) ?? thin);
      if (second.accepted.body) {
        accepted = second.accepted;
        rejected = [...rejected.filter((r) => r.field !== "body" && !tried.includes(r.field)), ...second.rejected];
        log("desk: body accepted on the second try");
      } else {
        log(`desk: body refused again (${second.rejected.find((r) => r.field === "body")?.reason ?? "unknown"})`);
      }
    } catch (error) {
      log(`desk: second try failed (${error.message.split("\n")[0]})`);
    }
  }

  const out = { ...draft, ...accepted };
  const applied = Object.keys(accepted);
  // A field the table repaired counts as changed even when the model left it alone, so the caller writes it.
  for (const f of mechanical) if (!applied.includes(f)) applied.push(f);
  const changes = Array.isArray(data.changes) ? data.changes.filter((c) => typeof c === "string").slice(0, 10) : [];
  log(`desk model=${model} applied=[${applied.join(",")}] rejected=[${rejected.map((r) => `${r.field}:${r.reason}`).join(",")}]`);
  for (const line of refusedLines(rejected)) log(line);
  return { draft: out, changed: applied.length > 0, applied, rejected, changes, model, thin };
}
