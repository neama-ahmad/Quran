const API = "https://api.alquran.cloud/v1/quran/";
const SCRIPT_MODE = "both";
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

function normImlai(t){
  return t
    .replace(/\u0670/g, "ا")
    .replace(/[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED\u0640\u06DF-\u06E8\u06EA-\u06ED]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/\s+/g, " ")
    .trim();
}

function normUthmani(t){
  return t
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u06DF-\u06E8\u06EA-\u06ED]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/\s+/g, " ")
    .trim();
}

function getRoots(word){
  const roots = new Set();
  let w = normImlai(word);
  if(!w) return roots;

  const prefixes = ["وال","فال","بال","كال","لل","ال","و","ف","ب","ك","ل","س","ي","ت","ن","ا"];
  const suffixes = ["ون","ين","ان","ات","تم","تن","نا","كم","كن","هم","هن","ها","وا","يا","ني","ه","ي","ك","ت","ا","ن"];

  const candidates = new Set([w]);
  for(const p of prefixes){
    if(w.startsWith(p) && w.length - p.length >= 2){
      candidates.add(w.slice(p.length));
    }
  }

  const expanded = new Set(candidates);
  for(const c of candidates){
    for(const s of suffixes){
      if(c.endsWith(s) && c.length - s.length >= 2){
        expanded.add(c.slice(0, -s.length));
      }
    }
  }

  for(let stem of expanded){
    if(stem.length === 3){
      roots.add(stem);
      if(stem[1] === "ا"){
        roots.add(stem[0] + "و" + stem[2]);
        roots.add(stem[0] + "ي" + stem[2]);
      }
      if(stem[2] === "ا" || stem[2] === "ي"){
        roots.add(stem[0] + stem[1] + "و");
        roots.add(stem[0] + stem[1] + "ي");
      }
    }

    if(stem.length === 2){
      roots.add(stem[0] + "و" + stem[1]);
      roots.add(stem[0] + "ي" + stem[1]);
      roots.add(stem[0] + stem[1] + stem[1]);
      roots.add("و" + stem);
      roots.add(stem + "و");
      roots.add(stem + "ي");
    }

    if(stem.length >= 4){
      if(stem.length === 4 && stem[1] === "ا"){
        roots.add(stem[0] + stem[2] + stem[3]);
        roots.add(stem[0] + "و" + stem[3]);
        roots.add(stem[0] + "ي" + stem[3]);
      }
      if(stem.length === 5 && stem.startsWith("م") && stem[3] === "و"){
        roots.add(stem[1] + stem[2] + stem[4]);
      }
      if(stem.length === 4 && stem.startsWith("م")){
        roots.add(stem.slice(1));
      }
      if(stem.length === 4 && stem[2] === "ي"){
        roots.add(stem[0] + stem[1] + stem[3]);
      }
      if(stem.length === 5 && stem.startsWith("ا") && stem[2] === "ت"){
        roots.add(stem[1] + stem[3] + stem[4]);
      }
      if(stem.length === 6 && stem.startsWith("است")){
        roots.add(stem.slice(3));
      }
      if(stem.length === 5 && stem.startsWith("ت") && stem[2] === "ا"){
        roots.add(stem[1] + stem[3] + stem[4]);
      }
      if(stem.length === 4 && stem.startsWith("ا")){
        roots.add(stem.slice(1));
      }
    }
  }

  return roots;
}

function hasSharedRoot(rootsA, rootsB){
  for(const r of rootsA){
    if(rootsB.has(r)) return true;
  }
  return false;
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
        const words = clean.split(/\s+/);

        // مواءمة الفهرسة مع كلمات النص العثماني المعروض
        const baseWords = disp.length === words.length ? disp : words;
        const imlaiNorms = words.map(w => normImlai(w));
        const uthmaniNorms = disp.map(w => normUthmani(w));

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
          clean,
          words,
          dispWords: baseWords,
          imlaiNorms,
          uthmaniNorms,
          imlaiRoots: imlaiNorms.map(w => getRoots(w)),
          uthmaniRoots: uthmaniNorms.map(w => getRoots(w)),
          disp
        });
      });
    });
    $("status").textContent = "تم تحميل " + verses.length + " آية. اكتب كلمة أو جملة للبحث.";
    if($("q").value) search();
  }catch(e){
    $("status").textContent = "تعذر تحميل البيانات، تأكد من اتصالك بالإنترنت ثم أعد تحميل الصفحة.";
  }
}

function getWordVariants(v, idx){
  const list = [];
  if(v.imlaiNorms[idx] !== undefined){
    list.push({ norm: v.imlaiNorms[idx], roots: v.imlaiRoots[idx] });
  }
  if(v.uthmaniNorms[idx] !== undefined){
    list.push({ norm: v.uthmaniNorms[idx], roots: v.uthmaniRoots[idx] });
  }
  return list;
}

function isWordMatch(v, idx, qVariants, mode){
  const wVariants = getWordVariants(v, idx);
  for(const wv of wVariants){
    for(const qv of qVariants){
      if(mode === "exact"){
        if(wv.norm === qv.norm) return true;
      } else {
        if(wv.norm === qv.norm) return true;
        if(hasSharedRoot(wv.roots, qv.roots)) return true;
        if(qv.norm.length >= 3 && wv.norm.includes(qv.norm)) return true;
      }
    }
  }
  return false;
}

function findPhraseIndices(v, rawQ, exactPhrase){
  const qImlaiWords = normImlai(rawQ).split(" ").filter(Boolean);
  const qUthWords = normUthmani(rawQ).split(" ").filter(Boolean);
  const pLen = Math.max(qImlaiWords.length, qUthWords.length);
  if(pLen < 2) return [];

  const qStepVariants = [];
  for(let k = 0; k < pLen; k++){
    const stepVars = [];
    if(qImlaiWords[k]){
      stepVars.push({ norm: qImlaiWords[k], roots: getRoots(qImlaiWords[k]) });
    }
    if(qUthWords[k]){
      stepVars.push({ norm: qUthWords[k], roots: getRoots(qUthWords[k]) });
    }
    qStepVariants.push(stepVars);
  }

  const totalTokens = Math.max(v.words.length, v.disp.length);
  const matchedIdx = [];
  for(let start = 0; start <= totalTokens - pLen; start++){
    let ok = true;
    for(let k = 0; k < pLen; k++){
      const wVariants = getWordVariants(v, start + k);
      const qVars = qStepVariants[k];
      let wordOk = false;

      for(const wv of wVariants){
        for(const qv of qVars){
          if(exactPhrase){
            if(wv.norm === qv.norm) { wordOk = true; break; }
          } else {
            if(wv.norm === qv.norm || hasSharedRoot(wv.roots, qv.roots) || (qv.norm.length >= 3 && wv.norm.includes(qv.norm))){
              wordOk = true;
              break;
            }
          }
        }
        if(wordOk) break;
      }

      if(!wordOk){ ok = false; break; }
    }
    if(ok){
      for(let k = 0; k < pLen; k++){
        matchedIdx.push(start + k);
      }
    }
  }
  return matchedIdx;
}

function getDisplayForm(v, idx){
  return v.disp[idx] || v.uthmaniNorms[idx] || v.imlaiNorms[idx];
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
    $("status").textContent = "اكتب كلمة أو جملة للبحث.";
    return;
  }
  if(!verses.length){
    $("status").textContent = "جاري التحميل…";
    return;
  }

  const mode = $("modeSelect").value;
  const scope = $("scopeSelect").value;
  const hasSpace = qImlai.includes(" ") || qUth.includes(" ");
  const isPhraseSearch = (mode === "phrase") || (mode === "phrase_exact") || (mode === "auto" && hasSpace);
  const isExactPhrase = (mode === "phrase_exact");

  if((mode === "phrase" || mode === "phrase_exact") && !hasSpace){
    $("status").textContent = "أدخل جملة (كلمتين أو أكثر) لعرض نتائج الجمل فقط.";
    return;
  }

  const qVariants = [
    { norm: qImlai, roots: getRoots(qImlai) },
    { norm: qUth, roots: getRoots(qUth) }
  ];

  const forms = new Map();
  matches = [];

  for(const v of verses){
    if(scope === "start" && !v.isFirst) continue;
    if(scope === "end" && !v.isLast) continue;

    let idx = [];
    if(isPhraseSearch){
      idx = findPhraseIndices(v, raw, isExactPhrase);
      if(idx.length){
        const pLen = Math.max(qImlai.split(" ").filter(Boolean).length, qUth.split(" ").filter(Boolean).length);
        for(let i = 0; i <= idx.length - pLen; i += pLen){
          const span = idx.slice(i, i + pLen);
          const phraseForm = span.map(pos => getDisplayForm(v, pos)).filter(Boolean).join(" ");
          if(phraseForm) forms.set(phraseForm, (forms.get(phraseForm) || 0) + 1);
        }
        matches.push({ v, idx, isPhrase: true, scriptMode: SCRIPT_MODE });
      }
    } else {
      const len = Math.max(v.words.length, v.disp.length);
      for(let i = 0; i < len; i++){
        if(isWordMatch(v, i, qVariants, mode)){
          idx.push(i);
          const formLabel = getDisplayForm(v, i);
          if(formLabel) forms.set(formLabel, (forms.get(formLabel) || 0) + 1);
        }
      }
      if(idx.length) matches.push({ v, idx, isPhrase: false, scriptMode: SCRIPT_MODE });
    }
  }

  const scopeLabel = scope === "start" ? " (في بداية السور)" : scope === "end" ? " (في نهاية السور)" : "";
  const allRoots = new Set();
  qVariants.forEach(qv => qv.roots.forEach(r => allRoots.add(r)));
  const rootInfo = (!isPhraseSearch && mode !== "exact" && allRoots.size)
    ? ` — الجذر المستخرج: (${[...allRoots].slice(0, 3).join(" / ")})`
    : "";
  const total = [...forms.values()].reduce((a, b) => a + b, 0);

  $("status").textContent = matches.length
    ? (isPhraseSearch
        ? `وُجدت ${total} جملة في ${matches.length} آية${scopeLabel}، بـ ${forms.size} صيغة مختلفة`
        : `وُجدت ${total} كلمة في ${matches.length} آية${scopeLabel}، بـ ${forms.size} صيغة مختلفة${rootInfo}`)
    : `لا توجد نتائج مطابقة${scopeLabel}.`;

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

  render(true);
}

function getActiveIndicesForVerse(m){
  if(!activeForm) return m.idx;
  if(!m.isPhrase){
    return m.idx.filter(i => getDisplayForm(m.v, i) === activeForm);
  }
  const targetLen = activeForm.split(" ").length;
  const result = [];
  for(let i = 0; i <= m.idx.length - targetLen; i += targetLen){
    const span = m.idx.slice(i, i + targetLen);
    if(span.map(pos => getDisplayForm(m.v, pos)).join(" ") === activeForm){
      result.push(...span);
    }
  }
  return result;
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
    ? matches.filter(m => getActiveIndicesForVerse(m).length > 0)
    : matches;
  const slice = list.slice(shown, shown + PAGE);
  const contextVal = $("contextSelect").value;
  const showPrev = contextVal === "prev" || contextVal === "both";
  const showNext = contextVal === "next" || contextVal === "both";

  for(const m of slice){
    const { v } = m;
    const activeIdx = getActiveIndicesForVerse(m);
    const set = new Set(activeIdx);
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

$("go").onclick = search;
$("q").addEventListener("keydown", e => { if(e.key === "Enter") search(); });
$("q").addEventListener("input", () => { clearTimeout(window._t); window._t = setTimeout(search, 350); });
$("modeSelect").onchange = search;
$("scopeSelect").onchange = search;
$("contextSelect").onchange = () => render(true);
$("more").onclick = () => render(false);
load();