import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(root, 'data', name), 'utf8'));

const datasets = {
  'vocab.json': 180,
  'sentences.json': 194,
  'dialogues.json': 164,
  'vocab_hsk2.json': 174,
  'sentences_hsk2.json': 187,
  'dialogues_hsk2.json': 304,
  'vocab_hsk3.json': 341,
  'sentences_hsk3.json': 341,
  'dialogues_hsk3.json': 445
};

for (const [name, expected] of Object.entries(datasets)) {
  test(`${name} is complete and well formed`, () => {
    const items = readJson(name);
    assert.equal(items.length, expected);
    assert.equal(new Set(items.map((x) => x.id)).size, items.length, 'duplicate ids');
    for (const item of items) {
      assert.ok(item.lesson >= 1 && item.lesson <= (name.includes('hsk3') ? 20 : 15), `bad lesson ${item.id}`);
      for (const field of ['hanzi', 'pinyin', 'arabic']) {
        assert.ok(String(item[field] || '').trim(), `missing ${field} in ${name}:${item.id}`);
      }
    }
    const lessons = new Set(items.map((x) => x.lesson));
    assert.equal(lessons.size, name.includes('hsk3') ? 20 : 15, 'all lessons represented');
  });
}

test('index has grammar guides for all 30 lessons and no emoji icons', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const guides = [...html.matchAll(/\{\s*"level":\s*([12]),\s*"lesson":\s*(\d+)/g)]
    .map((m) => `${m[1]}-${m[2]}`);
  const legacy = [...html.matchAll(/level:\s*([12]),\s*\n\s*lesson:\s*(\d+)/g)]
    .map((m) => `${m[1]}-${m[2]}`);
  assert.ok(new Set([...guides, ...legacy]).size >= 30);
  assert.doesNotMatch(html, /[\u{1F000}-\u{1FAFF}]/u);
  assert.match(html, /dialogues_hsk2\.json/);
  assert.match(html, /normalizeSearchText/);
  assert.match(html, /exportProgress/);
});

test('offline shell files exist', () => {
  for (const name of ['sw.js', 'manifest.webmanifest', 'icon.svg']) {
    assert.ok(fs.statSync(path.join(root, name)).size > 0, name);
  }
});

test('restructured navigation: separate levels, lessons, chat, notes, settings', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const marker of ['portalView','levelView','lessonView','chatView','notesView','settingsView','enterLevel','openLesson','startChat','chatMic','learnhsk_level','learnhsk_notes','learnhsk_reminder_on']) {
    assert.match(html, new RegExp(marker), marker);
  }
  assert.match(html, /enterLevel\(3\)/);
});

test('topics track beside sequential lessons', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const marker of ['topicsView','topicView','showTopics','openTopic','learnhsk_topics','topicCumulativePool','startTopicRetention','المجالات والمواضيع','التحيات والتعارف','الطقس والفصول']) {
    assert.match(html, new RegExp(marker), marker);
  }
});

test('hellochinese patterns: path, mastery, practice hub, stories, hskk', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const marker of ['bottom-nav','path-node','learnhsk_favorites','practiceView','storiesLibView','overviewView','hskkView','learnhsk_hide_learned','topicParts','correctSentence','dailyPlan','التفاعلات اليومية','الثقافة والعادات']) {
    assert.match(html, new RegExp(marker), marker);
  }
});

test('data search instead of AI teacher; no native-video/OCR promises', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const marker of ['ابحث واسأل من البيانات','نتائج من بيانات LearnHSK','webSearch','en.wiktionary.org','api.tatoeba.org','اختبار الميكروفون والصوت على هاتفك']) {
    assert.match(html, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), marker);
  }
  assert.doesNotMatch(html, /اسأل المعلم|كلام المعلم|حوارات المعلم|أدوات المعلم|ناطقين|OCR|HSK4/);
});

test('stroke order data subset, listening bank, mnemonics, reminder', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const marker of ['strokeTrainer','animateStrokes','startStrokeQuiz','judgeStroke','Arphic Public License','showListeningBank','listeningPool','وسيلة تذكّر من عندنا','enableReminderNotifications','بنك الاستماع']) {
    assert.match(html, new RegExp(marker), marker);
  }
  let total = 0;
  for (const lv of [1, 2, 3]) {
    const data = readJson(`strokes${lv}.json`);
    const chars = Object.keys(data);
    assert.ok(chars.length > 100, `strokes${lv} subset`);
    total += chars.length;
    for (const ch of chars.slice(0, 20)) {
      assert.equal(data[ch].s.length, data[ch].m.length, `${ch} strokes/medians`);
      assert.ok(data[ch].s.length >= 1);
    }
  }
  assert.equal(total, 655, 'all HSK1-3 data characters covered');
  assert.ok(fs.statSync(path.join(root, 'ARPHICPL.txt')).size > 1000, 'license text shipped');
});

test('all 9 JSON datasets are free of replacement/Ethiopic OCR garbage and key HSK3 shifts are fixed', () => {
  for (const name of Object.keys(datasets)) {
    const raw = fs.readFileSync(path.join(root, 'data', name), 'utf8');
    assert.doesNotMatch(raw, /\uFFFD|[\u1200-\u137F]/, `corrupted char in ${name}`);
  }
  const v2 = readJson('vocab_hsk2.json');
  const v2Long = v2.find((x) => x.id === 54);
  const v2Grow = v2.find((x) => x.id === 154);
  assert.notEqual(v2Long.arabic, v2Grow.arabic);
  const v3 = readJson('vocab_hsk3.json');
  assert.equal(v3.length, 341);
  assert.equal(v3.find((x) => x.hanzi === '菜单').arabic, 'قائمة الطعام');
  assert.equal(v3.find((x) => x.hanzi === '中文').arabic, 'اللغة الصينية');
});

test('audit fixes: CSP, DOMParser stripHtml, real accuracy default, full backup, safe badges & SW navigate-only fallback', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.match(html, /http-equiv="Content-Security-Policy"/);
  assert.match(html, /new DOMParser\(\)\.parseFromString/);
  assert.match(html, /id="statAccuracy">لم تبدأ</);
  assert.match(html, /if\(!el\|\|!el\.dataset\|\|!el\.dataset\.ls\)return;/);
  assert.match(html, /BACKUP_EXTRA_KEYS/);
  assert.match(html, /learnhsk_lessons/);
  assert.match(html, /learnhsk_topics/);
  assert.match(html, /learnhsk_favorites/);
  assert.match(html, /learnhsk_reminder_on/);
  assert.match(html, /<option value="3">HSK 3 فقط<\/option>/);
  assert.match(html, /aria-label="استمع للنطق"/);
  assert.match(sw, /mode === 'navigate'/);
  assert.match(sw, /status: 504/);
  assert.match(sw, /learnhsk-v2026-12-21-backup1-rel1/);
});

test('redesign v2: 17 unique domain motifs, fused living UI shell, zero emoji icons', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /id="learnhsk-design-v2"/);
  assert.match(html, /id="learnhsk-ui-v2"/);
  assert.match(html, /window\.DOMAIN_DESIGN\s*=\s*DOMAIN_DESIGN/);
  const domainIds = ['greetings','family','travel','daily','sport','weather','food','shopping','time','study','health','places','feelings','everyday','workplace','culture','relationships'];
  for (const id of domainIds) {
    assert.match(html, new RegExp(`\\b${id}\\s*:\\s*\\{\\s*c:'#[0-9A-Fa-f]{6}'`), `missing domain design for ${id}`);
  }
  assert.doesNotMatch(html, /[\u{1F000}-\u{1FAFF}]/u);
});

test('grammar v3: all 45 HSK1-3 lessons and 17 domains have visual formula, rules, pinyin examples, and watch-out notes', async () => {
  const vm = await import('node:vm');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /id="learnhsk-grammar-v3"/);
  assert.match(html, /id="learnhsk-grammar-data-v3"/);
  const m = html.match(/<script id="learnhsk-grammar-data-v3">([\s\S]*?)<\/script>/);
  assert.ok(m, 'grammar data script missing');
  const ctx = { window: {} };
  vm.default.runInNewContext(m[1], ctx);
  const gr = ctx.window.GRAMMAR_RICH;
  const df = ctx.window.DOMAIN_GRAMMAR_FORMULAS;
  assert.equal(Object.keys(gr).length, 50, 'expected 50 grammar lessons (HSK3 has 20)');
  for (let lv = 1; lv <= 3; lv++) {
    for (let n = 1; n <= (lv === 3 ? 20 : 15); n++) {
      const e = gr[`${lv}-${n}`];
      assert.ok(e && e.title, `missing title ${lv}-${n}`);
      assert.ok(Array.isArray(e.formula) && e.formula.length >= 2, `missing formula ${lv}-${n}`);
      assert.ok(Array.isArray(e.rules) && e.rules.length >= 2, `missing rules ${lv}-${n}`);
      assert.ok(Array.isArray(e.examples) && e.examples.length >= 2, `missing examples ${lv}-${n}`);
      for (const ex of e.examples) {
        assert.ok(ex.hanzi && ex.pinyin && ex.arabic, `incomplete example ${lv}-${n}`);
      }
      assert.ok(e.watchOut && e.watchOut.wrong && e.watchOut.right && e.watchOut.note, `missing watchOut ${lv}-${n}`);
    }
  }
  const domainIds = ['greetings','family','travel','daily','sport','weather','food','shopping','time','study','health','places','feelings','everyday','workplace','culture','relationships'];
  assert.equal(Object.keys(df).length, 17, 'expected 17 domain formulas');
  for (const id of domainIds) {
    assert.ok(df[id] && df[id].formula.length >= 2 && df[id].rules.length >= 2 && df[id].watchOut, `incomplete domain grammar ${id}`);
  }
});

test('lesson content integration: every lesson and every word has a sentence', () => {
  const core = readJson('core.json');
  assert.equal(core.attribution, undefined);
  assert.equal(core.levels['1'].texts.length, 45);
  assert.equal(core.levels['2'].texts.length, 60);
  assert.equal(core.levels['3'].texts.length, 80);
  assert.equal(core.levels['1'].grammar.length, 42);
  assert.equal(core.levels['2'].grammar.length, 44);
  assert.equal(core.levels['3'].grammar.length, 45);
  assert.equal(core.levels['3'].proverbs.length, 20);
  assert.equal(core.levels['3'].collocations.length, 100);
  for (const [vocabName, sentName] of [['vocab.json','sentences.json'],['vocab_hsk2.json','sentences_hsk2.json'],['vocab_hsk3.json','sentences_hsk3.json']]) {
    const vocab = readJson(vocabName);
    const sents = readJson(sentName);
    const covered = new Set(sents.map((x) => x.keyword_id));
    for (const w of vocab) assert.ok(covered.has(w.id), `${vocabName} word without sentence: ${w.hanzi}`);
  }
});

test('audit behaviour guards are present in code', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const marker of ['finalizePracticeAnswer','if (session.answered) return','window.hskkScore','__micError','__audioDiagnosis','hz-sentence','story-progress','version: 4.2','Preserve progress by hanzi']) {
    assert.match(html, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), marker);
  }
  assert.doesNotMatch(html, /raw\.githubusercontent\.com/);
});

test('training setup chooses level/lessons/content/mode/count before starting', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const marker of ['trainSetupHtml','startTrainSetup','toggleTrainLesson','setTrainMixed','setTrainContent','learnhsk_train_setup','عايز تتدرب على إيه؟','كلمات وجمل وحوارات وقواعد','ابدأ التدريب']) {
    assert.match(html, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), marker);
  }
});

test('no person names or core/addition badges anywhere in UI', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.equal((html.match(/Seny|El-nagar|حسام/g) || []).length, 0);
  assert.doesNotMatch(html, /إضافة LearnHSK|أساسي ·/);
  assert.doesNotMatch(html, /مصادر المحتوى/);
});

test('arabic clean: no garbled extraction, no english in pinyin, no hidden attribution', () => {
  const garble = /هذح|حأست|أستايع|روبيل|حسك|الشء|المايض|اجلنوب|ذكل|يعين|رشاء|كرايس|الأمجل|أأكل|\(num-m\)|This year is|82304155/;
  for (const name of [...Object.keys(datasets), 'core.json']) {
    const raw = fs.readFileSync(path.join(root, 'data', name), 'utf8');
    assert.doesNotMatch(raw, garble, `garbled arabic/pinyin in ${name}`);
    assert.doesNotMatch(raw, /Seny|El-nagar|حسام|"source"\s*:/, `hidden attribution in ${name}`);
  }
  const sents = readJson('sentences.json');
  const year = sents.find((x) => x.hanzi.includes('二〇二五'));
  assert.equal(year.arabic, 'هذا العام هو 2025.');
  assert.doesNotMatch(year.pinyin, /This/);
  const dlgs = readJson('dialogues.json');
  assert.equal(dlgs.find((x) => x.hanzi === '她今年四岁了。').arabic, 'عمرها أربع سنوات هذا العام.');
  assert.equal(dlgs.find((x) => x.hanzi === '她今年50 岁了。').arabic, 'عمرها 50 عامًا هذا العام.');
});

test('stories: 45 total, balanced difficulty, recombined lines, working filter setter', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /window\.setStoryDiff/);
  assert.doesNotMatch(html, /onclick="storyDiff=/);
  const m = html.match(/var STORIES=\[([\s\S]*?)\n\];/);
  assert.ok(m, 'STORIES block');
  const stories = Function('return [' + m[1] + ']')();
  assert.equal(stories.length, 45);
  for (const lv of [1, 2, 3]) {
    const mine = stories.filter((x) => x.level === lv);
    assert.equal(mine.length, 15, `HSK${lv} stories`);
    for (const d of ['easy', 'medium', 'hard']) assert.equal(mine.filter((x) => x.diff === d).length, 5, `HSK${lv} ${d}`);
    for (const st of mine) {
      assert.ok(st.lines.length >= 8, st.title);
      assert.ok(st.opts.length >= 3 && st.a >= 0 && st.a < st.opts.length, st.title);
    }
  }
  const sentenceHanzi = new Set();
  for (const name of ['sentences.json','sentences_hsk2.json','sentences_hsk3.json','dialogues.json','dialogues_hsk2.json','dialogues_hsk3.json'])
    for (const x of readJson(name)) sentenceHanzi.add(x.hanzi.trim());
  const extra = stories.slice(27);
  const copies = extra.flatMap((s) => s.lines).filter((l) => sentenceHanzi.has(l[0].trim()));
  assert.equal(copies.length, 0, 'new story lines must be recombined, not copied');
});

test('practice hub split into short sections; no duplicate texts tab; router back/refresh', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const marker of ['showPracticeSection','practiceHubHtml','إعداد تدريب','مهارات','استماع','رموز','محادثة','تقدم','learnhsk-router','pushState','popstate','learnhsk_route']) {
    assert.match(html, new RegExp(marker), marker);
  }
  assert.doesNotMatch(html, /\['core','نصوص الدرس'\]/);
  assert.doesNotMatch(html, /coreTextsHtml/);
});

test('no duplicate consecutive dialogue/sentence cards in display', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /prevKey/);
  for (const name of ['dialogues.json','dialogues_hsk2.json','dialogues_hsk3.json']) {
    const d = readJson(name);
    for (let i = 1; i < d.length; i++) {
      assert.ok(!(d[i].lesson === d[i-1].lesson && d[i].speaker === d[i-1].speaker && d[i].hanzi === d[i-1].hanzi),
        `consecutive duplicate dialogue card ${name}:${d[i].id}`);
    }
  }
});

test('dialogues grouped collapsible with saved completion', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /dlg-group/);
  assert.match(html, /learnhsk_dialogue_done/);
  assert.match(html, /toggleDialogueDone/);
  assert.match(html, /__routerPush/);
});

test('pauses cancelled: no toggle, no slash data, natural sentences', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /learnhsk_pauses|togglePauses|إظهار الوقفات|إخفاء الوقفات/);
  assert.ok(!html.includes('⏸'), 'big pause icon must not return');
  for (const name of [...Object.keys(datasets), 'core.json']) {
    const raw = fs.readFileSync(path.join(root, 'data', name), 'utf8');
    assert.doesNotMatch(raw, /"pauses"|"pauses_pinyin"|"pauses_src"|"pause"\s*:/, `pause data in ${name}`);
  }
  const d1 = readJson('dialogues.json');
  assert.equal(d1.find(x => x.lesson === 12 && x.hanzi.includes('北京的天气')).hanzi, '昨天北京的天气怎么样？');
});

test('direct domains: lesson words and keyword sentences only, no parts/grammar/dialogue', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const m = html.match(/<script id="learnhsk-direct-domains">([\s\S]*?)<\/script>/);
  assert.ok(m, 'direct domain layer');
  const layer = m[1];
  for (const marker of ['درس مجال مباشر','موجودة في HSK','الدرس الكامل','keyword_id','setDirectDomainQuery','setDirectDomainLevel','trainTopic','startTopicRetention','شرح التركيب']) {
    assert.ok(layer.includes(marker), marker);
  }
  assert.doesNotMatch(layer, /t\.phrases|t\.dialogue|t\.pattern|t\.story|<strong>أجزاء المجال مرتبة<\/strong>|>قواعد المجال<|>حوار المجال</);
  assert.match(html, /window\.showTopicGrammar=function\(\)\{renderDirect\(false\);\}/);
  // every domain word list entry exists in vocab (no ghost words)
  const vocab = new Set();
  for (const name of ['vocab.json','vocab_hsk2.json','vocab_hsk3.json'])
    for (const w of readJson(name)) vocab.add(w.hanzi);
  for (const ghost of ['出发','每天','赢','输','队','球','累','黄','上面','北','好看','麻烦','报告','家人'])
    assert.ok(!vocab.has(ghost) && !html.includes(`'${ghost}',`), `ghost domain word ${ghost}`);
});

test('arabic translation everywhere: sentences, core, collocations, stories', () => {
  const core = readJson('core.json');
  for (const lv of Object.values(core.levels)) {
    for (const item of [...lv.texts, ...lv.grammar])
      for (const e of (item.lines || item.examples || []))
        assert.ok(String(e.arabic || '').trim(), `core arabic missing: ${e.hanzi}`);
    for (const p of (lv.proverbs || [])) assert.ok(String(p.arabic || '').trim(), 'proverb arabic');
  }
  const cols = core.levels['3'].collocations;
  assert.equal(cols.length, 100);
  let ex = 0;
  for (const c of cols) for (const e of c.examples) { ex++; assert.ok(String(e.arabic || '').trim(), `collocation arabic: ${e.hanzi}`); }
  assert.equal(ex, 400);
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /إظهار البينيين والمعنى|إخفاء البينيين والمعنى/);
  const sm = html.match(/var STORIES=\[([\s\S]*?)\n\];/);
  const stories = Function('return [' + sm[1] + ']')();
  for (const st of stories) for (const l of st.lines)
    assert.ok(String(l[2] || '').trim(), `story arabic: ${st.title} ${l[0]}`);
  // truncated HSK3 text repaired by merging its split second line
  const s3 = readJson('sentences_hsk3.json');
  const repaired = readJson('dialogues_hsk3.json').find(x => x.hanzi.includes('年轻人遇到难题'));
  assert.ok(repaired.hanzi.includes('年轻人遇到难题'), 'truncated sentence repaired');
  assert.ok(readJson('dialogues_hsk3.json').some(x => x.hanzi === '不过，我们一定要相信，多么难的问题，都会被解决的。' && x.arabic.includes('ستُحل')));
});

test('no google fonts; search ranking and dictionary favourite present', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /fonts\.googleapis\.com|fonts\.gstatic\.com/);
  assert.match(html, /const rank = x =>/);
  assert.match(html, /toggleFavorite\('\$\{item\.uid\}'/);
});

test('drawing undo removes last stroke step by step', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /_canvasHistory\.push/);
  assert.match(html, /undoStrokeBtn/);
  assert.match(html, /updateUndoBtn/);
});


test('HSK3 sentences: one short unique sentence per word, no future multi-char vocab, narrative split', () => {
  const vocab = readJson('vocab_hsk3.json');
  const sents = readJson('sentences_hsk3.json');
  const byId = new Map(vocab.map((w) => [w.id, w]));
  const keyword = sents.filter((x) => x.keyword_id);
  assert.equal(keyword.length, 341);
  assert.equal(sents.length, 341, 'HSK3 lesson sentences equal lesson words, no extra sentence cards');
  for (let lesson = 1; lesson <= 20; lesson++) assert.equal(sents.filter((x) => x.lesson === lesson).length, vocab.filter((x) => x.lesson === lesson).length, `lesson ${lesson} sentences = words`);
  assert.equal(new Set(keyword.map((x) => x.keyword_id)).size, 341);
  assert.equal(new Set(keyword.map((x) => x.hanzi)).size, 341, 'keyword sentences must be unique, not repeated dialogue lines');
  for (const s of keyword) {
    const w = byId.get(s.keyword_id);
    assert.ok(w, `unknown keyword ${s.keyword_id}`);
    assert.equal(s.lesson, w.lesson);
    assert.ok(s.hanzi.length <= 24, `sentence too long for ${w.hanzi}: ${s.hanzi}`);
    assert.ok(String(s.arabic || '').trim(), `arabic missing ${w.hanzi}`);
    assert.doesNotMatch(s.hanzi + s.pinyin, /\//, `pause slash returned ${s.hanzi}`);
    const target = w.hanzi.replace(/……/g, '');
    if (!w.hanzi.includes('……')) assert.ok(s.hanzi.includes(w.hanzi), `target absent ${w.hanzi}: ${s.hanzi}`);
    for (const v of vocab) {
      if (v.lesson > s.lesson && v.hanzi.length >= 2 && !target.includes(v.hanzi)) {
        assert.ok(!s.hanzi.includes(v.hanzi), `future vocab L${v.lesson}:${v.hanzi} in L${s.lesson} sentence for ${w.hanzi}: ${s.hanzi}`);
      }
    }
  }
  const core = readJson('core.json');
  const texts = core.levels['3'].texts;
  assert.equal(texts.length, 80);
  assert.equal(texts.reduce((n, t) => n + t.lines.length, 0), 445, 'HSK3 narrative texts split into sentences');
  for (const t of texts) for (const l of t.lines) assert.ok(l.hanzi.length <= 85, `narrative card too long L${t.lesson}: ${l.hanzi}`);
  const dlg = readJson('dialogues_hsk3.json');
  assert.ok(!dlg.some((x) => x.speaker === '定要相信'), 'malformed lesson 20 duplicate removed');
  assert.equal(dlg.length, 445, 'HSK3 dialogues are exactly the 80 guide texts, split into lines');
  assert.ok(dlg.every((x) => x.dialogue >= 1 && x.dialogue <= 4), 'no invented extra dialogue lines');
  assert.ok(dlg.some((x) => x.lesson === 20 && x.hanzi === '不过，我们一定要相信，多么难的问题，都会被解决的。'));
});


test('chat redesign: comfortable bubbles, word chips, compact choices, clear input', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const marker of ['chat-shell', 'word-chips', 'chatNewWords', 'chat-choices', 'chat-choice', 'chat-input-row', 'send-btn', 'كلمات الدرس في هذه المحادثة', 'دورك الآن — اختر ردّك']) {
    assert.ok(html.includes(marker), `chat marker missing: ${marker}`);
  }
  assert.doesNotMatch(html, /دورك الآن — اختر ردّك أو اكتبه/, 'giant oval choices removed');
});


test('word card: action grid, situation, ready phrase, honest mnemonic', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const marker of ['study-actions', 'studyUseCard', 'studySituation', 'studyPhraseHz', 'markStudyDifficult', 'فين تسمعها؟', 'عبارة جاهزة من جمل الدرس', 'وسيلة تذكّر صادقة', 'علّمها صعبة', 'خطوات الكتابة']) {
    assert.ok(html.includes(marker), `word card marker missing: ${marker}`);
  }
  assert.doesNotMatch(html, /بتسمعينها|ارسميها|علّميها/, 'no feminine address copied');
});


test('writing screen: independent, fixed board, real progress, fonts, check', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const marker of ['writingScreen', 'openWritingScreen', 'wrCanvas', 'touch-action:none', 'صحّح رسمي', 'الرمز الصح', 'setWritingFont', 'writingUndo', 'writingNav', 'كلمة ']) {
    assert.ok(html.includes(marker), `writing marker missing: ${marker}`);
  }
});


test('bundled offline data: native asset loader, chat waits and syncs lesson, strokes precached', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  for (const marker of ['__learnhskLoadJson', 'LearnHSKNative', 'readAsset', '__learnhskDataReady', '__learnhskDataLoaded', 'curLesson=lesson', 'إعادة المحاولة']) {
    assert.ok(html.includes(marker), `offline marker missing: ${marker}`);
  }
  assert.doesNotMatch(html, /اكتمال التحميل|أول مرة تحتاج اتصال|بعد أول تحميل ناجح/, 'no false loading message without a download path');
  for (const lv of [1, 2, 3]) assert.ok(sw.includes(`./data/strokes${lv}.json`), `strokes${lv} precached for offline website use`);
  // Conversation data exists for the exact reported cases.
  const d1 = readJson('dialogues.json');
  assert.ok(d1.filter((x) => x.lesson === 1).length >= 2, 'HSK1 lesson 1 chat lines');
  assert.ok(d1.filter((x) => x.lesson === 3).length >= 2, 'HSK1 lesson 3 chat lines');
  const d3 = readJson('dialogues_hsk3.json');
  for (let n = 1; n <= 20; n++) assert.ok(d3.filter((x) => x.lesson === n).length >= 2, `HSK3 lesson ${n} chat lines`);
  const strokes1 = readJson('strokes1.json');
  assert.ok(strokes1['你'] && strokes1['你'].s.length >= 1, 'stroke data for 你 bundled');
  assert.equal(strokes1['你'].s.length, strokes1['你'].m.length, '你 strokes/medians aligned');
});

test('general writing board page: pick word or free write, recognise, steps, attempts, route', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  for (const marker of ['boardView', 'السبورة العامة', 'showBoard', 'boardSetMode', 'boardSetLevel', 'boardSetLesson', 'boardSetWord', 'boardUseFree', 'boardRecognize', 'boardCheck', 'boardSteps', 'boardUndo', 'boardClear', 'boardToggleGhost', 'learnhsk_board_attempts', 'learnhsk_board_state', "v==='boardView'", 'bdNavBtn', 'تعرّف شكلي تقريبي']) {
    assert.ok(html.includes(marker), `board marker missing: ${marker}`);
  }
  assert.ok(sw.includes('backup1'), 'service worker cache bumped');
});

test('responsive three screens: mobile tablet PC breakpoints and layouts', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const marker of ['learnhsk-responsive-3screens','@media(max-width:640px)','@media(min-width:641px) and (max-width:1024px)','@media(min-width:1025px)','grid-template-columns:repeat(6,minmax(0,1fr))','Side rail navigation on PC','#boardView.active{display:grid']) {
    assert.ok(html.includes(marker), `responsive marker missing: ${marker}`);
  }
});

test('zh voice help: detection, platform steps, licensed recording fallback', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  for (const marker of ['learnhsk-zh-voice-help','__showZhVoiceHelp','__zhVoiceSteps','لا يوجد صوت صيني ظاهر على هذا الجهاز','إخراج تحويل النص إلى كلام','الصينية المبسطة','Microsoft Edge','المحتوى المنطوق','__playWiktionaryRecording','Wikimedia Commons','upload.wikimedia.org','اختبر الصوت الآن']) {
    assert.ok(html.includes(marker), `voice marker missing: ${marker}`);
  }
  assert.ok(sw.includes('backup1'), 'service worker cache bumped for voice help');
});


test('mic recognition: shared starter, webview guidance, deduped chat choices', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  for (const marker of ['learnhsk-mic-recognition','__startRecognition','__recognitionUnavailable','المتصفح الداخلي داخل التطبيق (WebView)','Samsung Internet','getUserMedia','language-not-supported',"begin('zh')",'chat choices deduped by normalized hanzi','seenChoice[normZh(exp.hanzi)]=1']) {
    assert.ok(html.includes(marker), `mic marker missing: ${marker}`);
  }
  // All four mic entry points go through the shared starter, zh-CN for Chinese.
  assert.equal((html.match(/__startRecognition\('zh-CN'/g) || []).length, 3, 'chat/pron/hskk use zh-CN');
  assert.equal((html.match(/__startRecognition\('ar-EG'/g) || []).length, 1, 'ask uses ar-EG');
  assert.doesNotMatch(html, /التعرف الصوتي غير متاح في هذا المتصفح؛ اكتب ردّك/, 'old dead-end message gone');
  // The reported duplicate is real in data: lesson 1 has 你好！ more than once,
  // so dedupe by normalized hanzi is required, not cosmetic.
  const d1 = readJson('dialogues.json').filter((x) => x.lesson === 1);
  const norm = (x) => x.hanzi.replace(/[\s，。！？、,.!?]/g, '');
  assert.ok(d1.filter((x) => norm(x) === '你好').length >= 2, 'duplicate 你好 lines exist in lesson 1 data');
  assert.ok(sw.includes('backup1'), 'service worker cache bumped for mic fix');
});


test('backup completeness: every stored key except transient route is exported', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const listMatch = html.match(/const BACKUP_EXTRA_KEYS = \[([^\]]+)\]/);
  assert.ok(listMatch, 'BACKUP_EXTRA_KEYS list present');
  const backed = new Set([...listMatch[1].matchAll(/'(learnhsk_[a-z0-9_]+)'/g)].map((m) => m[1]));
  for (const k of ['learnhsk_dialogue_done','learnhsk_train_setup','learnhsk_board_attempts','learnhsk_board_state']) {
    assert.ok(backed.has(k), `backup missing new-feature key: ${k}`);
  }
  // Guard: any learnhsk_* localStorage key used in code must be backed up,
  // except progress itself (exported separately), the transient route,
  // and the lb_best_ prefix family (collected dynamically).
  const used = new Set([...html.matchAll(/learnhsk_[a-z0-9_]+/g)].map((m) => m[0]));
  const exempt = new Set(['learnhsk_progress_v3','learnhsk_route','learnhsk_lb_best_']);
  for (const k of used) {
    if (exempt.has(k)) continue;
    assert.ok(backed.has(k), `stored key not in backup: ${k}`);
  }
  assert.ok(html.includes('version: 4.2'), 'backup format version bumped');
  assert.ok(sw.includes('backup1'), 'service worker cache bumped for backup fix');
});

test('release workflow and Android URL scheme hardening', () => {
  const wf = fs.readFileSync(path.join(root, '.github/workflows/build-apk.yml'), 'utf8');
  assert.ok(wf.includes('contents: write'), 'workflow can publish GitHub releases');
  assert.ok(wf.includes('--prerelease'), 'debug build publishes honest prerelease');
  assert.ok(wf.includes('KEYSTORE_BASE64') && wf.includes('KEYSTORE_PASSWORD') && wf.includes('KEY_ALIAS') && wf.includes('KEY_PASSWORD'), 'all 4 signing secrets checked');
  const mainJava = fs.readFileSync(path.join(root, 'android/src/io/github/hossamaldeenhassan/learnhsk/MainActivity.java'), 'utf8');
  assert.ok(mainJava.includes('!"http".equals(scheme) && !"https".equals(scheme)'), 'external intents restricted to http/https');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(!html.includes('172 جملة تطبيقية'), 'outdated HSK2 172 subtitle removed');
  assert.ok(!html.includes('من المستويين'), 'mixed-level label updated to 3 levels');
});
