/**
 * The work of 28 December 2026 (the owner: "should you fix the number check that rejected the gold analysis … any more bugs?",
 * and on the lesson about OCP's perpetual bonds: "i mostly understood nothing from this article"). Each case is the one that
 * was found, with the cases around it that must keep their answer. No network and no paid call: the model is a stand-in.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { judgeRewrite, refusedLines } from "../pipeline/lib/copydesk.mjs";
import { coldFindings, coldRead, lostReader, mendWith, printedText } from "../pipeline/lib/coldread.mjs";
import { builtRates, diagramFaults, groundWorked, normalizeWorked, scaledDown } from "../pipeline/lib/lesson.mjs";
import { unplacedActors } from "../pipeline/lib/regions.mjs";
import { selectAnalysisTopic } from "../pipeline/lib/select.mjs";
import { styleIssues } from "../pipeline/lib/style.mjs";
import { checksHolding, correctedInTurns, cutToSources, derivedFigures, programmaticChecks } from "../pipeline/lib/verify.mjs";
import { writtenFigures } from "../pipeline/lib/util.mjs";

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

// ---------------------------------------------------------------- sound sums the number check refused
{
  // The gold analysis of 26 December was thrown away whole for 37 and 4280, Watec's lost 5.7 and 6.4.
  const gold = "تراجع الذهب 15% منذ بداية العام و35% من ذروته 5594.82 دولاراً إلى 3636 دولاراً، والتضخم 3.8%";
  const ipo = "5 مليارات درهم 782.7 مليون درهم 1.14 مرة";
  const reads = (body, raw, src) => derivedFigures({ lede: "", body }, [src]).some((f) => f.raw === raw);
  // Each of these passed in the first version, or on a copy of it damaged by one line (a review of 28 December).
  const all = "35% 15% 12% 25% 10% 5% 38% 2% 12.3% 24% 18% 21% 3.8% 0.5%";
  const wrongLoss = {
    "a fall told as a rise": ["زاد الحد الأدنى للأجور 15%، غير أن التضخم بلغ 24%، فارتفعت قوته الشرائية 7.3%.", "7.3"],
    "a level reached": ["تراجعت الفائدة إلى 18%، ومع تضخم عند 12% يخسر المودع 26.8% من قوته الشرائية.", "26.8"],
    "last year's prices": ["ارتفعت الأجور 25% وتراجع التضخم من 38% إلى 12%، فخسر العامل 9.4% من قوته الشرائية.", "9.4"],
    "another thing's fall": ["هبطت أسهم التعدين 35%، وتراجع الذهب 12%. وبعد احتساب تضخم 3.8% خسر مشتري الذهب 37.4% من قوته الشرائية.", "37.4"],
    "two countries' prices": ["بلغ التضخم في مصر 12.3%، وبلغ التضخم في السعودية 2%.\n\nارتفعت الأجور في السعودية 5% خلال عام، فتراجعت قوتها الشرائية 6.5%.", "6.5"],
    "another country's prices": ["بلغ التضخم في مصر 12.3%.\n\nارتفعت الأجور في السعودية 5% خلال عام، فتراجعت قوتها الشرائية 6.5%.", "6.5"],
    "the nearest move, another thing's": ["ارتفعت الأجور 5%، وارتفعت أرباح الشركات 25%. ومع تضخم 10% زادت القوة الشرائية للعامل 13.6%.", "13.6"],
    "two countries in one paragraph": ["يبلغ التضخم في مصر 12.3%. وارتفعت الأجور في السعودية 5%، فتراجعت قوتها الشرائية 6.5%.", "6.5"],
    "a week's move beside a year's prices": ["تراجع الذهب 5% هذا الأسبوع، ومع تضخم 3.8% خسر مشتريه 8.5% من قوته الشرائية.", "8.5"],
    "one of two years' prices": ["بلغ التضخم 12% العام الماضي، وبلغ التضخم 3.8% هذا العام. وتراجع الذهب 35%، فخسر مشتريه 42% من قوته الشرائية.", "42"],
    "a debt that swells": ["ارتفعت الأجور 10%، وتضخم الدين العام 25%، فخسر الموظف 12% من قوته الشرائية.", "12"],
    "a month's prices": ["تراجع الذهب 35%، وبلغ التضخم الشهري 0.5%، فخسر مشتريه 35.3% من قوته الشرائية.", "35.3"],
    "a share, which goes no way": ["تبلغ حصة الذهب 35% من المحفظة، والتضخم 3.8%، والقوة الشرائية أقل 37%.", "37"],
    "another figure of the sentence": ["تراجع الذهب 35% وبلغ التضخم 3.8%، فتآكلت قوته الشرائية، وانخفضت مشتريات الهند منه 37%.", "37"],
  };
  await check("no loss is worked out of another thing's move, another rate of prices, or the wrong way", Object.entries(wrongLoss).filter(([, [body, raw]]) => reads(body, raw, body === wrongLoss["a debt that swells"][0] ? "10% 25%" : all.replace(new RegExp(`(?<![\\d.])${raw}%`), ""))).map(([name]) => name), []);
  await check("nor of prices the stories do not give", reads("تراجع الذهب 35% من ذروة يناير. وبعد احتساب تضخم 9.4% خسر مشتري الذروة نحو 40.6% من قوته الشرائية.", "40.6", gold), false);
  await check("the rate inflation fell from is not the year's", [reads("ارتفعت الأجور 25% وتراجع التضخم من 38% إلى 12%، فزادت قوتها الشرائية 11.6%.", "11.6", "25% 38% 12%")], [true]);
  await check("one thing's two falls are either of them its own", [reads("تراجع الذهب 35% من ذروة يناير و15% منذ بداية العام. وبعد احتساب تضخم 3.8% خسر مشتري الذروة نحو 37% من قوته الشرائية.", "37", gold)], [true]);
  await check("a loss after inflation is worked out: the fall and the year's prices together, never one added to the other", [
    reads("تراجع الذهب 35% من ذروة يناير. وبعد احتساب تضخم 3.8% خسر مشتري الذروة نحو 37% من قوته الشرائية.", "37", gold),
    reads("بلغ التضخم 3.8% في نوفمبر.\n\nأما من اشترى عند الذروة فخسر 35% من ثمنه، أي نحو 37% من قوته الشرائية.", "37", gold),
    reads("ارتفعت الأجور 30% في عام بلغ فيه التضخم 21%، فزادت قوتها الشرائية 7.4%.", "7.4", "30% 21%"),
    reads("تراجع الذهب 35% من ذروة يناير. وبعد احتساب تضخم 3.8% خسر مشتري الذروة نحو 38.8% من قوته الشرائية.", "38.8", gold),
    reads("تراجع الذهب 35% من ذروة يناير، وبلغ التضخم 3.8%، وانخفضت مشتريات الهند 37%.", "37", gold),
    reads("تراجع الذهب 35% من ذروته، ومع تضخم 3.8% خسر المشتري 30% من قوته الشرائية.", "30", gold),
  ], [true, true, true, false, false, false]);
  const paid = (told) => `دفع المشتري مطلع العام ${told} للأوقية، قبل أن يتراجع السعر 15% إلى 3636 دولاراً.`;
  await check("a price said as «نحو» is rounded as a writer rounds it, and a figure said exactly, or too far off, is not", [
    reads(paid("نحو 4280 دولاراً"), "4280", gold), reads(paid("4280 دولاراً"), "4280", gold), reads(paid("نحو 4300 دولار"), "4300", gold), reads(paid("نحو 4200 دولار"), "4200", gold),
  ], [true, false, false, false]);
  // The offering times its coverage was licensed for a day: two reviews found eleven other multiples in its place (the retail
  // slice's, the other company's, a market value's) for the one real case behind it, so it is refused again.
  await check("orders are printed as a story gives them, never worked out", reads("طرح المكتب سندات بقيمة 5 مليارات درهم غُطيت 1.14 مرة، أي أن الطلبات بلغت نحو 5.7 مليارات درهم.", "5.7", ipo), false);
  // The sums the analyses of 24, 25 and 28 December gave rightly and lost, as they wrote them, and what each must not let in.
  const refused = (body, src) => programmaticChecks({ title: "عنوان بلا رقم", subtitle: "", lede: "مقدمة.", body, whyItMatters: "", keyFacts: [] }, [{ url: "https://x.com/s", title: "خبر", text: src }], { analysis: true }).issues.filter((i) => i.startsWith("أرقام لا تظهر")).map((i) => i.match(/المصادر: (.*?)\. احذف/)[1]).join();
  await check("a share of a share, a range without its «من», a price turned into barrels, the level a move began at", [
    refused("بلغت التحويلات 3.13 مليار دولار، والمهدد منها نحو 500 إلى 630 مليون دولار، أي ما بين 16% و20%. وتعادل التحويلات 24% من الناتج المحلي، وفقدان 16% منها يعني خسارة نحو 3.8% من هذا الناتج.", "3.13 500 630 24%"),
    refused("تبلغ كلفة المشروع 17 مليار دولار، وهي تعادل عند 90.9 دولاراً للبرميل ثمن نحو 187 مليون برميل.", "17 90.9"),
    refused("زادت الصادرات البترولية في أكتوبر 48.9% على أساس سنوي، بحسب بيانات الهيئة العامة للإحصاء، من نحو 70.1 مليار ريال إلى 104.4 مليار، أي بنحو 34.3 مليار ريال.", "48.9% 104.4"),
    refused("بلغ الإنتاج ما بين 3.4 و3.7 مليون برميل، بفارق 0.3 مليون برميل.", "3.4 3.7"),
  ], ["", "", "", ""]);
  await check("never a share of another whole, of a rate not its part or across sentences; another thing's price, currency or period; a name or a year before «إلى»", [
    refused("تعادل التحويلات 24% من الناتج، وفقدان 16% منها يقتطع 3.8% من الصادرات.", "24% 16%"),
    refused("تعادل التحويلات 24% من الناتج، وتراجعت البطالة 16%، ونما الدين 3.8% من الناتج.", "24% 16%"),
    refused("تعادل التحويلات 24% من الناتج. وفقدان 16% منها يقتطع 3.8% من الناتج.", "24% 16%"),
    refused("تبلغ كلفة المشروع 17 مليار دولار، وهي تعادل عند 90.9 دولاراً للأونصة ثمن نحو 187 مليون برميل.", "17 90.9"),
    refused("تبلغ كلفة المشروع 17 مليار ريال، وهي تعادل عند 90.9 دولاراً للبرميل ثمن نحو 187 مليون برميل.", "17 90.9"),
    refused("يصدّر العراق 3.5 مليون برميل يومياً، وتساوي عند 90.9 دولاراً للبرميل نحو 318 مليون دولار سنوياً.", "3.5 90.9"),
    refused("ارتفعت الصادرات 34.4% عن سبتمبر، بينما انتقل الفائض من نحو 41.3 مليار ريال إلى 55.5 مليار.", "34.4% 55.5"),
    refused("وارتفع بنزين 80 إلى 95 جنيهاً، أي بزيادة 15 جنيهاً.", "80 95"),
    refused("ورفع توقعه في 2026 إلى 36521 ليرة، أي بزيادة 34495 ليرة.", "2026 36521"),
  ], ["3.8", "3.8", "3.8", "187", "187", "318", "41.3", "15", "34495"]);
  // The last word of moving was the profit, so its fall was a rise: the live check refused 800 and took 622.
  await check("profits that fall fall, and a deficit that rises rises: the verb says the way, not the thing", [
    refused("وتراجعت الأرباح 12.5% إلى 700 مليون ريال، من 800 مليون ريال.", "12.5% 700"), refused("وتراجعت الأرباح 12.5% إلى 700 مليون ريال، من 622 مليون ريال.", "12.5% 700"),
    refused("وارتفع العجز 25% إلى 500 مليون ريال، من 400 مليون ريال.", "25% 500"), refused("وارتفع العجز 25% إلى 500 مليون ريال، من 667 مليون ريال.", "25% 500"),
    refused("وتراجع السهم مع خسائر القطاع 25% إلى 500 ريال، من 400 ريال.", "25% 500"),
  ], ["", "622", "", "667", "400"]);
  // A review of the first version, the same evening: fifteen faults, each on a looser form of these sums. The sentences are its own.
  const review = (cases) => cases.map(([body, src]) => refused(body, src) === "");
  const sound = [
    ["ارتفعت الأسهم بعد خفض الفائدة 2% إلى 10200 نقطة، من 10000 نقطة.", "2% 10200"],
    ["وتراجع المؤشر عقب رفع الفائدة 2.5% إلى 9750 نقطة، من 10000 نقطة.", "2.5% 9750"],
    ["وزادت أرباح الشركة بفضل خفض التكاليف 25% إلى 500 مليون ريال، من 400 مليون ريال.", "25% 500"],
    ["ورفعت واشنطن الرسوم 25% على صادرات هندية تبلغ 87 مليار دولار، أي نحو 21.8 مليار دولار.", "25% 87"],
    ["ورفعت البنوك الفائدة 7% على قروض تبلغ 120 مليون ريال، أي 8.4 مليون ريال.", "7% 120"],
    ["وسجل المؤشر رغم صعود البنوك خسارة أسبوعية 2% إلى 9800 نقطة، من 10000 نقطة.", "2% 9800"],
    ["وسجلت الموازنة بعد ارتفاع الإنفاق عجزاً 5.3% من الناتج، بعدما سجلت فائضاً 2.1%، أي بفارق 7.4 نقطة مئوية.", "5.3% 2.1%"],
    ["ووسّع المؤشر خسائره 2% إلى 9800 نقطة، من 10000 نقطة.", "2% 9800"],
    ["وتسعّر الأسواق احتمال رفع الفائدة 66%، واحتمال خفض الفائدة 20%، أي بفارق 46 نقطة مئوية.", "66% 20%"],
  ];
  const senseless = [
    ["ارتفعت الأسهم بعد خفض الفائدة 2% إلى 10200 نقطة، من 10408 نقطة.", "2% 10200"],
    ["ورفعت واشنطن الرسوم 25% على صادرات هندية تبلغ 87 مليار دولار، مقارنة بنحو 69.6 مليار دولار قبلها.", "25% 87"],
    ["وسجل المؤشر رغم صعود البنوك خسارة أسبوعية 2% إلى 9800 نقطة، من 9608 نقطة.", "2% 9800"],
    ["وتسعّر الأسواق احتمال رفع الفائدة 66%، واحتمال خفض الفائدة 20%، أي بفارق 86 نقطة مئوية.", "66% 20%"],
    ["يمثل قطاع الصناعة 30% من الناتج غير النفطي، ويأتي 40% منه من البتروكيماويات، أي 12% من الناتج المحلي الإجمالي.", "30% 40%"],
    ["يعادل الدين الخارجي 40% من الناتج، أما الاحتياطي فيشكل الذهب 30% منه، أي 12% من الناتج.", "40% 30%"],
    ["تشتري الصين 60% من صادرات النفط الروسية، والهند 20% منها، أي أن الهند تأخذ 12% من صادرات النفط الروسية.", "60% 20%"],
    ["تعادل الواردات 30% من الناتج غير النفطي، وفقدان 40% منها يعني خسارة 12% من الناتج.", "30% 40%"],
    ["تعادل التحويلات 24% من ناتج الصومال، وتعادل 50% من ناتج مصر، وفقدان 24% منها يعني خسارة 12% من ناتج الصومال.", "24% 50%"],
    ["بلغت صادرات العراق اليومية 3.5 مليون برميل، وعند 90.9 دولاراً للبرميل تبلغ إيراداته السنوية نحو 318 مليون دولار.", "3.5 90.9"],
    ["وصعدت الأمونيا إلى 480 دولاراً للطن، وصدّرت الشركة 250 ألف طن من اليوريا، أي مبيعات قيمتها 120 مليون دولار.", "480 250"],
    ["باعت «أكوا» 20 مليون سهم، وأغلق سهم «معادن» عند 65 ريالاً للسهم، فجمعت «أكوا» 1.3 مليار ريال.", "20 65"],
    ["وتبلغ كلفة الاستخراج 12 دولاراً للبرميل، وينتج الحقل 150 ألف برميل يومياً، فتصل أرباحه إلى 1.8 مليون دولار يومياً.", "12 150"],
    ["وخصصت الحكومة 3 مليارات دولار لمشاريع النقل هذا العام، وعددها 12 مشروعاً، فتبلغ كلفتها 36 مليار دولار.", "3 12"],
    ["استثمر الصندوق 200 مليون دولار في الشركة، ويملك حصصاً في 14 شركة بقيمة 2.8 مليار دولار.", "200 14"],
    ["وزادت الصادرات 25% عن سبتمبر، من 400 مليون ريال قبل عام إلى 500 مليون ريال.", "25% 500"],
    ["وارتفعت الأرباح 25% على أساس سنوي، بفضل المبيعات من 400 مليون ريال إلى 500 مليون ريال.", "25% 500"],
    ["وزاد الطلب 25% عن العام الماضي، لينتقل السعر من 400 دولار إلى 500 دولار.", "25% 500"],
    ["وارتفع عدد المشتركين من 300 إلى 50 ألف مشترك، أي بزيادة 250 ألف مشترك.", "300 50"],
  ];
  await check("a cause, an aside and a chance of a cut turn no move round; a tariff raised on an amount is no move to it", review(sound), sound.map(() => true));
  await check("nor does a looser form let in another whole, period, product, company, cost, count or year", senseless.filter((_, i) => review(senseless)[i]).map(([body]) => body), []);
  await check("one range told two ways is one to the copy desk, and a price list and a year are none", [
    writtenFigures("نحو 500 إلى 630 مليون دولار").map((f) => `${f.value * f.scale} ${f.kind}`).join() === writtenFigures("ما بين 500 و630 مليون دولار").map((f) => `${f.value * f.scale} ${f.kind}`).join(),
    writtenFigures("بنزين 80 إلى 95 جنيهاً")[0].kind, writtenFigures("في 2027 إلى 9.4%")[0].kind,
    ...["وخسر الجنيه نحو 14 إلى 17% من قيمته.", "وخسر الجنيه 14 إلى 17%، ثم عاد."].map((s) => writtenFigures(s).map((f) => `${f.kind}${f.way}`).join()),
  ], [true, "", "", "%-1,%-1", "%-1,%-1"]);
  await check("«أمثال» is a multiple as «أضعاف» is", [
    reads("جمع المكتب 5 مليارات درهم، أي نحو 6.4 أمثال ما جمعته «واتيك» البالغ 782.7 مليون درهم.", "6.4", ipo),
    reads("جمع المكتب 5 مليارات درهم، وجمعت «واتيك» 782.7 مليون درهم، أي 6.4 أمثالها.", "6.4", ipo),
    reads("جمع المكتب 5 مليارات درهم، وجمعت «واتيك» 782.7 مليون درهم، أي 7.4 أمثالها.", "7.4", ipo),
  ], [true, true, false]);
}

// ---------------------------------------------------------------- a rate built of a base and a premium
{
  // The lesson's own first draft worked the reader's year on 3.12%, and the check sent him to an invented 4%.
  const told = "ويتكون سعرها في السنة الأولى من سعر مرجعي قدره 2.42% وعلاوة مخاطر من 70 نقطة أساس.";
  await check("a base and its premium make the rate; a premium that moved and a bank's margin make none", [
    told,
    "بهامش قدره 150 نقطة أساس فوق سعر سوفر البالغ 4.1%.",
    "بلغ العائد 4.2% وتراجعت علاوة المخاطر 20 نقطة أساس.",
    "بلغ العائد 4.2% وعلاوة المخاطر أقل بنحو 20 نقطة أساس من العام الماضي.",
    "وصعد صافي إيرادات الفوائد 11% إلى 16.98 مليار درهم مع اتساع هامش صافي الفائدة 5 نقاط أساس إلى 1.93%.",
    // A yield told with its spread holds it already; the first version added them (a review of 28 December).
    "سعّرت السعودية سندات لأجل 10 سنوات بعائد 4.9% وعلاوة 90 نقطة أساس فوق سندات الخزانة الأمريكية.",
    "بهامش قدره 85 نقطة أساس فوق سندات الخزانة الأمريكية ليصل العائد إلى 5.2%.",
    "طُرحت الصكوك بهامش من 80 نقطة أساس فوق متوسط عقود المبادلة وبكوبون سنوي 4.375%.",
    "تراجعت علاوة المخاطر 20 نقطة أساس على سندات مصر البالغ عائدها 8%.",
    "تراجعت علاوة المخاطر 20 نقطة أساس فوق السعر المرجعي البالغ 2.42%.",
    "يبلغ السعر المرجعي 20% وعلاوة المخاطر 350 نقطة أساس.",
    "سعر مرجعي قدره 2.42% وعلاوة مخاطر من 0.70 نقطة مئوية.",
  ].map((s) => builtRates([s]) || "-"), ["3.12%", "5.6%", "-", "-", "-", "-", "-", "-", "-", "-", "-", "3.12%"]);
  const lesson = (rate) => ({ title: "لماذا يشتري المستثمرون سندات بلا موعد للسداد؟", subtitle: "الفائدة هي ما يشترونه.", lede: "جمع المكتب 5 مليارات درهم.", body: `يدفع المكتب لصاحب السند ${rate}% كل سنة ما لم يسدده.`, keyFacts: [], tags: [], regions: [] });
  const refused = (rate) => programmaticChecks(lesson(rate), [{ text: `جمع المكتب 5 مليارات درهم. ${told}` }], { explainer: true }).issues.some((i) => i.includes(rate));
  await check("so a lesson may say it, and no other rate", [refused("3.12"), refused("4.12")], [false, true]);
  const news = programmaticChecks(lesson("3.12"), [{ text: `جمع المكتب 5 مليارات درهم. ${told}` }], {}).issues.some((i) => i.includes("3.12"));
  const cut = cutToSources({ ...lesson("3.12"), body: "يدفع المكتب 3.12% كل سنة.\n\nويدفع غيره 4.12% كل سنة." }, [{ text: `جمع المكتب 5 مليارات درهم. ${told}` }], { news: false, explainer: true });
  const worked = normalizeWorked({ title: "ما يقبضه صاحب السند", formula: "الفائدة × الثمن", op: "percent_of", terms: [{ label: "الفائدة", value: 3.12, unit: "%" }, { label: "ثمن السند", value: 100000, unit: "درهم" }], result: { label: "دخل السنة", unit: "درهم" } });
  await check("a news story prints only what its sources print; the last cut and the worked example know the built rate", [news, /3\.12/.test(cut?.draft?.body ?? ""), /4\.12/.test(cut?.draft?.body ?? ""), groundWorked(worked, [told, "بقيمة 100 ألف درهم"]).reason ?? "grounded"], [true, true, false, "grounded"]);
  const drawnWorked = normalizeWorked({ title: "حصة «واتيك»", formula: "الأولى × 100 ÷ الثانية", op: "share", terms: [{ label: "ما جمعته «واتيك»", value: 0.78, unit: "مليار درهم" }, { label: "ما جمعه المكتب", value: 5, unit: "مليار درهم" }], result: { label: "الحصة", unit: "%" } });
  await check("a worked example may count in billions what the story counts in millions", groundWorked(drawnWorked, ["جمعت «واتيك» 782.7 مليون درهم وجمع المكتب 5 مليارات درهم"]).reason ?? "grounded", "grounded");
  const planned = (plain) => programmaticChecks({ ...lesson("3.12"), lessonPlan: { insight: "الفائدة ثمن الانتظار.", plain, path: [{ question: "كم يقبض؟", facts: ["جمع المكتب 5 مليارات درهم"] }] } }, [{ text: `جمع المكتب 5 مليارات درهم. ${told}` }], { explainer: true }).warnings.some((w) => w.startsWith("خارج الخطة"));
  await check("a figure of the plan's plain answer is in the plan", [planned("يقبض 3.12% كل سنة."), planned("يقبض فائدة كل سنة.")], [false, true]);
  const flows = (unit, value) => diagramFaults({ type: "flows", unit, inflows: [{ label: "حصيلة الطرح", value }], outflows: [] }, null, ["جمع الطرح 782.7 مليون درهم"]).length > 0;
  await check("a figure drawn in billions is the story's in millions, within a rounding and in its own money", [flows("مليار درهم", 0.78), flows("مليار درهم", 0.783), flows("مليار درهم", 0.7), flows("مليار دولار", 0.78), flows("%", 0.78)], [false, false, true, true, true]);
  const drawn = (unit, story) => scaledDown(0.78, unit, [story]);
  await check("two countries' money of one name is not one money", [drawn("مليار ريال سعودي", "782.7 مليون ريال قطري"), drawn("مليار دولار", "782.7 مليون دولار كندي"), drawn("مليار ريال", "782.7 مليون ريال سعودي"), drawn("مليار دولار", "782.7 مليون دولار أمريكي"), drawn("مليار ريال سعودي", "782.7 مليون ريال في عام")], [false, false, true, true, true]);
}

// ---------------------------------------------------------------- a long piece's last chance
{
  const turns = (oks) => {
    const seen = [];
    let n = 0;
    return { seen, turn: async (draft, issues, before) => { seen.push([draft.n, issues, before]); const ok = oks[n++]; if (ok instanceof Error) throw ok; return { draft: { n }, checks: { ok, issues: ok ? [] : [`left ${n}`] } }; } };
  };
  const run = async (oks) => { const t = turns(oks); const r = await correctedInTurns({ n: 0 }, ["asked"], t.turn); return [r.draft.n, r.checks.ok, r.again ?? null, t.seen]; };
  await check("a correction that passes is the only one", () => run([true]), [1, true, null, [[0, ["asked"], []]]]);
  await check("one that fails is corrected once more, told what is left, from the corrected draft", () => run([false, true]), [2, true, ["left 1"], [[0, ["asked"], []], [1, ["left 1"], ["asked"]]]]);
  await check("what is still open is not said to be settled", async () => {
    const seen = [];
    await correctedInTurns({}, ["أرقام لا تظهر في المصادر: 37", "جمل طويلة جداً (3): قسّمها", "العنوان سؤال: اجعله خبراً"], async (d, issues, settled, round) => { seen.push([issues.length, settled, round]); return { draft: {}, checks: { ok: round > 1, issues: ["أرقام لا تظهر في المصادر: 4280", "جمل طويلة جداً (1): قسّمها"] } }; });
    return seen;
  }, [[3, [], 1], [2, ["العنوان سؤال: اجعله خبراً"], 2]]);
  await check("and no third", () => run([false, false, true]).then((r) => [r[0], r[1], r[3].length]), [2, false, 2]);
  await check("a second call that fails leaves the first answer; a spent allowance stops the run", [
    await run([false, new Error("timeout")]).then((r) => [r[0], r[1]]),
    await run([false, Object.assign(new Error("limit"), { meta: { quota: true } })]).then(() => "went on", (e) => e.message),
    await run([false, Object.assign(new Error("signed out"), { meta: { status: 401 } })]).then(() => "went on", (e) => e.message),
  ], [[1, false], "limit", "signed out"]);
  // The checks take a refused figure off the draft they are given: read on a copy, the piece kept it.
  const draft = { title: "سؤال آخر؟", subtitle: "وصف.", lede: "جمع المكتب 5 مليارات درهم.", body: "فقرة.", keyFacts: [], tags: [], regions: [], diagram: { type: "flows", title: "ما دخل", unit: "مليار درهم", inflows: [{ label: "سندات", value: 9 }], outflows: [{ label: "سداد", value: 8 }] } };
  checksHolding("السؤال المحفوظ؟", draft, [{ text: "جمع المكتب 5 مليارات درهم." }], { explainer: true });
  await check("a figure the checks refuse leaves the piece itself; its headline goes back as it came, as the check before publication may have mended it", [draft.title, Boolean(draft.diagram)], ["سؤال آخر؟", false]);
  const titled = checksHolding("السندات تدفع 9% فمن يشتريها؟", { ...draft, title: "من يشتريها؟" }, [{ text: "جمع المكتب 5 مليارات درهم." }], { explainer: true });
  await check("and it is the held headline that is read", titled.issues.some((i) => /: 9\./.test(i)), true);
}

// ---------------------------------------------------------------- the reader who knows nothing of the trade
{
  const draft = { title: "لماذا يشترونها؟", subtitle: "الفائدة هي ما يشترونه.", lede: "أصدر المكتب سندات هجينة بلا أجل.", body: "وتلي حقوقُ أصحابها الدائنين الأعلى مرتبة في السداد.\n\nولا تحمل السندات تاريخاً تلتزم فيه المجموعة بردّ المال.", whyItMatters: "", workedRefused: "سر", lessonPlan: "سر" };
  const answer = (over = {}) => ({ retell: "فهمت أن الناس تشتري الفائدة.", understood: "بعضه", lost: [{ quote: "وتلي حقوق أصحابها الدائنين الأعلى مرتبة", why: "لم أعرف من هم" }, { quote: "جملة ليست في المقال أبداً", why: "؟" }], unknown: ["سندات هجينة", "سندات هجينة (لم تُشرح)", "توريق"], foreign: [{ quote: "ولا تحمل السندات تاريخاً تلتزم فيه المجموعة", say: "ليس لها موعد" }, { quote: "عبارة مخترعة", say: "س" }], stop: "ولا تحمل السندات تاريخاً", ...over });
  let asked = null;
  const withAnswer = (data) => async (call) => { asked = call; call.validate(data); return { data }; };
  const read = await coldRead(draft, { chatWith: withAnswer(answer()) });
  await check("he is given what the page prints and nothing of how it was made", [asked.user.includes(printedText(draft)), /سر/.test(asked.user), asked.role], [true, false, "critic"]);
  await check("and what he quotes stands in the piece, once, or is left out", [read.lost.length, read.unknown, read.foreign.length, read.stop], [1, ["سندات هجينة"], 1, "ولا تحمل السندات تاريخاً"]);
  const said = coldFindings(read).join("\n");
  await check("the reviser hears each place with what stopped him", ["لم أعرف من هم", "«سندات هجينة»", "ليس لها موعد", "بعضه"].map((w) => said.includes(w)), [true, true, true, true]);
  const none = { understood: "كله", retell: "", stop: "", lost: [], unknown: [], foreign: [] };
  await check("a piece he understood asks for nothing, and one that stopped him little is not held for it", [coldFindings(none), coldFindings(null), lostReader(none), lostReader(null), lostReader({ ...none, understood: "بعضه", unknown: ["س"] })], [[], [], false, false, false]);
  // The six lessons and analyses read on 28 December: the two the owner could not read, then the four he did not name.
  const some = (n) => Array(n).fill("س");
  const stopped = (understood, lost, unknown, foreign) => lostReader({ ...none, understood, lost: some(lost), unknown: some(unknown), foreign: some(foreign) });
  await check("a piece the owner could not read is sent back, and one like the rest is not", [stopped("بعضه", 3, 4, 3), stopped("بعضه", 3, 5, 3), stopped("كله", 2, 2, 2), stopped("بعضه", 2, 1, 2), stopped("كله", 2, 2, 2), stopped("بعضه", 2, 2, 2)], [true, true, false, false, false, false]);
  await check("each of the three asks by itself: words, sentences, phrases no Arab says; a reader who followed it all is stopped by the last alone; one who followed nothing always is", [stopped("بعضه", 0, 3, 0), stopped("بعضه", 3, 0, 0), stopped("بعضه", 0, 0, 3), stopped("كله", 3, 3, 0), stopped("كله", 0, 0, 3), stopped("لا", 0, 0, 0)], [true, true, true, false, true, true]);
  await check("the last hand hears him beside the critic, and alone only when he followed nothing", [mendWith([], read), mendWith(["س"], read).length > 1, mendWith([], { ...none, understood: "لا" }).length, mendWith([], null)], [[], true, 1, []]);
  await check("his answer is read whatever marks he wrote it with, and another word is no answer", [
    ...(await Promise.all(["كلّه", "بعضه.", "«لا»"].map((understood) => coldRead(draft, { chatWith: withAnswer(answer({ understood })) }).then((r) => r?.understood)))),
    await coldRead(draft, { chatWith: withAnswer(answer({ understood: "نعم" })) }),
  ], ["كله", "بعضه", "لا", null]);
  await check("no answer costs the piece nothing; a spent allowance stops the run", [
    await coldRead(draft, { chatWith: async () => { throw new Error("timeout"); } }),
    await coldRead(draft, { chatWith: async () => { throw Object.assign(new Error("limit"), { meta: { quota: true } }); } }).then(() => "went on", (e) => e.message),
    await coldRead(draft, { chatWith: async () => { throw Object.assign(new Error("signed out"), { meta: { status: 401 } }); } }).then(() => "went on", (e) => e.message),
  ], [null, "limit", "signed out"]);
  const run = readFileSync(path.join(ROOT, "pipeline/run.mjs"), "utf8");
  // run.mjs has no test that runs a long piece whole: these lines are read where they stand.
  await check("his places go to the revision and to the mend, he can ask for one, and each round is told its own problems under the kind's own checks", [/\|\| lostReader\(cold\)\)/, /\.\.\.coldFindings\(cold\)\]/, /mendWith\(forMend, coldAgain\)/, /reviseArticle\(\{ draft: from, sources: checkSources, issues: asked,/, /checksHolding\(heldTitle, d, checkSources, \{ \.\.\.flags, recentTitles \}\)/].map((re) => re.test(run)), [true, true, true, true, true]);
}

// ---------------------------------------------------------------- an estimate said another way is an estimate
{
  const story = (subtitle, body = "وقّعت الشركة الاتفاقية الأحد مع شركة تابعة للصندوق.") => ({ title: "«رتال» توقّع اتفاقية تطوير في الرياض", subtitle, lede: "وقّعت «رتال» اتفاقية تطوير مشروع سكني في الرياض.", body, whyItMatters: "" });
  const was = "الشركة ستملك 17% من وحدات الصندوق الذي يطوّر المشروع في الرياض، وتُقدَّر قيمته الإجمالية بـ3.2 مليار ريال";
  const takes = (before, after, body) => judgeRewrite(story(before, body), { subtitle: after }, ["subtitle"]).accepted.subtitle != null;
  const say = (end) => `الشركة ستملك 17% من وحدات الصندوق الذي يطوّر المشروع في الرياض، ${end}`;
  await check("«تُقدَّر» may become «التقديرية»، «تقديراً» or «بقيمة تقديرية»", ["وقيمته الإجمالية التقديرية 3.2 مليار ريال", "وقيمته الإجمالية 3.2 مليار ريال تقديراً", "بقيمة إجمالية تقديرية تبلغ 3.2 مليار ريال"].map((end) => takes(was, say(end))), [true, true, true]);
  await check("left out, it is still a claim made certain, and another figure's «تقديرية» does not cover it", [takes(was, say("وقيمته الإجمالية 3.2 مليار ريال")), takes(was, say("وقيمته الإجمالية 3.2 مليار ريال"), "وقّعت الشركة الاتفاقية الأحد بقيمة تقديرية تبلغ مليوني ريال.")], [false, false]);
  await check("nor does it cover a forecast", [takes(say("وقد ترتفع قيمته الإجمالية إلى 3.2 مليار ريال"), say("وارتفعت قيمته الإجمالية التقديرية إلى 3.2 مليار ريال")), takes(say("وتتوقع أن تُقدَّر قيمته بـ3.2 مليار ريال"), say("وقيمته التقديرية 3.2 مليار ريال"))], [false, false]);
  await check("what was refused is in the log, to be judged", refusedLines(judgeRewrite(story(was), { subtitle: say("وقيمته الإجمالية 3.2 مليار ريال") }, ["subtitle"]).rejected).map((l) => l.startsWith("desk refused subtitle: «الشركة ستملك 17%")), [true]);
}

// ---------------------------------------------------------------- an analysis of one story, or of two that meet
{
  // «Watec» beside OCP's bonds (27 December) had figures from both and no argument: the rule asked for a second story, always.
  const story = (title, lede) => ({ title, lede, section: "companies", keyFacts: [], body: "" });
  const stories = [story("«إس تي سي» تشتري «أمنية»", "تدفع 575 مليون دولار، وبلغ صافي ربح «أمنية» 126 مليون ريال وإيراداتها 1.17 مليار ريال."), story("الأردن يخفض رسوم الاتصالات", "تخفض الحكومة الرسوم إلى 8% من 12%.")];
  const pick = (over) => selectAnalysisTopic({ recentArticles: stories, existingAnalyses: [], log: () => {}, chatWith: async (call) => { const data = { theme_ar: "ثمن «أمنية»", theme_en: "price", question_ar: "كم سنة؟", related_titles: [stories[0].title], hook: "ه", measure: "سنوات من الربح", figures: ["575 مليون دولار", "126 مليون ريال", "1.17 مليار ريال"], joins: "", adds: "ثمنها سنوات من ربحها", angle: "ز", ...over }; call.validate(data); return { data }; } }).then((r) => r.related.length, (e) => (/joins/.test(e.message) ? "joins" : /figures/.test(e.message) ? "figures" : e.message));
  const both = stories.map((s) => s.title);
  await check("one story whose figures answer is enough; a second has to be joined and bring a figure; none is no analysis", [
    await pick({}),
    await pick({ related_titles: both }),
    await pick({ related_titles: both, joins: "تغيّر الرسوم الربح" }),
    await pick({ related_titles: both, joins: "تغيّر الرسوم الربح", figures: ["575 مليون دولار", "126 مليون ريال", "8%"] }),
    await pick({ related_titles: ["عنوان لا وجود له"] }).then((r) => /related_titles/.test(String(r))),
    // One title mistyped of two left the question about both, and one story to answer it.
    await pick({ related_titles: [stories[0].title, "عنوان لا وجود له"], joins: "تغيّر الرسوم الربح" }).then((r) => /only one/.test(String(r))),
  ], [1, "joins", "figures", 2, true, true]);
}

// ---------------------------------------------------------------- two findings that were false
{
  const units = "وتملك المجموعة «إس تي سي» الكويتية و«إس تي سي» البحرينية.";
  const unplaced = (d) => unplacedActors(d).map((a) => a.nisba);
  await check("a company the card gives its country is placed, whatever units the body names; one it does not is not", [
    unplaced({ title: "«إس تي سي» السعودية تتفق على شراء 96% من «أمنية» الأردنية", body: units }),
    unplaced({ title: "إس تي سي السعودية تتفق على شراء 96% من «أمنية» الأردنية", body: units }),
    unplaced({ title: "«إس تي سي» تتفق على شراء «أمنية» الأردنية", body: "وقّعت «إس تي سي» السعودية الاتفاق." }),
    unplaced({ title: "«ثمار» المالية تطلق صندوقاً", body: "أطلقت «ثمار» البحرينية الصندوق." }),
    // The nisba may be the plant's, the deal's or the branch's.
    unplaced({ title: "محطة «أكوا» المصرية تقترض 500 مليون دولار", body: "وقالت «أكوا» السعودية إن المحطة تبدأ العمل في 2028." }),
    unplaced({ title: "أسهم «أكوا» السعودية ترتفع", body: "وتملك «أكوا» السعودية حصة، ووقّعت «أكوا» المغربية عقداً." }),
    unplaced({ title: "محطة «أكوا» المصرية تقترض 500 مليون دولار", lede: "تقترض محطة «أكوا» المصرية 500 مليون دولار.", body: "وقالت «أكوا» السعودية إن المحطة تبدأ العمل في 2028." }),
    unplaced({ title: "مجموعة «إس تي سي» السعودية تشتري «أمنية» الأردنية", body: units }),
  ], [[], [], ["السعودية"], ["البحرينية"], ["السعودية"], [], ["السعودية"], []]);
  const cited = (body) => styleIssues({ title: "ع", subtitle: "", lede: "مقدمة.", body }).issues.some((i) => i.startsWith("وسيلة إعلام عربية"));
  await check("where an analyst works is no source of a public fact; an outlet the fact is taken from is", [
    "وقال محمد زيدان، المحلل المالي الأول في «الشرق بلومبرغ»، إن انحسار السيولة يدل على الإحجام.",
    "ورأت ماري سالم، المحللة المالية لدى قناة «العربية»، أن التراجعات شملت القطاعات.",
    "ورفع البنك الفائدة ربع نقطة، بحسب «الشرق الأوسط».",
    "وقال رئيس الوزراء إن النمو بلغ 5% في «الجزيرة».",
    "وقال المحلل المالي في «العربية» إن السهم هبط، بحسب «الشرق الأوسط».",
    "ورفع البنك المركزي الفائدة ربع نقطة، بحسب تقرير اقتصادي في «الشرق الأوسط».",
    "وأفاد الخبر الرئيسي في «العربية» بأن الصادرات ارتفعت.",
    "وتوقع كبير المحللين في «الشرق بلومبرغ» محمد زيدان تراجع السيولة.",
    "وذكر خبير في «العربية» أن الصادرات ارتفعت.",
    "وقال سعد سالم، محلل أول في «الشرق بلومبرغ»، إن السهم هبط.",
  ].map(cited), [false, false, true, true, true, true, true, false, true, false]);
}

// ---------------------------------------------------------------- a figure told in letters is told
{
  // Iraq's oil investments, 26 December: «خمسة ملايين برميل» written «5 ملايين برميل» beside «5 مليارات دولار» cost the story
  // its whole rewritten body, twice, and it went out as the writer had left it.
  const desk = (was, now) => {
    const { rejected } = judgeRewrite({ title: "", subtitle: "", lede: was, whyItMatters: "", body: "" }, { lede: now }, ["lede"]);
    return rejected.length ? "refused" : "accepted";
  };
  const oil = "تنتج البلاد أكثر من خمسة ملايين برميل يومياً، وتقدَّر تكلفة الأنبوب بنحو 5 مليارات دولار.";
  const sound = [
    [oil, oil.replace("خمسة", "5")],
    ["تضم الشركة ثلاثة آلاف موظف، وبلغت أرباحها 3 ملايين دولار هذا العام.", "تضم الشركة 3 آلاف موظف، وبلغت أرباحها 3 ملايين دولار هذا العام."],
    ["ارتفعت الأسعار 5% هذا العام، وباعت الشركة خمسة ملايين سهم في السوق.", "ارتفعت الأسعار 5% هذا العام، وباعت الشركة 5 ملايين سهم في السوق."],
    ["رفع البنك الفائدة ثلاث نقاط مئوية بعدما ارتفعت الأسعار 3% هذا العام.", "رفع البنك الفائدة 3 نقاط مئوية بعدما ارتفعت الأسعار 3% هذا العام."],
  ];
  const wrong = [
    [oil, oil.replace("خمسة", "5").replace("مليارات", "ملايين")],
    ["تقدَّر تكلفة الأنبوب بنحو خمسة مليارات دولار، ويكتمل بناؤه في العام المقبل.", "تقدَّر تكلفة الأنبوب بنحو 5 ملايين دولار، ويكتمل بناؤه في العام المقبل."],
    ["باع خمسة وعشرين مليون سهم، وبلغت قيمة الصفقة 20 مليار دولار هذا العام.", "باع 20 مليون سهم، وبلغت قيمة الصفقة 20 مليار دولار هذا العام."],
    ["باعت مئة وخمسة ملايين سهم، وبلغت قيمة الصفقة 5 مليارات دولار هذا العام.", "باعت 5 ملايين سهم، وبلغت قيمة الصفقة 5 مليارات دولار هذا العام."],
    ["انخفض الإنتاج خمسة ملايين برميل، وبلغت الكلفة 5 مليارات دولار.", "ارتفع الإنتاج 5 ملايين برميل، وبلغت الكلفة 5 مليارات دولار."],
  ];
  await check("the desk may write a count in digits beside another figure of the same digits", sound.map(([was, now]) => desk(was, now)), sound.map(() => "accepted"));
  await check("and still may not change its scale, take a part of it or turn it round", wrong.map(([was, now]) => desk(was, now)), wrong.map(() => "refused"));
  // Found by trying to break the case above: a loss came back as a profit, in digits or in letters, and nothing said so.
  const turnedRound = [
    ["خسرت الشركة 5 ملايين دولار هذا العام.", "ربحت الشركة 5 ملايين دولار هذا العام."],
    ["خسرت الشركة خمسة ملايين دولار، وبلغت مبيعاتها 5 مليارات دولار.", "ربحت الشركة 5 ملايين دولار، وبلغت مبيعاتها 5 مليارات دولار."],
    ["سجلت الشركة خسائر بلغت 5 ملايين دولار.", "سجلت الشركة أرباحاً بلغت 5 ملايين دولار."],
    ["سجلت الموازنة فائضاً قدره 12 مليار ريال.", "سجلت الموازنة عجزاً قدره 12 مليار ريال."],
  ];
  const samePlace = [
    ["خسرت الشركة 5 ملايين دولار هذا العام.", "تكبدت الشركة خسارة قدرها 5 ملايين دولار هذا العام."],
    ["تحولت الشركة من ربح 3 ملايين دولار إلى خسارة 5 ملايين دولار.", "خسرت الشركة 5 ملايين دولار بعد أرباح بلغت 3 ملايين دولار."],
    ["خسر السهم 5% في جلسة الأحد.", "هبط السهم 5% في جلسة الأحد."],
    ["سجلت الموازنة عجزاً قدره 12 مليار ريال.", "بلغ عجز الموازنة 12 مليار ريال، بعد فائض في العام السابق."],
  ];
  await check("a loss is not retold as a profit, nor a surplus as a deficit", turnedRound.map(([was, now]) => desk(was, now)), turnedRound.map(() => "refused"));
  await check("and is retold in other words", samePlace.map(([was, now]) => desk(was, now)), samePlace.map(() => "accepted"));
}

// ---------------------------------------------------------------- the site with its old stories deleted, and in its first weeks
{
  const { tagRedirects } = await import("../src/lib/tag-map.mjs");
  const to = (stories) => tagRedirects(stories)["/tags/هرمز/"] ?? null;
  const strait = ["مضيق هرمز", "النفط"];
  await check("a second spelling forwards once two stories make its file", [to([]), to([strait]), to([strait, ["هرمز"]])], [null, null, "/tags/مضيق هرمز/"]);
  await check("with no story, no address forwards to a tag's page", Object.values(tagRedirects([])).filter((x) => x.startsWith("/tags/")), []);
}

// ---------------------------------------------------------------- a page's blocks, read as the page shows them
{
  const { readArticleHtml } = await import("../pipeline/lib/extract.mjs");
  const { quoteFound } = await import("../pipeline/lib/factcheck.mjs");
  const filler = "أبدت أرامكو السعودية استعداداً أكبر لتقديم مرونة في شروط التسليم، بما يتضمن صيغاً معتمدة للتحميل خارج مضيق هرمز، وفق مصادر مشاركة في المفاوضات التي تجري قبل نهاية العام.";
  const read = (inner) => readArticleHtml(`<html lang="ar"><head><title>عقود النفط</title></head><body><article><h1>عقود النفط</h1>${inner}<p>${filler}</p><p>${filler}</p><p>${filler}</p></article></body></html>`, "https://example.com/a").text;
  const quote = "لا تزال واشنطن وطهران بعيدتين عن اتفاق بشأن إنهاء الحرب، فيما تواصل الولايات المتحدة فرض الحصار";
  // Two true sentences were cut from the Asian refiners' story: the subhead ran into the paragraph, «وطهرانلا تزال».
  await check("a sentence under a subhead that touches it is found", quoteFound(quote, read(`<h2>تواصل التوترات بين واشنطن وطهران</h2><p>${quote}.</p>`)), true);
  const table = read("<table><tr><th>البند</th><th>2026</th><th>2027</th></tr><tr><td>النمو</td><td>0.6</td><td>1.3</td></tr></table>");
  await check("a table's figures stay apart", [/2026\s+2027/.test(table), /0\.6\s+1\.3/.test(table), /20262027|0\.61\.3/.test(table)], [true, true, false]);
  await check("a word that a link or a bold letter divides stays one word", /واشنطن بعيدة/.test(read(`<p><b>وا</b>شن<a href="/x">طن</a> بعيدة عن الاتفاق. ${filler}</p>`)), true);
  await check("a line break parts two words", /الأولى\nالثانية/.test(read(`<p>الجملة الأولى<br>الثانية. ${filler}</p>`)), true);
}

// ---------------------------------------------------------------- where a story's own sources disagree
{
  // The analysis of the remittance ban argued from 15% of Somali households; Al Jazeera, a source of its story, gives 40 to 60.
  const { disagreements, disagreementNote, disagreementSources, filedSources, inFigures } = await import("../pipeline/lib/disagree.mjs");
  const ours = "ووجد مسح للبنك الدولي أن نحو 15% من الأسر تتلقاها.";
  const says = "An estimated 40 to 60 percent of households rely on money transfers from relatives abroad.";
  const story = { slug: "a-story", title: "ترامب يحظر تحويلات بقيمة 215 مليون دولار", lede: "حظر ترامب التحويلات.", body: `يعيش كثيرون على التحويلات. ${ours}`, keyFacts: [{ label: "الأسر التي تتلقى تحويلات", value: "نحو 15%" }] };
  const sources = [{ url: "https://one.example/a", name: "الأولى", nameEn: "One", title: "First" }, { url: "https://two.example/b", name: "الثانية", nameEn: "Two", title: "Second", lang: "en" }];
  const claim = (more) => ({ field: "body", sentence: ours, status: "conflict", source: 2, quote: says, ...more });
  const evidence = (...claims) => ({ load: () => ({ sources, claims }) });
  const told = (article, options) => disagreements(article, options).map((d) => [d.source.name, d.ours.length, d.says]);
  await check("a passage that answers a sentence and a line of the box is told once, against both", told(story, evidence(claim(), claim({ field: "keyFacts", sentence: "الأسر التي تتلقى تحويلات: نحو 15%" }))), [["الثانية", 2, says]]);
  await check("a sentence the story no longer carries has nothing left to disagree with", told({ ...story, body: "يعيش كثيرون على التحويلات." }, evidence(claim())), []);
  await check("only a disagreement counts, and only with a source that has an address", told(story, evidence(claim({ status: "supported" }), claim({ source: 0 }), claim({ source: 9 }), claim({ quote: "" }))), []);
  await check("a story with no evidence, or none that reads, has none", [told(story, { load: () => null }), told(story, { load: () => { throw new Error("unreadable"); } }), told({}, evidence(claim())), disagreementNote(story, { load: () => null })], [[], [], [], ""]);
  await check("the editor is told of figures that differ, not of a title told two ways", [["قتل شخصان في الهجوم، وأصيب 10.", "Al Masirah said one person was killed and 10 hurt."], ["أصول الشركة: نحو 10.2 مليار ريال", "أصول الشركة البالغة 9.4 مليار ريال"], ["صعد المؤشر الاثنين: 0.2%", "وقفز المؤشر 0.3%"], ["وقال المدير العام للجهاز إن الصفقة توسع قاعدة الملكية.", "قال رئيس الجهاز إن الاستحواذ على 10% يوسع قاعدة الملكية"], ["ارتفع التضخم إلى 3.1%.", "Inflation rose to 3.1 percent."]].map(([a, b]) => inFigures({ ours: [a], says: b })), [false, true, true, false, false]);
  const [other] = disagreementSources([story], evidence(claim()));
  await check("the passage stands as a source of its own, with its address and no figure of ours", [other.url, other.text.includes(says), /15|215/.test(other.text), other.disagrees], ["https://two.example/b", true, false, "a-story"]);
  const internal = { load: () => ({ sources: [sources[0], { url: "/articles/b-story/", name: "خازندار", nameEn: "Khazendar", title: "x" }], claims: [claim()] }) };
  await check("a story the piece reads whole is not quoted again", disagreementSources([story, { slug: "b-story", title: "y" }], internal).length, 0);
  const material = [{ url: "/articles/a-story/", title: story.title, text: `${story.lede}\n${story.body}` }, other];
  const filed = (body) => filedSources({ title: "عنوان", lede: "مقدمة.", body, keyFacts: [] }, material, material).map((s) => s.url);
  // The first trial printed «ما بين 40 و60%» and credited nobody: its story has another 60, the share of the transfers one bank passed.
  const crowded = [{ ...material[0], text: `${material[0].text}\nومرّ عبر البنك ما بين 60 و80% من التحويلات.` }, other];
  const filedOf = (body) => filedSources({ title: "عنوان", lede: "مقدمة.", body, keyFacts: [] }, crowded, crowded).length;
  await check("its figure is known by its company, not by its digits", [filedOf("تتباعد التقديرات من نحو 15% إلى ما بين 40 و60% من الأسر."), filedOf("تعتمد عليها ما بين 40 و60% من الأسر."), filedOf("مرّ عبر البنك ما بين 60 و80% من التحويلات.")], [2, 2, 1]);
  await check("the other outlet is filed under a piece that takes its figure, and no other", [filed("تتراوح التقديرات بين 15% و60% من الأسر."), filed("تتلقاها نحو 15% من الأسر."), filed("تعيش الأسر على 73% من دخلها.")], [["/articles/a-story/", "https://two.example/b"], ["/articles/a-story/"], ["/articles/a-story/"]]);
}

console.log(failed ? `\n${failed} check(s) FAILED` : "\nall checks passed");
process.exit(failed ? 1 : 0);
