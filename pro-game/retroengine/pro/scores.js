// scores.js — Pro 3.0.0-rc2 local high scores.
// Stored on this device only. There is no online leaderboard: the free host disk resets,
// so a shared table would need a database later.
// Per save slot: best score and best time per chapter, most prisoners rescued, best full-campaign score.
// Overall Top 10: initials, date, difficulty, score.

const KEY = 'retroengine.pro.scores.v1';                        // device-local table

function blank() {                                             // empty score book
  return { slots: [{}, {}, {}], top: [] };                     // three slots, matching saves.js
}

function read() {                                              // load or start fresh
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null'); // stored book
    if (s && Array.isArray(s.slots) && Array.isArray(s.top)) return s;
  } catch (e) {}                                               // corrupt storage
  return blank();
}

function write(book) {                                         // save the book
  try { localStorage.setItem(KEY, JSON.stringify(book)); } catch (e) {}
}

function slotOf(book, i) {                                     // one slot's records
  const n = Math.max(0, Math.min(2, i | 0));                   // slots 0..2
  if (!book.slots[n]) book.slots[n] = {};                       // create
  const s = book.slots[n];                                     // alias
  if (!s.chapterScore) s.chapterScore = {};                    // slug -> best score
  if (!s.chapterTime) s.chapterTime = {};                      // slug -> best time seconds
  if (!s.prisoners) s.prisoners = {};                          // slug -> most rescued
  if (s.campaign == null) s.campaign = 0;                      // best full-campaign score
  return s;
}

export function installScores() {                              // score API for the campaign
  function recordChapter(slot, slug, run) {                    // call at chapter clear
    const book = read();                                       // current book
    const s = slotOf(book, slot);                              // this save slot
    const score = Math.max(0, Math.round(run.score || 0));     // chapter score
    const time = Math.max(0, run.time || 0);                   // seconds
    const rescued = Math.max(0, run.prisoners || 0);           // prisoners freed this chapter
    const prevScore = s.chapterScore[slug] || 0;               // previous best
    const prevTime = s.chapterTime[slug];                      // previous best time, if any
    const prevP = s.prisoners[slug] || 0;                      // previous rescue count
    const newScore = score > prevScore;                        // higher score wins
    const newTime = time > 0 && (prevTime == null || time < prevTime); // lower time wins
    const newP = rescued > prevP;                              // more rescues wins
    if (newScore) s.chapterScore[slug] = score;                // keep the best
    if (newTime) s.chapterTime[slug] = time;                   // keep the fastest
    if (newP) s.prisoners[slug] = rescued;                     // keep the most rescued
    write(book);                                               // persist
    const qualifies = book.top.length < 10 || score > (book.top[book.top.length - 1] || { score: 0 }).score; // Top 10 gate
    return { newScore, newTime, newPrisoners: newP, qualifiesTop: qualifies && score > 0, bestScore: s.chapterScore[slug], bestTime: s.chapterTime[slug] };
  }

  function recordCampaign(slot, score) {                       // call at the ending
    const book = read();                                       // current book
    const s = slotOf(book, slot);                              // this slot
    const n = Math.max(0, Math.round(score || 0));             // campaign total
    const beat = n > (s.campaign || 0);                        // new campaign best
    if (beat) s.campaign = n;                                  // store it
    write(book);                                               // persist
    const qualifies = book.top.length < 10 || n > (book.top[book.top.length - 1] || { score: 0 }).score;
    return { newCampaign: beat, qualifiesTop: qualifies && n > 0, best: s.campaign };
  }

  function addTop(entry) {                                     // initials prompt confirmed
    const name = String(entry.name || '').trim().slice(0, 12); // 3-12 chars enforced by the prompt
    if (name.length < 3) return read().top;                    // refuse a short name
    const book = read();                                       // current book
    book.top.push({                                            // one row
      name,                                                    // initials or short name
      score: Math.max(0, Math.round(entry.score || 0)),        // score
      date: entry.date || new Date().toISOString().slice(0, 10), // YYYY-MM-DD
      difficulty: String(entry.difficulty || 'normal'),        // easy / normal / hard
      kind: entry.kind || 'chapter'                            // chapter or campaign
    });
    book.top.sort((a, b) => b.score - a.score);                // highest first
    book.top = book.top.slice(0, 10);                          // Top 10 only
    write(book);                                               // persist
    return book.top;                                           // updated table
  }

  function table(slot) {                                       // High Scores screen data
    const book = read();                                       // current book
    return { slot: slotOf(book, slot), top: book.top.slice() }; // copy for display
  }

  window.PRO_SCORES = { recordChapter, recordCampaign, addTop, table }; // test hook
  return window.PRO_SCORES;                                    // campaign API
}
