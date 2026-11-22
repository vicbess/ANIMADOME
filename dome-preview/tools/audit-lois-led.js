/* Audit des « Lois de scénographie LED » (docs/moteur-effets.md). Dans la page : (0,eval)(await fetch('/tools/audit-lois-led.js').then(r=>r.text())); await ledAuditAll(0,PH.length); AUD (rang i, 0-based) ; ledAudit2All idem → AUD2. */
/* Audit « Lois de scénographie LED » d'une phase (rang i, 0-based). Échantillon 0,1 s. */
window.ledAudit = async function(i, dt){
  dt = dt || .1;
  const P = PH[i], N = LED.length, T0 = P.start, T1 = P.end;
  const nF = Math.max(1, Math.floor((T1 - T0) / dt));
  const V = new Float32Array(nF * N);
  const hueW = new Float64Array(12); let whiteW = 0, totW = 0;
  let fullFr = 0, nearFull = 0, blackSum = 0, lowBlackFr = 0, meanArr = [];
  for (let k = 0; k < nF; k++) {
    const t = T0 + k * dt;
    computeBuf(t);
    let lit95 = 0, blk = 0, s = 0;
    for (let id = 0; id < N; id++) {
      const r = buf[3*id], g = buf[3*id+1], b = buf[3*id+2];
      const mx = Math.min(1, Math.max(r, g, b)), mn = Math.min(1, Math.min(r, g, b));
      V[k*N+id] = mx; s += mx;
      if (mx > .95) lit95++;
      if (mx < .02) { blk++; continue; }
      if (k % 5) continue;
      const sat = mx > 0 ? (mx - mn) / mx : 0;
      if (sat < .25) { whiteW += mx; totW += mx; continue; }
      const R = Math.min(1,r), G = Math.min(1,g), B = Math.min(1,b), d = mx - mn;
      let h = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4;
      h = (h * 60 + 360) % 360;
      hueW[Math.floor(((h + 15) % 360) / 30)] += mx; totW += mx;
    }
    if (lit95 / N > .9) fullFr++;
    if (s / N > .8) nearFull++;
    blackSum += blk / N; if (blk / N < .05) lowBlackFr++;
    meanArr.push(s / N);
    if (k % 50 === 49) await new Promise(r => setTimeout(r, 0));
  }
  /* décomposition temporelle par LED : fond = moyenne glissante 2 s ; rythme = 0,3 s - fond ; accents = reste */
  const box = (src, w) => { const out = new Float32Array(nF); let acc = 0, q = []; const h = w >> 1;
    for (let k = 0; k < nF + h; k++) { if (k < nF) acc += src[k]; if (k - w >= 0) acc -= src[k - w]; const c = k - h; if (c >= 0 && c < nF) { const lo = Math.max(0, k - w + 1), hi = Math.min(nF - 1, k); out[c] = acc / (hi - lo + 1); } } return out; };
  let eS = 0, eR = 0, eA = 0; const col = new Float32Array(nF);
  for (let id = 0; id < N; id += 3) {
    for (let k = 0; k < nF; k++) col[k] = V[k*N+id];
    const s2 = box(col, Math.round(2 / dt)), s03 = box(col, 3);
    for (let k = 0; k < nF; k++) { eS += s2[k]; eR += Math.abs(s03[k] - s2[k]); eA += Math.abs(col[k] - s03[k]); }
  }
  const eT = eS + eR + eA || 1;
  /* action / respiration : activité (variation image à image) par fenêtre de 5 s */
  const act = []; const wN = Math.round(5 / dt);
  for (let w0 = 1; w0 < nF; w0 += wN) { let a = 0, c = 0; for (let k = w0; k < Math.min(nF, w0 + wN); k++) { for (let id = 0; id < N; id += 7) a += Math.abs(V[k*N+id] - V[(k-1)*N+id]); c++; } act.push(a / c / (N / 7)); }
  const as = act.slice().sort((a, b) => a - b), aMax = as[as.length - 1] || 0, aMin = as[0] || 0;
  const meanS = meanArr.slice().sort((a,b)=>a-b);
  /* familles de teintes : cases de 30°, regroupées si contiguës, part ≥ 6 % */
  const share = Array.from(hueW, x => x / (totW || 1));
  let fams = 0, inF = false; const famList = [];
  for (let j = 0; j < 13; j++) { const x = share[j % 12] >= .06; if (x && !inF) { fams++; famList.push(j % 12 * 30); } inF = x; }
  if (share[0] >= .06 && share[11] >= .06 && fams > 1) { fams--; famList.shift(); }
  /* enveloppe : profil de luminosité après les kicks */
  const kk = []; for (let q = 0; q < BT.kick.length; q++) { const x = BT.kick[q]; if (x >= T0 + 1 && x < T1 - 1) kk.push(x); }
  const prof = [0, .03, .1, .2, .35, .6, 1.0].map(o => { let s = 0, c = 0; for (let q = 0; q < kk.length; q += Math.max(1, Math.floor(kk.length / 25))) { const k = Math.round((kk[q] + o - T0) / dt); if (k >= 0 && k < nF) { s += meanArr[k]; c++; } } return c ? +(s / c).toFixed(3) : null; });
  return { num: P.num, de: mmss(T0), a: mmss(T1),
    plein: +(fullFr / nF * 100).toFixed(1), presquePlein: +(nearFull / nF * 100).toFixed(1),
    noirMoy: +(blackSum / nF * 100).toFixed(0), framesSansNoir: +(lowBlackFr / nF * 100).toFixed(0),
    lumMed: +meanS[meanS.length >> 1].toFixed(3), lumMax: +meanS[meanS.length - 1].toFixed(3),
    fam: fams, teintes: famList.join('/'), blanc: +(whiteW / (totW || 1) * 100).toFixed(0),
    fond: +(eS / eT * 100).toFixed(0), rythme: +(eR / eT * 100).toFixed(0), accents: +(eA / eT * 100).toFixed(0),
    actMin: +aMin.toFixed(4), actMax: +aMax.toFixed(4), respir: +(aMin / (aMax || 1)).toFixed(2),
    kicks: kk.length, profilKick: prof.join(' ') };
};
window.ledAuditAll = async function(a, b){ window.AUD = window.AUD || {}; for (let i = a; i < b; i++) { try { AUD[i] = await ledAudit(i); } catch (e) { AUD[i] = { err: e.message }; } } return 'ok'; };
/* Audit complémentaire : répartition des valeurs, teintes par cases de 30°, respiration de la musique et de l'image */
window.ledAudit2 = async function(i){
  const P = PH[i], N = LED.length, dt = .25, nF = Math.max(2, Math.floor((P.end - P.start) / dt));
  const hist = new Float64Array(101), hue = new Float64Array(12); let tot = 0, wt = 0;
  const vis = [], mus = []; let prev = null;
  for (let k = 0; k < nF; k++) {
    const t = P.start + k * dt; computeBuf(t);
    const cur = new Float32Array(N); let a = 0;
    for (let id = 0; id < N; id++) { const r = Math.min(1,buf[3*id]), g = Math.min(1,buf[3*id+1]), b = Math.min(1,buf[3*id+2]), mx = Math.max(r,g,b), mn = Math.min(r,g,b);
      cur[id] = mx; hist[Math.round(mx * 100)]++; tot++; if (prev) a += Math.abs(mx - prev[id]);
      if (mx > .08 && mx > 0 && (mx - mn) / mx > .25) { const d = mx - mn; let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; hue[Math.floor(((h + 15) % 360) / 30)] += mx; wt += mx; } }
    if (prev) vis.push(a / N); prev = cur;
    const fi = Math.min(NF - 1, Math.max(0, Math.floor(t * 10))); mus.push(E.drums[fi] * .6 + E.rms[fi] * .4);
    if (k % 40 === 39) await new Promise(r => setTimeout(r, 0));
  }
  const pct = q => { let c = 0; for (let v = 0; v <= 100; v++) { c += hist[v]; if (c >= q * tot) return v / 100; } return 1; };
  const win = (arr, n) => { const o = []; for (let s = 0; s < arr.length; s += n) { let x = 0, c = 0; for (let k = s; k < Math.min(arr.length, s + n); k++) { x += arr[k]; c++; } o.push(x / c); } return o; };
  const vw = win(vis, 20), mw = win(mus, 20);
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  const corr = (x, y) => { const n = Math.min(x.length, y.length); if (n < 3) return null; const mx = mean(x.slice(0, n)), my = mean(y.slice(0, n)); let sxy = 0, sx = 0, sy = 0; for (let k = 0; k < n; k++) { sxy += (x[k] - mx) * (y[k] - my); sx += (x[k] - mx) ** 2; sy += (y[k] - my) ** 2; } return sx && sy ? +(sxy / Math.sqrt(sx * sy)).toFixed(2) : null; };
  const rr = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? +(s[0] / (s[s.length - 1] || 1)).toFixed(2) : null; };
  const bins = Array.from(hue, (x, j) => [j * 30, Math.round(x / (wt || 1) * 100)]).filter(b => b[1] >= 5).map(b => b[0] + ':' + b[1]).join(' ');
  return { num: P.num, p10: pct(.1), p25: pct(.25), p50: pct(.5), p90: pct(.9), teintes: bins, respImage: rr(vw), respMusique: rr(mw), corr: corr(vw, mw) };
};
window.ledAudit2All = async function(a, b){ window.AUD2 = window.AUD2 || {}; for (let i = a; i < b; i++) { try { AUD2[i] = await ledAudit2(i); } catch (e) { AUD2[i] = { err: e.message }; } } return 'ok'; };
