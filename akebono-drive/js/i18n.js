/* 画面の文字（日本語・英語）。HTML は data-t、JS は AD.tr('名前')。標識などの3Dの中の文字は日本の道なので変えない。 */
(function () {
  const AD = window.AD, KEY = 'akebono-drive:lang';
  const D = {
    ja: {
      doc: 'アケボノドライブ（仮）', home: '← ちくわゲームズ', sub: 'アケボノドライブ（仮）', loading: 'よみこみ中', start: '走る',
      how1: '← → ハンドル ・ ↑ 加速 ・ ↓ ブレーキ ・ C 車内と外の切りかえ ・ M メーターの切りかえ', how1t: '左下の ◀ ▶ でハンドル ・ 右下で加速とブレーキ', how2: '曲が終わるまでに、夜明けへ向かってどこまで走れるか。音が出ます。',
      inside: '車内から見る', outside: '外から見る', gauge: 'メーターにする', digits: '数字にする', on: '曲 オン', off: '曲 オフ', near: 'ギリギリ', nearNote: 'ギリギリ', fork: '左へ寄るとランプ ・ まっすぐで湾岸', hit: '接触', wall: '壁にこすった', brake: 'ブレーキ', gas: '加速', left: '左', right: '右',
      end: 'アケボノハイウェイ', again: 'もう一度走る', film: '走りをPVで見る', close: 'PVをとじる', rotate: 'よこ向きにしてあそんでね', canvas: '夜明け前の高速道路', meter: 'スピードメーター', lang: 'English',
      fail: '画面を準備できませんでした。ブラウザを新しくするか、別の端末でためしてください。',
      result: (km, n, h) => `走った距離 <b>${km}</b> km<br>ギリギリ <b>${n}</b> 回 ・ 接触 <b>${h}</b> 回`
    },
    en: {
      doc: 'Akebono Drive (working title)', home: '← Chikuwa Games', sub: 'A night drive into the dawn', loading: 'Loading', start: 'Drive',
      how1: '← → steer · ↑ accelerate · ↓ brake · C switch view · M switch speedometer', how1t: 'Steer with ◀ ▶ on the left · accelerate and brake on the right', how2: 'How far can you drive toward sunrise before the song ends? Sound on.',
      inside: 'Inside view', outside: 'Outside view', gauge: 'Meter', digits: 'Digits', on: 'Music on', off: 'Music off', near: 'Close calls', nearNote: 'Close call', fork: 'Keep left for the ramp · straight on for the bay', hit: 'Bump', wall: 'Scraped the wall', brake: 'Brake', gas: 'Gas', left: 'Left', right: 'Right',
      end: 'Good morning', again: 'Drive again', film: 'Watch your music video', close: 'Close video', rotate: 'Turn your phone sideways to play', canvas: 'A highway before dawn', meter: 'Speedometer', lang: '日本語',
      fail: 'Could not start the 3D view. Please update your browser or try another device.',
      result: (km, n, h) => `Distance <b>${km}</b> km<br>Close calls <b>${n}</b> · Bumps <b>${h}</b>`
    }
  };
  const get = () => { const q = new URLSearchParams(location.search).get('lang'); if (D[q]) return q; let s = null; try { s = localStorage.getItem(KEY); } catch (_) { } return D[s] ? s : /^ja/i.test(navigator.language || 'ja') ? 'ja' : 'en'; };
  AD.lang = get();
  AD.tr = k => D[AD.lang][k];
  AD.dict = D;
  AD.setLang = function (l, save) {
    AD.lang = l; if (save) try { localStorage.setItem(KEY, l); } catch (_) { }
    document.documentElement.lang = l; document.title = AD.tr('doc');
    document.querySelectorAll('[data-t]').forEach(e => { e.textContent = AD.tr(e.dataset.t); });
    document.querySelectorAll('[data-ta]').forEach(e => { e.setAttribute('aria-label', AD.tr(e.dataset.ta)); });
  };
})();
