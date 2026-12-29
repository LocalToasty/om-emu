// The half press's exposure information on the image-only screen under control camapp 1 (docs/hle-gaps/4.1.md 4.1.12;
// src/lab/camapp.mjs S1_PICTURE), on E118:
//   halfInfoSession  the INFO key to the image-only screen; S1 posts START_SHOOTING_PICTURE before its focus callbacks and
//                the GUI's item 39 then has the shutter speed and the aperture shown, S1 up posts END_SHOOTING_PICTURE,
//                takes no picture, and the two go after the firmware's own 5 s; a shot has one of each callback and
//                one file. Control: the mutant no-s1picture (the lab before) shows nothing
//   node emu/test/test_halfinfo.mjs
if (import.meta.url === `file://${process.argv[1]}`) process.env.OM_EMU_MODEL ??= 'E118';

const J = JSON.stringify;
const RECINFO = 28, IMAGE_ONLY = 3;                      // MODE_RECINFO as the API reads it (X; 0 in the store)
const ITEM39 = 0x61A6BB58, TV_SHOWN = 4, AV_SHOWN = 14;  // the item's last copy sent to the panel (E118 4.1, run time; X)
const START = 'START_SHOOTING_PICTURE', END = 'END_SHOOTING_PICTURE';

export async function halfInfoSession(mutant = null) {
  const { openRelease, checker } = await import('./test_relseq.mjs');
  const u = checker(), { ok } = u, name = mutant ?? 'E118', on = mutant === null;
  let x = null;
  try {
    x = await openRelease(mutant);
    const { s, posts } = x, lab = s.lab;
    const shown = () => [TV_SHOWN, AV_SHOWN].map((o) => lab.sim.read(ITEM39 + o, 1)[0]);
    const since = () => posts.splice(0).map(([, n]) => n).join();
    x.press('s1', 7000);                                 // (a clock warning takes the first)
    for (let n = 0; n < 6 && lab.get(RECINFO) !== IMAGE_ONLY; n++) x.press('info', 500);
    ok(lab.get(RECINFO) === IMAGE_ONLY && J(shown()) === '[0,0]', `${name}: the image alone: setting ${lab.get(RECINFO)}, shown ${J(shown())}`);
    since();
    x.edge('s1', 'down', 600);
    const down = since();
    ok(down === `${on ? `${START},` : ''}START_FOCUS,END_FOCUS`, `${name}: S1's callbacks: ${down}`);
    ok(J(shown()) === (on ? '[1,1]' : '[0,0]'), `${name}: the speed and aperture with S1 held: ${J(shown())}`);
    x.edge('s1', 'up', 1000);
    const up = since();
    ok(up === (on ? END : ''), `${name}: S1 up's callbacks: ${up || 'none'}`);
    ok(J(shown()) === (on ? '[1,1]' : '[0,0]'), `${name}: 1 s after S1: ${J(shown())}`);
    x.idle(5500);
    ok(J(shown()) === '[0,0]' && x.files().length === 0, `${name}: 6.5 s after S1: ${J(shown())}, ${x.files().length} file(s)`);
    x.edge('s1', 'down', 200); x.edge('s2', 'down', 60); x.edge('s2', 'up', 0); x.edge('s1', 'up', 1500);
    const shot = since().split(',');
    ok([START, END].every((n) => shot.filter((k) => k === n).length === 1) && shot.indexOf(START) < shot.indexOf('START_EXPOSE') && x.files().length === 1,
      `${name}: a shot: ${shot}, ${x.files().length} file(s)`);
  } catch (e) { ok(false, `${name}: ${String(e?.stack ?? e).slice(0, 700)}`); }
  x?.close();
  return u;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const m of [null, 'no-s1picture']) {
    const r = await halfInfoSession(m);
    console.log(`the half press's information, ${m ?? 'E118'}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((b) => console.log('  ', b));
    if (r.bad.length) process.exitCode = 1;
  }
}
