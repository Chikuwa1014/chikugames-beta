/**
 * ちくわゲームズ 共通部品 v1 — pad.js（コントローラー）。core.js の後に読む。
 *
 * Bluetooth でつないだコントローラー（Switch Pro・Joy-Con・PS・Xbox など）を、ブラウザの Gamepad API で読む。
 * iPhone の Safari では、つないだあとに「ボタンをどれか 1 つ押す」まで、ブラウザからは見えない。
 *
 * 使い方（毎フレーム 1 回）：
 *   const p = CG.pad.update();
 *   p.connected            つながっているか
 *   p.lx, p.ly, p.rx, p.ry スティック（-1〜1。ずれの小さい分は 0 にしてある。上・左がマイナス）
 *   p.down.a               いま押している
 *   p.pressed.a            このフレームで押した（押した瞬間だけ true）
 *   p.released.a           このフレームで離した
 *
 * ボタンの名前は「刻印の順」（iPhone の Safari で Pro Controller を実測。2026-12-10）：
 *   a(0) b(1) x(2) y(3) l1(4) r1(5) l2(6) r2(7) select(8) start(9) l3(10) r3(11) up(12) down(13) left(14) right(15)
 *   Switch は a が右・b が下。Xbox は a が下・b が右。どの機種でも「a＝決定、b＝戻る」と使えばよい。
 *   スティックは 軸0・1＝左、軸2・3＝右。
 *   mapping が "standard" でない機種は、同じ番号で読む（配置が違うかもしれない）。p.standard で分かる。
 *
 * 画面の押しボタンをコントローラーで選ぶ（メニュー・タイトル用）：
 *   CG.pad.nav(root, p, { back: 戻るときにクリックする要素 })
 *   root の中の見えているボタンを、十字キー・左スティックでえらび、a で押す（クリックする）。b で back をクリック。
 *   選んでいるボタンには CSS クラス cg-pad-focus が付く。
 *   opts.range：true にすると、音量などのつまみ（input[type=range]）も選べる。左右で動かす。
 *
 * コントローラーが 2 つ以上見えるときは、最後にボタンを押したものを使う（2026-12-28。つなぎ直したあとに
 * 前の接続が「つながったまま」で残ると、そちらを読み続けて操作がきかなくなることがあるため）。
 *   p.index  使っているものの番号（-1＝なし）。CG.pad.raw() でそのままの Gamepad を返す。
 */
(function () {
    const CG = window.CG || (window.CG = {});

    const NAMES = ['a', 'b', 'x', 'y', 'l1', 'r1', 'l2', 'r2', 'select', 'start', 'l3', 'r3', 'up', 'down', 'left', 'right'];
    const DEAD = 0.15;

    let prev = {};
    const listeners = [];
    const state = {
        connected: false, index: -1, id: '', standard: false, brand: '',
        lx: 0, ly: 0, rx: 0, ry: 0, down: {}, pressed: {}, released: {}, any: false
    };

    /** メーカーの推定（id に入っている文字・ベンダー番号から） */
    function brandOf(id) {
        const s = String(id).toLowerCase();
        if (/057e|nintendo|joy-?con|pro controller|switch/.test(s)) return 'Nintendo';
        if (/054c|dualsense|dualshock|playstation|wireless controller/.test(s)) return 'PlayStation';
        if (/045e|xbox/.test(s)) return 'Xbox';
        return '';
    }

    /** ずれ（デッドゾーン）を取り、残りを 0〜1 に引き伸ばす。2 軸まとめて円で見る */
    function stick(x, y, dead) {
        const l = Math.hypot(x, y);
        if (l < dead)
            return [0, 0];
        const k = Math.min(1, (l - dead) / (1 - dead)) / l;
        return [x * k, y * k];
    }

    const pads = () => {
        try { return navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(g => g && g.connected) : []; }
        catch (e) { return []; }   // 権限で使えないページ
    };
    const isOn = b => !!b && (b.pressed || b.value > 0.5);
    let cur = -1, seen = {};   // 使っている番号と、前のフレームに押していたボタン（番号 → 文字の並び）

    /**
     * 使うものを 1 つ選ぶ。はじめは標準配置のものを先に。
     * ほかのコントローラーで新しくボタンが押され、いまのものが何も押していなければ、そちらに替える。
     */
    function pick() {
        const list = pads(), now = {};
        let g = list.find(q => q.index === cur) || null, other = null;
        for (const q of list) {
            const k = now[q.index] = q.buttons.map(b => isOn(b) ? '1' : '0').join(''), was = seen[q.index] || '';
            if (q !== g && [...k].some((c, i) => c === '1' && was[i] !== '1'))
                other = other || q;
        }
        if (!g)
            g = other || list.find(q => q.mapping === 'standard') || list[0] || null;
        else if (other && !now[g.index].includes('1')) {
            g = other;
            prev = {};
        }
        seen = now;
        cur = g ? g.index : -1;
        return g;
    }

    /** 毎フレーム呼ぶ。state を作り直して返す（同じ入れ物を使い回す） */
    function update() {
        const g = pick();
        const down = {}, pressed = {}, released = {};
        let any = false;
        if (g) {
            NAMES.forEach((n, i) => {
                const on = isOn(g.buttons[i]);
                down[n] = on;
                if (on && !prev[n]) { pressed[n] = true; any = true; }
                if (!on && prev[n]) released[n] = true;
            });
            const l = stick(g.axes[0] || 0, g.axes[1] || 0, DEAD), r = stick(g.axes[2] || 0, g.axes[3] || 0, DEAD);
            if (!state.connected || state.id !== g.id || state.index !== g.index) {
                state.index = g.index;
                state.id = g.id; state.standard = g.mapping === 'standard'; state.brand = brandOf(g.id);
                listeners.forEach(f => { try { f(true, state); } catch (e) { /* 通知先の失敗で止めない */ } });
            }
            state.lx = l[0]; state.ly = l[1]; state.rx = r[0]; state.ry = r[1];
            state.connected = true;
        }
        else {
            if (state.connected)
                listeners.forEach(f => { try { f(false, state); } catch (e) { /* 同上 */ } });
            state.connected = false; state.index = -1; state.id = ''; state.lx = state.ly = state.rx = state.ry = 0;
        }
        prev = down;
        state.down = down; state.pressed = pressed; state.released = released; state.any = any;
        return state;
    }

    /** つないだ・切れたときの知らせ。fn(つながったか, state) */
    function onChange(fn) {
        listeners.push(fn);
    }

    /* ---------- 押しボタンをコントローラーで選ぶ ---------- */
    const CSS = '.cg-pad-focus{outline:3px solid #ffd54a!important;outline-offset:3px!important;box-shadow:0 0 14px rgba(255,213,74,.55)!important}';
    function addCss() {
        if (document.getElementById('cg-pad-css'))
            return;
        const s = document.createElement('style');
        s.id = 'cg-pad-css';
        s.textContent = CSS;
        document.head.append(s);
    }

    let focused = null, focusKey = '', rep = 0, lastDir = '';

    function clearFocus() {
        if (focused)
            focused.classList.remove('cg-pad-focus');
        focused = null;
    }

    function setFocus(el) {
        clearFocus();
        focused = el;
        focusKey = keyOf(el);
        el.classList.add('cg-pad-focus');
    }

    /** 中身を作り直しても同じボタンだと分かる目印（id か data-*）。無ければ空 */
    function keyOf(el) {
        const d = Object.entries(el.dataset || {});
        return el.id ? '#' + el.id : d.length ? JSON.stringify(d) : '';
    }

    /** root の中の、いま見えていて押せるもの。SVG の図形は click() が無いので入れない（A を押すとエラーで止まる） */
    function targets(root, range) {
        return Array.from(root.querySelectorAll('button, summary, [data-k]' + (range ? ', input[type=range]' : ''))).filter(el => {
            if (typeof el.click !== 'function' || el.disabled || el.hidden || el.closest('[hidden]'))
                return false;
            const r = el.getBoundingClientRect();
            return r.width > 2 && r.height > 2;
        });
    }

    function center(el) {
        const r = el.getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2];
    }

    /** dir の向きでいちばんふさわしい次のボタン（主な向きの近さ＋横ずれ×2 が小さいもの） */
    function nextIn(list, from, dir) {
        const [fx, fy] = center(from);
        let best = null, bs = Infinity;
        for (const el of list) {
            if (el === from)
                continue;
            const [x, y] = center(el), dx = x - fx, dy = y - fy;
            const main = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
            const side = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
            if (main < 2)
                continue;
            const s = main + side * 2;
            if (s < bs) { bs = s; best = el; }
        }
        return best;
    }

    /** 十字キー・左スティックの向き（押しっぱなしのときは、少し待ってから一定の間隔でくり返す） */
    function dirOf(p, dt) {
        let d = p.down.up ? 'up' : p.down.down ? 'down' : p.down.left ? 'left' : p.down.right ? 'right' : '';
        if (!d) {
            if (Math.abs(p.ly) > 0.6 && Math.abs(p.ly) >= Math.abs(p.lx)) d = p.ly < 0 ? 'up' : 'down';
            else if (Math.abs(p.lx) > 0.6) d = p.lx < 0 ? 'left' : 'right';
        }
        if (!d) { lastDir = ''; rep = 0; return ''; }
        if (d !== lastDir) { lastDir = d; rep = 0.42; return d; }
        rep -= dt;
        if (rep <= 0) { rep = 0.16; return d; }
        return '';
    }

    /**
     * root の中のボタンを選ぶ。root が null のときは選びをやめる。
     * p は update() の返り値。dt は前のフレームからの秒。opts.back：b で押す要素。
     * ボタンを押した（クリックした）とき、その要素を返す。
     */
    function nav(root, p, dt, opts) {
        if (!root) { clearFocus(); lastDir = ''; return null; }
        addCss();
        const list = targets(root, opts && opts.range);
        if (!list.length) { clearFocus(); return null; }
        if (!focused || !list.includes(focused)) {
            // 押したあとに一覧が作り直されたときは、同じボタンを選んだままにする
            const same = focused && focusKey && list.find(e => keyOf(e) === focusKey);
            setFocus(same || (opts && opts.first && list.find(e => e.matches(opts.first))) || list[0]);
        }
        const d = dirOf(p, dt || 0.016);
        if (d && focused.type === 'range' && (d === 'left' || d === 'right')) {
            const w = (focused.max || 100) - (focused.min || 0);
            focused.value = +focused.value + (d === 'left' ? -1 : 1) * w / 20;
            focused.dispatchEvent(new Event('input', { bubbles: true }));
        }
        else if (d) {
            const n = nextIn(list, focused, d);
            if (n) {
                setFocus(n);
                try { focused.scrollIntoView({ block: 'nearest' }); } catch (e) { /* 古いブラウザ */ }
            }
        }
        if (p.pressed.a) {
            const el = focused;
            el.click();
            return el;
        }
        if (p.pressed.b && opts && opts.back) {
            const bk = typeof opts.back === 'string' ? root.querySelector(opts.back) : opts.back;
            if (bk && !bk.closest('[hidden]')) { bk.click(); return bk; }
        }
        return null;
    }

    CG.pad = { NAMES, update, onChange, nav, clearFocus, raw: () => pads().find(g => g.index === cur) || null, all: pads, get state() { return state; } };
})();
