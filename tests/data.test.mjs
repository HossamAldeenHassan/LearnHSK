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
  'sentences_hsk3.json': 401,
  'dialogues_hsk3.json': 473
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
  assert.match(sw, /learnhsk-v2026-12-19-pauses1/);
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
  assert.equal(Object.keys(gr).length, 45, 'expected 45 grammar lessons');
  for (let lv = 1; lv <= 3; lv++) {
    for (let n = 1; n <= 15; n++) {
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
  for (const marker of ['finalizePracticeAnswer','if (session.answered) return','window.hskkScore','__micError','__audioDiagnosis','hz-sentence','story-progress','version: 4.1','Preserve progress by hanzi']) {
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
      assert.ok(st.lines.length >= 4, st.title);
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

test('dialogue pauses toggle saved and rendered', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /learnhsk_pauses/);
  assert.match(html, /togglePauses/);
  assert.match(html, /إظهار الوقفات/);
  assert.ok(!html.includes('⏸'), 'big pause icon must not return');
  assert.ok(html.includes('昨天/北京的天气/怎么样？'));
});

test('pause slashes inside sentences from source or linguistic chunks', () => {
  const files = ['dialogues.json','sentences.json','dialogues_hsk2.json','sentences_hsk2.json','dialogues_hsk3.json','sentences_hsk3.json'];
  let src = 0, ling = 0;
  for (const name of files) {
    for (const it of readJson(name)) {
      assert.ok(typeof it.pauses === 'string' && it.pauses.length, `${name}:${it.id} pauses`);
      assert.equal(it.pauses.replaceAll('/', ''), it.hanzi, `${name}:${it.id} pauses reconstruct hanzi`);
      assert.ok(!it.pauses.endsWith('/'), `${name}:${it.id} no trailing slash`);
      if (it.pauses_src) src++; else ling++;
    }
  }
  assert.ok(src >= 800, `source pauses ${src}`);
  assert.ok(ling > 0, 'linguistic pauses counted');
  const d1 = readJson('dialogues.json');
  const ex = d1.find(x => x.hanzi === '昨天北京的天气怎么样？');
  assert.equal(ex.lesson, 12);
  assert.equal(ex.pauses, '昨天/北京的天气/怎么样？');
  assert.equal(ex.pauses_src, true);
  assert.ok(ex.pauses_pinyin.includes('/'), 'pinyin pauses');
});

test('drawing undo removes last stroke step by step', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /_canvasHistory\.push/);
  assert.match(html, /undoStrokeBtn/);
  assert.match(html, /updateUndoBtn/);
});
