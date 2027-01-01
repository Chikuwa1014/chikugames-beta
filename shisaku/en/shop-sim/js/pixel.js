/**
 * pixel.js — ドット絵の描画。
 * v2.5.0〜：昔のRPGのような見下ろしの町の絵。キャンバスの実体は 240×115（1ドット＝1px）。
 * 町とお店の動かない絵は town.js の twBase（1枚にためる）。ここでは、明かり・在庫・天気・人・動くものを上から描く。
 * イベントの絵（pixelfx.js）は従来の「論理座標（192×92）」のまま書ける。`Rc`（論理）・`Rp`（論理の2倍）は、
 * どちらも 240×115 のドットの目に丸めてから塗る。絵のドットに直接置くときは `Rt`（240×115）を使う。
 * お店・窓・ドアの位置は論理座標でも v2.4 までとほぼ同じ（お店は x 48〜144、窓 y 41〜56、戸口 x 88〜105）。
 */

/** ドット絵のキャンバス */
const cv = byId('px');

/** 描画コンテキスト（お店紹介の絵を描くときだけ、よそのキャンバスに差し替える） */
let cx = cv.getContext('2d');

/** アニメーションのフレーム数 */
let fr = 0;

/** Rp の座標での絵の大きさ（論理座標の2倍） */
const PXW = 384, PXH = 184;

/** 夜に人物を描き直すとき、夜の暗さを重ねる */
let pxDk = false;

/** 夜の描き直しで「人物だけ」を描くとき真（pp の中だけ塗る。窓の描き直しで隠れたイベントの人物を手前に出す。v1.5.1〜） */
let pxOnlyPp = false, pxInPp = false;

/** 来店中のお客さん */
const PXC = [];

/** 四角形を塗る（絵のドット 240×115 の座標。v2.5.0〜） */
const Rt = (x, y, w, h, c) => {
    if (pxOnlyPp && !pxInPp)
        return;
    cx.fillStyle = c;
    cx.fillRect(x, y, w, h);
    if (pxDk) {
        cx.fillStyle = 'rgba(8,16,48,0.5)';
        cx.fillRect(x, y, w, h);
    }
};

/** 四角形を塗る（論理座標の2倍 384×184）。絵のドットの目に丸める。小さくても1ドットは塗る */
const Rp = (x, y, w, h, c) => {
    const X = Math.round(x * .625), Y = Math.round(y * .625);
    Rt(X, Y, Math.max(1, Math.round((x + w) * .625) - X), Math.max(1, Math.round((y + h) * .625) - Y), c);
};

/** 四角形を塗る（論理座標 192×92） */
const Rc = (x, y, w, h, c) => Rp(x * 2, y * 2, w * 2, h * 2, c);

/** 色を明るく（k>0）・暗く（k<0）する */
function shade(c, k) {
    const n = parseInt(c.slice(1), 16), t = k < 0 ? 0 : 255, a = Math.abs(k);
    const f = v => Math.round(v + (t - v) * a);
    return '#' + [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => f(v).toString(16).padStart(2, '0')).join('');
}

/** 角を丸めた四角形（論理座標。r＝角を削る段数。ドットの味を残した丸み。v2.0.0〜） */
function Rr(x, y, w, h, c, r) {
    r = Math.min(r == null ? 1 : r, Math.floor(w / 2), Math.floor(h / 2));
    for (let i = 0; i < r; i++) {
        const k = r - i;
        Rc(x + k, y + i, w - k * 2, 1, c);
        Rc(x + k, y + h - 1 - i, w - k * 2, 1, c);
    }
    Rc(x, y + r, w, h - r * 2, c);
}

/** 小さなドット文字（高さ4）。OPEN／CLOSE の札に使う */
const PXG = {
    O: ['###', '#.#', '#.#', '###'], P: ['###', '#.#', '###', '#..'], E: ['###', '##.', '#..', '###'], N: ['#..#', '##.#', '#.##', '#..#'],
    C: ['###', '#..', '#..', '###'], L: ['#..', '#..', '#..', '###'], S: ['###', '##.', '..#', '###']
};

/** 小さなドット文字を描く（絵のドットの座標） */
function pxTextT(x, y, t, c) {
    [...t].forEach((ch, i) => PXG[ch].forEach((r, j) => [...r].forEach((v, k) => {
        if (v === '#')
            Rt(x + i * 4 + k, y + j, 1, 1, c);
    })));
}

/** だ円の明かり（段々に明るくする。v2.5.0〜） */
function pxGlow(x, y, r, c, a = .1) {
    if (pxOnlyPp)
        return;
    cx.fillStyle = c;
    cx.globalAlpha = a;
    cx.globalCompositeOperation = 'lighter';
    for (const k of [1, .72, .46])
        for (let j = -Math.round(r * k * .7); j <= r * k * .7; j++) {
            const w = Math.round(r * k * Math.sqrt(1 - (j / (r * k * .7 + .5)) ** 2));
            cx.fillRect(x - w, y + j, w * 2, 1);
        }
    cx.globalAlpha = 1;
    cx.globalCompositeOperation = 'source-over';
}

/** お客さんを来店させる */
function pxArrive(gs, bc) {
    const o = gs.map((g, i) => i).sort(() => Math.random() - .5);
    gs.forEach((g, i) => {
        if (PXC.length >= 14)
            return;
        const L = Math.random() < .5;
        PXC.push({
            x: L ? -6 : 198, L, g, bag: o.indexOf(i) < bc, st: 0, t: 0, sp: 0.8 + Math.random() * 0.7, c: Math.floor(Math.random() * 4)
        });
    });
}

/** 人の頭の上に出す、ふきだしの絵（7×6） */
const PXE = {
    joy: [['..#.#..', '.#####.', '.#####.', '..###..', '...#...'], '#e2506a'], wow: [['...#...', '...#...', '...#...', '.......', '...#...'], '#d8343f'],
    meh: [['.......', '.......', '.#.#.#.', '.......', '.......'], '#5d5068'], sad: [['...#...', '..###..', '.#####.', '.#####.', '..###..'], '#4670b6'],
    sleepy: [['.####..', '...#...', '..#....', '.####..', '.......'], '#4670b6'], angry: [['..#.#..', '.##.##.', '.......', '.##.##.', '..#.#..'], '#d8343f']
};

/** ふきだし（x・y は頭の上の中央） */
function pxEmo(x, y, m) {
    const [g, c] = PXE[m];
    Rt(x - 4, y - 9, 9, 7, '#2a1f3d');
    Rt(x - 5, y - 8, 11, 5, '#2a1f3d');
    Rt(x - 4, y - 8, 9, 5, '#fff5dc');
    Rt(x - 1, y - 3, 3, 1, '#fff5dc');
    Rt(x - 1, y - 2, 3, 1, '#2a1f3d');
    Rt(x, y - 2, 1, 1, '#fff5dc');
    Rt(x, y - 1, 1, 1, '#2a1f3d');
    g.forEach((r, j) => [...r].forEach((v, k) => {
        if (v === '#')
            Rt(x - 3 + k, y - 8 + j, 1, 1, c);
    }));
}

/**
 * 人物を描く（v2.5.0〜 絵のドットの座標。x・y は足もとの中央）。d は向き（f 正面・b うしろ・l・r）
 * o.mood：'neutral'・'happy'・'joy'・'meh'・'sad'・'wow'・'sleepy'・'angry'・'smug'（強い気持ちは、ときどき頭の上にふきだしが出る）
 * o.g：女性（長い髪・スカート）／o.bag：買い物かご／o.walk：歩きのコマ（0・1）／o.apron：エプロン／o.shades：サングラス
 */
function ppT(x, y, d, b, o) {
    const in0 = pxInPp;
    pxInPp = true;
    x = Math.round(x);
    y = Math.round(y);
    const seed = Math.abs(o.seed === undefined ? x * 7 + y * 3 : o.seed * 13);
    let m = o.mood || (o.sad ? 'sad' : 'neutral');
    if (m === 'neutral' && (fr + seed) % 46 < 2)
        m = 'blink';
    if (!pxDk) {
        cx.fillStyle = 'rgba(42,31,77,.28)';
        cx.fillRect(x - 6, y - 1, 12, 2);
        cx.fillRect(x - 4, y + 1, 8, 1);
    }
    cx.drawImage(twMan(d, o.hair || '#4a3028', b, !!o.g, o.walk || 0, !!o.apron, !!o.shades, m, !!o.bag, pxDk), x - 9, y - 22 - (o.walk && o.g ? 1 : 0));
    if (PXE[m] && (fr + seed) % 34 < (m === 'wow' || m === 'angry' ? 24 : 12)) {
        const k = pxDk;
        pxDk = false;
        pxEmo(x, y - 21, m);
        pxDk = k;
    }
    pxInPp = in0;
}

/** 人物を描く（論理座標。イベントの絵から呼ぶ。o.dir を書いた人は横向きで歩く） */
const pp = (x, y, b, o = {}) => ppT((x + 2.5) * 1.25, (y + 9.5) * 1.25, o.dir === undefined ? 'f' : o.dir ? 'l' : 'r', b, { ...o, seed: o.dir === undefined ? undefined : 3 });

/** 商品の絵（5×6）。a＝色・b＝影・W＝つや */
const PXI = [
    ['..o..', '.oWo.', '.oao.', 'oWabo', 'oabbo', 'ooooo'], ['ooooo', 'oWaao', 'oaabo', 'oWaao', 'oabbo', 'ooooo'],
    ['.ooo.', 'oWaao', 'oaaao', 'oaabo', 'oabbo', '.ooo.'], ['.ooo.', '.oao.', 'oWaao', 'oaabo', 'oabbo', '.ooo.']
];

/** 窓・戸口・札を描く。shelf は並べる商品（お店紹介の絵では見本を渡す） */
function pxLights(op, night, shelf = state.shelf) {
    const lit = op || night;
    TWS.win.forEach((x, s0) => {
        Rt(x + 3, 53, 36, 15, lit ? '#ffe07a' : '#8fc4e4');
        Rt(x + 3, 53, 36, 2, lit ? '#f0b640' : '#6ba8e0');
        Rt(x + 3, 60, 36, 1, lit ? '#c98c58' : '#6d7f9c');
        Rt(x + 3, 67, 36, 1, lit ? '#c98c58' : '#6d7f9c');
        for (let i = 0; i < 6; i++) {
            const s = shelf[s0 * 6 + i];
            if (!s || !(s.st > 0))
                continue;
            // 在庫が半分より多いと2段、少ないと下の段だけ
            const c = COL[s.id], a = twMix(c, '#2a1f3d', .06), b = twMix(c, '#2a1f3d', .34), n = s.st / (s.cap || state.cap) > .5 ? 2 : 1;
            for (let r = 0; r < n; r++)
                PXI[s.id % 4].forEach((q, j) => [...q].forEach((v, k) => {
                    if (v !== '.')
                        Rt(x + 3 + i * 6 + k, 61 - r * 7 + j, 1, 1, v === 'o' ? '#2a1f3d' : v === 'a' ? a : v === 'b' ? b : '#fff5dc');
                }));
        }
        // ガラスの光
        for (let k = 0; k < 6; k++)
            Rt(x + 36 - k, 54 + k, 2, 1, 'rgba(255,255,255,.55)');
        Rt(x + 20, 52, 1, 17, '#9a5d45');
    });
    const D = TWS.door;
    if (op) {
        Rt(D + 4, 52, 15, 26, '#f0b640');
        Rt(D + 4, 52, 15, 3, '#b8742e');
        Rt(D + 4, 70, 15, 8, '#9a5d45');
        Rt(D + 4, 73, 15, 1, '#6b3c3e');
        ppT(D + 11.5, 78, 'f', PXT.r, { apron: true, mood: 'happy' });
    }
    else {
        // しまっている戸（夜は小窓に明かり）
        Rt(D + 4, 52, 15, 26, '#9a5d45');
        for (let k = 0; k < 4; k++)
            Rt(D + 7 + k * 4, 52, 1, 26, '#6b3c3e');
        Rt(D + 4, 52, 15, 1, '#c98c58');
        Rt(D + 7, 59, 9, 7, '#2a1f3d');
        Rt(D + 8, 60, 7, 5, night ? '#ffe07a' : '#6ba8e0');
        Rt(D + 11, 60, 1, 5, '#6b3c3e');
        Rt(D + 16, 69, 2, 2, '#ffe07a');
    }
    const t = op ? 'OPEN' : 'CLOSE', w = op ? 21 : 23, x = D + 12 - Math.ceil(w / 2);
    Rt(x, 49, w, 8, '#2a1f3d');
    Rt(x + 1, 50, w - 2, 6, op ? '#fff5dc' : twMix(PXT.c, '#2a1f3d', .3));
    pxTextT(x + 2, 51, t, op ? twMix(PXT.c, '#4a0f2c', .4) : '#fff5dc');
}

/** セキュリティを描く */
function pxSec() {
    const L = state.sl || 0;
    if (!L)
        return;
    const ss = state.ss || 0;
    cx.globalAlpha = ss > 0 ? 0.45 + 0.11 * ss : 0.18;
    if (L === 1) {
        Rc(86, 36, 3, 5, '#d62828');
        Rc(87, 34, 1, 2, '#e9c46a');
    }
    if (L === 2) {
        Rc(105, 40, 3, 9, '#f4f1de');
        Rc(106, 42, 1, 1, '#d62828');
        Rc(106, 45, 1, 1, '#d62828');
    }
    if (L === 3) {
        Rc(110, 53, 9, 9, '#5a3a22');
        Rc(111, 54, 7, 3, '#e9c46a');
        Rc(113, 58, 3, 3, '#e9c46a');
    }
    if (L === 4) {
        Rc(104, 28, 7, 4, '#8d99ae');
        Rc(105, 29, 1, 1, fr % 6 < 3 ? '#ff3b3b' : '#661111');
    }
    if (L === 5) {
        for (let i = 0; i < 4; i++)
            if ((fr + i) % 4 < 3)
                Rc(88, 44 + i * 5, 16, 1, '#ff2d2d');
    }
    if (L === 6) {
        Rc(89, 34, 8, 8, '#f1ece0');
        Rc(91, 37, 1, 1, '#222');
        Rc(94, 37, 1, 1, '#222');
        Rc(92, 40, 3, 1, '#b22');
    }
    if (L === 7)
        pp(108, 57, '#1d3557', { hair: '#222' });
    if (L === 8) {
        pp(108, 57, '#1d3557');
        pp(115, 57, '#1d3557');
        pp(122, 57, '#1d3557');
    }
    if (L === 9) {
        pp(108, 57, '#6c584c', { hair: '#222', shades: true });
    }
    if (L === 10) {
        Rc(93, 12, 10, 5, '#444');
        Rc(96, 9, 4, 3, '#888');
        if (fr % 8 < 3)
            Rc(97, 17, 2, 45, 'rgba(255,40,40,.7)');
    }
    cx.globalAlpha = 1;
}

/** カラス（悪いことがあった日。上を飛んで、地面に影が落ちる） */
function pxCrows() {
    for (let k = 0; k < 3; k++) {
        const x = Math.round(TWW + 20 - ((fr * (1.6 + k * .4) + k * 90) % (TWW + 60))), y = 12 + k * 13 + (((fr >> 1) + k) % 6 < 3 ? 0 : 1), up = ((fr >> 1) + k) % 2;
        Rt(x - 2, y + 14, 8, 2, 'rgba(20,10,40,.3)');
        Rt(x, y, 5, 2, '#1a1226');
        Rt(x - 1, y, 1, 1, '#f0b640');
        Rt(x + 1, y + (up ? -3 : 2), 3, 3, '#1a1226');
        Rt(x + 5, y + 1, 2, 1, '#1a1226');
    }
}

/** 看板の色（シーシャ屋はむらさき。v2.1.0〜） */
const signC = () => isShisha() ? '#8a5cc8' : PXT.r;

/** 町の動くもの（人より奥）：えんとつの煙・ふん水・ネオン・電車・ちょうちょ */
function pxTown(lk, se, wt, op, night, sn) {
    if (lk === 'station') {
        const x = Math.round((fr * 6) % 620) - 250;
        for (let k = 0; k < 3; k++) {
            const X = x + k * 76;
            Rt(X, 1, 74, 23, '#2a1f3d');
            Rt(X + 1, 2, 72, 9, '#e6d6bc');
            Rt(X + 1, 2, 72, 2, '#fff5dc');
            Rt(X + 1, 11, 72, 12, '#bfaea4');
            Rt(X + 1, 19, 72, 2, PXT.r);
            for (let i = 0; i < 5; i++)
                Rt(X + 5 + i * 14, 12, 9, 6, night ? '#ffe07a' : '#6ba8e0');
        }
        // 駅の電車は、お店のうしろを通る
        cx.drawImage(twBase(lk, se, sn, PXT.r, PXT.c, signC()), 53, 2, 134, 42, 53, 2, 134, 42);
        return;
    }
    if (lk === 'dept')
        return;
    if (op && !fxList().includes('bomb'))
        for (let k = 0; k < 3; k++) {
            const t = (fr * .5 + k * 5) % 15, r = 2 + Math.round(t / 4);
            cx.globalAlpha = .75 - t / 22;
            Rt(Math.round(165 + t * .8 + Math.sin((fr + k * 9) / 6)), Math.round(4 - t * .7), r + 2, r, '#f3ecf4');
            cx.globalAlpha = 1;
        }
    if (lk === 'uptown') {
        const p = '#def4fa';
        for (let k = 0; k < 6; k++) {
            const t = (fr + k * 3) % 9, s = k % 2 ? 1 : -1;
            Rt(224 + Math.round(s * t * 1.1), 56 + Math.round(t * t * .3 - t * 1.9), 1, 2, p);
        }
    }
    if (lk === 'downtown')
        [[38, 16, '#f397bd'], [199, 18, '#7fe0f0']].forEach(([x, y, c], i) => {
            const on = !night || ((fr >> 2) + i) % 7;
            Rt(x, y, 7, 32, '#2a1f3d');
            Rt(x + 1, y + 1, 5, 30, on ? twMix(c, '#2a1f3d', .55) : '#3b3b58');
            for (let j = 0; j < 4; j++) {
                Rt(x + 2, y + 3 + j * 7, 3, 1, on ? c : '#55586f');
                Rt(x + 2, y + 5 + j * 7, 3, 1, on ? c : '#55586f');
                Rt(x + 3, y + 3 + j * 7, 1, 4, on ? '#fff5dc' : '#55586f');
            }
        });
    if (!night && wt === 0 && se < 2 && lk !== 'downtown')
        for (let k = 0; k < 2; k++) {
            const x = Math.round((k ? 206 : 26) + Math.sin((fr + k * 40) / 9) * 12), y = Math.round((k ? 100 : 98) + Math.sin((fr + k * 17) / 4) * 4), w = (fr + k) % 2;
            Rt(x - 1 - w, y - 1, 1 + w, 2, k ? '#ffe07a' : '#fff5dc');
            Rt(x + 1, y - 1, 1 + w, 2, k ? '#ffe07a' : '#fff5dc');
            Rt(x, y - 1, 1, 3, '#2a1f3d');
        }
}

/** 空からくるもの（人より手前）：花びら・落ち葉・雲の影・雨・雪 */
function pxSky(se, wt) {
    if (wt === 1)
        for (let k = 0; k < 3; k++) {
            const x = (fr * .5 + k * 110) % 340 - 60, y = 24 + k * 30;
            cx.fillStyle = 'rgba(42,31,90,.13)';
            [[0, 0, 50, 14], [10, -7, 28, 7], [8, 14, 34, 5]].forEach(([a, b, w, h]) => cx.fillRect(Math.round(x + a), y + b, w, h));
        }
    if (wt !== 3 && (se === 0 || se === 2))
        for (let i = 0; i < 12; i++) {
            const x = Math.round((i * 37 + fr * .7 + Math.sin((fr + i * 5) / 5) * 2) % TWW), y = Math.round((i * 23 + fr * .9) % TWH);
            Rt(x, y, 2, 1, se ? '#ee9348' : '#ffd0df');
            Rt(x + (i + (fr >> 2)) % 2, y + 1, 1, 1, se ? '#cf6a3a' : '#f397bd');
        }
    if (wt === 2) {
        for (let i = 0; i < 16; i++) {
            // 石だたみにはねる雨つぶ
            const t = (fr + i * 3) % 6, x = (i * 53 + Math.floor((fr + i * 3) / 6) * 31) % TWW, y = 84 + (i * 7 + Math.floor((fr + i * 3) / 6) * 5) % 16;
            if (t < 3)
                Rt(x - t, y, 1 + t * 2, 1, 'rgba(222,244,250,.6)');
        }
        for (let i = 0; i < 110; i++) {
            const y = (i * 47 + fr * 17 + (i * i) % 31) % (TWH + 8) - 6, x = (((i * 89 + (i * i * 7) % 53 - y * .4 - fr) % TWW) + TWW) % TWW;
            Rt(Math.round(x), y, 1, 3, 'rgba(200,230,252,.7)');
            Rt(Math.round(x) - 1, y + 3, 1, 2, 'rgba(200,230,252,.5)');
        }
    }
    if (wt === 3)
        for (let i = 0; i < 60; i++)
            Rt(Math.round((i * 29 + Math.sin((fr + i * 9) / 9) * 4 + TWW) % TWW), (i * 17 + fr) % TWH, i % 3 ? 1 : 2, i % 3 ? 1 : 2, '#ffffff');
}

/** シーシャ屋：店の中がうっすら煙っぽい（むらさきの明かりと、ただようもや。喫煙の様子は描かない。v2.1.0〜） */
function pxHaze() {
    TWS.win.forEach((w, j) => {
        Rt(w + 3, 53, 36, 15, 'rgba(138,92,200,.2)');
        for (let i = 0; i < 3; i++)
            Rt(w + 4 + Math.round((i * 11 + fr * .3 + j * 7) % 26), 55 + (i * 5) % 11 + Math.round(Math.sin((fr + i * 11) / 14)), 9, 2, 'rgba(242,232,255,.4)');
    });
}

/** お客さんを1コマ進める */
function pxStep(op) {
    const k = (op ? (state.spd || 1) : 1) * (badDay() ? 0.6 : 1);
    for (const c of PXC) {
        if (c.st === 0) {
            const dx = 93 - c.x;
            if (Math.abs(dx) <= c.sp * k + 1) {
                c.x = 93;
                c.st = 1;
                c.t = 8;
            }
            else
                c.x += Math.sign(dx) * c.sp * k;
        }
        else if (c.st === 1) {
            if ((c.t -= k) <= 0) {
                c.st = 2;
                c.L = Math.random() < .5;
            }
        }
        else {
            c.x += (c.L ? -1 : 1) * c.sp * k;
            if (c.x < -12 || c.x > 204)
                c.dead = 1;
        }
    }
    for (let i = PXC.length; i--;)
        if (PXC[i].dead)
            PXC.splice(i, 1);
}

/** ドット絵の描画（1フレーム） */
function drawPx() {
    const se = seaOf(Math.max(state.day, 1)), wt = state.weather, op = state.phase === 'open';
    const hr = op ? state.openH + Math.floor(state.t / 5) : (state.phase === 'prep' ? state.openH : 21), night = hr >= 19 || hr < 6;
    const bad = badDay(), lk = state.loc || 'suburb', ind = !!locF('indoor'), F = fxList();
    const sn = !ind && (wt === 3 || F.includes('snow'));
    // お店の屋根・看板の色：スタイルの店はスタイルの色、いつもの・シーシャ屋はイメージカラー（v2.3.0〜）
    const sty = styAlt();
    PXT.r = sty ? sty.r : PXB.r;
    PXT.c = sty ? sty.c : PXB.c;
    cx.imageSmoothingEnabled = false;
    cx.drawImage(twBase(lk, se, sn, PXT.r, PXT.c, signC()), 0, 0);
    pxTown(lk, se, wt, op, night, sn);
    // 天気の色あい（マイナスのイベントの日は閉店まで赤い。v1.4.1〜）
    const tint = bad ? 'rgba(170,20,50,.3)' : ind ? '' : [, 'rgba(60,60,110,.12)', 'rgba(36,48,104,.28)', 'rgba(120,140,190,.1)'][wt];
    if (tint)
        Rt(0, 0, TWW, TWH, tint);
    pxLights(op, night);
    pxSec();
    if (state.kama)
        pxKama();
    pxFxShop();
    pxStep(op);
    pxPeople(op);
    pxFxTop();
    cv.classList.toggle('quake', F.includes('quake'));
    if (bad)
        pxCrows();
    if (!ind)
        pxSky(se, wt);
    if (night) {
        // 屋内（デパート・駅ナカ）は照明があるので、暗くするのは少しだけ
        Rt(0, 0, TWW, TWH, ind ? 'rgba(18,20,70,.2)' : 'rgba(18,20,74,.54)');
        pxLights(op, true);
        pxFxWin();
        // 看板・窓・街灯・おとなりの明かり
        if (!ind) {
            twShopText((x, y, c) => Rt(x, y, 1, 1, c), TWS.sign + 8, 21, '#fff5dc', '#2a1f3d');
            pxGlow(120, 26, 34, '#ff9a40', .05);
            pxGlow(85, 80, 30, '#ff9a30', .09);
            pxGlow(155, 80, 30, '#ff9a30', .09);
            pxGlow(193, 53, 20, '#ffa030', .12);
            Rt(191, 50, 4, 4, '#fff6c4');
            pxGlow(193, 85, 20, '#ff9a30', .09);
            if (lk === 'downtown')
                [-10, 196].forEach((x, k) => {
                    for (let i = 0; i < 9; i++)
                        if ((i * 7 + k * 3) % 5 > 1)
                            Rt(x + 5 + (i % 3) * 11, 18 + Math.floor(i / 3) * 13, 6, 8, '#ffe07a');
                });
            else {
                Rt(7, 52, 5, 8, '#ffe07a');
                Rt(14, 52, 5, 8, '#ffe07a');
                Rt(7, 55, 12, 1, '#9a5d45');
                pxGlow(13, 58, 20, '#ff9a30', .08);
            }
        }
        pxDk = true;
        pxPeople(op);
        // 窓・戸口の描き直しで隠れた、イベントの人物（行列・泥棒など）を手前に描き直す。窓のステッカーも描き直す（v1.5.1）
        pxOnlyPp = true;
        pxFxTop();
        pxOnlyPp = false;
        pxDk = false;
        pxFxPay();
    }
    if (isShisha())
        pxHaze();
}

/** ふちどりのある四角（絵のドットの座標。上は明るく、下は暗く） */
function Rbx(x, y, w, h, c) {
    Rt(x, y, w, h, '#2a1f3d');
    Rt(x + 1, y + 1, w - 2, h - 2, c);
    Rt(x + 1, y + 1, w - 2, 1, twMix(c, '#fff6dc', .45));
    Rt(x + 1, y + h - 2, w - 2, 1, twMix(c, '#2a1f3d', .35));
}

/** 車（絵のドットの座標。x・y は左上。幅 w・高さ約 13。c は車体の色。v2.5.0〜） */
function pxCarT(x, y, w, c) {
    x = Math.round(x);
    y = Math.round(y);
    const r = Math.round(w * .2), t = Math.round(w * .58), n = w > 30 ? 3 : 2, g = Math.floor((t - 3) / n);
    Rt(x + 1, y + 12, w - 2, 2, 'rgba(42,31,77,.35)');
    Rbx(x + r, y, t, 7, c);
    for (let i = 0; i < n; i++)
        Rt(x + r + 2 + i * g, y + 2, g - 1, 4, '#a4d8f2');
    Rbx(x, y + 5, w, 7, c);
    Rt(x + 1, y + 8, 2, 2, '#ffe07a');
    Rt(x + w - 3, y + 8, 2, 2, '#fff6c4');
    [x + 3, x + w - 8].forEach(q => {
        Rt(q, y + 9, 5, 5, '#2a1f3d');
        Rt(q + 1, y + 10, 3, 3, '#9ca2ae');
        Rt(q + 2, y + 11, 1, 1, '#3b3b58');
    });
}

/** 炎の絵（9×12）。3コマ */
const PXFL = [
    ['....r....', '...rr....', '...rrr.r.', '.r.rorrr.', '.rrroorr.', 'rrroooorr', 'rroooyorr', 'rrooyyoor', 'rroyyyyor', 'rroywwyor', '.royywor.', '..rrrrr..'],
    ['.....r...', '....rr...', '.r.rrr...', '.rrrorr..', '.rroorrr.', 'rroooorrr', 'rrooyoorr', 'roooyyorr', 'rroyyyyor', 'royywwyor', '.rowwyor.', '..rrrrr..'],
    ['...r.....', '...rr..r.', '..rrrr.r.', '..rrorrr.', '.rroorrrr', 'rrrooorrr', 'rroyooorr', 'rroyyooor', 'royyyyorr', 'roywwyyor', '.rowyyor.', '..rrrrr..']
];

/** かまくらボーナスの日：店の前のかまくらと甘酒の鍋 */
function pxKama() {
    const X = 204, Y = 54;
    for (let r = 0; r < 26; r++) {
        const k = Math.round(18 * Math.sqrt(1 - ((25 - r) / 26) ** 2));
        Rt(X + 18 - k - 1, Y + r, k * 2 + 2, 1, '#6f82ac');
        Rt(X + 18 - k, Y + r, k * 2, 1, r % 7 === 6 ? '#cfdeec' : '#ffffff');
        Rt(X + 18 + Math.round(k * .5), Y + r, Math.round(k * .5), 1, '#dbe6f1');
        if (r % 7 !== 6)
            for (let i = (Math.floor(r / 7) % 2) * 5; i < k * 2 - 1; i += 10)
                Rt(X + 18 - k + i, Y + r, 1, 1, '#cfdeec');
    }
    Rt(X + 9, Y - 1, 18, 1, '#6f82ac');
    for (let r = 0; r < 15; r++) {
        const k = r < 4 ? [3, 5, 6, 7][r] : 7;
        Rt(X + 18 - k, Y + 11 + r, k * 2, 1, '#6f82ac');
        Rt(X + 19 - k, Y + 11 + r, k * 2 - 2, 1, r < 2 ? '#6b3c3e' : '#ffb84a');
    }
    if (state.kama === 1)
        ppT(X + 18, Y + 27, 'f', '#f0b640', { apron: true, mood: 'happy', seed: 4 });
    else {
        Rbx(160, 74, 14, 9, '#55586f');
        Rt(162, 75, 10, 2, '#fff5dc');
        for (let k = 0; k < 2; k++)
            Rt(163 + k * 6, 68 - (fr + k * 3) % 5, 2, 4, 'rgba(255,255,255,.75)');
    }
}

/** 店員の立つ場所（絵のドットの x。戸口の前はあける） */
const PXCL = [142, 100, 160, 82, 178, 64, 200, 46, 216, 30, 232, 14];

/** お客さんと店員を描く（夜は窓の明かりより手前に描き直す）。表情：買えて帰る客はにこにこ、買えずに帰る客はがっかり、マイナスのイベントの日は落ち込み */
function pxPeople(op) {
    const bd = badDay(), F = fxList(), wow = ['quake', 'bomb', 'car', 'robber', 'flood'].some(k => F.includes(k)), L = [];
    const n = Math.min(state.clerk, 12), e = eff(), pal = ['#2b7fd1', '#e0604f', '#3f9c62', '#8456c4'];
    for (let i = 0; i < n; i++) {
        const sad = e < 0 || state.dn > 0;
        L.push([PXCL[i], 87 - (op && ((fr >> 2) + i) % 5 < 1 ? 1 : 0), 'f', e < 0 ? '#7a2e2e' : (state.dn > 0 ? '#7f8c99' : pal[i % 4]),
            { apron: true, hair: (i % 3 ? MH : FH)[i % 4], g: i % 3 === 0, seed: i + 5, mood: sad ? 'sad' : (wow ? 'wow' : (op ? (((fr >> 4) + i) % 5 ? 'happy' : 'joy') : (state.phase === 'closed' && state.day > 0 ? 'sleepy' : 'neutral'))), apron: !sad }]);
    }
    PXC.forEach(c => {
        if (c.st === 1)
            return;
        const x = (c.x + 2.5) * 1.25, near = Math.max(0, 1 - Math.abs(x - 119.4) / 24), lane = 88 + Math.floor(c.sp * 1000) % 7;
        const wk = Math.floor(fr / 2 + c.c) % 2, mood = bd ? 'sad' : (wow ? 'wow' : (c.st === 2 ? (c.bag ? (c.c % 2 ? 'joy' : 'happy') : 'meh') : 'neutral'));
        L.push([x, lane + (83 - lane) * near, c.st === 0 && near > .75 ? 'b' : (c.st === 0 ? c.x < 93 : !c.L) ? 'r' : 'l', bd ? '#6b6f78' : (c.g ? FP : MP)[c.c],
            { g: c.g, hair: (c.g ? FH : MH)[c.c], bag: c.bag && c.st === 2, mood, walk: wk, seed: Math.floor(c.sp * 1000) }]);
    });
    // 奥の人から順に
    L.sort((a, b) => a[1] - b[1]).forEach(a => ppT(...a));
}
