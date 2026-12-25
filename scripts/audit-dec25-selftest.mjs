/**
 * The audit of 25 December 2026 (the owner: "check for more bugs and issues and fix them. do not cause more bugs when
 * fixing current bugs"), read from the run logs of 22-25 December and an independent review of the day's push. Each case
 * is the one that was found, with the cases around it that must keep their answer. No network and no paid call.
 */
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { judgeRewrite } from "../pipeline/lib/copydesk.mjs";
import { loadSources, settleChanged } from "../pipeline/lib/factcheck.mjs";
import { fetchFeed } from "../pipeline/lib/feeds.mjs";
import { fixNames } from "../pipeline/lib/spellings.mjs";
import { givesWay, rotationSwap } from "../pipeline/lib/select.mjs";
import { choppedProse, styleIssues } from "../pipeline/lib/style.mjs";
import { derivedFigures, normalizeCritique, programmaticChecks } from "../pipeline/lib/verify.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let failed = 0;
async function check(name, got, want) {
  let value;
  try {
    value = typeof got === "function" ? await got() : got;
  } catch (error) {
    value = `threw: ${error.message}`;
  }
  const ok = JSON.stringify(value) === JSON.stringify(want);
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `\n     got  ${JSON.stringify(value)}\n     want ${JSON.stringify(want)}`}`);
}

// ---------------------------------------------------------------- a public correction that was itself wrong
{
  // Brent stood above 90 when the story ran; the outlet then rewrote its page with Brent below 90, and the dek, which the
  // check had found supported on a quote without the figure («weak»), was "corrected" with a printed note.
  const dek = "برنت يستقر فوق 90 دولاراً بعد الخسائر، والمتعاملون يوازنون بين الهجمات وقول واشنطن";
  const quote = "هبط خام برنت، المعيار العالمي لأسعار النفط، دون 90 دولاراً للبرميل قبيل عطلة عيد الميلاد";
  const was = "استقرت أسعار النفط بعد تراجعها يوم الأربعاء وسط تقييم المتعاملين للتهديدات. وتماسك خام برنت فوق مستوى 90 دولاراً للبرميل بعد خسائر الجلسة السابقة.";
  const now = `${quote}، فيما تداول خام غرب تكساس الوسيط قرب 81 دولاراً. وتراجعت الأسعار بأكثر من 3% يوم الأربعاء.`;
  const outlet = [{ name: "الشرق بلومبرغ", nameEn: "Asharq Business", url: "https://asharqbusiness.com/a" }];
  const run = ({ sentence = dek, status = "weak", verdict = "supported", saved = was, live = now, from = outlet, q = quote, corrected, cut } = {}) =>
    settleChanged([{ status: "confirmed", class: "figure", sentence, quote: q, source: 1, sourceName: "Asharq Business" }], [{ sentence, status, verdict, source: 1, quote: "استقرت أسعار النفط بعد تراجعها" }], [saved], from.map((s) => ({ ...s, passages: saved })), [{ ...outlet[0], text: live, corrected, cut }])[0].status;
  await check("a sentence borne out on a weak quote, contradicted only by a page rewritten since, is drift", run(), "drift");
  await check(
    "it stays an error where the page still says what it said, where the copy had the contradiction, and where it never had the figure",
    [run({ live: `${was} ${now}` }), run({ saved: `${was} ${quote}.` }), run({ saved: "استقرت أسعار النفط بعد تراجعها يوم الأربعاء وسط تقييم المتعاملين للتهديدات." })],
    ["confirmed", "confirmed", "confirmed"],
  );
  // Every real figure of the sentence must have lost its line, and the words against it speak of that figure or the page
  // no longer has it: a date line that changes daily, one figure of two and a light edit are no rewritten page.
  const filing = "Net profit rose 12.5% from a year earlier, the company said in a statement. It came to $3.4 billion, a record.";
  const flat = "Profit was little changed from the year before.";
  const lower = "Net profit fell 2% from the year before.";
  const updated = (day) => ` This story was last updated on ${day} December at 10:15 GMT.`;
  const two = "أعلنت الشركة في 23 ديسمبر أن أرباحها ارتفعت 12.5% إلى 3.4 مليار دولار";
  await check(
    "…and where the page only changed its date, kept one of two figures, or edited the figure's sentence lightly",
    [
      run({ sentence: two, saved: filing + updated(23), live: `${filing} ${flat}${updated(24)}`, q: flat }),
      run({ sentence: two, saved: filing, live: `${filing.split(". ")[0]}. ${lower} The company did not give its net profit for the year in the filing.`, q: lower }),
      run({ sentence: "ارتفعت أرباح البنك 12.5% في الربع الثالث", saved: "Revenue rose 12.5% in the third quarter, the bank said.", live: "Third-quarter revenue climbed 12.5%, the bank said in a filing. Profit fell 4% on higher provisions.", q: "Profit fell 4% on higher provisions." }),
      run({ sentence: "أعلنت الشركة أرباحها في 23 ديسمبر", saved: `The company reported its results.${updated(23)}`, live: `${flat}${updated(24)}`, q: flat }),
    ],
    ["confirmed", "confirmed", "confirmed", "confirmed"],
  );
  await check("…and where we cut the page short ourselves: the missing line is one we did not read", [run(), run({ cut: true })], ["drift", "confirmed"]);
  await check("a page that dropped both figures and says otherwise was rewritten", run({ sentence: two, saved: filing, live: `${lower} The company withdrew the statement it had published on Tuesday morning.`, q: lower }), "drift");
  // A third reading, by an agent that had not written it: our own error had been left to stand in each of these.
  await check(
    "…but words with no figure contradict something else, a figure the copy had already contradicted it then, 4.21 is still 4.2, and «plunged» is a fall",
    [
      run({ sentence: two, saved: filing, live: `${flat} The company withdrew the statement it had published on Tuesday morning.`, q: flat }),
      run({ sentence: "السهم يهبط 9% بعد النتائج", saved: "Shares fell 9% in after-hours trading before recovering to close 2% lower. Results beat forecasts.", live: "Shares closed 2% lower. Results beat forecasts, and the company raised its outlook for the year.", q: "Shares closed 2% lower." }),
      run({ sentence: "أرباح الشركة تبلغ 4.2 مليار دولار", saved: "Revenue came to $4.2 billion in the quarter, the company said in a brief statement.", live: "The company earned $610 million in the quarter on revenue of $4.21 billion, it said.", q: "The company earned $610 million in the quarter" }),
      run({ sentence: "أسهم الشركة ترتفع 12.5% بعد النتائج", saved: "Shares of the drugmaker plunged 12.5% after it cut its outlook for the year.", live: "Shares of the drugmaker were 8% lower at the close after it cut its outlook for the year.", q: "Shares of the drugmaker were 8% lower at the close" }),
      run({ sentence: "أسهم الشركة ترتفع 12.5% بعد النتائج", saved: "هوت أسهم الشركة 12.5% بعدما خفضت توقعاتها للعام بأكمله.", live: "أغلقت أسهم الشركة على خسارة 8% بعدما خفضت توقعاتها للعام بأكمله.", q: "أغلقت أسهم الشركة على خسارة 8%" }),
    ],
    Array(5).fill("confirmed"),
  );
  await check(
    "…nor where the copy never had the figure, or the sentence has none",
    [
      run({ sentence: "الميزانية تبلغ 48 مليار دولار للعام 2027", saved: "The ministry has not yet published next year's budget plan, a spokesman said.", live: "The budget for this year stands at $52 billion, the plan shows.", q: "The budget for this year stands at $52 billion, the plan shows." }),
      run({ sentence: "الشركة تؤجل الطرح العام في الرياض", saved: "The company may postpone its share sale in Riyadh, two people said on Monday.", live: "The company raised $400 million in its share sale in Riyadh on Monday.", q: "The company raised $400 million in its share sale in Riyadh on Monday." }),
    ],
    ["confirmed", "confirmed"],
  );
  await check("…nor where the figure only gained a decimal", run({ sentence: "خط الأنابيب ينقل 4.2 مليون برميل يومياً، ويبدأ الخط الثاني في 2030", saved: "The pipeline carries 4.2 million barrels a day, officials told reporters on Monday morning.", live: "The pipeline now carries 4.21 million barrels a day. The second line will not open before 2031.", q: "The second line will not open before 2031." }), "confirmed");
  await check(
    "…nor where a loss or a revenue was told as a profit, whatever the page has revised since",
    [
      run({ sentence: "البنك يحقق أرباحاً قدرها 940 مليون يورو", saved: "The bank posted a loss of 940 million euros in the third quarter, its first since 2020.", live: "The bank posted a loss of 955 million euros in the third quarter, a corrected filing showed.", q: "The bank posted a loss of 955 million euros in the third quarter" }),
      run({ sentence: "أرباح الشركة تبلغ 4.2 مليار دولار", saved: "Revenue came to $4.2 billion in the quarter, the company said in a brief statement.", live: "The company earned $610 million in the quarter, while revenue rose to $4.36 billion including licences.", q: "The company earned $610 million in the quarter" }),
      run({ sentence: "أرباح الشركة تبلغ 4.2 مليار دولار", saved: "Net profit came to $4.2 billion in the quarter, the company said in a brief statement.", live: "The company earned $4.36 billion in the quarter, it said in a corrected statement.", q: "The company earned $4.36 billion in the quarter, it said in a corrected statement." }),
    ],
    ["confirmed", "confirmed", "drift"],
  );
  await check(
    "nor is a page that says the same in other words, against the story then as now",
    [
      run({ sentence: "أرباح البنك ترتفع 12.5% في الربع الثالث", saved: "Net profit declined 12.5% in the third quarter, the bank said in a statement.", live: "Third-quarter net profit fell 12.5%, according to a statement from the bank.", q: "Third-quarter net profit fell 12.5%, according to a statement from the bank." }),
      run({ sentence: "إيرادات الشركة ترتفع إلى 48 مليار دولار", saved: "Debt climbed to $48 billion in the quarter as the company borrowed to build.", live: "The company's borrowings rose to $48 billion last quarter, its filing showed.", q: "The company's borrowings rose to $48 billion last quarter, its filing showed." }),
      run({ sentence: "أرباح البنك ترتفع 12.5% في الربع الثالث", saved: "Net profit declined 12.5% in the third quarter, the bank said in a statement.", live: "The bank's profit was hit by higher provisions, it said on Tuesday.", q: "The bank's profit was hit by higher provisions, it said on Tuesday." }),
      run({ sentence: "أرباح البنك ترتفع 12.5% في الربع الثالث", saved: "Net profit rose 12.5% in the third quarter, the bank said in a statement.", live: "Third-quarter net profit fell 12.5%, the bank said in a corrected statement.", q: "Third-quarter net profit fell 12.5%, the bank said in a corrected statement." }),
    ],
    ["confirmed", "confirmed", "confirmed", "drift"],
  );
  await check(
    "nor one that puts the figure on no side, then or now",
    run({ sentence: "الميزانية تبلغ 48 مليار دولار للعام 2027", saved: "The ministry put next year's budget at $48 billion in its plan.", live: "The budget for this year stands at $48 billion, the plan shows.", q: "The budget for this year stands at $48 billion, the plan shows." }),
    "confirmed",
  );
  const gone = `${flat} The company withdrew the statement it had published on Tuesday morning.`;
  const profit = "بلغت أرباح الشركة 3.4 مليار دولار بنهاية العام";
  await check(
    "…but not when the copy had those very words, or had the figure where no line of it can be looked for",
    [run({ sentence: two, saved: `${filing} ${flat}`, live: gone, q: flat }), run({ sentence: profit, saved: "Profit: $3.4bn. The company reported its yearly results on Tuesday.", live: gone, q: flat }), run({ sentence: profit, saved: filing, live: `${lower} ${gone}`, q: lower })],
    ["confirmed", "confirmed", "drift"],
  );
  const long = "Brent crude settled higher on Monday in thin trade before the holiday. ".repeat(200);
  const read = async (text) => (await loadSources({ slug: "none", sources: [{ url: "https://example.org/a", name: "ر", nameEn: "R", title: "t" }] }, { fetcher: async (url, { maxChars }) => ({ ok: true, text: text.slice(0, maxChars) }), snapshot: null }))[0].cut ?? false;
  await check("a text that reached our own limit is marked as cut, a whole one is not", [await read(long), await read(long.slice(0, 900))], [true, false]);
  await check(
    "…and for a sentence with no figure, one never found supported, another source, a story of ours corrected since",
    [run({ sentence: "برنت يستقر بعد الخسائر والمتعاملون يوازنون بين الهجمات" }), run({ status: "not_found", verdict: "not_found" }), run({ from: [{ name: "رويترز", nameEn: "Reuters", url: "https://reuters.com/b" }] }), run({ corrected: true })],
    ["confirmed", "confirmed", "confirmed", "confirmed"],
  );
}

// ---------------------------------------------------------------- an explainer thrown away for its headline
{
  const news = "الإمارات دبي الوطني يتفق على شراء حصة في دبي الإسلامي بلا نقد";
  const asks = "الإمارات دبي الوطني يتفق على شراء حصة في دبي الإسلامي بلا نقد، فمن يدفع الثمن؟";
  const states = "الإمارات دبي الوطني يتفق على شراء حصة كبيرة في دبي الإسلامي بلا نقد";
  const refused = (title, kind) => programmaticChecks({ title, subtitle: "", lede: "", body: "", whyItMatters: "", keyFacts: [], tags: [], regions: [] }, [], { [kind]: true, minWords: 0, newsTitles: [news] }).issues.some((i) => i.includes("يكرر عنوان خبر"));
  await check("an explainer's headline may open on the week's fact and ask about it", refused(asks, "explainer"), false);
  {
    const news = "الإمارات دبي الوطني يتفق على شراء حصة في دبي الإسلامي بلا نقد";
    await check(
      "one question word the news lacks is enough («فمن الخاسر؟»), and «هل» with a word of its own; a question mark or «هل» alone is not",
      [`${news}، فمن الخاسر؟`, `${news}، فلماذا؟`, `${news}، فهل يكفي ذلك؟`, `${news}؟`, `هل ${news}؟`].map((t) => refused(t, "explainer")),
      [false, false, false, true, true],
    );
    const how = "كيف يتفق الإمارات دبي الوطني على شراء حصة في دبي الإسلامي بلا نقد";
    const seen = (title) => programmaticChecks({ title, subtitle: "", lede: "", body: "", whyItMatters: "", keyFacts: [], tags: [], regions: [] }, [], { explainer: true, minWords: 0, newsTitles: [how] }).issues.some((i) => i.includes("يكرر عنوان"));
    await check("a news headline that asks already is not asked again by its own question word", [seen(`${how}؟`), seen(`${how}، فلماذا؟`)], [true, true]);
  }
  await check("an explainer that asks nothing, and an analysis either way, still may not repeat a news headline", [refused(states, "explainer"), refused(states, "analysis"), refused(asks, "analysis")], [true, true, true]);
  await check("the news with a question mark after it, or «هل» before it, asks nothing; «فلماذا؟» does", [refused(`${news}؟`, "explainer"), refused(`هل ${news}؟`, "explainer"), refused(`${news}، فلماذا؟`, "explainer")], [true, true, false]);
  const short = programmaticChecks({ title: "ع", subtitle: "", lede: "", body: "كلمة ".repeat(420), whyItMatters: "", keyFacts: [], tags: [], regions: [] }, [], { analysis: true, minWords: 0 }).issues.find((i) => i.includes("قصير"));
  await check(
    "«هل» and the news's verb in another tense ask nothing; «ما السبب؟» and «من يستفيد…؟» do",
    ["هل يرفع بنك اليابان الفائدة إلى 1% للمرة الأولى منذ 1995؟", "هل رفعت اليابان الفائدة إلى 1% للمرة الأولى منذ 1995؟", "اليابان ترفع الفائدة إلى 1% للمرة الأولى منذ 1995، ما السبب؟", "من يستفيد حين ترفع اليابان الفائدة إلى 1% للمرة الأولى منذ 1995؟"].map((title) =>
      programmaticChecks({ title, subtitle: "", lede: "", body: "", whyItMatters: "", keyFacts: [], tags: [], regions: [] }, [], { explainer: true, minWords: 0, newsTitles: ["اليابان ترفع الفائدة إلى 1% للمرة الأولى منذ 1995"] }).issues.some((x) => x.includes("يكرر عنوان"))),
    [true, true, false, false],
  );
  await check("…nor does naming the bank whose decision it is", programmaticChecks({ title: "هل يخفض البنك المركزي المصري الفائدة 100 نقطة أساس إلى 20% مع تباطؤ التضخم؟", subtitle: "", lede: "", body: "", whyItMatters: "", keyFacts: [], tags: [], regions: [] }, [], { explainer: true, minWords: 0, newsTitles: ["المركزي المصري يخفض الفائدة 100 نقطة أساس إلى 20% مع تباطؤ التضخم"] }).issues.some((x) => x.includes("يكرر عنوان")), true);
  await check("a short analysis is asked for the 500 words its brief asks for", [short?.includes("500"), short?.includes("600")], [true, false]);
}

// ---------------------------------------------------------------- a percentage of an amount
{
  const licensed = (body, raw, source = body.replace(/،? ?(?:أي|فـ|وهذا يعني|فدخل|فيدفع).*$/u, "")) => derivedFigures({ lede: "", body }, [source]).some((f) => f.raw === raw);
  // What revenue of 140 billion gained by growing 7% is 9.2 billion, never 9.8: the level is the one after the rise.
  const moves = [
    "بلغت الإيرادات 140 مليار دولار، وهو مستوى أعلى بنسبة 7% من العام الماضي، أي 9.8 مليار دولار إضافية.",
    "بلغت الإيرادات 140 مليار دولار، أي أكثر بنسبة 7% مما كانت عليه قبل عام، وهذا يعني 9.8 مليار دولار إضافية.",
    "نمت الإيرادات 7% على أساس سنوي، وبلغت 140 مليار دولار، فدخل الخزانة 9.8 مليار دولار إضافية.",
    "بلغت الإيرادات 140 مليار دولار. وهي أعلى 7% من العام السابق، أي 9.8 مليار دولار إضافية.",
    "نمت الإيرادات 7%. وبلغت بذلك 140 مليار دولار، فدخل الخزانة 9.8 مليار دولار إضافية.",
    "زادت الإيرادات بنسبة 7% خلال العام المالي المنتهي في يونيو وهو ما أوصلها إلى مستوى 140 مليار دولار، أي 9.8 مليار دولار إضافية.",
    "بلغت إيرادات العام 140 مليار دولار، وزادت 7% عن العام السابق، أي 9.8 مليار دولار إضافية.",
    "بلغت الإيرادات 140 مليار دولار بعد أن نمت 7%، أي 9.8 مليار دولار إضافية.",
    "ارتفعت الإيرادات 7% إلى 140 مليار دولار. وتعني زيادة 9.8 مليار دولار أن الخزانة جمعت 140 مليار دولار.",
    "ارتفعت الإيرادات إلى 140 مليار دولار، بزيادة 7%. وهذه الزيادة، 7%، تساوي 9.8 مليار دولار.",
  ];
  await check("a level times its own growth is licensed in no wording of the move", moves.map((s) => licensed(s, "9.8", "بلغت الإيرادات 140 مليار دولار وارتفعت 7%.")), moves.map(() => false));
  await check(
    "a rate taken of an amount is: a duty on imports, a share of exports, a rise only supposed, this spending's rise",
    [
      licensed("فرضت الحكومة رسماً بنسبة 5% على واردات قيمتها 42 مليون دولار، فيدفع المستوردون 2.1 مليون دولار.", "2.1"),
      licensed("تذهب 15% من صادرات قيمتها 42 مليار دولار إلى الصين، أي 6.3 مليارات دولار.", "6.3"),
      licensed("ولو ارتفعت الأسعار 7% لأضافت إلى إنفاق قدره 132.6 ألف جنيه نحو 9.3 ألف جنيه.", "9.3", "بلغ الإنفاق 132.6 ألف جنيه، والمستهدف 7%."),
      licensed("بلغ إنفاق الأسرة 132.6 ألف جنيه. وزيادة هذا الإنفاق بنسبة 7% تكلفها نحو 9.3 ألف جنيه.", "9.3", "بلغ الإنفاق 132.6 ألف جنيه، والمستهدف 7%."),
    ],
    [true, true, true, true],
  );
  await check(
    "a result of one digit when it is exact, the brief's own example among them, never when it is near",
    [
      licensed("فرضت الحكومة رسماً بنسبة 5% على واردات قيمتها 40 مليون دولار، فيدفع المستوردون 2 مليون دولار.", "2"),
      licensed("تذهب 15% من صادرات قيمتها 40 مليار دولار إلى الصين، أي 6 مليارات دولار.", "6"),
      licensed("تذهب 15% من صادرات قيمتها 42 مليار دولار إلى الصين، أي 6 مليارات دولار.", "6"),
    ],
    [true, true, false],
  );
  // A review of the first version, which asked for a word of taking right after the percentage: it refused every interest
  // payment, and passed the moves it had no name for.
  const sums = (rows) => rows.map(([body, raw, source]) => licensed(body, raw, source));
  await check(
    "an interest, a tax, a profit's share, a part of a market, the level a move began at",
    sums([
      ["يبلغ الدين 300 مليار دولار، ومتوسط كلفته 4.5%، فتدفع الحكومة 13.5 مليار دولار فوائد في السنة.", "13.5", "300 مليار دولار 4.5%"],
      ["تملك «أرامكو» 70% في الشركة التي بلغت أرباحها 42 مليار ريال، فنصيبها 29.4 مليار ريال.", "29.4", "70% 42 مليار ريال"],
      ["استحوذت الشركة على أكثر من 20% من سوق حجمها 46 مليار دولار، أي نحو 9.2 مليار دولار.", "9.2", "20% 46 مليار دولار"],
      ["تراجع نصيب الشركة إلى 20% من سوق حجمها 45 مليار دولار، أي 9 مليارات دولار.", "9", "20% 45 مليار دولار"],
      ["انخفضت الصادرات 12% من 48 مليار دولار، أي 5.76 مليار دولار.", "5.76", "12% 48 مليار دولار"],
      ["كانت الإيرادات 140 مليار دولار قبل عام، ثم زادت 7%، أي 9.8 مليار دولار.", "9.8", "7% 140 مليار دولار"],
      ["كل زيادة 10% في سعر الخام تضيف إلى فاتورة قيمتها 21 مليار دولار نحو 2.1 مليار دولار.", "2.1", "10% 21 مليار دولار"],
      ["إذا ارتفعت الأسعار 7% زاد إنفاق الأسرة البالغ 132.6 ألف جنيه بنحو 9.3 ألف جنيه.", "9.3", "7% 132.6 ألف جنيه"],
    ]),
    Array(8).fill(true),
  );
  await check(
    "no level times its move, whatever the verb, a clause between them, or the level said to be reached",
    sums([
      ["هوت القيمة السوقية للشركة 7% من أعلى مستوياتها إلى 140 مليار دولار، أي 9.8 مليار دولار.", "9.8", "7% 140 مليار دولار"],
      ["نمت إيرادات كل الشركات السعودية 7% وبلغت 140 مليار دولار، أي 9.8 مليار دولار إضافية.", "9.8", "7% 140 مليار دولار"],
      ["خسرت الشركة، بحسب بيانات البورصة، 7% من قيمتها فبلغت 140 مليار دولار، أي 9.8 مليار دولار.", "9.8", "7% 140 مليار دولار"],
      ["رفعت الحكومة الإنفاق 7% على مشاريع الطرق إلى 140 مليار دولار، أي أضافت 9.8 مليار دولار.", "9.8", "7% 140 مليار دولار"],
      ["زيادة هذا الإنفاق 7% أوصلته إلى 140 مليار دولار، أي أن الحكومة أضافت 9.8 مليار دولار.", "9.8", "7% 140 مليار دولار"],
      ["خسرت الأوقية (31.1 غرام) في المدة نفسها، أي 3.5%، إلى 3996 دولاراً، أي 139.9 دولار.", "139.9", "3.5% 3996 دولاراً"],
      ["ارتفعت الإيرادات 7% إلى 140 مليار دولار، أي 9.8 مليار دولار، وهي الأعلى إذا استثنينا عام الجائحة.", "9.8", "7% 140 مليار دولار"],
    ]),
    Array(7).fill(false),
  );
  await check(
    "nor of a level a supposed rise leads to, nor past a bracket or a source set between the verb and its percentage; «أي 94% من مخصصات» is a share",
    sums([
      ["إذا تراجعت الإيرادات 7% كما يتوقع البنك وصلت إلى 140 مليار دولار، أي خسارة 9.8 مليار دولار.", "9.8", "7% 140 مليار دولار"],
      ["خسرت الشركة (المدرجة في دبي، وفي لندن) 7% من قيمتها وصارت تساوي 140 مليار دولار، أي 9.8 مليار دولار.", "9.8", "7% 140 مليار دولار"],
      ["خسرت، بحسب بيانات البورصة، أسهم الشركة 7% وصارت قيمتها 140 مليار دولار، أي 9.8 مليار دولار.", "9.8", "7% 140 مليار دولار"],
      ["وارتفع الإنفاق في الربع الثالث، أي 94% من مخصصات قدرها 1.3 مليار ريال، أي 1.22 مليار ريال.", "1.22", "94% 1.3 مليار ريال"],
    ]),
    [false, false, false, true],
  );
  // The third version asked the text to prove the sum fair, and refused 52 of 120 sound ones; the live code refused 9.
  await check(
    "what a share or a charge is of, though a word of moving stands near; a move only supposed or planned; one from the level before it",
    sums([
      ["يتجاوز الدين العام 90% من الناتج المحلي البالغ 400 مليار دولار، أي نحو 360 مليار دولار.", "360", "90% 400 مليار دولار"],
      ["ارتفع الدين ليعادل 90% من ناتج قيمته 400 مليار دولار، أي 360 مليار دولار.", "360", "90% 400 مليار دولار"],
      ["يمول البنك مشروع التوسع بقرض قيمته 45 مليار ريال وفائدته 6%، أي 2.7 مليار ريال في السنة.", "2.7", "6% 45 مليار ريال"],
      ["تبلغ الضريبة على المكاسب 5%، وبلغت المكاسب 480 مليار ريال، أي 24 مليار ريال.", "24", "5% 480 مليار ريال"],
      ["في حال ارتفعت الأسعار 7%، تضيف الأسرة إلى إنفاقها البالغ 132.6 ألف جنيه نحو 9.3 ألف جنيه.", "9.3", "7% 132.6 ألف جنيه"],
      ["تخطط الحكومة لزيادة إنفاقها، وهو اليوم 48 مليار دولار، بنسبة 25%، أي 12 مليار دولار.", "12", "25% 48 مليار دولار"],
      ["كان السعر 48 دولاراً، فارتفع 25%، أي 12 دولاراً.", "12", "25% 48 دولار"],
      ["كانت الاحتياطيات 48 مليار دولار في مارس، ومنذ ذلك الحين تراجعت 25%، أي 12 مليار دولار.", "12", "25% 48 مليار دولار"],
      ["بلغت المكاسب 480 مليار ريال، والضريبة على المكاسب 5%، أي 24 مليار ريال.", "24", "480 مليار ريال 5%"],
      ["بلغ الناتج 400 مليار دولار، وارتفع الدين ليعادل 90% منه، أي 360 مليار دولار.", "360", "400 مليار دولار 90%"],
      ["بلغ السعر 48 دولاراً في مارس، ثم ارتفع 25%، أي 12 دولاراً.", "12", "48 دولاراً 25%"],
      ["تراجعت حصة الشركة إلى 32% من سوق تبلغ مبيعاته 50 مليار دولار، فمبيعاتها 16 مليار دولار.", "16", "32% 50 مليار دولار"],
      ["أنفقت الأسر 210 مليارات جنيه العام الماضي، وإذا ارتفعت الأسعار 10% زاد إنفاقها 21 مليار جنيه.", "21", "210 مليارات جنيه 10%"],
      ["زيادة 7% على هذا الإنفاق تساوي 9.3 ألف جنيه، لأن متوسطه بلغ 132.6 ألف جنيه.", "9.3", "7% 132.6 ألف جنيه"],
    ]),
    Array(14).fill(true),
  );
  await check(
    "never of «إلى» a level whatever the verb, nor of that level in another currency, nor against last year's, nor (+7%), nor of a level reached after it moved",
    sums([
      ["ضاقت فاتورة الواردات 7% إلى 140 مليار دولار، أي 9.8 مليار دولار.", "9.8", "7% 140 مليار دولار"],
      ["تراجع صافي الربح 34.6% إلى 195.8 مليون ريال (52.21 مليون دولار)، أي 18.1 مليون دولار.", "18.1", "34.6% 195.8 مليون ريال 52.21 مليون دولار"],
      ["بلغت الإيرادات 140 مليار دولار، فوق مستوى العام الماضي بنسبة 7%، أي 9.8 مليار دولار.", "9.8", "7% 140 مليار دولار"],
      ["بلغت الإيرادات 140 مليار دولار (+7%)، أي 9.8 مليار دولار إضافية.", "9.8", "7% 140 مليار دولار"],
      ["وصل الدين إلى 140 مليار دولار بعدما استقر عامين ثم زاد 7% في 2025، أي 9.8 مليار دولار.", "9.8", "7% 140 مليار دولار"],
      ["بلغت الإيرادات 140 مليار دولار بزيادة تعادل 7%، أي 9.8 مليار دولار.", "9.8", "7% 140 مليار دولار"],
      ["ستنخفض الإيرادات 7% إلى 140 مليار دولار بحسب الميزانية، أي 9.8 مليار دولار.", "9.8", "7% 140 مليار دولار"],
      ["ارتفعت الإيرادات، التي تشكل عماد الموازنة، 7% إلى 140 مليار دولار، أي 9.8 مليار دولار.", "9.8", "7% 140 مليار دولار"],
      ["كان السهم يتداول عند 48 درهماً، مرتفعاً 25%، أي 12 درهماً.", "12", "25% 48 درهماً"],
      ["تستهدف الحكومة رفع الحد الأدنى للأجور إلى 16 ألف جنيه بحلول 2028، بزيادة نسبتها 75%، أي 12 ألف جنيه.", "12", "75% 16 ألف جنيه"],
      ["انتعشت السياحة 7% وبلغت عائداتها 140 مليار دولار، أي 9.8 مليار دولار إضافية.", "9.8", "7% 140 مليار دولار"],
    ]),
    Array(11).fill(false),
  );
  await check("a share of a rate in points is one too", licensed("ترتفع الأسعار 12%، ونصيب الغذاء من الزيادة 25%، أي 3 نقاط مئوية.", "3", "12% 25%"), true);
  await check("a move against last year's is no share taken", licensed("بلغت الإيرادات 140 مليار دولار مقارنة بارتفاع 7% على أساس سنوي، أي 9.8 مليار دولار.", "9.8", "140 مليار دولار، 7%"), false);
  // The third reading: the version before had refused each of these, which the live code took.
  await check(
    "a move forecast, decided or dated after the amount; a share beside a word of moving; a sum in the sentence before its clause: all stand",
    sums([
      ["بلغت المبيعات 64 مليار دولار العام الماضي، ومن المتوقع أن ترتفع 15% هذا العام، أي 9.6 مليار دولار إضافية.", "9.6", "15% 64 مليار دولار"],
      ["ينتج الحقل 320 ألف برميل يومياً، وقد يرتفع إنتاجه 25% بحلول 2028، أي 80 ألف برميل إضافية.", "80", "25% 320 ألف برميل"],
      ["يبلغ الدعم 154 مليار جنيه، وتريد الحكومة خفضه 15% في العام المقبل، أي 23.1 مليار جنيه.", "23.1", "15% 154 مليار جنيه"],
      ["قررت الشركة خفض إنفاقها الرأسمالي البالغ 52 مليار دولار بنسبة 15%، أي 7.8 مليار دولار.", "7.8", "15% 52 مليار دولار"],
      ["سترفع الحكومة الحد الأدنى للأجور، وهو 8 آلاف جنيه، بنسبة 15% في يناير، أي 1.2 ألف جنيه.", "1.2", "15% 8 آلاف جنيه"],
      ["بلغ سعر الطن 1240 دولاراً في يناير، لكنه هبط 15% حتى نوفمبر، أي 186 دولاراً.", "186", "15% 1240 دولاراً"],
      ["سجلت الصادرات 48 مليار دولار في 2024 وانخفضت 12% في 2025، أي 5.76 مليار دولار.", "5.76", "12% 48 مليار دولار"],
      ["رفعت واشنطن الرسوم 10% على واردات بلغت قيمتها 440 مليار دولار، أي 44 مليار دولار.", "44", "10% 440 مليار دولار"],
      ["وارتفعت الصادرات إلى 18 مليار دولار ذهب 35% منها إلى الصين، أي 6.3 مليار دولار.", "6.3", "35% 18 مليار دولار"],
      ["ارتفعت الأسعار 7% في عام. وإنفاق الأسرة السنوي بلغ 132.6 ألف جنيه، أي أنها تدفع نحو 9.3 ألف جنيه إضافية للسلع نفسها.", "9.3", "7% 132.6 ألف جنيه"],
      ["ارتفعت الأسعار 7%. وبلغ إنفاق الأسرة في السنة 132.6 ألف جنيه، أي أنها تدفع 9.3 ألف جنيه إضافية.", "9.3", "7% 132.6 ألف جنيه"],
      ["وارتفعت الصادرات إلى 18 مليار دولار، 35% منها إلى الصين، أي 6.3 مليار دولار.", "6.3", "35% 18 مليار دولار"],
      ["وتمثل الصادرات 35% من الناتج، وبلغ 480 مليار دولار، أي 168 مليار دولار.", "168", "35% 480 مليار دولار"],
      ["رفع الصندوق حصته إلى 15% من شركة وبلغت قيمتها 480 مليار دولار، أي 72 مليار دولار.", "72", "15% 480 مليار دولار"],
      ["رفع الصندوق ملكيته بنسبة 15% من شركة وصلت قيمتها إلى 480 مليار دولار، أي 72 مليار دولار.", "72", "15% 480 مليار دولار"],
      ["زاد الصندوق حصته بشراء 15% من شركة وصلت قيمتها إلى 480 مليار دولار، أي 72 مليار دولار.", "72", "15% 480 مليار دولار"],
      ["زاد الصندوق حصته بشراء 15% من شركة ارتفعت أصولها إلى 480 مليار دولار، أي 72 مليار دولار.", "72", "15% 480 مليار دولار"],
      ["كان الإنفاق 140 مليار دولار، ثم زاد 7% عن العام السابق، أي 9.8 مليار دولار.", "9.8", "7% 140 مليار دولار"],
      ["تنفق الأسرة 132.6 ألف جنيه في السنة، وتحتاج بعد ارتفاع الأسعار 7% إلى 9.3 ألف جنيه إضافية لتشتري السلع نفسها.", "9.3", "7% 132.6 ألف جنيه"],
      ["يبلغ الدعم 154 مليار جنيه، وتعهدت الحكومة لصندوق النقد بخفض الدعم 15% في العام المقبل، أي 23.1 مليار جنيه.", "23.1", "15% 154 مليار جنيه"],
      ["تبلغ فاتورة الوقود في الشركة 64 مليار دولار، وستتحمل بعد رفع الأسعار 15% نحو 9.6 مليار دولار إضافية.", "9.6", "15% 64 مليار دولار"],
      ["ارتفعت كلفة اقتراض الشركة 1.5%، وتبلغ ديونها 64 مليار دولار، أي أنها ستدفع 960 مليون دولار إضافية كل عام.", "960", "1.5% 64 مليار دولار"],
      ["يخسر العراق كثيراً إذا تراجع سعر النفط 15%، وتبلغ صادراته منه 85 مليار دولار في السنة، أي 12.75 مليار دولار.", "12.75", "15% 85 مليار دولار"],
      ["بلغ السهم ذروته عند 260 ريالاً في مارس، وتراجع 15% عن ذلك المستوى، أي 39 ريالاً.", "39", "15% 260 ريالاً"],
      ["بلغت صادرات 2024 نحو 48 مليار دولار، وانخفضت في 2025 بنسبة 12% عن العام السابق، أي 5.76 مليار دولار.", "5.76", "12% 48 مليار دولار"],
      ["تضيف ضريبة القيمة المضافة 14% إلى 250 جنيهاً هي سعر السلعة، أي 35 جنيهاً.", "35", "14% 250 جنيهاً"],
      ["بلغت المبيعات 64 مليار دولار، ومن المتوقع أن ترتفع 15% عن العام الحالي، أي 9.6 مليار دولار.", "9.6", "15% 64 مليار دولار"],
      ["بلغت المبيعات 64 مليار دولار في 2025، ثم ارتفعت 15% عن العام الماضي، أي 9.6 مليار دولار.", "9.6", "15% 64 مليار دولار"],
      ["ارتفعت الديون لتعادل 5% من ناتج حجمه 40 مليار دولار، أي 2 مليار دولار.", "2", "5% 40 مليار دولار"],
    ]),
    Array(29).fill(true),
  );
  await check(
    "…and what the live code refuses stays refused: up to 8.6% to a level, a rise that came to 7%, a level after its move",
    sums([
      ["قفزت العقود الآجلة للغاز بما يصل إلى 8.6% لتبلغ 96.075 يورو، أي 8.26 يورو.", "8.26", "8.6% 96.075 يورو"],
      ["بلغت الإيرادات 140 مليار دولار، بزيادة وصلت إلى 7%، أي 9.8 مليار دولار إضافية.", "9.8", "7% 140 مليار دولار"],
      ["انكمشت المبيعات 8% وسجلت 45 مليار يورو، أي 3.6 مليار يورو أقل من العام السابق.", "3.6", "8% 45 مليار يورو"],
      ["ارتفعت الصادرات التي تشكل عماد الاقتصاد 7% لتبلغ 140 مليار دولار، أي 9.8 مليار دولار.", "9.8", "7% 140 مليار دولار"],
      ["تراجع الخام نحو 5% هذا الأسبوع، ويتداول عند 60 دولاراً، أي 3 دولارات.", "3", "5% 60 دولاراً"],
      ["رفعت الحكومة سعر الغاز لمصانع الأسمدة 12.9%، من 7.75 دولار إلى 8.75 دولار، أي 1.13 دولار.", "1.13", "12.9% 7.75 دولار 8.75 دولار"],
      ["ارتفعت أصول صناديق التأمين الخاصة 21.7% خلال 2025 إلى 238.2 مليار جنيه، أي 51.7 مليار جنيه.", "51.7", "21.7% 238.2 مليار جنيه"],
      ["اتفقت الحكومة مع الشركات على رفع سعر الغاز 50% مؤقتاً، إلى 12.75 دولار، أي 6.38 دولار.", "6.38", "50% 12.75 دولار"],
      ["تراجع خام برنت 5% في ختام التعاملات عند 57.3 دولار، أي 2.87 دولار.", "2.87", "5% 57.3 دولار"],
      ["تزايدت ديون الشركة 20% لتبلغ 40 مليار دولار، أي 8 مليارات دولار إضافية.", "8", "20% 40 مليار دولار"],
      ["تضخم الدين العام 5% حتى بلغ 40 مليار دولار، أي 2 مليار دولار.", "2", "5% 40 مليار دولار"],
      ["تزايد الدين 20% وبلغ 44 مليار دولار، أي 8.8 مليار دولار.", "8.8", "20% 44 مليار دولار"],
      ["بلغت الإيرادات 140 مليار دولار بعد عام صعب، مرتفعة عن العام السابق 7%، أي 9.8 مليار دولار.", "9.8", "7% 140 مليار دولار"],
      ["ارتفع الناتج بمعدل 8% خلال العام. وبلغ 450 مليار دولار، أي أضاف 36 مليار دولار.", "36", "8% 450 مليار دولار"],
      ["فقد السهم 5% من قيمته هذا الأسبوع ليغلق عند 60 دولاراً، أي 3 دولارات للسهم.", "3", "5% 60 دولاراً"],
      ["بلغت الحصيلة 50 مليار جنيه، أي أفضل من العام الماضي بنسبة 10%، وهو ما يعني 5 مليارات جنيه إضافية.", "5", "10% 50 مليار جنيه"],
      ["ارتفع دخل الأسرة من 28 ألفاً إلى 31.6 ألف ليرة، أي بنسبة 12.9%، ما يعني 4.08 ألف ليرة.", "4.08", "12.9% 28 ألف 31.6 ألف ليرة"],
    ]),
    Array(17).fill(false),
  );
}

// ---------------------------------------------------------------- the critic as the reader, and the reviser's length
{
  const base = { score: 9, verdict: "publish", issues: [], summary: "" };
  const read = (reader) => { const r = normalizeCritique({ ...base, reader }, { reads: true }); return [r.verdict, r.score, (r.issues ?? []).length]; };
  await check("the reader's answer is read however it is typed", () => [read({ holds: "false", stops_at: "س", why: "ع" }), read({ holds: false, stops_at: ["الفقرة الثانية"], why: "ع" }), read({ holds: false, stops_at: 3 }), read({ holds: "true" }), read({ holds: true })], [["revise", 6, 1], ["revise", 6, 1], ["revise", 6, 1], ["publish", 9, 0], ["publish", 9, 0]]);
  await check("«لا»، no and false are no with or without a full stop; «لا يتوقف» is no answer", ["no", "لا", "false.", "No, he stops", "لا، يتوقف", "نعم.", "لا يتوقف"].map((holds) => read({ holds, why: "ع" })[0]), ["revise", "revise", "revise", "revise", "revise", "publish", "publish"]);
  await check("an answer that is none is not printed as one", ["reader" in normalizeCritique({ ...base, reader: { holds: "ربما" } }, { reads: true }), "reader" in normalizeCritique({ ...base, reader: { holds: true } }, { reads: true })], [false, true]);

  const seen = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d)).on("end", () => {
      seen.push(JSON.parse(body).messages.map((m) => String(m.content)).join("\n"));
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ choices: [{ message: { content: "{}" }, finish_reason: "stop" }], usage: {} }));
    });
  });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  Object.assign(process.env, { KHAZENDAR_PROVIDER: "qwen", DASHSCOPE_API_KEY: "test", DASHSCOPE_BASE_URL: `http://127.0.0.1:${server.address().port}/v1` });
  const { reviseArticle, ANALYSIS_WORDS } = await import("../pipeline/lib/write.mjs");
  const { critique } = await import("../pipeline/lib/verify.mjs");
  const draft = { title: "ع", subtitle: "", slug: "a", lede: "ل", body: "متن.", whyItMatters: "", keyFacts: [], tags: [], regions: [], imageQueries: [] };
  const sources = [{ sourceName: "ر", sourceNameEn: "R", title: "t", lang: "ar", url: "https://example.org/", text: "نص." }];
  await reviseArticle({ draft, sources, issues: ["عيب"], log: () => {}, wordLimits: ANALYSIS_WORDS, kind: "analysis", brief: { question: "س" } }).catch(() => {});
  const asked = seen[0] ?? "";
  await check("the analysis's reviser hears one length", [asked.includes("500-700 words"), /at least 650|do not shrink the report/.test(asked)], [true, false]);
  seen.length = 0;
  await critique({ draft, sources, analysis: true, log: () => {} }).catch(() => {});
  await check("a reader's no costs a sound analysis no more than its six", [seen.length > 0, /whichever is lower/.test(seen[0] ?? ""), /less only for the real errors/.test(seen[0] ?? "")], [true, true, false]);
  server.closeAllConnections?.();
  await new Promise((done) => server.close(done));
}

// ---------------------------------------------------------------- what the copy desk's guard refused, or let through
{
  const judge = (was, now) => { const r = judgeRewrite({ title: "", subtitle: "", lede: "", body: "", whyItMatters: was }, { whyItMatters: now }, ["whyItMatters"]); return r.accepted.whyItMatters ? "ok" : r.rejected[0]?.reason; };
  const pair = (was, now) => judge(`${was} في صادراتها من الحبوب والزيوت إلى أوروبا وآسيا هذا العام.`, `${now} في صادراتها من الحبوب والزيوت إلى أوروبا وآسيا هذا العام.`);
  await check(
    "«واحد» after an ordinary noun is no figure: a port, one time, a litre, one of",
    [pair("تعتمد البلاد على ميناء", "تعتمد البلاد على ميناء واحد"), pair("ترتفع الكلفة والتأمين معاً", "ترتفع الكلفة والتأمين في آن واحد"), pair("تبلغ الكلفة دولاراً للتر الواحد", "تبلغ الكلفة دولاراً للتر"), pair("تبقى الشركة إحدى أكبر الشركات", "تبقى الشركة واحدة من أكبر الشركات")],
    ["ok", "ok", "ok", "ok"],
  );
  await check(
    "it is one beside a time, a sum or a person, in «واحد من كل خمسة» and in a compound",
    [pair("توقفت البلاد 10 أيام ثم 10", "توقفت البلاد يوماً واحداً ثم 10"), pair("توقفت البلاد 10 أيام ثم 10", "توقفت البلاد في يوم واحد، ثم 10"), pair("زادت الكلفة نقطة واحدة", "زادت الكلفة"), pair("عارض القرار عضو واحد", "عارض القرار أعضاء"), pair("يعمل واحد من كل خمسة", "يعمل خمسة"), pair("يعمل واحد وعشرون عاملاً", "يعمل عشرون عاملاً")],
    ["numbers changed (واحد: يوماً)", "numbers changed (واحد: يوم)", "numbers changed (واحد: نقطة)", "numbers changed (واحد: عضو)", "a fact left the story (1)", "a fact left the story (1)"],
  );
  // «واحد» counts the noun it agrees with. The first version that day took it for a figure beside a list of nouns, so three
  // plants could come back as one, one tanker as «ناقلات», and one factory sold as three.
  await check(
    "a count put in another's place is refused whatever it counts, both ways",
    [pair("أغلقت الشركة ثلاث محطات", "أغلقت الشركة محطة واحدة"), pair("غادرت سبع ناقلات", "غادرت ناقلة واحدة"), pair("وافقت دولة واحدة", "وافقت ثلاث دول"), pair("بقيت ناقلة واحدة", "بقيت ناقلات"), pair("باعت الشركة مصنعاً واحداً", "باعت الشركة ثلاثة مصانع"), pair("غرقت واحدة من ثلاث سفن", "غرقت ثلاث سفن")].map((r) => r !== "ok"),
    [true, true, true, true, true, true],
  );
  // The same in a story that has another "one", where the whole story's count of ones says nothing.
  const other = " وتشتري البلاد الوقود من مورّد واحد في الخليج.";
  const beside = (was, now) => { const tail = "في صادراتها من الحبوب والزيوت إلى أوروبا وآسيا هذا العام."; return judge(`${was} ${tail}${other}`, `${now} ${tail}${other}`) === "ok"; };
  await check(
    "…with another «واحد» in the story too, where one more may come in beside a time; none is invented in a story without",
    [beside("أغلقت الشركة ثلاث محطات", "أغلقت الشركة محطة واحدة"), beside("وافقت دولة واحدة", "وافقت ثلاث دول"), beside("وافقت دولة واحدة", "وافقت دول"), beside("ترتفع الكلفة سريعاً", "ترتفع الكلفة في يوم واحد"), pair("تعتمد البلاد على الاستيراد", "تعتمد البلاد على ميناء واحد") === "ok"],
    [false, false, false, true, false],
  );
  // Both counts told again far below: only the sentence's own neighbours tell which of them changed.
  const below = " وتراجعت إيرادات القناة خلال الصيف. ويتوقع المحللون تعافي الشحن قريباً. ورفضت ثلاث دول عربية المقترح، وأيدته دولة واحدة. وتبني تركيا ثلاث محطات للغاز، ولها محطة واحدة للفحم.";
  const far = (was, now) => { const tail = "في صادراتها من الحبوب والزيوت إلى أوروبا وآسيا هذا العام."; return judge(`${was} ${tail}${below}`, `${now} ${tail}${below}`) === "ok"; };
  await check("…and with both counts told again far below", [far("تقدمت ثلاث شركات", "تقدم مستثمر واحد"), far("وافقت دولة واحدة", "وافقت ثلاث دول"), far("أغلقت الشركة ثلاث محطات", "أغلقت الشركة محطة واحدة"), far("وافقت دولة واحدة", "أيّدت دولة واحدة")], [false, false, false, true]);
  // The whole story's «أحد المديرين» counts nobody's tankers.
  const among = (was, now, next = " وقال أحد المديرين إن الكلفة ترتفع مع كل شحنة.") => { const tail = "في صادراتها من الحبوب والزيوت إلى أوروبا وآسيا هذا العام."; return judge(`${was} ${tail}${next}`, `${now} ${tail}${next}`) === "ok"; };
  await check(
    "…nor does «أحد» elsewhere, or the noun with its article, or the old count told again next, let a count change; «إحدى الدول» is one",
    [among("غادرت ناقلة واحدة", "غادرت ناقلات"), among("تقدمت شركة واحدة", "تقدمت شركات", " وتبلغ ديون الشركة 3 مليارات دولار."), among("أغلقت الشركة ثلاث محطات", "أغلقت الشركة محطة واحدة", " وقال أحد المديرين إن إغلاق المحطات الثلاث يوفر كلفة الصيانة."), among("توقفت المصفاة أياماً", "توقفت المصفاة مدة يوم واحد"), among("وافقت إحدى الدول", "وافقت دولة واحدة"), among("خسر البرميل دولاراً", "خسر البرميل دولاراً واحداً"), among("تضاعف السعر خلال عام", "تضاعف السعر في عام واحد"), among("تراجعت الأسعار في عام 2026", "تراجعت الأسعار في عام واحد")],
    [false, false, false, false, true, true, true, false],
  );
  const milk = "ولنفترض أن إنتاج الحليب في الداخل يكلف الشركة 10 ريالات";
  await check(
    "«واحد» moved by a split or a join, beside a word changed for its like, or for «إحدى» either way, is the same count",
    [
      judge(`${milk}، وأن ثمنه عند المورّد 7 ريالات، وأن التفاوض والمتابعة يكلفان ريالاً واحداً.`, `${milk}. وأن ثمنه عند المورّد 7 ريالات. وأن التفاوض والمتابعة يكلفان ريالاً واحداً.`),
      judge("يستند الحساب إلى تقدير واحد نشره البنك المركزي وإلى 45 مسحاً أجرتها الوزارة قبل أن تتغير الأسعار في السوق.", "يستند الحساب إلى رقم واحد نشره البنك المركزي قبل أن تتغير الأسعار في السوق. ويستند أيضاً إلى 45 مسحاً أجرتها الوزارة."),
      judge("وافقت دولة واحدة على خفض الإنتاج في اجتماع المنظمة أمس، ورفضته بقية الأعضاء.", "وافقت إحدى الدول على خفض الإنتاج في اجتماع المنظمة أمس، ورفضته بقية الأعضاء."),
      judge("غرقت إحدى السفن الثلاث في البحر الأحمر بعد هجوم بالمسيّرات على القافلة.", "غرقت واحدة من السفن الثلاث في البحر الأحمر بعد هجوم بالمسيّرات على القافلة."),
      judge("أعلنت الوزارة الأربعاء رسوم الاستيراد الجديدة على الصلب. وتسري الرسوم من الأحد المقبل.", "أعلنت الوزارة رسوم الاستيراد الجديدة على الصلب، وتسري من الأحد المقبل. ويبدأ تحصيل الرسوم الأحد المقبل."),
    ],
    Array(5).fill("ok"),
  );
  await check(
    "one dropped where the singular says it, one said as 1%, a scale with or without its tanween",
    [pair("بقي عام واحد", "بقي عام"), pair("ارتفع السعر مرة واحدة", "ارتفع السعر مرة"), pair("بلغ السعر دولاراً واحداً", "بلغ السعر دولاراً"), pair("رفع البنك الفائدة نقطة مئوية واحدة", "رفع البنك الفائدة 1%"), pair("بلغ العدد 13 ألف، بحسب الشركة", "بلغ العدد 13 ألفاً، بحسب الشركة"), pair("تملك البلاد واحداً وعشرين مصنعاً", "تملك البلاد أربعة وعشرين مصنعاً")],
    ["ok", "ok", "ok", "ok", "ok", "numbers changed (4)"],
  );
  await check("a count before a comma is read: moved it is the same fact, changed it is another", [pair("بقي الفارق كما كان قبل القرارين، وتراجعت البلاد", "بقي الفارق بعد القرارين كما كان، وتراجعت البلاد"), pair("بقي الفارق كما كان قبل القرارين، وتراجعت البلاد", "بقي الفارق كما كان، وتراجعت البلاد"), pair("تملك البلاد ثلاثة، وتبيع", "تملك البلاد أربعة، وتبيع")], ["ok", "a fact left the story (قرارين)", "numbers changed (4)"]);
  {
    const between = " وترتفع كلفة المستوردين مع كل شحنة جديدة. وتقول الغرفة التجارية إن الشركات الصغيرة تتحمل معظمها.";
    await check(
      "a day that moves with its fact into another sentence has not changed; one told once more in place of another has",
      [judge(`أعلنت الوزارة الأربعاء أن الرسوم الجديدة تسري على الواردات من الصين.${between} وتسري الرسوم من الأحد المقبل.`, `أعلنت الوزارة أن الرسوم الجديدة تسري على الواردات من الصين اعتباراً من الأحد المقبل.${between}`), judge(`أعلنت الوزارة الأربعاء أن الرسوم الجديدة تسري على الواردات من الصين.${between} وتسري الرسوم من الأحد المقبل.`, `أعلنت الوزارة الأحد أن الرسوم الجديدة تسري على الواردات من الصين.${between} وتسري الرسوم من الأحد المقبل.`)],
      ["ok", "the day changed (الاحد)"],
    );
  }
  await check(
    "a day of the week swapped for another is refused; «اليوم» may become its day, beside another too, and a day may go",
    [pair("تراجع النفط اليوم بعد إغلاق الثلاثاء", "تراجع النفط الأربعاء بعد إغلاق الثلاثاء"), pair("تراجع النفط الثلاثاء", "تراجع النفط الجمعة"), pair("تراجع النفط الاثنين", "تراجع النفط الأربعاء"), pair("تراجع النفط اليوم", "تراجع النفط الأربعاء"), pair("تراجع النفط الثلاثاء", "تراجع النفط")],
    ["ok", "the day changed (الجمعة)", "the day changed (الاربعاء)", "ok", "ok"],
  );
  // The third reading of these guards, by an agent that had not written them.
  await check(
    "«واحداً» holds a rewrite only where one and many are exchanged: «أحد فروعه» is «فرعاً واحداً», «عاماً واحداً» is «سنة», «واحداً من كبار…» counts nothing",
    [
      ["تملك الشركة ثلاثة مصانع في ألمانيا، وأغلقت أحدها في مارس بعد تراجع الطلب على السيارات.", "تملك الشركة ثلاثة مصانع في ألمانيا، وأغلقت واحداً منها في مارس بعد تراجع الطلب على السيارات."],
      ["ما زال الصندوق واحداً من كبار المستثمرين في السندات الأميركية رغم مبيعاته الأخيرة.", "ما زال الصندوق من كبار المستثمرين في السندات الأميركية رغم مبيعاته الأخيرة."],
      ["يمدد الاتفاق الجديد العمل بالإعفاء عاماً واحداً حتى نهاية يونيو، بحسب الوزارة.", "يمدد الاتفاق الجديد العمل بالإعفاء سنة حتى نهاية يونيو، بحسب الوزارة."],
      ["ووقّع الجانبان اتفاقاً واحداً لتوريد الغاز، وتأجلت بقية الملفات إلى الشهر المقبل.", "ووقّع الجانبان اتفاقية لتوريد الغاز، وتأجلت بقية الملفات إلى الشهر المقبل."],
      ["يغلق البنك أحد فروعه في لندن، وينقل موظفيه إلى دبلن بحلول الصيف.", "يغلق البنك فرعاً واحداً في لندن، وينقل موظفيه إلى دبلن بحلول الصيف."],
      ["يغلق البنك فرعاً واحداً من فروعه في لندن، وينقل موظفيه إلى دبلن بحلول الصيف.", "يغلق البنك أحد فروعه في لندن، وينقل موظفيه إلى دبلن بحلول الصيف."],
      ["رفض بنك واحد الطلب من بين بنوك عدة تلقته، وفق ما ذكرته الهيئة في بيانها.", "رفض بنك الطلب من بين بنوك عدة تلقته، وفق ما ذكرته الهيئة في بيانها."],
      ["أغلقت الشركة مصنعاً واحداً في ألمانيا هذا العام، وتقول إنها لن تسرّح عماله.", "أغلقت الشركة مصنعاً من مصانعها في ألمانيا هذا العام، وتقول إنها لن تسرّح عماله."],
      ["اختارت الشركة مصنعاً من بين مصانعها لإنتاج البطاريات، وتستثمر فيه 400 مليون يورو.", "اختارت الشركة مصنعاً واحداً لإنتاج البطاريات، وتستثمر فيه 400 مليون يورو."],
      ["أعلنت الشركة النتائج مساء الأربعاء، فصعد سهمها في اليوم التالي 6%.", "صعد سهم الشركة 6% الخميس، في اليوم التالي لإعلان النتائج."],
      ["كان السبب واحداً في الحالتين، وهو نقص الدولار في البنوك.", "كان السبب نفسه في الحالتين، وهو نقص الدولار في البنوك."],
      ["الأثر على المستهلك هو نفسه، سواء ارتفعت الرسوم أو تراجع الجنيه.", "الأثر على المستهلك واحد، سواء ارتفعت الرسوم أو تراجع الجنيه."],
      ["أبقى البنك المركزي عائد الإيداع لليلة واحدة عند 19%، وهو أعلى من التضخم.", "أبقى البنك المركزي عائد الإيداع عند 19%، وهو أعلى من التضخم."],
      ["يستفيد من الرفع المودعون، أما المقترضون فيدفعون أكثر، وينقل المنتجون الكلفة إلى المشتري.", "يستفيد المودعون من الرفع، أما المقترضون فيدفعون أكثر، ومعهم صغار المنتجين، وتنتقل الكلفة إلى المشتري."],
    ].map(([was, now]) => judge(was, now)),
    Array(14).fill("ok"),
  );
  await check(
    "one made many, or many one, is a changed count though the singular stands beside it in another part",
    [
      ["وافق بنك واحد على تمويل السد، وقال بنك التنمية الأفريقي إنه يدرس الطلب.", "وافقت بنوك على تمويل السد، وقال بنك التنمية الأفريقي إنه يدرس الطلب."],
      ["خفض البنك الفائدة مرة واحدة هذا العام، وكانت أول مرة منذ 2020.", "خفض البنك الفائدة مرات هذا العام، وكانت أول مرة منذ 2020."],
      ["رفضت دولة واحدة خفض الإنتاج، وهي دولة صغيرة خارج منظمة أوبك.", "رفضت دول خفض الإنتاج، بينها دولة صغيرة خارج منظمة أوبك."],
      ["عطّل الهجوم محطات لتحلية المياه، ولم تتأثر محطة الكهرباء المجاورة.", "عطّل الهجوم محطة واحدة لتحلية المياه، ولم تتأثر محطة الكهرباء المجاورة."],
      ["أغلقت الشركة ثلاث محطات في شرق ألمانيا، بينها محطة لايبزيغ، وخفضت إنتاجها 3%.", "أغلقت الشركة محطة واحدة في شرق ألمانيا، هي محطة لايبزيغ، وخفضت إنتاجها 3%."],
      ["خسر السهم 9% في يوم واحد، وكان يوم الثلاثاء الأسوأ له منذ 2020.", "خسر السهم 9% في أيام، وكان يوم الثلاثاء الأسوأ له منذ 2020."],
      ["أغلقت الشركة مصنعاً واحداً في ألمانيا، ونقلت إنتاجه إلى المجر.", "أغلقت الشركة مصانع في ألمانيا، ونقلت إنتاجها إلى المجر."],
      ["قررت الحكومة تأجيل الرسوم شهراً واحداً، بعد اعتراض المستوردين.", "قررت الحكومة تأجيل الرسوم أشهراً، بعد اعتراض المستوردين."],
      ["تراجع خبير واحد عن توقعاته، ويرى خبير البنك أن الفائدة لن تتغير هذا العام.", "تراجع خبراء عن توقعاتهم، ويرى خبير البنك أن الفائدة لن تتغير هذا العام."],
      ["نقلت الوكالة عن المصدرين أن الاتفاق وشيك، ولم تذكر موعد التوقيع.", "نقلت الوكالة عن مصادر أن الاتفاق وشيك، ولم تذكر موعد التوقيع."],
      ["نما الاقتصاد 1% في الربع الثالث، ويغطي الاحتياطي شهراً واحداً من الواردات.", "نما الاقتصاد في الربع الثالث، ويغطي الاحتياطي شهراً واحداً من الواردات."],
      ["قال أحد المحللين إن البنك المركزي سيرفع الفائدة في مارس بعد صدور بيانات التضخم.", "يتوقع محللون أن يرفع البنك المركزي الفائدة 1% في مارس بعد صدور بيانات التضخم."],
      ["توقف مشروع واحد للطاقة الشمسية هذا العام، ولم يتأثر مشروع الرياح في السويس.", "توقفت مشاريع للطاقة الشمسية هذا العام، ولم يتأثر مشروع الرياح في السويس."],
      ["حذّر تقرير واحد من فقاعة في السوق، وهو تقرير بنك التسويات الدولية.", "حذّرت تقارير من فقاعة في السوق، بينها تقرير بنك التسويات الدولية."],
      ["أبقى البنك المركزي عائد الإيداع لليلة واحدة عند 19%، وهو أعلى من التضخم.", "أبقى البنك المركزي عائد الإيداع لليال عند 19%، وهو أعلى من التضخم."],
    ].map(([was, now]) => judge(was, now) === "ok"),
    Array(15).fill(false),
  );
  {
    const middle = " وتراجعت المخزونات الأميركية للأسبوع الثالث. ويقول المتعاملون إن السيولة ضعيفة قبل العطلة. وصعدت كلفة التأمين على الناقلات.";
    const opec = " ويجتمع وزراء أوبك الخميس في فيينا.";
    await check(
      "the story's own day may go and another it tells come in elsewhere; in the same place it is a swap",
      [
        judge(`ارتفع خام برنت الثلاثاء إلى 92 دولاراً قبل اجتماع أوبك.${middle}${opec}`, `ارتفع خام برنت إلى 92 دولاراً قبل اجتماع أوبك الخميس.${middle}${opec}`),
        judge(`ارتفع خام برنت الثلاثاء إلى 92 دولاراً قبل اجتماع أوبك.${middle}${opec}`, `ارتفع خام برنت الخميس إلى 92 دولاراً قبل اجتماع أوبك.${middle}${opec}`),
      ],
      ["ok", "the day changed (الخميس)"],
    );
    await check(
      "…one the story does not tell is a change wherever it stands, one its neighbour tells is another fact's; two like falls told as one keep a day",
      [
        judge("أعلنت الوزارة الثلاثاء رسوم الاستيراد الجديدة على الصلب والألمنيوم من الصين.", "أعلنت الوزارة رسوم الاستيراد الجديدة على الصلب والألمنيوم من الصين الجمعة."),
        judge("ارتفع سعر الذهب الثلاثاء مع تراجع الدولار والعوائد. وهبط سعر النفط الأربعاء بعد بيانات المخزونات.", "ارتفع سعر الذهب الأربعاء مع تراجع الدولار والعوائد. وهبط سعر النفط الأربعاء بعد بيانات المخزونات."),
        judge(`تراجع سعر النفط الثلاثاء مع صعود الدولار.${middle} وتراجع سعر النفط الجمعة مع صعود الدولار.`, `تراجع سعر النفط الجمعة مع صعود الدولار، بعد خسارة سابقة في الأسبوع نفسه.${middle}`),
      ],
      ["the day changed (الجمعة)", "the day changed (الاربعاء)", "ok"],
    );
  }
  await check("Monday is no two", pair("بدأت البلاد التصدير الاثنين الماضي", "بدأت البلاد التصدير مطلع الأسبوع"), "ok");
  await check("a name is the same name with another dash, and lost it is lost", [pair("تستخدم البلاد خط «شرق–غرب»", "تعتمد البلاد خط «شرق-غرب»"), pair("تعمل «إيجيترانس – نوسكو»", "وتنشط «إيجيترانس-نوسكو»"), pair("تستخدم البلاد خط «شرق—غرب»", "تعتمد البلاد خط «شرق‑غرب»"), pair("تعمل «إيجيترانس – نوسكو»", "وتنشط الشركة")], ["ok", "ok", "ok", "a fact left the story (إيجيترانس – نوسكو)"]);
}

// ---------------------------------------------------------------- a word before a comma is a whole word
{
  const flagged = (body) => styleIssues({ title: "", subtitle: "", lede: "", body, whyItMatters: "", keyFacts: [] }).issues.some((i) => /«[^»]*(?:حاسم|تنفجر)/.test(i));
  await check("the house spelling reaches a name before a comma", [fixNames("وقال جون وليامز، رئيس البنك"), fixNames("رغم ضغوط ترمب، ورئيس البنك")], ["وقال جون ويليامز، رئيس البنك", "رغم ضغوط ترامب، ورئيس البنك"]);
  await check("a word of colour is caught before a comma; a bomb that did not go off is a fact", [flagged("يقف نظام التجارة عند منعطف حاسم، محدداً أربعة تحولات."), flagged("تنفجر، بحسب المحلل، أسعار الشقق في المدينة."), flagged("كشفت السفينة جسماً يُعتقد أنه قنبلة لم تنفجر، وأُرسلت فرق متخصصة.")], [true, true, false]);
  const rest = "وتظهر البيانات أن الشركات العاملة في القطاع رفعت إنتاجها خلال العام الماضي على رغم ارتفاع كلفة التمويل والشحن والتأمين التي دفعتها في الأسواق الخارجية البعيدة. ";
  const conditions = "وإذا بقيت الأسعار مرتفعة زادت الكلفة على المستورد. ";
  const body = (assumed) => `${assumed}${conditions}${conditions}\n\n${conditions}${conditions}\n\n${rest.repeat(9)}`;
  await check("what a forecast rests on («على افتراض أن…») is no invented example; one announced still is", [choppedProse(body("وتتوقع الوكالة نمواً أسرع على افتراض أن يُفتح المضيق. ")).length, choppedProse(body("ولنفترض أن المضيق فُتح. ")).length], [1, 0]);
  await check(
    "…nor is «بافتراض فتح المضيق» or a case of the news; an example that opens on «وعلى افتراض أن» with its own amount is",
    ["وتتوقع الوكالة نمواً أسرع بافتراض فتح المضيق. ", "والمثال الأبرز تركيا التي رفعت الفائدة. ", "ورفعت مصر، على سبيل المثال، الفائدة. ", "وعلى افتراض أن الأسرة تنفق 1000 جنيه على الطعام، تزيد كلفتها 70 جنيهاً. ", "وفي هذا المثال تزيد كلفة الأسرة. ", "وتتوقع الوكالة نمواً أسرع بافتراض أن سعر الخام 70 دولاراً. ", "وعلى افتراض أن المضيق فُتح تنتعش التجارة. "].map((s) => choppedProse(body(s)).length),
    [1, 1, 1, 0, 0, 1, 1],
  );
}

// ---------------------------------------------------------------- the round's top story in a round of two
{
  const st = (name, importance, x = {}) => ({ headlineHint: name, section: "economy", importance, regions: ["عالمي"], ids: [name], ...x });
  const [fed, brent, chip, emaar] = [st("Fed cuts", 8), st("Brent", 7), st("Nvidia", 7, { section: "technology" }), st("Emaar", 7, { regions: ["الخليج"] })];
  const name = (s) => s?.headlineHint ?? null;
  await check(
    "a balance never takes the top story's place for a weaker one; a story as strong, or one of two equals, may",
    [givesWay([fed, brent], chip), givesWay([fed, chip], emaar, (s) => s !== chip), givesWay([fed, brent], st("BoJ", 8), (s) => s !== brent), givesWay([st("a", 7), st("b", 7)], st("c", 6)), givesWay([fed, brent], st("d", 5))].map(name),
    ["Brent", null, "Fed cuts", "a", null],
  );
  const quiet = { desks: [{ name: "مصر", days: 4 }], areas: [], served: new Set() };
  const egypt = (importance) => st("مصر توقع اتفاقاً مع البنك الدولي", importance, { regions: ["مصر"], tie: "arab", rotation: true });
  const swap = (chosen, pick) => name(rotationSwap({ chosen, stories: [...chosen, pick], quiet, runLimit: chosen.length, minImportance: 6 })?.drop);
  await check("nor does the rotation take an 8's for a 7's; a 7's it may, by the tie to the Arab reader", [swap([fed], egypt(7)), swap([fed, brent], egypt(7)), swap([fed], egypt(8)), swap([brent], egypt(6))], [null, "Brent", "Fed cuts", "Brent"]);
  // The two balances themselves, as run.mjs runs them, on the review's day: technology and companies empty for three days.
  const source = readFileSync(path.join(ROOT, "pipeline", "run.mjs"), "utf8").replace(/\r/g, "");
  const block = source.slice(source.indexOf("  const ordinary = stories.filter((s) => !s.rotation);"), source.indexOf("  // The business of sport takes one story a run"));
  const given = { waited: new Set(), SECTIONS: [], sections: ["economy", "markets", "energy", "companies", "technology"], coverage24h: { economy: 2, markets: 1, energy: 1 }, quiet: null, MIN_IMPORTANCE: 6, ARAB_REGIONS: ["الخليج"], ARAB_DAILY: 8, hoursSince: (h) => h, rotationSwap, givesWay, log: () => {} };
  given.existing = [["economy", 3], ["markets", 5], ["energy", 7], ["economy", 9]].map(([section, publishedAt]) => ({ kind: "news", section, publishedAt, regions: ["عالمي"] }));
  const round = (stories, runLimit, waited = new Set()) => new Function("stories", "runLimit", ...Object.keys(given), `${block}\nreturn chosen;`)(stories, runLimit, ...Object.values({ ...given, waited })).map(name);
  const day = [fed, st("Brent", 7, { section: "energy" }), chip, { ...emaar, section: "companies" }];
  await check("in a round of two the lead stays and one balance has the other place, never that of a story the last round put off; a round of four is as it was", [round(day, 2), round(day, 2, new Set([day[1]])), round(day, 4)], [["Fed cuts", "Emaar"], ["Fed cuts", "Brent"], ["Fed cuts", "Brent", "Nvidia", "Emaar"]]);
}

// ---------------------------------------------------------------- the feeds
{
  const rss = (items) => `data:text/xml;charset=utf-8,${encodeURIComponent(`<rss><channel>${items.map(([title, link, date]) => `<item><title>${title}</title><link>${link}</link><pubDate>${date}</pubDate></item>`).join("")}</channel></rss>`)}`;
  const dates = ["ven, 25 dic 2026 06:30:00 GMT", "mar, 6 ott 2026 06:30:00 GMT", "mer, 6 mag 2026 06:30:00 +0200", "gio, 24 set 2026 06:30:00 GMT", "lun, 23 nov 2026 19:55:17 GMT", "ven, 25 xyz 2026 06:30:00 GMT", "gio, 1 gen 2026 06:30:00 GMT", "lun, 1 giu 2026 06:30:00 GMT", "mer, 1 lug 2026 06:30:00 GMT", "sab, 1 ago 2026 06:30:00 GMT"];
  const items = await fetchFeed({ id: "it", url: rss(dates.map((d, i) => [`t${i}`, `https://example.org/${i}`, d])) }, { maxAgeHours: 24 * 365 * 50 });
  await check("Italian months are read, in every month and zone; a month of no language is no date", dates.map((_, i) => items.find((x) => x.title === `t${i}`)?.publishedAt ?? null), ["2026-12-25T06:30:00.000Z", "2026-10-06T06:30:00.000Z", "2026-05-06T04:30:00.000Z", "2026-09-24T06:30:00.000Z", "2026-11-23T19:55:17.000Z", null, "2026-01-01T06:30:00.000Z", "2026-06-01T06:30:00.000Z", "2026-07-01T06:30:00.000Z", "2026-08-01T06:30:00.000Z"]);
  const { sources } = JSON.parse(readFileSync(path.join(ROOT, "pipeline", "sources.json"), "utf8"));
  const kept = async (id, links) => (await fetchFeed({ ...sources.find((s) => s.id === id), zone: undefined, url: rss(links.map((l, i) => [`t${i}`, l, new Date(Date.now() - 36e5).toUTCString()])) })).map((x) => x.url);
  const ars = ["https://arstechnica.com/ai/2026/12/a/", "https://arstechnica.com/tech-policy/2026/12/b/", "https://arstechnica.com/space/2026/12/c/", "https://arstechnica.com/culture/2026/12/d/"];
  const nigeria = ["https://businessday.ng/real-sector/article/a/", "https://businessday.ng/markets/article/b/", "https://businessday.ng/politics/article/c/", "https://businessday.ng/sports/article/d/"];
  await check("the two whole-site feeds are kept to their business and technology pages", [await kept("arstechnica", ars), await kept("businessday-ng", nigeria)], [ars.slice(0, 2), nigeria.slice(0, 2)]);
}

if (failed) {
  console.error(`\n${failed} check(s) failed.`);
  process.exit(1);
}
console.log("\nThe audit of 25 December: every case behaves as specified.");
