/* ちくわゲームズのトップページに出すカード（このゲームの紹介とサムネイル） */
(window.CHIKUWA_GAMES = window.CHIKUWA_GAMES || []).push({
  order: 110,
  kicker: '3Dスノーボード', title: 'サイレント・ダウンヒル', sub: '夜の雪山を、麓のドライブインまで',
  desc: '研究所の非常口を出たら、雪山だった。がたすかちんこうを選び、スノーボードで夜の山を滑り下りる3Dアクション。ジャンプ台・レール・凍った沢で技を決めて得点をかせぎ、雪崩と追っ手をふり切って、夜明けの麓のドライブインをめざそう。',
  tags: ['3D', 'スポーツ', 'ひとりで遊ぶ'], version: '1.4.1', updated: '2027-01-01',
  href: 'https://games.chikuwa-hookah.com/holy-ride/',
  /* 160×90 のサムネイル。t は秒 */
  draw(c, t) {
    const g = c.createLinearGradient(0, 0, 0, 90); g.addColorStop(0, '#0A1330'); g.addColorStop(.6, '#33406E'); g.addColorStop(1, '#D98A62'); c.fillStyle = g; c.fillRect(0, 0, 160, 90);
    const tri = (x, y, w, h, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y + h); c.lineTo(x - w, y + h); c.closePath(); c.fill(); };
    c.fillStyle = '#fff'; for (let i = 0; i < 24; i++) c.fillRect((i * 47) % 160, (i * 29) % 34, 1, 1);
    tri(30, 26, 46, 44, '#6F7FB4'); tri(112, 20, 60, 50, '#8795C6'); tri(112, 20, 14, 12, '#E9EEFA');
    c.fillStyle = '#DCE6FA'; c.beginPath(); c.moveTo(0, 50); c.lineTo(62, 60); c.lineTo(70, 54); c.lineTo(72, 72); c.lineTo(160, 84); c.lineTo(160, 90); c.lineTo(0, 90); c.closePath(); c.fill();
    for (let i = 0; i < 4; i++) { const x = 160 - ((t * 26 + i * 52) % 208) + 20, y = 58 + x * .09; tri(x, y - 2, 7, 12, '#1D3A3C'); tri(x, y - 8, 5, 10, '#2B4F50'); tri(x, y - 8, 2, 4, '#EEF4FF'); }
    const k = (t * .45) % 1, x = 74 + k * 46, y = 44 - Math.sin(k * Math.PI) * 24 + k * 20; c.save(); c.translate(x, y); c.rotate(-.5 + k * 6.6);
    c.strokeStyle = '#E2382C'; c.lineWidth = 2.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(-11, 7); c.lineTo(11, 7); c.stroke();
    c.strokeStyle = '#22304F'; c.lineWidth = 3.4; c.beginPath(); c.moveTo(-5, 6); c.lineTo(-3, 0); c.lineTo(0, -1); c.lineTo(4, 1); c.lineTo(5, 6); c.stroke(); c.strokeStyle = '#E8763A'; c.lineWidth = 4.4; c.beginPath(); c.moveTo(0, -1); c.lineTo(1, -6); c.stroke();
    c.strokeStyle = '#D8322A'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -8); c.quadraticCurveTo(-7, -10 + Math.sin(t * 9) * 2, -13, -8); c.stroke(); c.fillStyle = '#F2CFB4'; c.beginPath(); c.arc(2, -10.5, 2.9, 0, 7); c.fill(); c.fillStyle = '#1A1A22'; c.beginPath(); c.arc(2, -11.4, 2.9, 3.1, 6.3); c.fill(); c.restore();
  }
});
