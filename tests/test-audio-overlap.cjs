// =====================================================================
//  test-audio-overlap.cjs
//  ─────────────────────
//  Verifies that the audio engine in mc_exercises_1.html (and any
//  page built from zine-template.html) does NOT let simultaneous
//  playbacks stack on top of each other.
//
//  Strategy
//  ────────
//  Synth tracks every active oscillator in a Set. We expose
//  window.__synth.getActiveCount() = activeOscs.size + (drone?1:0).
//  Each note() call creates 2 oscillators (sine + triangle).
//  A chord sequence of 8 notes ≈ 16 oscillators at any peak moment.
//
//  For each scenario we read the count, then read it again after a
//  competing click, and assert that the count did NOT double.
//
//  Run:
//    node tests/test-audio-overlap.cjs
// =====================================================================

const puppeteer = require('puppeteer-core');
const path = require('path');

const DIR = path.resolve(process.env.HOME, 'Documents/apps/music aps');
const PAGE = 'file://' + path.join(DIR, 'mc_exercises_1.html');

const HEADLESS = process.env.HEAD !== '1';
const CHROME   = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: HEADLESS ? 'new' : false,
    args: ['--autoplay-policy=no-user-gesture-required', '--no-sandbox'],
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });

  await page.goto(PAGE, { waitUntil: 'load' });
  await sleep(400);

  // Prime audio (simulated user gesture)
  await page.click('body');
  await sleep(200);

  // Sanity: the engine must be exposed
  const engineOk = await page.evaluate(() => typeof window.__synth?.getActiveCount === 'function');
  if (!engineOk) {
    console.error('FATAL: window.__synth is not exposed. The panic-button wiring is missing.');
    process.exit(2);
  }

  // Helpers
  const getCount = () => page.evaluate(() => window.__synth.getActiveCount());
  const isPlaying = () => page.evaluate(() => window.__synth.isPlaying());
  const hasPanic = () => page.$('#panicBtn').then(h => !!h);

  let pass = 0, fail = 0;
  const check = (label, ok, detail) => {
    const mark = ok ? '✓' : '✗';
    console.log(`  ${mark} ${label}${detail ? `  — ${detail}` : ''}`);
    if (ok) pass++; else fail++;
  };

  if (!await hasPanic()) {
    console.error('FATAL: #panicBtn is missing from the page.');
    process.exit(2);
  }

  console.log('═══ AUDIO OVERLAP TEST ═══\n');
  console.log('1. Sequence replacement');

  // 1. Click a chord
  await page.click('.chord-card[data-idx="0"]');
  await sleep(80);
  const c1 = await getCount();
  check('Chord A click → some oscillators active', c1 > 0, `count=${c1}`);

  // 2. Click another chord — should replace, not stack
  await page.click('.chord-card[data-idx="4"]');
  await sleep(80);
  const c2 = await getCount();
  // Allow some headroom for fade-outs, but count should NOT be near 2× c1
  const cap = Math.max(c1 + 6, c1 * 1.4 + 4);
  check('Chord B click — does NOT double', c2 < cap, `count=${c2} (cap=${cap.toFixed(0)})`);

  // 3. Click a third chord mid-playback
  await page.click('.chord-card[data-idx="2"]');
  await sleep(80);
  const c3 = await getCount();
  check('Chord C click — still bounded', c3 < 30, `count=${c3}`);

  // 4. After natural end (sequence ≈ 3s, give it 4s)
  await sleep(4000);
  const c4 = await getCount();
  check('After natural end → silent', c4 === 0, `count=${c4}`);

  console.log('\n2. Panic button');

  // 5. Click chord, panic immediately
  await page.click('.chord-card[data-idx="0"]');
  await sleep(40);
  const c5a = await getCount();
  check('Chord click → oscillators active', c5a > 0, `count=${c5a}`);
  await page.click('#panicBtn');
  await sleep(40);
  const c5b = await getCount();
  check('Panic button → immediate silence', c5b === 0, `count=${c5b}`);

  // 6. "Play all 7" then panic mid-playback
  await page.click('#arpAllSevenBtn');
  await sleep(500);
  const c6a = await getCount();
  check('"Play all 7" running', c6a > 0, `count=${c6a}`);
  await page.click('#panicBtn');
  await sleep(50);
  const c6b = await getCount();
  check('Panic mid "Play all 7"', c6b === 0, `count=${c6b}`);

  console.log('\n3. Drone + chord (drone should survive)');

  // 7. Start drone (just drone, no sequences)
  await page.click('#arpDroneBtn');
  await sleep(120);
  const c7a = await getCount();
  check('Drone on → 1 oscillator', c7a === 1, `count=${c7a}`);

  // 8. Click a chord — drone stays, sequences play alongside
  await page.click('.chord-card[data-idx="0"]');
  await sleep(80);
  const c8 = await getCount();
  check('Chord over drone — both audible', c8 >= 2, `count=${c8} (drone + chord)`);

  // 9. Panic kills drone too
  await page.click('#panicBtn');
  await sleep(50);
  const c9 = await getCount();
  check('Panic kills drone too', c9 === 0, `count=${c9}`);

  console.log('\n4. Cross-button replacement');

  // 10. Start "Walk all 12", then click "Play all 7" — no stacking
  await page.click('#arpAllKeysBtn');
  await sleep(120);
  await page.click('#arpAllSevenBtn');
  await sleep(120);
  const c10 = await getCount();
  check('Walk12 → All7 does not stack', c10 < 50, `count=${c10} (under cap=50)`);
  await page.click('#panicBtn');

  // 11. Start progression, then click a chord — no stacking
  await page.click('#playFormBtn');
  await sleep(200);
  await page.click('.chord-card[data-idx="0"]');
  await sleep(100);
  const c11 = await getCount();
  check('Progression → chord does not stack', c11 < 30, `count=${c11}`);
  await page.click('#panicBtn');

  // 12. Start phrase, then click a chord — no stacking
  await page.click('#phrasePlayBtn');
  await sleep(80);
  await page.click('.chord-card[data-idx="0"]');
  await sleep(80);
  const c12 = await getCount();
  check('Phrase → chord does not stack', c12 < 30, `count=${c12}`);
  await page.click('#panicBtn');

  // 13. Rapid-fire 5 chord clicks — bounded
  for (let i = 0; i < 5; i++) {
    await page.click(`.chord-card[data-idx="${i % 7}"]`);
    await sleep(30);
  }
  const c13 = await getCount();
  check('5 rapid clicks — bounded', c13 < 30, `count=${c13}`);
  await page.click('#panicBtn');

  console.log('\n5. State cleanup');

  // 14. After panic, visual state should be clean
  await sleep(60);
  const playingClass = await page.$$eval('.chord-card.playing, .guide-card.playing, .prog-chord.active, .phrase-step.active', els => els.length);
  check('Panic clears all .playing/.active visuals', playingClass === 0, `count=${playingClass}`);

  const isPlayingAfter = await isPlaying();
  check('After panic, isPlaying() is false', isPlayingAfter === false, `isPlaying=${isPlayingAfter}`);

  console.log('\n6. A-section: Bass line, Key ±, Notation toggle');

  // 15. Bass Line button — plays bass oscillators
  await page.click('#playBassBtn');
  await sleep(150);
  const c15 = await getCount();
  check('Bass line click → bass oscillator active', c15 >= 1, `count=${c15}`);
  await page.click('#panicBtn');
  await sleep(50);

  // 16. Key + button shifts the key
  const beforeKey = await page.$eval('#keyDisplay', el => el.textContent.trim());
  await page.click('#keyUpBtn');
  await sleep(60);
  const afterKeyUp = await page.$eval('#keyDisplay', el => el.textContent.trim());
  const afterFormLabel = await page.$eval('#progFormLabel', el => el.textContent.trim());
  check('Key + updates display',
    afterKeyUp !== beforeKey && afterFormLabel.includes(afterKeyUp.split(' ')[0]),
    `${beforeKey} → ${afterKeyUp}, label="${afterFormLabel}"`);

  // 17. Key - button shifts back
  await page.click('#keyDownBtn');
  await sleep(60);
  const afterKeyDown = await page.$eval('#keyDisplay', el => el.textContent.trim());
  check('Key - shifts back', afterKeyDown === beforeKey, `${afterKeyUp} → ${afterKeyDown} (expected ${beforeKey})`);

  // 18. Notation toggle switches display
  await page.click('#notationToggle');
  await sleep(60);
  const c18 = await page.evaluate(() => ({
    btn: document.getElementById('notationToggle').textContent.trim(),
    firstChord: document.querySelector('.prog-chord')?.textContent,
    isActive: document.getElementById('notationToggle').classList.contains('active'),
  }));
  check('Notation toggle → Roman + ii7 + active class',
    c18.btn === 'Roman' && c18.firstChord === 'ii7' && c18.isActive,
    `btn="${c18.btn}", firstChord="${c18.firstChord}", active=${c18.isActive}`);

  // 19. Toggle back to letters
  await page.click('#notationToggle');
  await sleep(60);
  const c19 = await page.evaluate(() => ({
    btn: document.getElementById('notationToggle').textContent.trim(),
    firstChord: document.querySelector('.prog-chord')?.textContent,
  }));
  check('Notation toggle → Letters + Gm7', c19.btn === 'Letters' && c19.firstChord === 'Gm7',
    `btn="${c19.btn}", firstChord="${c19.firstChord}"`);

  // 20. Transposed voicings: shift up 2 semitones, then "Play Form" should use F#-ish MIDI
  // (We can't easily test the audio output, but we can verify the keyOffset applies to the bass.)
  await page.click('#keyUpBtn');
  await page.click('#keyUpBtn');
  await sleep(60);
  await page.click('#playBassBtn');
  await sleep(150);
  const c20 = await getCount();
  check('Transposed bass line still plays', c20 >= 1, `count=${c20}`);
  await page.click('#panicBtn');
  await sleep(50);

  // 21. After panic, isPlaying returns false (and keyOffset doesn't reset — that's by design)
  const c21 = await isPlaying();
  check('After panic, isPlaying() false', c21 === false, `isPlaying=${c21}`);

  console.log(`\n═══ ${pass} passed, ${fail} failed ═══`);
  if (errors.length) console.log('Page errors:', errors);

  await browser.close();
  process.exit(fail === 0 && errors.length === 0 ? 0 : 1);
})();
