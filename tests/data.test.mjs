import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(root, 'data', name), 'utf8'));

const datasets = {
  'vocab.json': 180,
  'sentences.json': 178,
  'dialogues.json': 148,
  'vocab_hsk2.json': 174,
  'sentences_hsk2.json': 172,
  'dialogues_hsk2.json': 60,
  'vocab_hsk3.json': 300,
  'sentences_hsk3.json': 60,
  'dialogues_hsk3.json': 64
};

for (const [name, expected] of Object.entries(datasets)) {
  test(`${name} is complete and well formed`, () => {
    const items = readJson(name);
    assert.equal(items.length, expected);
    assert.equal(new Set(items.map((x) => x.id)).size, items.length, 'duplicate ids');
    for (const item of items) {
      assert.ok(item.lesson >= 1 && item.lesson <= 15, `bad lesson ${item.id}`);
      for (const field of ['hanzi', 'pinyin', 'arabic']) {
        assert.ok(String(item[field] || '').trim(), `missing ${field} in ${name}:${item.id}`);
      }
    }
    const lessons = new Set(items.map((x) => x.lesson));
    assert.equal(lessons.size, 15, 'all 15 lessons represented');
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
