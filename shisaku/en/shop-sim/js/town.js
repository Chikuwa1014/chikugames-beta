/**
 * town.js — お店の絵の「町」（v2.5.0〜。昔のRPGのような、少し上から見下ろしたドット絵）。
 * 240×115 ドット。1ドットずつ配列（TwCv）に置いて作り、場所・季節・雪・色の組み合わせごとに1枚の絵にしてためておく（twBase）。
 * 動くもの・明かり・天気は pixel.js が毎フレーム上から描く。pixel.js の前に読む。
 */

/** 絵の大きさ（ドット） */
const TWW = 240, TWH = 115;

/** 色の段（暗い→明るい）。K＝輪郭・G＝草木・W＝木材・S＝石・B＝青・P＝桜・Y＝黄・A＝鉄・V＝紫・N＝れんが */
const TWR = {
    K: ['#2a1f3d'], G: ['#173a40', '#1f5e4e', '#32894f', '#62b455', '#a6d968', '#dcf39a'], W: ['#432739', '#6b3c3e', '#9a5d45', '#c98c58', '#edc07e'],
    S: ['#5d5068', '#8d7f8c', '#bfaea4', '#e6d6bc', '#fff5dc'], B: ['#2d3f7a', '#4670b6', '#6ba8e0', '#a4d8f2', '#def4fa'],
    P: ['#8c386c', '#cf5e96', '#f397bd', '#ffc8da', '#fff0f2'], Y: ['#b8742e', '#f0b640', '#ffe07a', '#fff6c4'], F: ['#b86c52', '#eeb088', '#ffd8b0'],
    A: ['#3b3b58', '#55586f', '#747a8c', '#9ca2ae'], V: ['#4a3478', '#7a56b0', '#ab88dc'], N: ['#6e2340', '#a83a4a', '#df5a55', '#ff8f74', '#ffc8a2'],
    I: ['#6f82ac', '#9db4d2', '#cfdeec', '#f0f6fb', '#ffffff']
};

/** 季節の草（影・こい・地・明るい）と葉の色 */
const TW_GRASS = [['#1f5e4e', '#32894f', '#62b455', '#a6d968'], ['#1a5c46', '#2a8048', '#4fa84c', '#8fd05c'], ['#6e5230', '#96743a', '#c2a04a', '#e2c86e'], ['#8ea2c2', '#b9cbdf', '#e6eef6', '#ffffff']];
const TW_LEAF = {
    green: TWR.G, cherry: ['#8c386c', '#b84a82', '#e07fae', '#f7a8c8', '#ffd0df', '#fff0f2'],
    maple: ['#6b2a34', '#9c3f35', '#cf6a3a', '#ee9348', '#ffbf66', '#ffe6a0'], snow: ['#1b4148', '#27665a', '#3f8a72', '#cfe0ec', '#f4f9fd', '#ffffff']
};

/** 2つの色をまぜる（k＝b の割合） */
const twMix = (a, b, k) => {
    const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), x = p(a), y = p(b);
    return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('');
};

/** 1色から、暗い→明るいの5段を作る（影は紫へ、光は黄へ寄せる） */
const twRamp = c => [twMix(c, '#2a1f3d', .72), twMix(c, '#4a1f48', .5), twMix(c, '#701f42', .24), twMix(c, '#ffe0a8', .12), twMix(c, '#fff0cc', .52)];

/** 決まった並びの乱数（絵が毎回同じになるように） */
function twRnd(s) {
    s = s * 7919 + 17;
    return n => {
        s = (s * 1103515245 + 12345) % 2147483648;
        return Math.floor(s / 2147483648 * n);
    };
}
const twPick = (r, a) => a[r(a.length)];

/** ドットを置く紙。色は '#rrggbb' か 'S3' のような段の名前。絵の型（文字の並び）は st で置く */
class TwCv {
    constructor(w, h) {
        this.w = w;
        this.h = h;
        this.p = new Array(w * h).fill('');
    }
    c(c) {
        return !c || c[0] === '#' ? c : TWR[c[0]][+c[1]];
    }
    px(x, y, c) {
        if (c && x >= 0 && y >= 0 && x < this.w && y < this.h)
            this.p[y * this.w + x] = this.c(c);
    }
    r(x, y, w, h, c) {
        for (let j = 0; j < h; j++)
            for (let i = 0; i < w; i++)
                this.px(x + i, y + j, c);
    }
    box(x, y, w, h, c, o = 'K0') {
        this.r(x, y, w, h, o);
        this.r(x + 1, y + 1, w - 2, h - 2, c);
    }
    st(rows, pal, x, y, fl) {
        rows.forEach((r, j) => {
            for (let i = 0; i < r.length; i++) {
                const ch = r[fl ? r.length - 1 - i : i];
                if (ch !== '.')
                    this.px(x + i, y + j, pal[ch]);
            }
        });
    }
    /** 影にする（むらさきへ少し寄せる） */
    dark(x, y, w, h, m) {
        for (let j = y; j < y + h; j++)
            for (let i = x; i < x + w; i++)
                if (i >= 0 && j >= 0 && i < this.w && j < this.h && (!m || m(i, j)) && this.p[j * this.w + i])
                    this.p[j * this.w + i] = twMix(this.p[j * this.w + i], '#2a1f4d', .34);
    }
    toCanvas() {
        const c = document.createElement('canvas');
        c.width = this.w;
        c.height = this.h;
        const g = c.getContext('2d'), d = g.createImageData(this.w, this.h);
        this.p.forEach((v, i) => {
            if (v) {
                const n = parseInt(v.slice(1), 16);
                d.data.set([n >> 16, n >> 8 & 255, n & 255, 255], i * 4);
            }
        });
        g.putImageData(d, 0, 0);
        return c;
    }
}

/* ---------- 素材 ---------- */

/** 屋根がわら。rp は暗い→明るいの5段 */
function twShingles(c, x, y, w, h, rp, seed) {
    const rd = twRnd(seed), t = {}, rh = 5, sw = 7;
    for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
            const row = Math.floor(j / rh), jj = j % rh, u = i + (row % 2 ? 3 : 0), k = u % sw, key = row + '_' + Math.floor(u / sw);
            if (!(key in t))
                t[key] = twPick(rd, [0, 0, 0, 0, 1, -1]);
            let q = jj === 0 ? (k ? 1 : 0) : jj === rh - 1 ? (k === 0 || k === sw - 1 ? 0 : k < sw - 2 ? 3 : 2) : k === 0 ? 0 : k === 1 ? 3 : 2;
            if (q === 2)
                q += t[key];
            c.px(x + i, y + j, rp[q]);
        }
}

/** れんが・石積み。rp は4段 */
function twBricks(c, x, y, w, h, rp, bw = 8, bh = 4, seed = 2) {
    const rd = twRnd(seed), t = {};
    for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
            const row = Math.floor(j / bh), jj = j % bh, u = i + (row % 2 ? bw >> 1 : 0), k = u % bw, key = row + '_' + Math.floor(u / bw);
            if (!(key in t))
                t[key] = twPick(rd, [0, 0, 0, -1]);
            c.px(x + i, y + j, rp[jj === bh - 1 || k === bw - 1 ? 0 : jj === 0 && k < bw - 2 ? 3 : 2 + t[key]]);
        }
}

/** 石だたみ（大きさのちがう石をならべる）。rp は4段 */
function twCobbles(c, inside, rp, seed) {
    const rd = twRnd(seed), rh = 6;
    for (let j = 0; j < TWH; j += rh)
        for (let i = -rd(7); i < TWW;) {
            const sw = 6 + rd(5), t = twPick(rd, [0, 0, 0, 1, -1]);
            for (let b = 0; b < rh; b++)
                for (let a = 0; a < sw; a++) {
                    if (!inside(i + a, j + b))
                        continue;
                    const e = a === sw - 1 || b === rh - 1 || ((a === 0 || a === sw - 2) && (b === 0 || b === rh - 2));
                    c.px(i + a, j + b, rp[e ? 0 : b === 0 || a === 0 ? 3 : b === rh - 2 || a === sw - 2 ? 1 : 2 + t]);
                }
            i += sw;
        }
}

/** 四角いタイルの床（繁華街の歩道・屋内） */
function twTiles(c, x, y, w, h, s, a, b, line, hi) {
    for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
            const u = (x + i) % s, v = (y + j) % s, k = (Math.floor((x + i) / s) + Math.floor((y + j) / s)) % 2;
            c.px(x + i, y + j, u === s - 1 || v === s - 1 ? line : u === 0 || v === 0 ? hi : k ? a : b);
        }
}

function twGrass(c, g, seed) {
    c.r(0, 0, TWW, TWH, g[2]);
    const rd = twRnd(seed), A = ['a..a.', 'aa.a.', '.aaa.'], B = ['b.b', '.b.'];
    for (let k = 0; k < 320; k++) {
        const x = rd(TWW), y = rd(TWH);
        c.st(k % 3 ? A : B, { a: g[1], b: g[3] }, x, y);
    }
}

function twFlower(c, x, y, k) {
    const [a, b] = { r: ['N3', 'N2'], y: ['Y2', 'Y1'], w: ['S4', 'S3'], p: ['P3', 'P2'], v: ['V2', 'V1'] }[k];
    c.st(['.a.', 'aYb', '.b.', 'g.g', '.g.'], { a, b, Y: k === 'y' ? 'N2' : 'Y1', g: 'G1' }, x, y);
}

/** 葉のかたまり：葉を1枚ずつうろこ状に置いて、左上から光を当てる */
function twLeaf(c, cx0, cy0, r, rp, seed) {
    const rd = twRnd(seed * 31 + 7), lv = [];
    for (let j = -r - 2; j <= r + 2; j += 3)
        for (let i = -r - 2; i <= r + 2; i += 4)
            lv.push([i + rd(3) - 1 + ((j + r + 2) / 3 % 2 ? 2 : 0), j + rd(2), twPick(rd, [0, 0, 0, .18, -.18])]);
    const ds = (x, y, l) => Math.sqrt((x * .8 + l[0] * .2) ** 2 + (y * .8 + l[1] * .2) ** 2 * 1.15);
    for (let y = -r - 1; y <= r + 1; y++)
        for (let x = -r - 1; x <= r + 1; x++) {
            let l = lv[0], m = 1e9;
            for (const q of lv) {
                const d = (q[0] - x) ** 2 + ((q[1] - y) * 1.35) ** 2;
                if (d < m) {
                    m = d;
                    l = q;
                }
            }
            if (ds(x, y, l) > r)
                continue;
            if (Math.max(ds(x + 1, y, l), ds(x - 1, y, l), ds(x, y + 1, l), ds(x, y - 1, l)) > r) {
                c.px(cx0 + x, cy0 + y, rp[y > -r * .2 || x > r * .4 ? 0 : 1]);
                continue;
            }
            const v = (-l[0] * .5 - l[1] * .9) / r + l[2];
            let k = 1 + (v > -.5) + (v > .02) + (v > .6) + (v > 1);
            if ((y - l[1] >= 1 && x >= l[0]) || x - l[0] >= 2)
                k--;
            c.px(cx0 + x, cy0 + y, rp[Math.max(1, Math.min(5, k))]);
        }
}

/** 木（x・y は根もと。s＝2 は小さい木）。fruit＝実の色 */
function twTree(c, x, y, rp, s, fruit) {
    c.dark(x - 15, y - 3, 31, 7, (i, j) => ((i - x) / 15) ** 2 + ((j - y) / 3.4) ** 2 < 1);
    c.st(['...oWwwdo...', '...oWwwdo...', '...oWwddo...', '...oWwwdo...', '...oWwddo...', '...oWwwdo...', '..oWwwddo...', '..oWwwwddo..', '.oWwdwwddoo.', 'oWwoowdoodwo', 'ooo..oo..ooo'],
        { o: 'K0', W: 'W3', w: 'W2', d: 'W1' }, x - 6, y - 10);
    (s === 2 ? [[0, -25, 7], [-7, -19, 7], [7, -19, 7], [0, -15, 8]] : [[-6, -34, 8], [6, -35, 8], [0, -40, 8], [-12, -25, 8], [12, -25, 8], [0, -29, 10], [-7, -19, 8], [8, -19, 8], [0, -18, 8]])
        .forEach(([a, b, r], k) => twLeaf(c, x + a, y + b, r, rp, k));
    if (fruit)
        [[-9, -27], [5, -36], [9, -21], [-3, -20], [1, -30], [-7, -37]].forEach(([a, b]) => c.st(['.oo.', 'oRro', 'orro', '.oo.'], { o: 'N0', R: 'N3', r: 'N2' }, x + a, y + b));
}

function twBush(c, x, y, rp) {
    c.dark(x - 9, y + 3, 19, 3);
    [[-5, 1, 5], [5, 1, 5], [0, -2, 6]].forEach(([a, b, r], k) => twLeaf(c, x + a, y + b, r, rp, k + x));
}

function twBarrel(c, x, y) {
    c.st(['..oooooooo..', '.oWWwwwwddo.', 'oWwwwwwwwddo', 'oaaaaaaaaabo', 'oWwoWwwowddo', 'oWwoWwwowddo', 'oWwoWwwowddo', 'oWwoWwwowddo', 'oaaaaaaaaabo', 'oWwoWwwowddo', '.oWwwwwwddo.', '..oooooooo..'],
        { o: 'K0', W: 'W4', w: 'W3', d: 'W2', a: 'A3', b: 'A2' }, x, y);
}

function twCrate(c, x, y, k) {
    const [a, b, d] = { r: ['N3', 'N2', 'N1'], y: ['Y2', 'Y1', 'Y0'], g: ['G4', 'G3', 'G2'] }[k];
    c.st(['.oooooooooooo.', 'oabcabcabcabco', 'obbcbbcbbcbbco', 'oWWWWWWWWWWWWo', 'owwwwwwwwwwwdo', 'oddddddddddddo', 'oWWWWWWWWWWWWo', 'owwwwwwwwwwwdo', 'oooooooooooooo'],
        { o: 'K0', W: 'W4', w: 'W3', d: 'W1', a, b, c: d }, x, y);
}

/** 植木鉢（冬は花のかわりに小さな常緑） */
function twPot(c, x, y, f, sn) {
    if (sn)
        twLeaf(c, x + 6, y - 3, 5, TW_LEAF.snow, x);
    else
        [...f].forEach((k, i) => twFlower(c, x + 1 + i * 3, y - 4 - i % 2, k));
    c.st(['oooooooooooo', 'oRRrrrrrrrdo', '.oRrrrrrrdo.', '.oRrrrrrrdo.', '..oooooooo..'], { o: 'K0', R: 'N3', r: 'N2', d: 'N1' }, x, y);
}

/** 街灯（x・y は足もと） */
function twLamp(c, x, y) {
    c.st(['...oo...', '..oAAo..', '.oAaaao.', 'oooooooo', '.oYyyYo.', '.oyWWyo.', '.oyWWyo.', '.oYyyYo.', '.oooooo.', '...oo...', '..oAao..'],
        { o: 'K0', A: 'A2', a: 'A1', Y: 'S3', y: 'S4', W: 'Y3' }, x - 4, y - 36);
    for (let j = 0; j < 24; j++)
        c.st(['.oAo.'], { o: 'K0', A: j % 7 ? 'A2' : 'A3' }, x - 3, y - 25 + j);
    c.st(['..oAao..', '.oAaaao.', 'oooooooo'], { o: 'K0', A: 'A2', a: 'A1' }, x - 4, y - 3);
}

function twWell(c, x, y, sn) {
    c.dark(x - 1, y + 27, 24, 4);
    c.st(['......oooooooooo......', '....ooRRRRRRRRRRoo....', '..ooRrrrrrrrrrrrrroo..', '.oRrrdrrrdrrrdrrrdrro.', 'oRrrrrrrrrrrrrrrrrrrdo', 'oddddddddddddddddddddo', 'oooooooooooooooooooooo'],
        { o: 'K0', R: sn ? 'I4' : 'B3', r: sn ? 'I3' : 'B2', d: sn ? 'I2' : 'B1' }, x, y);
    [2, 17].forEach(a => c.box(x + a, y + 6, 3, 14, 'W3'));
    c.r(x + 11, y + 7, 1, 6, 'W4');
    c.st(['oooooo', 'oWwwdo', 'oWwwdo', '.oooo.'], { o: 'K0', W: 'W4', w: 'W3', d: 'W2' }, x + 8, y + 12);
    c.st(['...oooooooooooooooo...', '.ooSSSSSSSSSSSSSSSSoo.', 'oSSKKKKKKKKKKKKKKKKSSo', 'oSKKBBBBBBBBBBBBBBKKSo', 'oSSKKKKKKKKKKKKKKKKSSo', 'osSSSSoSSSSSoSSSSSSsso', 'ossssdossssdossssddsdo', 'oooooooooooooooooooooo', 'osSSoSSSSSoSSSSSoSSsdo', 'ossdossssdossssdossddo', '.oddodddddodddddoddoo.', '...oooooooooooooooo...'],
        { o: 'K0', S: 'S3', s: 'S2', d: 'S1', K: 'K0', B: 'B2' }, x, y + 18);
}

/** ふん水（高級住宅街）。水の動きは pixel.js */
function twFountain(c, x, y) {
    c.dark(x - 1, y + 17, 28, 4);
    c.st(['........oooooooooo........', '....ooooSSSSSSSSSSoooo....', '..ooSSSSBBBBBBBBBBSSSSoo..', '.oSSBBBBBBBbbbbBBBBBBBSSo.', 'oSSBBBBBBBBBBBBBBBBBBBBSSo', 'oSSSBBBBBBBBBBBBBBBBBBSSSo', 'osSSSSSBBBBBBBBBBBBSSSSSdo', 'ossssSSSSSSSSSSSSSSSSssddo', 'ossssssssssssssssssssssddo', '.oddssssssssssssssssssddo.', '..ooddddddddddddddddddoo..', '....oooooooooooooooooo....'],
        { o: 'K0', S: 'S4', s: 'S3', d: 'S2', B: 'B2', b: 'B4' }, x, y + 7);
    c.box(x + 11, y + 1, 4, 13, 'S3');
    c.box(x + 7, y, 12, 4, 'S4');
}

/** 手前に下りる大きな屋根。sn＝雪 */
function twRoof(c, x, y, w, h, rp, seed, sn) {
    c.box(x, y, w, h, rp[2]);
    twShingles(c, x + 1, y + 4, w - 2, h - 6, rp, seed);
    c.r(x + 1, y + 1, w - 2, 3, rp[3]);
    c.r(x + 1, y + 1, w - 2, 1, rp[4]);
    c.r(x + 1, y + 4, w - 2, 1, rp[0]);
    for (let i = x + 8; i < x + w - 4; i += 9)
        c.r(i, y + 1, 1, 3, rp[1]);
    c.r(x + 1, y + h - 3, w - 2, 1, rp[3]);
    c.r(x + 1, y + h - 2, w - 2, 1, rp[1]);
    [x, x + w - 4].forEach(a => {
        c.box(a, y, 4, h, rp[3]);
        c.r(a + 2, y + 1, 1, h - 2, rp[1]);
    });
    if (sn)
        for (let i = 1; i < w - 1; i++) {
            const d = 13 + Math.round(3 * Math.sin((i + seed) / 5) + 2 * Math.sin(i / 2.3)), e = (i + seed) % 11;
            c.r(x + i, y + 1, 1, d, 'I4');
            c.px(x + i, y + d, 'I2');
            c.px(x + i, y + d + 1, 'I1');
            c.r(x + i, y + h - 4 - (e < 6 ? 1 : 0), 1, 3, 'I4');
            c.px(x + i, y + h - 2, 'I2');
        }
}

/** 窓（家の飾り） */
function twWin(c, x, y, w, h) {
    c.box(x, y, w, h, 'W3');
    c.box(x + 2, y + 2, w - 4, h - 4, 'B2');
    c.r(x + 3, y + 3, (w >> 1) - 4, 2, 'B4');
    c.r(x + (w >> 1) - 1, y + 2, 2, h - 4, 'W2');
    c.r(x + 2, y + (h >> 1) - 1, w - 4, 1, 'W2');
}

/** 左のおとなりさん。kind：home＝民家・villa＝お屋敷 */
function twHouse(c, kind, sn) {
    const v = kind === 'villa';
    c.box(-6, 40, 48, 36, v ? 'S3' : 'S4');
    if (v)
        c.r(-5, 44, 46, 20, 'S4');
    twBricks(c, -5, 64, 46, 11, ['S1', 'S2', 'S3', 'S4'], 8, 4, 2);
    [24, 38].forEach(a => {
        c.box(a, 40, 4, 36, v ? 'S3' : 'W2');
        c.r(a + 1, 41, 1, 34, v ? 'S4' : 'W3');
    });
    twWin(c, 4, 49, 18, 14);
    c.box(28, 45, 10, 8, v ? 'V1' : 'W1');
    c.box(28, 53, 10, 23, v ? 'V1' : 'W2');
    c.r(29, 54, 8, 1, v ? 'V2' : 'W3');
    c.r(32, 54, 1, 21, v ? 'V0' : 'W1');
    c.px(35, 65, 'Y2');
    twRoof(c, -12, 4, 60, 40, v ? ['#33245c', '#4a3478', '#7a56b0', '#ab88dc', '#d6bff2'] : ['#1b2858', ...TWR.B], 9, sn);
    c.dark(-5, 44, 46, 3);
}

/** 繁華街のビル（上から見下ろした屋上と正面。x〜w。ネオンは pixel.js） */
function twTower(c, x, w, rp, seed, sn) {
    c.box(x, -2, w, 78, rp[2]);
    // 屋上
    c.box(x, -2, w, 16, sn ? 'I3' : 'A2');
    c.r(x + 2, 0, w - 4, 11, sn ? 'I4' : 'A1');
    c.box(x + 6, 2, 12, 8, 'A3');
    c.r(x + 8, 4, 8, 1, 'A1');
    c.r(x + 8, 6, 8, 1, 'A1');
    twBricks(c, x + 1, 14, w - 2, 44, rp, 8, 4, seed);
    for (let j = 0; j < 3; j++)
        for (let i = 0; i < Math.floor((w - 16) / 11); i++) {
            const X = x + 4 + i * 11, Y = 17 + j * 13;
            c.box(X, Y, 8, 10, 'B1');
            c.r(X + 1, Y + 1, 6, 2, 'B3');
            c.r(X + 1, Y + 3, 2, 2, 'B2');
            c.r(X - 1, Y + 9, 10, 2, 'S3');
        }
    // 1階のお店
    c.box(x, 56, w, 20, 'A1');
    c.box(x + 4, 61, w - 22, 11, 'B2');
    c.r(x + 5, 62, w - 24, 2, 'B4');
    c.box(x + w - 15, 60, 11, 16, 'A2');
    c.box(x + w - 13, 62, 7, 14, 'B1');
    for (let i = 0; i < w; i++) {
        const k = (i >> 2) % 2;
        c.r(x + i, 55, 1, 5, k ? 'V1' : 'S4');
        c.px(x + i, 55, 'K0');
        c.px(x + i, 60, 'K0');
    }
}

/** 看板の文字（7×8） */
const TWF = {
    S: ['.#####.', '##...##', '##.....', '######.', '.######', '.....##', '##...##', '.#####.'], H: ['##...##', '##...##', '##...##', '#######', '#######', '##...##', '##...##', '##...##'],
    O: ['.#####.', '##...##', '##...##', '##...##', '##...##', '##...##', '##...##', '.#####.'], P: ['######.', '##...##', '##...##', '######.', '#####..', '##.....', '##.....', '##.....']
};

/** 看板 SHOP（put は (x, y, 色) の1ドット描き。夜の描き直しにも使う） */
const twShopText = (put, x, y, c, s) => [[1, s], [0, c]].forEach(([o, k]) => [...'SHOP'].forEach((ch, i) => TWF[ch].forEach((r, j) => [...r].forEach((q, a) => {
    if (q === '#')
        put(x + i * 9 + a + o, y + j + o, k);
}))));

/** お店の位置（イベントの絵は、この位置に合わせてある） */
const TWS = { x: 60, w: 120, door: 109, win: [64, 134], sign: 94 };

/** お店（窓の中・戸口・札は pixel.js の pxLights）。R＝日よけ・看板の色、C＝屋根の色 */
function twShop(c, R, C, SG, sn, season) {
    const X = TWS.x, W = TWS.w, D = TWS.door, rr = twRamp(R), rc = twRamp(C), rs = twRamp(SG);
    c.dark(X + W, 48, 7, 31);
    c.dark(X - 2, 78, W + 9, 3);
    c.box(X, 44, W, 35, 'S4');
    twBricks(c, X + 1, 69, W - 2, 9, ['S0', 'S1', 'S2', 'S3'], 9, 5, 5);
    c.r(X + 1, 68, W - 2, 1, 'K0');
    [0, W - 5].forEach(a => {
        c.box(X + a, 44, 5, 35, 'W2');
        c.r(X + a + 1, 45, 1, 33, 'W3');
    });
    TWS.win.forEach(x => {
        c.box(x, 50, 42, 21, 'W3');
        c.r(x + 1, 51, 40, 1, 'W4');
        c.box(x + 2, 52, 38, 17, 'Y2');
        c.box(x + 1, 71, 40, 6, 'W2');
        c.r(x + 2, 72, 38, 1, 'W3');
        for (let k = 0; k < 10; k++) {
            c.st(['.gg.', 'gGGg', '.gg.'], season === 3 ? { g: 'I2', G: 'I4' } : { g: 'G1', G: 'G3' }, x + 1 + k * 4, 69);
            if (season !== 3)
                c.st(['.a.', 'aYb', '.b.'], { a: ['N3', 'P3', 'S4'][k % 3], b: ['N2', 'P2', 'S3'][k % 3], Y: 'Y1' }, x + 2 + k * 4, 68 + k % 2);
        }
    });
    c.box(D, 48, 23, 31, 'W2');
    c.r(D + 1, 49, 21, 1, 'W4');
    c.r(D + 1, 49, 1, 29, 'W3');
    c.box(D + 3, 51, 17, 28, 'W0');
    c.box(D - 2, 78, 27, 5, 'S3');
    c.r(D - 1, 79, 25, 1, 'S4');
    c.r(D - 1, 81, 25, 1, 'S2');
    twRoof(c, X - 7, 7, W + 14, 36, rc, 7, sn);
    c.dark(X + 1, 43, W - 2, 2);
    // えんとつ
    const E = X + W - 21;
    c.box(E, 6, 14, 21, 'S2');
    twBricks(c, E + 1, 10, 12, 16, ['S0', 'S1', 'S2', 'S3'], 6, 4, 3);
    c.box(E - 2, 3, 18, 7, sn ? 'I3' : 'S3');
    c.r(E - 1, 4, 16, 1, sn ? 'I4' : 'S4');
    c.r(E + 2, 6, 10, 3, 'K0');
    // 日よけ
    for (let i = 0; i < W + 4; i++) {
        const k = (i >> 3) % 2, e = i % 8, rp = k ? [rr[1], rr[2], rr[2], rr[4]] : ['S2', 'S3', 'S4', 'S4'], d = [0, 1, 2, 2, 2, 2, 1, 0][e], x = X - 2 + i;
        c.r(x, 42, 1, 8, e === 7 ? rp[0] : rp[2]);
        c.r(x, 42, 1, 2, rp[0]);
        if (e === 1)
            c.r(x, 44, 1, 5, rp[3]);
        c.r(x, 49, 1, d + 1, k ? twMix(rr[2], rr[1], .5) : rp[1]);
        c.px(x, 50 + d, 'K0');
    }
    c.r(X - 3, 42, 1, 9, 'K0');
    c.r(X + W + 2, 42, 1, 9, 'K0');
    c.r(X - 3, 41, W + 6, 1, 'K0');
    // 看板
    const s = TWS.sign;
    c.dark(s + 2, 36, 52, 3);
    c.box(s, 15, 52, 21, 'W3');
    c.r(s + 1, 16, 50, 1, 'W4');
    c.r(s + 1, 34, 50, 1, 'W1');
    c.r(s + 50, 16, 1, 19, 'W1');
    c.box(s + 3, 18, 46, 15, rs[1]);
    c.r(s + 4, 19, 44, 1, rs[2]);
    twShopText((x, y, k) => c.px(x, y, k), s + 8, 21, 'S4', rs[0]);
    [s + 1, s + 49].forEach(a => [16, 33].forEach(b => c.px(a, b, 'Y2')));
    if (sn)
        for (let i = 0; i < 52; i++) {
            c.r(s + i, 14, 1, i % 17 < 11 ? 4 : 3, 'I4');
            c.px(s + i, i % 17 < 11 ? 18 : 17, 'I1');
        }
}

/** 外の町（郊外・繁華街・高級住宅街・シーシャ屋のある通り） */
function twOutdoor(c, lk, se, sn, R, C, SG) {
    const g = sn ? TW_GRASS[3] : TW_GRASS[se], city = lk === 'downtown', villa = lk === 'uptown';
    const lf = sn || se === 3 ? TW_LEAF.snow : [TW_LEAF.cherry, TW_LEAF.green, TW_LEAF.maple][se], bs = sn || se === 3 ? TW_LEAF.snow : se === 2 ? TW_LEAF.maple : TW_LEAF.green;
    if (city)
        twTiles(c, 0, 0, TWW, TWH, 10, '#a59cab', '#988fa0', '#7c7389', '#b9b0bb');
    else
        twGrass(c, g, 11);
    // 石だたみの道（ふちはゆらゆら）
    const road = (x, y) => {
        if (x < -2 || x > TWW + 1)
            return y > 80 && y < 101;
        const w = city ? 0 : 1.5 * Math.sin(x / 7) + 1.2 * Math.sin(x / 3.1), v = city ? 0 : 1.5 * Math.sin(y / 5);
        return (y > 80 + w && y < 101 + w) || (x > 108 + v && x < 134 + v && y > 70) || (!city && x > 194 + v && x < 210 + v && y < 82);
    };
    const stone = sn ? ['#a6b6cc', '#cbd8e6', '#e4ecf4', '#f8fbfe'] : city ? TWR.A : ['S1', 'S2', 'S3', 'S4'];
    for (let y = 0; y < TWH; y++)
        for (let x = 0; x < TWW; x++)
            if (road(x, y))
                c.px(x, y, stone[0]);
            else if ([[1, 0], [-1, 0], [0, 1], [0, -1], [0, 2]].some(([a, b]) => road(x + a, y + b)))
                c.px(x, y, city ? '#5d5068' : g[0]);
    twCobbles(c, (x, y) => road(x, y) && road(x - 1, y) && road(x + 1, y) && road(x, y + 1) && road(x, y - 1), stone, 12);
    if (city) {
        twTower(c, -10, 56, ['#3a3560', '#5a5484', '#7a74a4', '#a09ac6'], 4, sn);
        twTower(c, 196, 54, ['#5a2f4c', '#80465f', '#a8637a', '#cc8b98'], 8, sn);
    }
    else {
        twHouse(c, villa ? 'villa' : 'home', sn);
        if (villa) {
            for (let i = 0; i < 3; i++)
                twBush(c, 219 + i * 12, 14, bs);
            twTree(c, 226, 50, lf, 2);
            twFountain(c, 211, 57);
        }
        else {
            twTree(c, 225, 45, lf, 1, se === 1 && !sn);
            twWell(c, 214, 49, sn);
        }
        twTree(c, 49, 80, sn || se === 3 ? TW_LEAF.snow : se === 0 ? TW_LEAF.cherry : lf, 2);
    }
    twShop(c, R, C, SG, sn, sn ? 3 : se);
    twCrate(c, 176, 63, 'g');
    twCrate(c, 174, 71, 'r');
    twBarrel(c, 55, 72);
    twPot(c, 95, 78, 'ryr', sn || se === 3);
    twPot(c, 134, 78, 'ryr', sn || se === 3);
    twLamp(c, 193, 82);
    if (city)
        [[24, 109], [84, 109], [152, 109], [216, 109]].forEach(([x, y]) => {
            c.box(x - 13, y - 1, 27, 9, 'S2');
            c.r(x - 12, y, 25, 1, 'S4');
            twBush(c, x - 5, y - 3, bs);
            twBush(c, x + 6, y - 3, bs);
        });
    else {
        c.st(['.oooooooooo.', 'oWWWWWWWWWWo', 'oWkkwkkwkwWo', 'oWwwwwwwwwWo', 'oWkwkkkwkkWo', 'owwwwwwwwwwo', '.oooooooooo.', '....oWdo....', '....oWdo....', '....oooo....'],
            { o: 'K0', W: 'W4', w: 'W3', k: 'W1', d: 'W2' }, 88, 102);
        if (!sn && se < 3)
            [[8, 80], [16, 104], [44, 104], [60, 106], [74, 109], [166, 108], [176, 105], [180, 110], [212, 107], [222, 110], [232, 104], [4, 108], [187, 40], [211, 47]].forEach(([x, y], i) => {
                if (se !== 2 || i % 2)
                    twFlower(c, x - 2, y - (y < 84 && x < 60 ? 3 : 0), 'rypwv'[i % 5]);
            });
        [[34, 107], [150, 108], [198, 109]].forEach(([x, y]) => twBush(c, x, y, bs));
    }
}

/** 屋内（デパート・駅ナカ） */
function twIndoor(c, st, R, C, SG) {
    if (st)
        twTiles(c, 0, 0, TWW, TWH, 12, '#c3c0cc', '#b8b4c4', '#9a94aa', '#dad7e0');
    else
        twTiles(c, 0, 0, TWW, TWH, 12, '#f0dfc4', '#e4cda9', '#c9ab84', '#fff3dd');
    if (st) {
        // 線路のみぞと、黄色い線（電車は pixel.js）
        c.r(0, 0, TWW, 26, '#3b3b58');
        for (let x = 2; x < TWW; x += 10)
            c.r(x, 3, 5, 20, '#6b3c3e');
        [7, 18].forEach(y => {
            c.r(0, y, TWW, 2, 'A3');
            c.r(0, y + 2, TWW, 1, 'K0');
        });
        c.r(0, 26, TWW, 1, 'K0');
        c.r(0, 27, TWW, 2, 'S4');
        for (let x = 0; x < TWW; x++)
            c.r(x, 32, 1, 5, x % 4 < 3 ? 'Y1' : 'Y0');
        c.r(0, 32, TWW, 1, 'Y2');
        // 自動販売機・ベンチ・改札
        [[4, 'N'], [21, 'B']].forEach(([x, k]) => {
            c.dark(x + 1, 74, 16, 3);
            c.box(x, 44, 16, 31, k + '2');
            c.r(x + 1, 45, 14, 2, k + '3');
            c.box(x + 2, 48, 12, 13, 'S4');
            for (let j = 0; j < 2; j++)
                for (let i = 0; i < 3; i++)
                    c.r(x + 4 + i * 3, 50 + j * 5, 2, 4, ['N2', 'B1', 'G3', 'Y1', 'V1', 'N3'][i + j * 3]);
            c.box(x + 3, 65, 10, 6, 'K0');
            c.r(x + 11, 62, 2, 2, 'Y2');
        });
        for (let i = 0; i < 4; i++) {
            const x = 196 + i * 14;
            c.dark(x + 1, 76, 8, 3);
            c.box(x, 56, 7, 21, 'A3');
            c.r(x + 1, 57, 5, 3, 'S4');
            c.r(x + 2, 62, 3, 3, i % 2 ? 'G3' : 'B2');
            if (i < 3)
                c.box(x + 6, 66, 9, 4, 'Y1');
        }
        c.box(194, 42, 50, 10, 'B0');
        c.r(195, 43, 48, 1, 'B1');
        for (let i = 0; i < 5; i++)
            c.r(200 + i * 8, 46, 5, 2, 'S4');
    }
    else {
        // となりの売り場（左：服、右：化粧品のカウンター）と柱
        c.r(0, 0, TWW, 6, 'W1');
        c.r(0, 6, TWW, 1, 'K0');
        c.box(-6, 14, 50, 26, 'P1');
        c.r(-5, 15, 48, 2, 'P3');
        for (let i = 0; i < 5; i++) {
            const x = 1 + i * 8;
            c.st(['...oo...', '.oaaaao.', 'oaaaaabo', 'oaoaaobo', '.oaaabo.', '.oaaabo.', '.oaaabo.', '.oooooo.'], { o: 'K0', a: ['N2', 'Y1', 'B2', 'G3', 'V2'][i], b: ['N1', 'Y0', 'B1', 'G2', 'V1'][i] }, x, 22);
        }
        c.box(-6, 56, 48, 20, 'W3');
        c.r(-5, 57, 46, 4, 'W4');
        c.r(-5, 61, 46, 1, 'W1');
        for (let i = 0; i < 4; i++)
            c.st(['.oooooo.', 'oaaaaabo', 'oWWWWWWo', 'oaaaaabo', 'oooooooo'], { o: 'K0', a: ['B2', 'Y1', 'P2', 'G3'][i], b: ['B1', 'Y0', 'P1', 'G2'][i], W: 'S4' }, 2 + i * 9, 54);
        c.box(196, 14, 50, 26, 'V1');
        c.r(197, 15, 48, 2, 'V2');
        for (let i = 0; i < 5; i++)
            c.st(['..oo..', '..aa..', '.oWWo.', 'oWaabo', 'oaabbo', 'oooooo'], { o: 'K0', W: 'S4', a: ['P2', 'B3', 'Y2', 'P3', 'V2'][i], b: ['P1', 'B2', 'Y1', 'P2', 'V1'][i] }, 200 + i * 8, 25);
        c.box(198, 58, 50, 18, 'S3');
        c.r(199, 59, 48, 4, 'S4');
        for (let i = 0; i < 5; i++)
            c.r(203 + i * 9, 66, 1, 9, 'S2');
        c.box(206, 49, 14, 12, 'B3');
        c.r(208, 51, 3, 5, 'S4');
    }
    [[46, 0], [188, 1]].forEach(([x]) => {
        c.dark(x + 6, 72, 8, 6);
        c.box(x, st ? 36 : 6, 8, st ? 42 : 72, 'S3');
        c.r(x + 1, st ? 37 : 7, 2, st ? 40 : 70, 'S4');
        c.box(x - 1, 73, 10, 6, 'S2');
    });
    twShop(c, R, C, SG, false, 1);
    twPot(c, 95, 78, 'ryr');
    twPot(c, 134, 78, 'ryr');
    [[20, 107], [220, 107]].forEach(([x, y]) => {
        twBush(c, x, y - 5, TW_LEAF.green);
        c.box(x - 8, y, 17, 7, 'N1');
        c.r(x - 7, y + 1, 15, 1, 'N2');
    });
}

/** 作った絵のためおき（多くなったら古いものから捨てる） */
const TWC = new Map();

/** 背景とお店の1枚（場所・季節・雪・色が同じ間は使い回す） */
function twBase(lk, se, sn, R, C, SG) {
    const k = [lk, se, sn, R, C, SG].join();
    if (!TWC.has(k)) {
        const c = new TwCv(TWW, TWH);
        if (lk === 'dept' || lk === 'station')
            twIndoor(c, lk === 'station', R, C, SG);
        else
            twOutdoor(c, lk, se, sn, R, C, SG);
        if (TWC.size > 11)
            TWC.delete(TWC.keys().next().value);
        TWC.set(k, c.toCanvas());
    }
    return TWC.get(k);
}

/* ---------- 人（16×22、2.5頭身） ---------- */
const TW_HF = ['....oooooooo....', '..oohhhhhhhhoo..', '.ohhhHHHHhhhhho.', '.ohhHHHhhhhhhdo.', 'ohhHHhhhhhhhhddo', 'ohhHhhhhhhhhhddo', 'ohhhhshhhhshhddo', 'ohhsshsssshsshdo', 'ohdssssssssssddo', 'oddssssssssssddo', '.oSsssssssssssSo', '..ooSssssssSoo..', '...oooSSSSooo...'];
const TW_BF = ['..oCCccwwcckko..', '.oCCoCcccckokko.', '.oCcoCcccckocko.', '.osSocccckkosSo.', '..oookkkkkkooo..', '....opppppqo....', '....oppooqqo....', '....obbooBBo....', '....oooooooo....'];
const TW_WF = ['..oCCccwwcckko..', '.oCCoCcccckokko.', '.oCcoCcccckocko.', '.osSocccckkosSo.', '..oocCcccckkoo..', '...ocCcccckkko..', '..ocCccccckkko..', '..oookkkkkkooo..', '.....obooBo.....'];
const TW_HB = [...TW_HF.slice(0, 6), 'ohhhhhhhhhhhhddo', 'ohhhhhhhhhhhhddo', 'ohhhhhhhhhhhdddo', 'odhhhhhhhhhhdddo', '.odhhhdhhhdhddo.', '..oodddddddDoo..'.replace('D', 'd'), '...ooosSSsooo...'];
const TW_HS = ['.....ooooooo....', '...oohhhhhhhoo..', '..ohhHHHhhhhhho.', '..ohHHhhhhhhhdo.', '.ohhHhhhhhhhhddo', '.ohhhhhhhhhhhddo', '.ohhshhhhhhhhddo', '..osssshsshhhddo', '..osssssSsshhddo', '..osssssSsshddo.', '..osssssSdddoo..', '...osssssSooo...', '....oooooooo....'];
const TW_S1 = ['....oCCccckko...', '....oCCCcckko...', '....oCCCcckko...', '....ocCkcckko...', '....okssokkko...', '....oppoppqo....', '...oppo.oqqqo...', '...obbo..oBBo...', '...oooo..oooo...'];
const TW_S2 = ['....oCCccckko...', '....ocCCcckko...', '....ocCCcckko...', '....occCkkkko...', '....okksSkkko...', '....opppqqo.....', '....opppqqo.....', '....obbBBBo.....', '....ooooooo.....'];
const TW_SW = ['....oCCccckko...', '....oCCCcckko...', '....oCCCcckko...', '....ocCkcckko...', '....ocsSkckko...', '...ocCccckkkko..', '...ocCccckkkko..', '...ookkkkkkkoo..', '.....oboobo.....'];
const TW_SW2 = [...TW_SW.slice(0, 8), '....obo..obo....'];

/** 人の絵のためおき */
const TWM = new Map();

/**
 * 人の絵（18×24 のキャンバス。足もとの中央が (9, 23)）
 * d：向き f＝正面・b＝うしろ・l・r／h：髪の色／b：服の色／w：女性（長い髪・スカート）／st：歩きのコマ／ap：エプロン／sh：サングラス／m：表情／bag：買い物かご／dk：夜
 */
function twMan(d, h, b, w, st, ap, sh, m, bag, dk) {
    const key = [d, h, b, w, st, ap, sh, m, bag, dk].join();
    if (TWM.has(key))
        return TWM.get(key);
    [h, b] = [h, b].map(v => v.length === 4 ? '#' + [...v.slice(1)].map(q => q + q).join('') : v);
    const c = new TwCv(18, 25), X = 1, Y = 1, R = twRamp(b), h0 = twMix(h, '#6a5a78', parseInt(h.slice(1, 3), 16) < 64 ? .32 : 0), H = [twMix(h0, '#2a1f3d', .45), h0, twMix(h0, '#ffe0b0', .28)], fl = d === 'r', side = d === 'l' || fl;
    const P = { o: 'K0', d: H[0], h: H[1], H: H[2], s: 'F2', S: 'F1', k: R[1], c: R[2], C: R[3], w: 'S4', p: w ? R[2] : '#4a4a6e', q: w ? R[1] : '#3b3b58', b: 'W2', B: 'W1' };
    const body = side ? (w ? (st ? TW_SW2 : TW_SW) : (st ? TW_S2 : TW_S1)) : (w ? TW_WF : TW_BF);
    c.st(d === 'b' ? body.map(r => r.replace('ww', 'cc')) : body, P, X, Y + 13, fl);
    if (ap && !side)
        c.st(['......wwww......', '.....wwwwww.....', '....owTwwWwo....', '....owwwwWWo....', '....owwwwWWo....', '.....oWWWWo.....'], { o: 'K0', w: 'S4', W: 'S3', T: 'N2' }, X, Y + 14);
    if (ap && side)
        c.st(['.....www........', '.....www........', '.....www........', '.....www........', '.....wwW........'], { w: 'S4', W: 'S3' }, X, Y + 14, fl);
    c.st(side ? TW_HS : d === 'b' ? TW_HB : TW_HF, P, X, Y, fl);
    const p = (x, y, k) => c.px(X + (fl ? 15 - x : x), Y + y, k);
    if (w && side)
        for (let j = 10; j < 19; j++)
            ['d', 'h', 'h', 'h', 'd', 'o'].forEach((k, i) => p(10 + i, j, j === 18 ? (i < 5 ? 'K0' : '') : P[k]));
    if (w && !side)
        for (let j = 10; j < 17; j++)
            [[0, 'o'], [1, 'h'], [2, 'd'], [13, 'd'], [14, 'd'], [15, 'o']].forEach(([i, k]) => p(i, j, j === 16 ? (i % 15 ? 'K0' : '') : P[k]));
    if (d !== 'b') {
        // 目・まゆ・口・ほほ
        const E = side ? [4] : [5, 10], e = 'K0', cl = m === 'happy' || m === 'joy', hf = m === 'meh' || m === 'sleepy' || m === 'smug';
        E.forEach((x, i) => {
            if (sh)
                return;
            if (cl) {
                p(x - 1, 9, e);
                p(x, 8, e);
                p(x + 1, 9, e);
            }
            else if (hf || m === 'blink') {
                p(x, 9, e);
                p(x + (i || side ? -1 : 1), 9, e);
            }
            else {
                p(x, 8, e);
                p(x, 9, e);
            }
            if (m === 'sad')
                p(x, 10, 'B2');
            if (m === 'wow')
                p(x, 7, e);
            if (m === 'angry')
                p(x + (i ? -1 : 1), 7, e);
        });
        if (sh)
            for (let x = side ? 3 : 3; x < (side ? 9 : 13); x++) {
                p(x, 8, 'K0');
                if (side ? x < 6 : x !== 7 && x !== 8)
                    p(x, 9, 'K0');
            }
        if (side)
            p(5, 10, m === 'sad' ? 'F1' : 'N3');
        else {
            if (m !== 'sad') {
                p(3, 10, 'N3');
                p(12, 10, 'N3');
            }
            if (cl) {
                p(7, 10, 'N1');
                p(8, 10, 'N1');
                if (m === 'joy') {
                    p(7, 11, 'N2');
                    p(8, 11, 'N2');
                }
            }
            if (m === 'wow' || m === 'sad' || m === 'angry') {
                p(7, 11, 'N1');
                p(8, 11, 'N1');
            }
        }
    }
    if (bag)
        c.st(['.oooo.', 'oW..Wo', 'oRGRYo', 'oWwWwo', 'owWwWo', '.oooo.'], { o: 'K0', W: 'W3', w: 'W2', R: 'N2', G: 'G3', Y: 'Y1' }, side ? (fl ? 9 : 3) : 12, Y + 14);
    if (dk)
        c.p = c.p.map(v => v && twMix(v, '#1c1e58', .28));
    if (TWM.size > 400)
        TWM.clear();
    const k = c.toCanvas();
    TWM.set(key, k);
    return k;
}
