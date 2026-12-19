import {test} from 'node:test';
import assert from 'node:assert/strict';
import {storyboard, withTiming} from './build-storyboard.mjs';

const next = {
  piece: {id: 'f14d8204-b5fc-4e9e-8434-cafb4054c3dd', title: 'Why Your Small Groups Aren\'t Discipling Anyone'},
  plan: {tag: 'Teaching the teacher', handle: 'churchconnect.cloud', shots: [
    {type: 'hook', say: 'Once someone teaches Sunday school, we treat it like they have arrived.', text: 'We treat teachers like they\'ve *arrived*.'},
    {type: 'number', say: 'Out of a dozen groups, maybe three helped people grow.', value: '3', suffix: 'of 12', line: 'groups helped people *grow*', caption: 'Small groups and classes'},
    {type: 'drawing', say: 'It was milk, for people hungry for meat.', words: ['Milk, not', 'meat.'], label: 'WHAT WE SERVE', drawing: 'book', note: 'Informative. Never personal.'},
    {type: 'statement', say: 'Once the door closes, nobody knows what is taught.', text: 'Once the door closes, nobody *knows*.'},
    {type: 'drawing', say: 'A teacher is still on the journey.', words: ['Still being', 'taught.'], label: 'THE TEACHER', drawing: 'island-sent', note: 'A teacher is still a student.'},
    {type: 'steps', say: 'Sit in on a class. Meet each teacher. Send trusted eyes.', title: 'Teach the *teacher*', items: ['Sit in on a class', 'Meet each teacher', 'Send trusted eyes']},
    {type: 'end', say: 'Ask one teacher how they are really doing.', text: 'Ask one teacher how they\'re *really* doing.', action: 'This week'},
  ]},
};

test('a plan becomes an editorial storyboard narrated from a recording', () => {
  const {sb, lines} = storyboard(next);
  assert.equal(sb.theme, 'editorial');
  assert.deepEqual(sb.voice, {provider: 'recorded'});
  assert.equal(sb.shots.length, 7);
  assert.deepEqual(lines[0], ['s1', next.plan.shots[0].say]);
  assert.equal(sb.shots[0].candidates[0].background.piece, 'text/statement-pull');
  assert.equal(sb.shots[6].candidates[0].background.props.handle, 'churchconnect.cloud');
  // The number's suffix moves into the line (beside the number it ran off the frame).
  const num = sb.shots[1].candidates[0].background.props;
  assert.equal(num.suffix, '');
  assert.equal(num.line, 'of 12 groups helped people *grow*');
  const island = sb.shots[4].candidates[0].overlay;
  assert.equal(island.piece, 'overlays/draw-island');
  assert.equal(island.props.variant, 'sent');
  assert.equal(island.props.caption, 'A teacher is still a student.');
  assert.equal(sb.shots[4].candidates[0].background.props.fig, '05 / 07');
});

test('drawings last as long as their narrated shot', () => {
  const {sb} = storyboard(next);
  withTiming(sb, {shots: {s3: {duration: 6.36}, s5: {duration: 4.83}}});
  assert.equal(sb.shots[2].candidates[0].overlay.props.dur, 6.56);
  assert.equal(sb.shots[4].candidates[0].overlay.props.dur, 5.03);
});

test('a plan that breaks the shape is refused', () => {
  const words = structuredClone(next);
  words.plan.shots = words.plan.shots.map(s => (s.type === 'drawing' || s.type === 'steps' || s.type === 'number' ? {type: 'statement', say: s.say, text: 'x'} : s));
  assert.throws(() => storyboard(words), /half the shots/);
  const noEnd = structuredClone(next);
  noEnd.plan.shots.pop();
  assert.throws(() => storyboard(noEnd), /plan shape/);
});

test('a reel takes its app\'s own colours; an app without a palette keeps editorial', async () => {
  const {paletteFor, branded, PALETTES} = await import('./build-storyboard.mjs');
  const theme = {colors: {ink: '#4A1A26', surface: '#EFEBDF', accent: '#C1A85C', wine: '#5E2130', white: '#FFFFFF'},
    look: {ink: '#4A1A26'}, frame: {background: '#4A1A26', headingColor: '#EFEBDF'}, twoTone: {gold: {bright: '#8A6D1F', dark: 'accent'}}};
  assert.equal(paletteFor({app: 'kids-need-dads', section: 'rebuilding'}).app, 'kids-need-dads');
  assert.equal(paletteFor({app: 'nobody'}), null);
  assert.equal(paletteFor({app: '_about'}), null);
  const t = branded(theme, PALETTES.churchconnect);
  assert.equal(t.colors.ink, PALETTES.churchconnect.ink);
  assert.equal(t.colors.accent, PALETTES.churchconnect.accent);
  assert.equal(t.colors.white, '#FFFFFF');            // roles a palette does not name stay
  assert.equal('dark' in t.colors, false);            // no new roles are added to the theme
  assert.equal(t.frame.background, PALETTES.churchconnect.ink);
  assert.equal(t.twoTone.gold.bright, PALETTES.churchconnect.dark);
  assert.equal(theme.colors.ink, '#4A1A26');          // the input is not changed
  for (const [app, p] of Object.entries(PALETTES)) {
    if (app === '_about') continue;
    for (const role of ['deep', 'ink', 'wine', 'umber', 'surface', 'accent', 'dark']) assert.match(p[role], /^#[0-9A-F]{6}$/, `${app} ${role}`);
  }
});

test('a missed line heard one word apart is taken as heard; two words apart is not', async () => {
  const {nearlyHeard, wordsApart} = await import('./build-storyboard.mjs');
  // The 2026-12-19 13:45 run, as voice.mjs printed it.
  const log = `  ✗ s3  not found   God's no doesn't mean he's stopped working on your behalf.
        · nearest, at 0:00.4: "God's no doesn't mean he stopped working on your behalf"
`;
  const lines = [['s2', 'Paul pleaded three times.'], ['s3', "God's no doesn't mean he's stopped working on your behalf."]];
  assert.equal(wordsApart(lines[1][1], 'God’s no doesn’t mean he stopped working on your behalf'), 1);
  assert.deepEqual(nearlyHeard(log, lines), ['s3']);
  // "know" for "no" as well: two words apart, so the run still fails rather than put the wrong words on screen.
  assert.deepEqual(nearlyHeard(log.replace('"God\'s no', '"God\'s know'), lines), []);
  // A stretch with words left out (the first take dropped "God's no") is not the line.
  assert.deepEqual(nearlyHeard(log.replace('"God\'s no doesn\'t', '"pain Doesn\'t'), lines), []);
  // A line with nothing near it, or a short line, is never taken.
  assert.deepEqual(nearlyHeard('  – not in this recording: s3\n', lines), []);
  assert.deepEqual(nearlyHeard('  ✗ s2  not found   Paul pleaded three times.\n        · nearest, at 0:01.0: "Paul pleaded three"\n', [['s2', 'Paul pleaded.']]), []);
});
