const API = "https://api.alquran.cloud/v1/quran/";
let verses = [];
let matches = [], shown = 0, activeForm = null;
const PAGE = 30;

const $ = id => document.getElementById(id);

const themeToggle = $("themeToggle");
function applyTheme(isDark){
  document.body.classList.toggle("dark", isDark);
  $("themeIcon").innerHTML = isDark
    ? "<i class='fa-solid fa-sun'></i>"
    : "<i class='fa-solid fa-moon'></i>";
  $("themeText").textContent = isDark ? "الوضع النهاري" : "الوضع الليلي";
}
const savedTheme = localStorage.getItem("bayan_theme");
if(savedTheme === "dark" || (!savedTheme && window.matchMedia("(prefers-color-scheme: dark)").matches)){
  applyTheme(true);
}
themeToggle.onclick = () => {
  const nextDark = !document.body.classList.contains("dark");
  applyTheme(nextDark);
  localStorage.setItem("bayan_theme", nextDark ? "dark" : "light");
};

// إزالة الحركات وعلامات الوقف والتطويل والرموز القرآنية مع الإبقاء على جسم الحروف فقط
function stripMarksAndPause(t){
  return t
    .replace(/[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED\u0640\u06DF-\u06E8\u06EA-\u06ED\u06DD\u06DE\u08D3-\u08FF]/g, "")
    .replace(/[^\u0621-\u064A\u0670\u0671\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// تطبيع للرسم الإملائي (مع تحويل الألف الخنجرية إلى ألف)
function normImlai(t){
  return stripMarksAndPause(t)
    .replace(/\u0670/g, "ا")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/\s+/g, " ")
    .trim();
}

// تطبيع للرسم العثماني (مع حذف الألف الخنجرية لمطابقة رسم المصحف)
function normUthmani(t){
  return stripMarksAndPause(t)
    .replace(/\u0670/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/\s+/g, " ")
    .trim();
}

// إرجاع صيغ الكلمة مع مراعاة حرفي العطف (و / ف) في البداية
function getConjunctionForms(word){
  const forms = new Set();
  if(!word) return forms;
  forms.add(word);

  if((word.startsWith("و") || word.startsWith("ف")) && word.length - 1 >= 2){
    forms.add(word.slice(1));
  }
  return forms;
}

async function load(){
  try{
    const [c, d] = await Promise.all([
      fetch(API + "quran-simple-clean").then(r => r.json()),
      fetch(API + "quran-uthmani").then(r => r.json())
    ]);
    c.data.surahs.forEach((s, i) => {
      const totalAyahs = s.ayahs.length;
      s.ayahs.forEach((a, j) => {
        const clean = normImlai(a.text);
        const rawUthmani = (d.data.surahs[i].ayahs[j].text || "").trim();
        const disp = rawUthmani ? rawUthmani.split(/\s+/) : clean.split(/\s+/);
        const imlaiWords = clean ? clean.split(/\s+/) : [];

        const tokens = [];
        let imlaiCursor = 0;

        disp.forEach((rawTok, dispIdx) => {
          const uNorm = normUthmani(rawTok);
          if(!uNorm) return;

          const iNorm = imlaiWords[imlaiCursor] || normImlai(rawTok);
          imlaiCursor++;

          const matchedSet = new Set([
            ...getConjunctionForms(iNorm),
            ...getConjunctionForms(uNorm)
          ]);

          tokens.push({
            dispIdx,
            raw: rawTok,
            imlai: iNorm,
            uthmani: uNorm,
            forms: matchedSet
          });
        });

        const prevAyah = j > 0 ? d.data.surahs[i].ayahs[j - 1] : null;
        const nextAyah = j < totalAyahs - 1 ? d.data.surahs[i].ayahs[j + 1] : null;

        verses.push({
          s: s.name.replace("سُورَةُ", "").replace("سورة", "").trim(),
          sn: s.number,
          n: a.numberInSurah,
          uthmaniText: rawUthmani,
          isFirst: a.numberInSurah === 1,
          isLast: j === totalAyahs - 1,
          prev: prevAyah ? { n: prevAyah.numberInSurah, text: prevAyah.text } : null,
          next: nextAyah ? { n: nextAyah.numberInSurah, text: nextAyah.text } : null,
          disp,
          tokens
        });
      });
    });
    $("status").textContent = "تم تحميل " + verses.length + " آية. اكتب كلمة أو جملة للبحث المطابق.";
    if($("q").value.trim()) search();
  }catch(e){
    $("status").textContent = "تعذر تحميل البيانات، تأكد من اتصالك بالإنترنت ثم أعد تحميل الصفحة.";
  }
}

// مطابقة كلمة واحدة مع اعتبار (و / ف) في بداية الكلمة
function tokenMatchesWord(tok, qImlaiWord, qUthWord){
  if(!tok) return false;
  const queryForms = new Set([
    ...getConjunctionForms(qImlaiWord),
    ...getConjunctionForms(qUthWord)
  ]);

  for(const qf of queryForms){
    if(qf && tok.forms.has(qf)) return true;
  }
  return false;
}

// مطابقة متسلسلة لكلمة أو جملة كاملة مع دعم (و / ف) في بداية الكلمات
function findExactMatches(v, qImlaiWords, qUthWords){
  const pLen = Math.max(qImlaiWords.length, qUthWords.length);
  if(pLen === 0 || v.tokens.length < pLen) return [];

  const spans = [];
  for(let start = 0; start <= v.tokens.length - pLen; start++){
    let allOk = true;
    for(let k = 0; k < pLen; k++){
      const tok = v.tokens[start + k];
      const qI = qImlaiWords[k] || "";
      const qU = qUthWords[k] || "";
      if(!tokenMatchesWord(tok, qI, qU)){
        allOk = false;
        break;
      }
    }
    if(allOk){
      const spanTokens = v.tokens.slice(start, start + pLen);
      spans.push({
        dispIndices: spanTokens.map(t => t.dispIdx),
        label: spanTokens.map(t => t.raw).join(" ")
      });
    }
  }
  return spans;
}

function search(){
  const raw = $("q").value;
  const qImlai = normImlai(raw);
  const qUth = normUthmani(raw);
  activeForm = null;
  $("chips").innerHTML = "";
  $("results").innerHTML = "";
  $("more").hidden = true;

  if(!qImlai && !qUth){
    $("status").textContent = "اكتب كلمة أو جملة للبحث المطابق.";
    return;
  }
  if(!verses.length){
    $("status").textContent = "جاري التحميل…";
    return;
  }

  const scope = $("scopeSelect").value;
  const qImlaiWords = qImlai ? qImlai.split(/\s+/).filter(Boolean) : [];
  const qUthWords = qUth ? qUth.split(/\s+/).filter(Boolean) : [];
  const isPhrase = Math.max(qImlaiWords.length, qUthWords.length) >= 2;

  const forms = new Map();
  matches = [];

  for(const v of verses){
    if(scope === "start" && !v.isFirst) continue;
    if(scope === "end" && !v.isLast) continue;

    const spans = findExactMatches(v, qImlaiWords, qUthWords);
    if(spans.length){
      for(const sp of spans){
        forms.set(sp.label, (forms.get(sp.label) || 0) + 1);
      }
      matches.push({ v, spans });
    }
  }

  const scopeLabel = scope === "start" ? " (في بداية السور)" : scope === "end" ? " (في نهاية السور)" : "";
  const total = [...forms.values()].reduce((a, b) => a + b, 0);

  $("status").textContent = matches.length
    ? (isPhrase
        ? `وُجدت ${total} جملة مطابقة في ${matches.length} آية${scopeLabel}`
        : `وُجدت ${total} كلمة مطابقة في ${matches.length} آية${scopeLabel}`)
    : `لا توجد نتائج مطابقة${scopeLabel}.`;

  if(forms.size > 1){
    [...forms.entries()].sort((a, b) => b[1] - a[1]).slice(0, 60).forEach(([f, c]) => {
      const b = document.createElement("button");
      b.className = "chip";
      b.innerHTML = f + "<small>" + c + "</small>";
      b.onclick = () => {
        activeForm = activeForm === f ? null : f;
        document.querySelectorAll(".chip").forEach(x => x.classList.remove("on"));
        if(activeForm) b.classList.add("on");
        render(true);
      };
      $("chips").appendChild(b);
    });
  }

  render(true);
}

function getActiveDispIndices(m){
  const relevantSpans = activeForm
    ? m.spans.filter(sp => sp.label === activeForm)
    : m.spans;

  const indices = new Set();
  for(const sp of relevantSpans){
    for(const idx of sp.dispIndices){
      indices.add(idx);
    }
  }
  return indices;
}

async function copyUthmaniVerse(v, showPrev, showNext, btn){
  const parts = [];
  if(showPrev && v.prev){
    parts.push(`${v.prev.text} ﴿${v.prev.n}﴾`);
  }
  parts.push(`${v.uthmaniText} ﴿${v.n}﴾`);
  if(showNext && v.next){
    parts.push(`${v.next.text} ﴿${v.next.n}﴾`);
  }

  const ayahsRange = (showPrev && v.prev && showNext && v.next)
    ? `الآيات ${v.prev.n}-${v.next.n}`
    : (showPrev && v.prev)
      ? `الآيتان ${v.prev.n}-${v.n}`
      : (showNext && v.next)
        ? `الآيتان ${v.n}-${v.next.n}`
        : `الآية ${v.n}`;

  const fullCopyText = `${parts.join(" ")}\n[سورة ${v.s} — ${ayahsRange}]`;

  try {
    await navigator.clipboard.writeText(fullCopyText);
  } catch (err) {
    const ta = document.createElement("textarea");
    ta.value = fullCopyText;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
  }

  const originalHtml = btn.innerHTML;
  btn.classList.add("copied");
  btn.innerHTML = "<i class='fa-solid fa-check'></i> تم النسخ بالرسم العثماني";
  clearTimeout(btn._copyTimer);
  btn._copyTimer = setTimeout(() => {
    btn.classList.remove("copied");
    btn.innerHTML = originalHtml;
  }, 1800);
}

function render(reset){
  if(reset){ $("results").innerHTML = ""; shown = 0; }
  const list = activeForm
    ? matches.filter(m => m.spans.some(sp => sp.label === activeForm))
    : matches;
  const slice = list.slice(shown, shown + PAGE);
  const contextVal = $("contextSelect").value;
  const showPrev = contextVal === "prev" || contextVal === "both";
  const showNext = contextVal === "next" || contextVal === "both";

  for(const m of slice){
    const { v } = m;
    const set = getActiveDispIndices(m);
    const html = v.disp.map((w, i) => set.has(i) ? "<mark>" + w + "</mark>" : w).join(" ");
    const posBadge = v.isFirst
      ? `<span class="badge badge-start">بداية السورة</span>`
      : v.isLast
        ? `<span class="badge badge-end">نهاية السورة</span>`
        : "";

    const prevHtml = (showPrev && v.prev)
      ? `<div class="context-verse context-prev"><span class="context-tag">الآية السابقة (${v.prev.n})</span> ${v.prev.text} ﴿${v.prev.n}﴾</div>`
      : "";

    const nextHtml = (showNext && v.next)
      ? `<div class="context-verse context-next"><span class="context-tag">الآية اللاحقة (${v.next.n})</span> ${v.next.text} ﴿${v.next.n}﴾</div>`
      : "";

    const el = document.createElement("div");
    el.className = "verse";
    el.innerHTML = `${prevHtml}<div class="txt">${html} ﴿${v.n}﴾</div><div class="verse-footer"><div class="ref">سورة ${v.s} — الآية ${v.n} ${posBadge}</div><button type="button" class="copy-btn" title="نسخ الآية بالرسم العثماني"><i class="fa-regular fa-copy"></i> نسخ بالرسم العثماني</button></div>${nextHtml}`;

    const copyBtn = el.querySelector(".copy-btn");
    copyBtn.onclick = () => copyUthmaniVerse(v, showPrev, showNext, copyBtn);

    $("results").appendChild(el);
  }

  shown += slice.length;
  $("more").hidden = shown >= list.length;
}

$("q").addEventListener("input", () => {
  clearTimeout(window._t);
  window._t = setTimeout(search, 200);
});
$("scopeSelect").onchange = search;
$("contextSelect").onchange = () => render(true);
$("more").onclick = () => render(false);
load();
