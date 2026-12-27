/* 画面の文字（日本語・英語）。HTML は data-t、JS は AD.tr('名前')。標識などの3Dの中の文字は日本の道なので変えない。 */
(function () {
  const AD = window.AD, KEY = 'akebono-drive:lang';
  const D = {
    ja: {
      doc: 'アケボノドライブ（仮）', home: '← ちくわゲームズ', sub: 'アケボノドライブ（仮）', loading: 'よみこみ中', start: '走る',
      how1: '← → ハンドル ・ ↑ 加速 ・ ↓ ブレーキ ・ C 車内と外の切りかえ ・ M メーターの切りかえ', how1t: '左下の ◀ ▶ でハンドル ・ 右下で加速とブレーキ', how2: '曲が終わるまでに、夜明けへ向かってどこまで走れるか。音が出ます。',
      inside: '車内から見る', outside: '外から見る', gauge: 'メーターにする', digits: '数字にする', song: '曲：歌あり', inst: '曲：歌なし', off: '曲：オフ', save: 'PVを保存する', saveT: 'PVを動画で保存', saveQ: '曲をどうするか、えらんでください。', saveSong: '歌あり', saveInst: '歌なし', saveOff: '曲なし', making: 'PVを書き出しています', keep: 'できあがるまで、この画面を開いたままにしてください。', made: 'PVができました', get: '動画を保存', cancel: 'やめる', back: 'もどる', noSave: 'このブラウザでは動画を保存できません。Chrome か Safari の新しい版でためしてください。', badSave: '書き出しがとちゅうで止まりました。もう一度ためしてください。', near: 'ギリギリ', nearNote: 'ギリギリ', fork: '左へ寄るとランプ ・ まっすぐで湾岸', hit: '接触', wall: '壁にこすった', brake: 'ブレーキ', gas: '加速', left: '左', right: '右',
      end: '', again: 'もう一度走る', next: '湾岸へ進む', nextHint: '分岐をまっすぐ進むと、次の面「湾岸」へ行けます。', stage: { akebono: '面：曙', bay: '面：湾岸' }, film: '走りをPVで見る', close: 'PVをとじる', rotate: 'よこ向きにしてあそんでね', canvas: '夜明け前の高速道路', meter: 'スピードメーター', lang: 'English',
      fail: '画面を準備できませんでした。ブラウザを新しくするか、別の端末でためしてください。',
      result: (km, n, h) => `走った距離 <b>${km}</b> km<br>ギリギリ <b>${n}</b> 回 ・ 接触 <b>${h}</b> 回`
    },
    en: {
      doc: 'Akebono Drive (working title)', home: '← Chikuwa Games', sub: 'A night drive into the dawn', loading: 'Loading', start: 'Drive',
      how1: '← → steer · ↑ accelerate · ↓ brake · C switch view · M switch speedometer', how1t: 'Steer with ◀ ▶ on the left · accelerate and brake on the right', how2: 'How far can you drive toward sunrise before the song ends? Sound on.',
      inside: 'Inside view', outside: 'Outside view', gauge: 'Meter', digits: 'Digits', song: 'Music: vocals', inst: 'Music: instrumental', off: 'Music: off', save: 'Save the video', saveT: 'Save your music video', saveQ: 'Choose the soundtrack.', saveSong: 'With vocals', saveInst: 'Instrumental', saveOff: 'No music', making: 'Making your video', keep: 'Keep this screen open until it is done.', made: 'Your video is ready', get: 'Save video', cancel: 'Cancel', back: 'Back', noSave: 'This browser cannot save videos. Please try a recent version of Chrome or Safari.', badSave: 'The export stopped partway. Please try again.', near: 'Close calls', nearNote: 'Close call', fork: 'Keep left for the ramp · straight on for the bay', hit: 'Bump', wall: 'Scraped the wall', brake: 'Brake', gas: 'Gas', left: 'Left', right: 'Right',
      end: 'Good morning', again: 'Drive again', next: 'On to the bay', nextHint: 'Go straight at the junction to reach the next stage, the bay.', stage: { akebono: 'Stage: Akebono', bay: 'Stage: The bay' }, film: 'Watch your music video', close: 'Close video', rotate: 'Turn your phone sideways to play', canvas: 'A highway before dawn', meter: 'Speedometer', lang: '日本語',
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
