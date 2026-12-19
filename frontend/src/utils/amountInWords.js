// Amount in words for receipts, Indian style (thousand, lakh, crore).
//   English: 8500    -> "Eight thousand five hundred rupees only"
//            4500.5  -> "Four thousand five hundred rupees and fifty paise only"
//   Telugu:  8500    -> "ఎనిమిది వేల ఐదు వందల రూపాయలు మాత్రమే"
//            150000  -> "ఒక లక్ష యాభై వేల రూపాయలు మాత్రమే"

// ---------- English ----------
const EN_ONES = [
  '', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function enBelow100(n) {
  if (n < 20) return EN_ONES[n];
  return EN_TENS[Math.floor(n / 10)] + (n % 10 ? `-${EN_ONES[n % 10]}` : '');
}

function enBelow1000(n) {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  const parts = [];
  if (hundreds) parts.push(`${EN_ONES[hundreds]} hundred`);
  if (rest) parts.push(enBelow100(rest));
  return parts.join(' ');
}

function enNumber(n) {
  if (n === 0) return 'zero';
  const parts = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;
  if (crore) parts.push(`${enNumber(crore)} crore`);
  if (lakh) parts.push(`${enBelow100(lakh)} lakh`);
  if (thousand) parts.push(`${enBelow100(thousand)} thousand`);
  if (rest) parts.push(enBelow1000(rest));
  return parts.join(' ');
}

function english(rupees, paise) {
  let text = `${enNumber(rupees)} ${rupees === 1 ? 'rupee' : 'rupees'}`;
  if (paise) text += ` and ${enBelow100(paise)} paise`;
  text += ' only';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// ---------- Telugu ----------
const TE_ONES = [
  '', 'ఒకటి', 'రెండు', 'మూడు', 'నాలుగు', 'ఐదు', 'ఆరు', 'ఏడు', 'ఎనిమిది', 'తొమ్మిది', 'పది',
  'పదకొండు', 'పన్నెండు', 'పదమూడు', 'పద్నాలుగు', 'పదిహేను', 'పదహారు', 'పదిహేడు', 'పద్దెనిమిది', 'పందొమ్మిది',
];
const TE_TENS = ['', '', 'ఇరవై', 'ముప్పై', 'నలభై', 'యాభై', 'అరవై', 'డెబ్బై', 'ఎనభై', 'తొంభై'];

// 1..99. "one" before a unit word (లక్ష / కోటి) is "ఒక".
function teBelow100(n, beforeUnit = false) {
  if (n === 1 && beforeUnit) return 'ఒక';
  if (n < 20) return TE_ONES[n];
  return TE_TENS[Math.floor(n / 10)] + (n % 10 ? ` ${TE_ONES[n % 10]}` : '');
}

// 1..999. final = nothing comes after it (వందలు), otherwise joining form (వందల / నూట).
function teBelow1000(n, final) {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  if (!hundreds) return teBelow100(rest);
  let head;
  if (hundreds === 1) head = rest ? 'నూట' : 'వంద';
  else head = `${TE_ONES[hundreds]} ${rest || !final ? 'వందల' : 'వందలు'}`;
  if (hundreds === 1 && !rest && !final) head = 'వంద';
  return rest ? `${head} ${teBelow100(rest)}` : head;
}

// Whole number in Telugu. final = the number ends the phrase.
function teNumber(n, final = true) {
  if (n === 0) return 'సున్నా';
  const parts = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;
  const after = (i) => [lakh, thousand, rest].slice(i).some(Boolean); // anything after this part?

  if (crore) {
    const last = !after(0) && final;
    const word = crore === 1 ? 'కోటి' : last ? 'కోట్లు' : 'కోట్ల';
    parts.push(crore === 1 ? word : `${teNumber(crore, false)} ${word}`);
  }
  if (lakh) {
    const last = !after(1) && final;
    const word = lakh === 1 ? 'లక్ష' : last ? 'లక్షలు' : 'లక్షల';
    parts.push(`${teBelow100(lakh, true)} ${word}`);
  }
  if (thousand) {
    const last = !after(2) && final;
    if (thousand === 1) parts.push('వెయ్యి');
    else parts.push(`${teBelow100(thousand)} ${last ? 'వేలు' : 'వేల'}`);
  }
  if (rest) parts.push(teBelow1000(rest, final));
  return parts.join(' ');
}

function telugu(rupees, paise) {
  // Before "రూపాయలు" numbers use the joining form: "ఎనిమిది వేల ఐదు వందల రూపాయలు"
  let text = rupees === 1 ? 'ఒక రూపాయి' : `${teNumber(rupees, false)} రూపాయలు`;
  if (paise) text += ` ${teBelow100(paise)} పైసలు`;
  return `${text} మాత్రమే`;
}

export function amountInWords(amount, language = 'en') {
  const value = Math.round(Math.abs(Number(amount) || 0) * 100);
  const rupees = Math.floor(value / 100);
  const paise = value % 100;
  return language === 'te' ? telugu(rupees, paise) : english(rupees, paise);
}
