/**
 * ちくわゲームズ 共通部品 v1 — i18n.js（英語版モード。core.js より先でも後でもよいが、ゲームのスクリプトより先に読む）
 *
 * ゲームの文は今までどおり日本語で書く。英語版のときは、画面に出た日本語を辞書で英語へ置きかえる（ゲームの中身は日本語のまま動く）。
 *
 *   読み込み：script で ../common/v1/i18n.js → ../common/v1/en.js（共通部品の辞書）→ ./en.js（そのゲームの辞書）
 *   CG.i18n.add({ 'はじめる': 'Start', '残り{}個': '{} left', '{}が{}を倒した': '{1} was beaten by {0}' });
 *       {} は途中で変わるところ。英語の側は {}（前から順）か {0}{1}…（番号）。{0|coin|coins} は、0 番が 1 のときだけ前の形。
 *       {} に入った日本語も、辞書にあれば英語になる。
 *   CG.T(文)        … いまのことばにした文（日本語版ではそのまま）。canvas で 1 字ずつ折り返す前などに使う
 *   CG.L(日, 英)    … その場で選ぶ
 *   CG.i18n.lang    … 'ja' か 'en'
 *   CG.i18n.on(f)   … 切りかえたときに呼ぶ
 *   CG.i18n.reload = true … 切りかえたときにページを開き直す（3D の看板など、作り直しが要るゲーム）
 *   切りかえボタン  … class="cg-lang" の要素。無いときは、トップへ戻るリンクのとなりに自動で置く
 *   data-noi18n     … この要素の中は訳さない（遊ぶ人の名前・歌詞など）
 *   ?lang=en / ?lang=ja でも開ける。選んだことばは全ゲームで共通（保存キー chikuwa-lang）。はじめは端末のことば。
 *   ?i18n=miss を付けると、辞書に無かった文を CG.i18n.missing（Set）に集める（確かめ用）
 */
(function () {
    const CG = window.CG || (window.CG = {}), D = document;
    const KEY = 'chikuwa-lang', HOLY = 'holy-ride:lang', JA = /[ぁ-んァ-ヶ一-龠々〆]/, MARK = /[、。「」『』（）！？：【】]|^\s*・/;
    const q = new URLSearchParams(location.search);
    const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 保存できなくても遊べる */ } };
    const first = () => {
        const u = q.get('lang');
        if (u === 'ja' || u === 'en') { put(KEY, u); put(HOLY, u); return u; }
        /* 自動テスト（webdriver）は端末のことばが英語なので、日本語で始める。英語を試すときは ?lang=en */
        return get(KEY) || get(HOLY) || (navigator.webdriver || /^ja/i.test(navigator.language || 'ja') ? 'ja' : 'en');
    };

    /* ---- 辞書 ---- */
    const exact = new Map(), pats = [], listeners = [], MISS = q.get('i18n') === 'miss';
    let cache = new Map();
    const norm = s => s.replace(/\s+/g, ' ').trim();
    const rx = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const fill = (en, a) => {
        let n = 0;
        return en.replace(/\{(\d*)(?:\|([^|}]*)\|([^}]*))?\}/g, (m, i, one, many) => {
            const v = a[i === '' ? n++ : +i];
            return one === undefined ? (v === undefined ? '' : v) : (/^[-+]?1$/.test(String(v).trim()) ? one : many);
        });
    };
    function add(o) {
        for (const k in o) {
            const key = norm(k);
            if (!key.includes('{}')) { exact.set(key, o[k]); continue; }
            const parts = key.split('{}'), big = parts.reduce((a, b) => b.length > a.length ? b : a, '');
            pats.push({ re: null, src: '^' + parts.map(rx).join('([\\s\\S]*?)') + '$', big, w: parts.join('').length, n: parts.length, en: o[k] });
        }
        pats.sort((a, b) => b.w - a.w || a.n - b.n);
        cache = new Map();
    }
    /* 1 つの文。訳せなければ null */
    function one(s, d) {
        const e = exact.get(s);
        if (e !== undefined) return e;
        let half = null;
        if (d < 5) for (const p of pats) {
            if (!s.includes(p.big)) continue;
            const m = (p.re || (p.re = new RegExp(p.src))).exec(s);
            if (!m) continue;
            const a = m.slice(1).map(v => JA.test(v) ? tr(v, d + 1) : v);
            const r = fill(p.en, a);
            if (!a.some(v => JA.test(v))) return r;
            if (half === null) half = r;
        }
        return half;
    }
    /* 区切り（、。・／改行など）で分けて、全部訳せたときだけつなぐ */
    const SEP = [/(\n+)/, /(\s*[／/|｜]\s*)/, /([。！？!?]+\s*)/, /(\s*[・,、，：:→＋+×]\s*)/, /([（）()「」『』【】\[\]]+)/, /(\s+)/];
    const SIGN = { '、': ', ', '，': ', ', '。': '. ', '！': '! ', '？': '? ', '：': ': ', '（': ' (', '）': ')', '「': '“', '」': '”', '『': '“', '』': '”', '・': ' · ', '／': ' / ', '【': '[', '】': ']' };
    const sign = x => x.replace(/[、，。！？：（）「」『』・／【】]/g, c => SIGN[c]);
    function split(s, d) {
        if (d > 5) return null;
        for (const r of SEP) {
            const a = s.split(r);
            if (a.length < 3) continue;
            let ok = true;
            const o = a.map((x, i) => {
                if (i % 2) return sign(x);
                if (!JA.test(x)) return x;
                const t = tr(x, d + 1);
                if (JA.test(t)) ok = false;
                return t;
            });
            if (ok) return o.join('').replace(/ {2,}/g, ' ').replace(/ ([,.!?)])/g, '$1').trim();
        }
        return null;
    }
    /* 前後の絵文字・数字・記号を外して、残りが辞書にあるとき（「🍙おにぎり」「☀️晴れ」など） */
    const EDGE = /^([^ぁ-んァ-ヶ一-龠々〆]*)([\s\S]*[ぁ-んァ-ヶ一-龠々〆ー])([^ぁ-んァ-ヶ一-龠々〆]*)$/;
    function bare(s, d) {
        const m = EDGE.exec(s);
        if (!m || !(m[1] || m[3])) return null;
        const r = one(m[2], d + 1);
        if (r === null || JA.test(r)) return null;
        const a = sign(m[1]), b = sign(m[3]);
        return (a + (a && !/[\s(“\[+\-¥/]$/.test(a) ? ' ' : '') + r + (/^[\w(“]/.test(b) ? ' ' : '') + b).trim();
    }
    function tr(s, d) {
        const k = norm(s);
        if (!k) return s;
        let r = one(k, d);
        if (r === null || JA.test(r)) { const t = split(k, d); if (t !== null) r = t; }
        if (r === null) r = bare(k, d);
        return r === null ? s : (/^\s/.test(s) ? ' ' : '') + r + (/\s$/.test(s) ? ' ' : '');
    }
    function T(s) {
        if (api.lang !== 'en' || typeof s !== 'string') return s;
        if (!JA.test(s)) return MARK.test(s) ? sign(s).replace(/^ (?=[·(])/, '') : s;   // 記号だけの文
        let r = cache.get(s);
        if (r === undefined) {
            r = tr(s, 0);
            if (MISS && JA.test(r)) api.missing.add(norm(s));
            if (cache.size > 6000) cache.clear();
            cache.set(s, r);
        }
        return r;
    }

    /* ---- 画面の文（DOM） ---- */
    const ATTR = ['aria-label', 'placeholder', 'title', 'alt', 'value'];
    const SEL = '[aria-label],[placeholder],[title],[alt],input[type=button],input[type=submit]';
    const off = n => { const e = n.nodeType === 1 ? n : n.parentElement; return !e || !!e.closest('[data-noi18n],script,style,textarea'); };
    const inl = e => !!e && e.nodeType === 1 && /^(A|B|EM|STRONG|SPAN|SMALL|I|CODE|KBD|U)$/.test(e.tagName) && !!e.textContent.trim() && /^inline/.test(getComputedStyle(e).display);
    /* 元の日本語は __ja、こちらが書いた英語は __en に覚える。ゲームが書き直したら（__en とちがったら）新しい元の文とみなす */
    function text(n) {
        const v = n.nodeValue;
        if (api.lang === 'en') {
            if (v === n.__en || !(JA.test(v) || MARK.test(v)) || off(n)) return;
            let t = T(v);
            if (t === v) return;
            /* 日本語は太字などの前後に空白が無いので、英語にしたときに足す */
            if (/[\w,.;:!?)’”%]$/.test(t) && inl(n.nextSibling)) t += ' ';
            if (/^[\w(“&#]/.test(t) && inl(n.previousSibling)) t = ' ' + t;
            n.__ja = v; n.__en = t; n.nodeValue = t;
        }
        else if (n.__ja !== undefined) {
            if (v === n.__en) n.nodeValue = n.__ja;
            n.__ja = n.__en = undefined;
        }
    }
    function attrs(e) {
        if (e.closest('[data-noi18n]')) return;
        for (const a of ATTR) {
            if (a === 'value' && !/^(button|submit)$/.test(e.type || '')) continue;
            const v = e.getAttribute(a);
            if (v === null) continue;
            const m = e.__at || (e.__at = {});
            if (api.lang === 'en') {
                if (!JA.test(v) || (m[a] && m[a][1] === v)) continue;
                const t = T(v);
                if (t !== v) { m[a] = [v, t]; e.setAttribute(a, t); }
            }
            else if (m[a]) { if (v === m[a][1]) e.setAttribute(a, m[a][0]); delete m[a]; }
        }
    }
    function walk(r) {
        if (r.nodeType === 3) return text(r);
        if (r.nodeType !== 1 && r.nodeType !== 11) return;
        if (r.nodeType === 1) attrs(r);
        r.querySelectorAll(SEL).forEach(attrs);
        const w = D.createTreeWalker(r, 4), L = [];
        while (w.nextNode()) L.push(w.currentNode);
        L.forEach(text);
    }
    const seen = new MutationObserver(ms => {
        if (D.querySelector('.cg-lang:empty')) labels();   // あとから作られたボタン
        if (api.lang !== 'en') return;
        for (const m of ms) {
            if (m.type === 'childList') m.addedNodes.forEach(walk);
            else if (m.type === 'attributes') attrs(m.target);
            else text(m.target);
        }
    });
    const WATCH = { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR };

    /* ---- canvas の字。英語が元の幅よりずっと長いときは、はみ出さないように横を縮める ---- */
    const C = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
    if (C) {
        const M = C.measureText;
        for (const f of ['fillText', 'strokeText']) {
            const F = C[f];
            C[f] = function (s, x, y, w) {
                const t = api.lang === 'en' ? T(s) : s;
                if (t === s) return w === undefined ? F.call(this, s, x, y) : F.call(this, s, x, y, w);
                const lim = Math.min(w === undefined ? Infinity : w, M.call(this, s).width * api.stretch);
                return F.call(this, t, x, y, lim);
            };
        }
        C.measureText = function (s) {
            const t = api.lang === 'en' ? T(s) : s, r = M.call(this, t);
            if (t === s) return r;
            const lim = M.call(this, s).width * api.stretch;
            return r.width <= lim ? r : { width: lim, actualBoundingBoxAscent: r.actualBoundingBoxAscent, actualBoundingBoxDescent: r.actualBoundingBoxDescent, actualBoundingBoxLeft: r.actualBoundingBoxLeft, actualBoundingBoxRight: r.actualBoundingBoxRight, fontBoundingBoxAscent: r.fontBoundingBoxAscent, fontBoundingBoxDescent: r.fontBoundingBoxDescent };
        };
    }
    for (const f of ['alert', 'confirm', 'prompt']) {
        const F = window[f];
        window[f] = function (s, ...a) { return F.call(window, T(s === undefined ? '' : String(s)), ...a); };
    }

    /* ---- 切りかえ ---- */
    const css = D.createElement('style');
    css.textContent = '.cg-lang{font:inherit;font-size:13px;font-weight:700;line-height:1.2;color:inherit;background:transparent;border:1px solid currentColor;border-radius:4px;padding:5px 9px;margin:0 0 0 10px;min-height:30px;cursor:pointer;white-space:nowrap;pointer-events:auto;text-decoration:none;width:auto;touch-action:pan-x pan-y}' +
        '.cg-lang:focus-visible{outline:2px solid currentColor;outline-offset:2px}html[lang=en] body{word-break:normal;overflow-wrap:break-word;line-break:auto}html[lang=en] body :not(textarea){word-break:normal}html[lang=en] a[href="../"]{white-space:nowrap}';
    function labels() {
        D.querySelectorAll('.cg-lang').forEach(b => {
            b.setAttribute('data-noi18n', '');
            b.textContent = api.lang === 'en' ? '日本語' : 'English';
            b.lang = api.lang === 'en' ? 'ja' : 'en';
            b.setAttribute('aria-label', api.lang === 'en' ? '日本語に切りかえる' : 'Switch to English');
        });
    }
    let jaTitle = null;
    function apply() {
        D.documentElement.lang = api.lang;
        if (api.lang === 'en') { if (JA.test(D.title)) { jaTitle = D.title; D.title = T(jaTitle); } }
        else if (jaTitle !== null) { D.title = jaTitle; jaTitle = null; }
        if (D.body) walk(D.body);
        labels();
    }
    function set(l, save) {
        l = l === 'en' ? 'en' : 'ja';
        if (save !== false) { put(KEY, l); put(HOLY, l); }
        if (api.reload && save !== false && l !== api.lang) {
            const u = new URL(location.href);
            u.searchParams.delete('lang');
            location.replace(u.href);
            if (u.href === location.href) location.reload();
            return;
        }
        api.lang = l;
        cache.clear();
        apply();
        listeners.forEach(f => { try { f(l); } catch (e) { console.error(e); } });
    }
    function button() {
        const a = D.querySelector('a.cg-noren,a[href="../"],a[href="../index.html"]');
        if (!a || a.parentElement.querySelector('.cg-lang')) return;
        const b = D.createElement('button');
        b.type = 'button';
        b.className = 'cg-lang';
        a.after(b);
    }

    const api = CG.i18n = { lang: first(), add, T, set, missing: new Set(), stretch: 1.3, reload: false, on: f => listeners.push(f), walk };
    CG.T = T;
    CG.L = (ja, en) => api.lang === 'en' ? en : ja;

    /* 別のドメイン（β と号口）へのリンクには、いまのことばを付けて渡す */
    D.addEventListener('click', e => {
        const t = e.target.closest && e.target;
        if (!t) return;
        if (t.closest('.cg-lang')) { e.preventDefault(); e.stopPropagation(); return set(api.lang === 'en' ? 'ja' : 'en'); }
        const a = t.closest('a[href]');
        if (a && a.host !== location.host && /(^|\.)chikuwa-hookah\.(com|workers\.dev)$/.test(a.hostname)) {
            const u = new URL(a.href);
            u.searchParams.set('lang', api.lang);
            a.href = u.href;
        }
    }, true);

    function start() {
        (D.head || D.documentElement).append(css);
        button();
        apply();
        seen.observe(D.body, WATCH);
    }
    D.documentElement.lang = api.lang;
    if (D.readyState === 'loading') {
        /* 読み込み中に日本語がちらつかないよう、body ができたらすぐ見はり始める */
        const early = new MutationObserver(() => { if (D.body) { early.disconnect(); seen.observe(D.body, WATCH); } });
        early.observe(D.documentElement, { childList: true });
        D.addEventListener('DOMContentLoaded', start);
    }
    else start();
})();
