/* =============================================================
   script.js  —  Decode Lexical Intelligence Engine
   ============================================================= */

/* ── SPACE CANVAS ── */
const canvas = document.getElementById("spaceCanvas");
const ctx = canvas ? canvas.getContext("2d") : null;

function resizeCanvas() {
    if (!canvas) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener("resize", resizeCanvas);
resizeCanvas();

const stars = [];
if (canvas) {
    for (let i = 0; i < 220; i++) {
        stars.push({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height,
            r: Math.random() * 1.8 + 0.4,
            dx: (Math.random() - 0.5) * 0.35,
            dy: (Math.random() - 0.5) * 0.35,
            tw: Math.random() * Math.PI * 2
        });
    }
}

function animateStars() {
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const s of stars) {
        s.x += s.dx;
        s.y += s.dy;
        s.tw += 0.02;

        if (s.x < 0) s.x = canvas.width;
        if (s.x > canvas.width) s.x = 0;
        if (s.y < 0) s.y = canvas.height;
        if (s.y > canvas.height) s.y = 0;

        const alpha = 0.4 + 0.6 * Math.sin(s.tw);
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(139, 233, 253, ${alpha})`;
        ctx.shadowBlur = 10;
        ctx.shadowColor = "#00e5ff";
        ctx.fill();
    }
    requestAnimationFrame(animateStars);
}
animateStars();


/* ── MOUSE GLOW SPOTLIGHT ── */
const mouseGlow = document.getElementById("mouseGlow");
if (mouseGlow) {
    window.addEventListener("pointermove", (e) => {
        mouseGlow.style.left = `${e.clientX}px`;
        mouseGlow.style.top = `${e.clientY}px`;
        if (!mouseGlow.classList.contains("active")) {
            mouseGlow.classList.add("active");
        }
    });
    window.addEventListener("pointerleave", () => {
        mouseGlow.classList.remove("active");
    });
}


/* ── DOM REFERENCES ── */
const wordInput = document.getElementById("wordInput");
const searchBtn = document.getElementById("searchBtn");
const resultSection = document.getElementById("result");
const wordEl = document.getElementById("word");
const phoneticText = document.getElementById("phoneticText");
const sourceBadge = document.getElementById("sourceBadge");
const audioWrap = document.getElementById("audioWrap");
const playAudio = document.getElementById("playAudio");
const audioPlayer = document.getElementById("audioPlayer");
const audioLabel = document.getElementById("audioLabel");
const meaningsContainer = document.getElementById("meaningsContainer");

let currentSearchWord = "";
let currentSearchId = 0;


/* ── STRING & HTML HELPERS ── */
function escapeHtml(str) {
    if (!str) return "";
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function stripHtml(html) {
    if (!html) return "";
    const doc = new DOMParser().parseFromString(html, "text/html");
    return (doc.body.textContent || "").trim();
}

/** Fetch with built-in timeout */
async function fetchWithTimeout(url, options = {}, timeoutMs = 4500) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await fetch(url, { credentials: "omit", ...options, signal: controller.signal });
        clearTimeout(timer);
        return response;
    } catch (err) {
        clearTimeout(timer);
        throw err;
    }
}


/* =============================================================
   MULTI-TIER LEXICAL PROVIDERS
   ============================================================= */

/* ── TIER 1: Free Dictionary API ── */
async function fetchFromDictionaryApi(word) {
    try {
        const res = await fetchWithTimeout(
            `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
            {},
            3800
        );
        if (!res.ok) return null;

        const data = await res.json();
        if (!Array.isArray(data) || data.length === 0) return null;

        // Consolidate entries
        const mainEntry = data[0];
        let phonetic = mainEntry.phonetic || "";
        let audioUrl = "";

        // Look for audio and phonetic across all returned entries
        for (const entry of data) {
            const phonetics = Array.isArray(entry.phonetics) ? entry.phonetics : [];
            if (!phonetic) {
                const ph = phonetics.find(p => p && typeof p.text === "string" && p.text.trim());
                if (ph) phonetic = ph.text.trim();
                else if (entry.phonetic) phonetic = entry.phonetic;
            }
            if (!audioUrl) {
                const aud = phonetics.find(p => p && typeof p.audio === "string" && p.audio.trim());
                if (aud && aud.audio) {
                    let src = aud.audio.trim();
                    if (src.startsWith("//")) src = "https:" + src;
                    audioUrl = src;
                }
            }
        }

        // Aggregate meanings
        const meaningsMap = new Map();

        for (const entry of data) {
            const meanings = Array.isArray(entry.meanings) ? entry.meanings : [];
            for (const m of meanings) {
                const pos = (m.partOfSpeech || "general").toLowerCase();
                if (!meaningsMap.has(pos)) {
                    meaningsMap.set(pos, {
                        partOfSpeech: pos,
                        definitions: [],
                        synonyms: new Set(),
                        antonyms: new Set()
                    });
                }
                const group = meaningsMap.get(pos);

                if (Array.isArray(m.synonyms)) m.synonyms.forEach(s => s && group.synonyms.add(String(s).trim()));
                if (Array.isArray(m.antonyms)) m.antonyms.forEach(a => a && group.antonyms.add(String(a).trim()));

                const defs = Array.isArray(m.definitions) ? m.definitions : [];
                for (const d of defs) {
                    if (d && d.definition) {
                        group.definitions.push({
                            definition: d.definition,
                            example: d.example || ""
                        });
                        if (Array.isArray(d.synonyms)) d.synonyms.forEach(s => s && group.synonyms.add(String(s).trim()));
                        if (Array.isArray(d.antonyms)) d.antonyms.forEach(a => a && group.antonyms.add(String(a).trim()));
                    }
                }
            }
        }

        const meanings = Array.from(meaningsMap.values()).map(g => ({
            partOfSpeech: g.partOfSpeech,
            definitions: g.definitions.slice(0, 5),
            synonyms: Array.from(g.synonyms).slice(0, 10),
            antonyms: Array.from(g.antonyms).slice(0, 10)
        })).filter(g => g.definitions.length > 0);

        if (meanings.length === 0) return null;

        return {
            word: mainEntry.word || word,
            phonetic: phonetic || "",
            audioUrl: audioUrl || "",
            source: "Free Dictionary API",
            sourceIcon: "⚡",
            meanings
        };
    } catch (e) {
        console.warn("Tier 1 (DictionaryApi) fallback:", e.message || e);
        return null;
    }
}


/* ── TIER 2: Wiktionary REST API ── */
async function fetchFromWiktionaryApi(word) {
    try {
        const res = await fetchWithTimeout(
            `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(word)}`,
            {},
            3800
        );
        if (!res.ok) return null;

        const data = await res.json();
        if (!data || !Array.isArray(data.en) || data.en.length === 0) return null;

        const meaningsMap = new Map();

        for (const item of data.en) {
            const pos = (item.partOfSpeech || "general").toLowerCase();
            if (!meaningsMap.has(pos)) {
                meaningsMap.set(pos, {
                    partOfSpeech: pos,
                    definitions: [],
                    synonyms: [],
                    antonyms: []
                });
            }
            const group = meaningsMap.get(pos);
            const defs = Array.isArray(item.definitions) ? item.definitions : [];

            for (const d of defs) {
                if (!d) continue;
                const cleanDef = stripHtml(d.definition || "");
                if (!cleanDef) continue;

                let cleanEx = "";
                if (Array.isArray(d.examples) && d.examples.length > 0) {
                    cleanEx = stripHtml(typeof d.examples[0] === "string" ? d.examples[0] : d.examples[0]?.text || "");
                }

                group.definitions.push({
                    definition: cleanDef,
                    example: cleanEx
                });
            }
        }

        const meanings = Array.from(meaningsMap.values())
            .map(g => ({
                ...g,
                definitions: g.definitions.slice(0, 5)
            }))
            .filter(g => g.definitions.length > 0);

        if (meanings.length === 0) return null;

        return {
            word,
            phonetic: "",
            audioUrl: "",
            source: "Wiktionary Corpus",
            sourceIcon: "📖",
            meanings
        };
    } catch (e) {
        console.warn("Tier 2 (Wiktionary) fallback:", e.message || e);
        return null;
    }
}


/* ── TIER 3: Datamuse API (Definitions + Synonyms + Antonyms) ── */
async function fetchFromDatamuseApi(word) {
    try {
        const [defRes, synRes, antRes] = await Promise.allSettled([
            fetchWithTimeout(`https://api.datamuse.com/words?sp=${encodeURIComponent(word)}&md=dp&max=1`, {}, 3500),
            fetchWithTimeout(`https://api.datamuse.com/words?rel_syn=${encodeURIComponent(word)}&max=8`, {}, 3500),
            fetchWithTimeout(`https://api.datamuse.com/words?rel_ant=${encodeURIComponent(word)}&max=8`, {}, 3500)
        ]);

        if (defRes.status !== "fulfilled" || !defRes.value.ok) return null;
        const defData = await defRes.value.json();
        if (!Array.isArray(defData) || defData.length === 0) return null;

        const entry = defData[0];
        if (!entry.defs || !Array.isArray(entry.defs) || entry.defs.length === 0) return null;

        // Synonyms & antonyms
        let synonyms = [];
        let antonyms = [];
        if (synRes.status === "fulfilled" && synRes.value.ok) {
            const sData = await synRes.value.json();
            if (Array.isArray(sData)) synonyms = sData.map(item => item.word).filter(Boolean);
        }
        if (antRes.status === "fulfilled" && antRes.value.ok) {
            const aData = await antRes.value.json();
            if (Array.isArray(aData)) antonyms = aData.map(item => item.word).filter(Boolean);
        }

        const posTagMap = {
            n: "noun",
            v: "verb",
            adj: "adjective",
            adv: "adverb",
            u: "general"
        };

        const meaningsMap = new Map();

        for (const defStr of entry.defs) {
            const parts = defStr.split("\t");
            const posCode = parts[0] ? parts[0].trim() : "u";
            const defText = parts.slice(1).join("\t").trim();
            if (!defText) continue;

            const pos = posTagMap[posCode] || posCode || "general";
            if (!meaningsMap.has(pos)) {
                meaningsMap.set(pos, {
                    partOfSpeech: pos,
                    definitions: [],
                    synonyms: [],
                    antonyms: []
                });
            }
            meaningsMap.get(pos).definitions.push({
                definition: defText,
                example: ""
            });
        }

        const meanings = Array.from(meaningsMap.values()).map((g, idx) => ({
            partOfSpeech: g.partOfSpeech,
            definitions: g.definitions.slice(0, 5),
            synonyms: idx === 0 ? synonyms : [],
            antonyms: idx === 0 ? antonyms : []
        })).filter(g => g.definitions.length > 0);

        if (meanings.length === 0) return null;

        return {
            word: entry.word || word,
            phonetic: "",
            audioUrl: "",
            source: "Datamuse Semantic Mesh",
            sourceIcon: "🧠",
            meanings
        };
    } catch (e) {
        console.warn("Tier 3 (Datamuse) fallback:", e.message || e);
        return null;
    }
}


/* ── TIER 4: Wikipedia REST Summary API ── */
async function fetchFromWikipediaApi(word) {
    try {
        const res = await fetchWithTimeout(
            `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(word)}`,
            {},
            3800
        );
        if (!res.ok) return null;

        const data = await res.json();
        if (!data || data.type === "disambiguation" || !data.extract) return null;

        const definition = data.extract.trim();
        if (!definition) return null;

        const pos = data.description ? data.description.toLowerCase() : "concept / entity";

        return {
            word: data.title || word,
            phonetic: "",
            audioUrl: "",
            source: "Wikipedia Neural Base",
            sourceIcon: "🌐",
            meanings: [
                {
                    partOfSpeech: pos,
                    definitions: [
                        {
                            definition: definition,
                            example: ""
                        }
                    ],
                    synonyms: [],
                    antonyms: []
                }
            ]
        };
    } catch (e) {
        console.warn("Tier 4 (Wikipedia) fallback:", e.message || e);
        return null;
    }
}


/* ── SPELLING & FUZZY SUGGESTIONS ── */
async function fetchSpellingSuggestions(word) {
    try {
        const res = await fetchWithTimeout(
            `https://api.datamuse.com/sug?s=${encodeURIComponent(word)}&max=8`,
            {},
            3000
        );
        if (!res.ok) return [];

        const data = await res.json();
        if (!Array.isArray(data)) return [];

        const cleanWord = word.trim().toLowerCase();
        return data
            .map(item => (item.word || "").trim().toLowerCase())
            .filter(w => w && w !== cleanWord)
            .slice(0, 6);
    } catch (e) {
        return [];
    }
}


/* =============================================================
   SEARCH CONTROLLER & MULTI-TIER RESOLVER
   ============================================================= */

async function searchWord(query) {
    const searchedWord = (typeof query === "string" ? query : wordInput.value).trim().toLowerCase();
    if (!searchedWord) return;

    currentSearchWord = searchedWord;
    const searchId = ++currentSearchId;

    // Synchronize input value
    wordInput.value = searchedWord;

    // Show loading state
    resultSection.style.display = "block";
    wordEl.textContent = searchedWord;
    phoneticText.textContent = "";
    phoneticText.style.display = "none";
    if (sourceBadge) sourceBadge.style.display = "none";
    if (audioWrap) audioWrap.style.display = "none";
    if (audioPlayer) audioPlayer.removeAttribute("src");

    meaningsContainer.innerHTML = `
        <div class="state-box loading">
            <div class="loading-scanner"></div>
            <div class="state-title">DECODING LEXICAL MATRIX…</div>
            <p class="state-desc">Scanning dictionary meshes, Wiktionary, &amp; neural corpora for "<strong>${escapeHtml(searchedWord)}</strong>"</p>
        </div>
    `;

    // Smooth scroll into result
    resultSection.scrollIntoView({ behavior: "smooth", block: "nearest" });

    // Multi-tier pipeline resolution
    let result = null;
    let isOffline = !navigator.onLine;

    if (!isOffline) {
        // Tier 1: Free Dictionary API
        result = await fetchFromDictionaryApi(searchedWord);

        // Tier 2: Wiktionary API (if Tier 1 returned nothing)
        if (!result && searchId === currentSearchId) {
            result = await fetchFromWiktionaryApi(searchedWord);
        }

        // Tier 3: Datamuse API (if Tier 1 & 2 returned nothing)
        if (!result && searchId === currentSearchId) {
            result = await fetchFromDatamuseApi(searchedWord);
        }

        // Tier 4: Wikipedia Summary API (for concepts/names/tech terms)
        if (!result && searchId === currentSearchId) {
            result = await fetchFromWikipediaApi(searchedWord);
        }
    }

    // Ignore if a newer search was started while fetching
    if (searchId !== currentSearchId) return;

    // If word data found successfully, render it
    if (result) {
        renderWordData(result, searchedWord);
        return;
    }

    // If offline
    if (isOffline) {
        wordEl.textContent = searchedWord;
        meaningsContainer.innerHTML = `
            <div class="state-box">
                <div class="state-title" style="color: #ff8c00;">⚠️ OFFLINE MODE</div>
                <p class="state-desc">
                    Your network connection appears offline. Please check your internet connection and try again.
                </p>
                <button class="retry-btn" onclick="searchWord('${escapeHtml(searchedWord)}')">
                    <span>🔄</span> Retry Decode
                </button>
            </div>
        `;
        return;
    }

    // If word was not found across any tier: get spelling suggestions
    const suggestions = await fetchSpellingSuggestions(searchedWord);
    if (searchId !== currentSearchId) return;

    let suggestionsHtml = "";
    if (suggestions.length > 0) {
        const chips = suggestions.map(s =>
            `<button class="suggestion-btn" data-search="${escapeHtml(s)}">${escapeHtml(s)}</button>`
        ).join("");

        suggestionsHtml = `
            <div class="suggestions-box">
                <span class="suggestions-title">⚡ DID YOU MEAN:</span>
                <div class="suggestions-list">
                    ${chips}
                </div>
            </div>
        `;
    }

    wordEl.textContent = searchedWord;
    meaningsContainer.innerHTML = `
        <div class="state-box">
            <div class="state-title" style="color: #ff0055;">❌ NO MATCH FOUND</div>
            <p class="state-desc">
                Unable to decode "<strong>${escapeHtml(searchedWord)}</strong>" across any lexical databases.
                Check the spelling or explore the suggested terms below.
            </p>
            ${suggestionsHtml}
            <div>
                <button class="retry-btn" onclick="searchWord('${escapeHtml(searchedWord)}')">
                    <span>🔄</span> Retry Search
                </button>
            </div>
        </div>
    `;

    // Attach click listeners to suggestion buttons
    meaningsContainer.querySelectorAll(".suggestion-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const targetWord = btn.getAttribute("data-search");
            if (targetWord) searchWord(targetWord);
        });
    });
}


/* =============================================================
   RENDER DICTIONARY DATA
   ============================================================= */

function renderWordData(data, searchedWord) {
    // Word title
    wordEl.textContent = data.word || searchedWord;
    currentSearchWord = data.word || searchedWord;

    // Phonetic text
    if (data.phonetic) {
        phoneticText.textContent = data.phonetic;
        phoneticText.style.display = "inline-block";
    } else {
        phoneticText.style.display = "none";
    }

    // Source Badge
    if (sourceBadge) {
        sourceBadge.innerHTML = `<span>${data.sourceIcon || "⚡"}</span> ${escapeHtml(data.source || "Lexical Base")}`;
        sourceBadge.style.display = "inline-flex";
    }

    // Audio setup
    if (audioWrap) {
        audioWrap.style.display = "flex";
    }
    if (audioLabel) {
        audioLabel.textContent = "Pronounce";
    }
    if (playAudio) {
        playAudio.classList.remove("speaking");
    }

    // Build Meanings markup
    const meanings = data.meanings || [];
    if (meanings.length === 0) {
        meaningsContainer.innerHTML = `
            <div class="state-box">
                <p class="state-desc">No definitions found for this entry.</p>
            </div>
        `;
        return;
    }

    let meaningsHtml = "";

    meanings.forEach((m) => {
        const pos = escapeHtml(m.partOfSpeech || "general");
        const defs = m.definitions || [];

        let defsHtml = "";
        defs.slice(0, 5).forEach((d, idx) => {
            const defText = escapeHtml(d.definition || "");
            const exampleText = d.example ? `<div class="def-example">"${escapeHtml(d.example)}"</div>` : "";

            defsHtml += `
                <li class="definition-item">
                    <span class="def-number">${idx + 1}</span>
                    <div class="def-body">
                        <span class="def-text">${defText}</span>
                        ${exampleText}
                    </div>
                </li>
            `;
        });

        // Synonyms & Antonyms for this meaning
        const synonyms = m.synonyms || [];
        const antonyms = m.antonyms || [];

        let synonymsHtml = "";
        if (synonyms.length > 0) {
            const synChips = synonyms.slice(0, 8).map(s =>
                `<button class="synonym-chip" data-search="${escapeHtml(s)}">${escapeHtml(s)}</button>`
            ).join("");
            synonymsHtml = `
                <div class="tag-group">
                    <span class="tag-group-title">SYNONYMS:</span>
                    ${synChips}
                </div>
            `;
        }

        let antonymsHtml = "";
        if (antonyms.length > 0) {
            const antChips = antonyms.slice(0, 8).map(a =>
                `<button class="synonym-chip" data-search="${escapeHtml(a)}" style="border-color: rgba(255,0,76,0.3); color:#ff7096; background: rgba(255,0,76,0.08);">${escapeHtml(a)}</button>`
            ).join("");
            antonymsHtml = `
                <div class="tag-group">
                    <span class="tag-group-title" style="color: #ff7096;">ANTONYMS:</span>
                    ${antChips}
                </div>
            `;
        }

        meaningsHtml += `
            <div class="meaning-block">
                <span class="pos-tag">${pos}</span>
                <ul class="definitions-list">
                    ${defsHtml}
                </ul>
                ${synonymsHtml}
                ${antonymsHtml}
            </div>
        `;
    });

    meaningsContainer.innerHTML = meaningsHtml;

    // Attach click listeners to all synonym/antonym chips
    meaningsContainer.querySelectorAll(".synonym-chip").forEach((btn) => {
        btn.addEventListener("click", () => {
            const targetWord = btn.getAttribute("data-search");
            if (targetWord) searchWord(targetWord);
        });
    });
}


/* =============================================================
   YOUNG FEMALE VOICE SYNTHESIS & PRONUNCIATION ENGINE
   ============================================================= */

let cachedYoungFemaleVoice = null;
let availableVoices = [];
window._activeSpeechUtterance = null; // Prevent Chromium GC mid-speech bug

function initSpeechVoices() {
    if (!('speechSynthesis' in window)) return;

    function updateVoices() {
        try {
            availableVoices = window.speechSynthesis.getVoices() || [];
            cachedYoungFemaleVoice = selectBestYoungFemaleVoice(availableVoices);
        } catch (e) {
            console.warn("Could not load voices:", e);
        }
    }

    updateVoices();
    if (window.speechSynthesis.onvoiceschanged !== undefined) {
        window.speechSynthesis.onvoiceschanged = updateVoices;
    }
    window.speechSynthesis.addEventListener('voiceschanged', updateVoices);
}
initSpeechVoices();

function selectBestYoungFemaleVoice(voices) {
    if (!voices || voices.length === 0) return null;

    // Priority ranking of crisp, young/natural female voices across all major platforms
    const preferredVoiceNames = [
        // Microsoft Natural/Neural Young & Female Voices (Windows / Edge)
        "microsoft ana online (natural)",
        "microsoft aria online (natural)",
        "microsoft jenny online (natural)",
        "microsoft maisie online (natural)",
        "microsoft sonia online (natural)",
        "microsoft natasha online (natural)",
        "microsoft clara online (natural)",
        "microsoft neerja online (natural)",

        // Google Voices (Chrome / Android / ChromeOS)
        "google us english",
        "google uk english female",

        // Apple / Safari / macOS / iOS (Young & natural female voices)
        "ava (premium)",
        "ava",
        "samantha",
        "allison",
        "victoria",
        "serena",
        "karen",
        "tessa",
        "moira",

        // Windows Desktop SAPI5 Voices
        "microsoft zira desktop",
        "microsoft zira",
        "microsoft eva",
        "microsoft hazel"
    ];

    const englishVoices = voices.filter(v => v.lang && v.lang.toLowerCase().startsWith("en"));
    const candidatePool = englishVoices.length > 0 ? englishVoices : voices;

    // 1. Check for specific preferred voice names in order
    for (const pref of preferredVoiceNames) {
        const match = candidatePool.find(v => v.name.toLowerCase().includes(pref));
        if (match) return match;
    }

    // 2. Check for any English voice whose name mentions female / woman / girl / natural
    const femaleMatch = candidatePool.find(v => {
        const n = v.name.toLowerCase();
        return n.includes("female") || n.includes("woman") || n.includes("girl") || n.includes("natural");
    });
    if (femaleMatch) return femaleMatch;

    // 3. Fallback: Any English voice (we will elevate pitch to 1.18 to ensure a bright, young female sound)
    if (englishVoices.length > 0) return englishVoices[0];

    return voices[0] || null;
}

function setSpeakingUI(isSpeaking) {
    if (playAudio) {
        if (isSpeaking) {
            playAudio.classList.add("speaking");
        } else {
            playAudio.classList.remove("speaking");
        }
    }
    if (audioLabel) {
        audioLabel.textContent = isSpeaking ? "Pronouncing…" : "Pronounce";
    }
}

function pronounceWord(customText) {
    const textToSpeak = (customText || currentSearchWord || (wordEl ? wordEl.textContent : "")).trim();
    if (!textToSpeak) return;

    if (!('speechSynthesis' in window)) {
        alert("Speech synthesis is not supported in this browser.");
        return;
    }

    try {
        // Chromium bug fix: resume if paused and cancel pending utterances
        if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
        }
        window.speechSynthesis.cancel();
    } catch (e) {
        console.warn("Speech synthesis reset error:", e);
    }

    // Refresh voices if not yet cached
    if (!cachedYoungFemaleVoice) {
        availableVoices = window.speechSynthesis.getVoices() || [];
        cachedYoungFemaleVoice = selectBestYoungFemaleVoice(availableVoices);
    }

    const utterance = new SpeechSynthesisUtterance(textToSpeak);

    if (cachedYoungFemaleVoice) {
        utterance.voice = cachedYoungFemaleVoice;
        utterance.lang = cachedYoungFemaleVoice.lang || "en-US";
    } else {
        utterance.lang = "en-US";
    }

    // Young female voice parameters:
    // Pitch: 1.18 yields a sweet, youthful, crystal-clear feminine timbre
    // Rate: 0.96 for clear, articulate lexical pronunciation
    utterance.pitch = 1.18;
    utterance.rate = 0.96;
    utterance.volume = 1.0;

    // Prevent garbage collection cutoff in Chromium
    window._activeSpeechUtterance = utterance;

    utterance.onstart = () => {
        setSpeakingUI(true);
    };

    utterance.onend = () => {
        setSpeakingUI(false);
        window._activeSpeechUtterance = null;
    };

    utterance.onerror = (err) => {
        console.warn("Speech error:", err);
        setSpeakingUI(false);
        window._activeSpeechUtterance = null;
    };

    // Execute with short timeout for browser audio engine stabilization
    setTimeout(() => {
        try {
            window.speechSynthesis.speak(utterance);
        } catch (err) {
            console.error("Speak failed:", err);
            setSpeakingUI(false);
        }
    }, 25);
}


/* =============================================================
   SEARCH TRIGGERS & EVENT LISTENERS
   ============================================================= */

if (playAudio) {
    playAudio.addEventListener("click", () => {
        pronounceWord();
    });
}

if (phoneticText) {
    phoneticText.addEventListener("click", () => {
        pronounceWord();
    });
}

if (searchBtn) {
    searchBtn.addEventListener("click", () => searchWord());
}

if (wordInput) {
    wordInput.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            event.preventDefault();
            searchWord();
        }
    });
}

// Quick tags click triggers
document.querySelectorAll(".chip").forEach((chip) => {
    chip.addEventListener("click", () => {
        const word = chip.getAttribute("data-word") || chip.textContent.trim();
        if (word) searchWord(word);
    });
});
