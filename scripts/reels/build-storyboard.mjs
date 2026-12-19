#!/usr/bin/env node
// Turns the reel plan the Ideas app wrote (ideas-app src/lib/reelPlan.ts) into a ContentSkills storyboard in the
// editorial look the owner approved on 2026-12-18 ("make the reels automatic", after the "Stuck or Sent?" and
// "Teaching the Teacher" samples). No network, no dependencies.
//
//   node build-storyboard.mjs plan <next.json> <project dir>   writes storyboard.json and lines.json (what Ryan says)
//   node build-storyboard.mjs timing <project dir>              after voice.mjs: each drawing lasts as long as its shot
//   node build-storyboard.mjs brand <next.json> <theme.json>    paints the editorial theme in the piece's app's own colours
//   node build-storyboard.mjs near <voice.log> <lines.json>     prints the missed lines heard with at most one word different
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const DRAWINGS = {
  book: ['overlays/draw-tool-book', {}], hourglass: ['overlays/draw-tool-hourglass', {}], plant: ['overlays/draw-tool-plant', {}],
  compass: ['overlays/draw-tool-compass', {}], magnifier: ['overlays/draw-tool-magnifier', {}],
  'island-stranded': ['overlays/draw-island', {variant: 'stranded'}], 'island-sent': ['overlays/draw-island', {variant: 'sent'}],
};
const PICTURE = new Set(['drawing', 'number', 'steps']);
const pad = n => String(n).padStart(2, '0');

export function storyboard(next) {
  const {piece, plan} = next;
  const shots = plan.shots, n = shots.length;
  if (n < 6 || n > 8 || shots[0].type !== 'hook' || shots[n - 1].type !== 'end') throw Error('plan shape');
  if (shots.filter(s => PICTURE.has(s.type)).length * 2 < n) throw Error('fewer than half the shots show a picture');
  const out = shots.map((s, k) => {
    const id = `s${k + 1}`, index = pad(k + 1);
    let c;
    switch (s.type) {
      case 'hook': c = {background: {piece: 'text/statement-pull', props: {statement: s.text, tag: plan.tag, field: 'ink'}}}; break;
      case 'statement': c = {background: {piece: 'text/statement', props: {statement: s.text, tag: plan.tag}}}; break;
      case 'quote': c = {background: {piece: 'text/quote-spotlight', props: {quote: s.text, by: plan.tag}}}; break;
      // A suffix beside a big number ran off the frame in the sample ("3 of 12"): it goes at the start of the line.
      case 'number': c = {background: {piece: 'd3/big-number', props: {value: s.value, suffix: '', line: `${(s.suffix || '').trim()} ${s.line}`.trim(), caption: s.caption, unit: plan.tag, note: false, index, field: 'ink'}}}; break;
      case 'steps': c = {background: {piece: 'd3/steps', props: {title: s.title, unit: `${plan.tag} · ${s.items.length} steps`, note: false, index, field: 'ink', items: s.items}}}; break;
      case 'drawing': {
        const [piece, extra] = DRAWINGS[s.drawing] || [];
        if (!piece) throw Error(`unknown drawing ${s.drawing}`);
        c = {background: {piece: 'overlays/story-ground', props: {base: 0, words: [[0, [[s.words[0], 'cream', 'head'], [s.words[1], 'gold', 'italic']]]], head: [[0, s.label]], fig: `${index} / ${pad(n)}`}},
             overlay: {piece, props: {...extra, caption: s.note, fig: `Fig. ${k + 1}`}}};
        break;
      }
      case 'end': c = {background: {piece: 'text/end-card', props: {lines: [s.text], action: s.action, handle: plan.handle}}}; break;
      default: throw Error(`unknown shot type ${s.type}`);
    }
    return {id, narration: s.say, candidates: [{...c, status: 'usable'}], pick: 0};
  });
  return {
    sb: {title: piece.title, theme: 'editorial', format: {width: 1080, height: 1920, fps: 30}, captionPlacement: 'fixed', lead: 0,
         voice: {provider: 'recorded'}, sections: [{id: 'all', title: 'All', shots: out.map(s => s.id), job: 'story'}], shots: out},
    lines: out.map(s => [s.id, s.narration]),
  };
}

// The drawings' own clock defaults to 4 seconds: without this they fade out before a longer shot ends.
export function withTiming(sb, voice) {
  for (const s of sb.shots) {
    const o = s.candidates[0].overlay, d = voice.shots?.[s.id]?.duration;
    if (o && d) o.props.dur = Math.round((d + 0.2) * 100) / 100;
  }
  return sb;
}

// The owner, 2026-12-19: every reel was the same maroon and gold; reels should look like the app's own site, and of
// the samples he prefers the dark ones. The layout, type and drawings stay the editorial theme's; only its colour
// roles change, all of them at once, so a video still has one palette (ContentSkills check.mjs refuses a mix).
export const PALETTES = JSON.parse(readFileSync(new URL('./palettes.json', import.meta.url), 'utf8'));

export function paletteFor(piece) {
  const keys = [piece?.section, piece?.app].map(k => String(k || '').trim()).filter(Boolean);
  const key = keys.find(k => k !== '_about' && PALETTES[k]);
  return key ? {app: key, colors: PALETTES[key]} : null;
}

export function branded(theme, palette) {
  const t = structuredClone(theme), p = palette;
  for (const [role, hex] of Object.entries(p)) if (role in t.colors) t.colors[role] = hex;
  Object.assign(t.look, {surface: p.surface, ink: p.ink, dim: p.umber, line: p.line, accent: p.accent, accent2: p.alert});
  Object.assign(t.frame, {background: p.ink, headingColor: p.surface});
  if (t.twoTone?.gold) t.twoTone.gold.bright = p.dark;
  return t;
}

// A run on 2026-12-19 failed on "God's no doesn't mean he's stopped working on your behalf.": every take of it was heard
// as "...he stopped working...", so saying it again could never help. When what voice.mjs heard nearest a missed line
// differs from the script by one word at most (a swallowed "'s", "know" for "no"), the line was said and the run takes
// it with ContentSkills' own --accept, which marks it "accepted as heard". Two words or more still fail the run.
const words = t => String(t).toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);

export function wordsApart(a, b) {
  const x = words(a), y = words(b);
  let prev = Array.from({length: y.length + 1}, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const row = [i];
    for (let j = 1; j <= y.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[y.length];
}

export function nearlyHeard(log, lines) {
  const said = new Map(lines);
  return [...String(log).matchAll(/✗ (\S+)\s+not found[^\n]*\n[^\n]*· nearest, at [\d:.]+: "([^"\n]*)"/g)]
    .filter(([, id, heard]) => said.has(id) && words(said.get(id)).length >= 4 && wordsApart(said.get(id), heard) <= 1)
    .map(([, id]) => id);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [mode, a, b] = process.argv.slice(2);
  if (mode === 'plan') {
    const {sb, lines} = storyboard(JSON.parse(readFileSync(a, 'utf8')));
    mkdirSync(b, {recursive: true});
    writeFileSync(join(b, 'storyboard.json'), JSON.stringify(sb, null, 1) + '\n');
    writeFileSync(join(b, 'lines.json'), JSON.stringify(lines) + '\n');
    console.log(`${sb.shots.length} shots, ${lines.reduce((w, [, t]) => w + t.split(/\s+/).length, 0)} spoken words`);
  } else if (mode === 'timing') {
    const f = join(a, 'storyboard.json');
    writeFileSync(f, JSON.stringify(withTiming(JSON.parse(readFileSync(f, 'utf8')), JSON.parse(readFileSync(join(a, 'voice', 'voice.json'), 'utf8'))), null, 1) + '\n');
  } else if (mode === 'brand') {
    const piece = JSON.parse(readFileSync(a, 'utf8')).piece, found = paletteFor(piece);
    if (!found) console.log(`No palette for ${piece?.app}: the reel keeps the editorial colours.`);
    else {
      writeFileSync(b, JSON.stringify(branded(JSON.parse(readFileSync(b, 'utf8')), found.colors), null, 2) + '\n');
      console.log(`Reel colours: ${found.app} (background ${found.colors.ink}, highlight ${found.colors.accent})`);
    }
  } else if (mode === 'near') {
    console.log(nearlyHeard(readFileSync(a, 'utf8'), JSON.parse(readFileSync(b, 'utf8'))).join(','));
  } else {
    console.error('usage: build-storyboard.mjs plan <next.json> <project dir> | timing <project dir> | brand <next.json> <theme.json> | near <voice.log> <lines.json>');
    process.exit(2);
  }
}
