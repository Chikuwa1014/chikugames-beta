"""歌入りの BGM「サイレント・ダウンヒル」を ElevenLabs Music で作り、歌と伴奏に分けて assets/bgm/ に置く。
使い方：python3 song.py <作業フォルダ> [up|gen|stem|cut]（作業フォルダに old.mp3＝前の BGM を run・chase・dawn の順につないだ物）
174BPM（1 小節 60/174*4=1.3793 秒）。run=夜の滑走 64 小節、chase=雪崩 40 小節、dawn=夜明け 32 小節。前の BGM の同じ所を手本（conditioning_ref）にして、音の感じを残す。"""
import json, sys, subprocess, os, zipfile, glob
W, DO = sys.argv[1], sys.argv[2:]; HERE = os.path.dirname(os.path.abspath(__file__)); BAR = 60 / 174 * 4; API = 'https://api.elevenlabs.io/v1/music'
RAP = ['Japanese rap vocals', 'cool energetic young female rapper', 'tight rhythmic flow', 'half-time flow over drum and bass']; SING = ['Japanese female vocals', 'powerful soaring sung hook', 'anthemic catchy melody', 'layered harmonies']
DNB = ['high energy drum and bass', '174 BPM', 'E minor', 'winter night', 'cinematic snowboard film soundtrack', 'gritty distorted bass', 'icy music box bells', 'punchy modern mix']
HOOK = 'サイレント・ダウンヒル\n'
S = [  # 区間, 小節, 歌, 雰囲気
    ('run', 4, '[Intro]\n{icy bells, riser into the drop}', DNB + RAP[:2]),
    ('run', 16, '[Verse]\nひじょうぐち けって とびだした よる\nいきは まっしろ こえは ころす\nうしろは みない まえしか ない\nいた いちまいで すべる せかい\nつきの あかりが みちを えがく\nかぜを きって もっと はやく\nとまりかたなら わすれてきた\nこわい ものなど おいてきた', DNB + RAP),
    ('run', 4, '[Pre-Chorus]\nしずかに しずかに もえている\nさん、に、いち', ['tension build', 'snare roll', 'filtered drums'] + RAP[:2]),
    ('run', 16, '[Chorus]\n' + HOOK + 'おとの ない よるを\n' + HOOK + 'きりさいて いけ\nとんで まわって そらを つかんで\nあさが くるまで とまらない', DNB[:2] + ['euphoric drop'] + SING),
    ('run', 16, '[Verse 2]\nひだりに いっかい みぎに にかい\nそらと じめんが いれかわる\nきまった しゅんかん むねが なる\nゆきけむり あげて つぎの ふち\nとなりで あいつが わらってる\nふんどし なびかせ はしってる\nまけて たまるか もう いっちょう\nよるの てっぺん けりあげろ', DNB[:2] + ['rolling breakbeats'] + RAP),
    ('run', 8, '[Post-Chorus]\n' + HOOK + 'もっと とおくへ\n' + HOOK + 'とまらない', DNB[:2] + SING),
    ('chase', 16, '[Rap]\nごうごう やまが ほえている\nしろい かいぶつ おってくる\nふりむくな ふりむくな\nあしを とめたら のまれるぞ\nはしれ はしれ ゆきの うえ\nもっと もっと まえへ まえへ\nしんぞうが ドラムを たたいてる\nいきる ほうへ すべりおりろ', ['maximum intensity drum and bass', 'pounding double-time drums', 'brass stabs and roaring bass', 'urgent string ostinato', 'urgent breathless delivery'] + RAP),
    ('chase', 16, '[Chorus]\n' + HOOK + 'やまが くずれても\n' + HOOK + 'ひかりの ほうへ\nとんで まわって そらを つかんで\nあさは もうすぐ そこに ある', ['maximum intensity drum and bass', 'brass stabs', 'epic strings'] + SING),
    ('chase', 8, '[Build]\nまえへ まえへ まえへ まえへ\nぜんぶ かけて いま とべ', ['snare roll build', 'rising tension', 'riser'] + RAP[:2]),
    ('dawn', 20, '[Final Chorus]\n' + HOOK + 'よるが あける\n' + HOOK + 'やまが かがやく\nころんだ かずだけ つよく なれた\nふたり ならんで わらいあえば\nあさが きたんだ', ['euphoric major key release', 'G major', 'uplifting liquid drum and bass', 'soaring synth lead and wide strings', 'sunrise triumph'] + SING),
    ('dawn', 12, '[Outro]\n(oh) (oh)\n{soaring lead, final big ending hit}', ['uplifting liquid drum and bass', 'wide strings', 'triumphant ending', 'big final hit'] + SING[:1])]


def curl(*a):
    r = subprocess.run(['curl', '-sS', *a], capture_output=True, text=True); return r.stdout + r.stderr


if 'up' in DO: open(W + '/up.json', 'w').write(curl('-X', 'POST', API + '/upload', '-F', f'file=@{W}/old.mp3')); print(open(W + '/up.json').read()[:300])
if 'gen' in DO:
    ref = json.load(open(W + '/up.json'))['song_id']; t = 0; ch = []
    for n, b, tx, st in S:
        d = round(b * BAR * 1000); ch.append({'text': tx, 'duration_ms': d, 'positive_styles': st, 'negative_styles': ['slow', 'lo-fi', 'chiptune', 'long silence', 'English lyrics'], 'context_adherence': 'high', 'conditioning_ref': {'song_id': ref, 'range': {'start_ms': round(t), 'end_ms': round(t + d)}}, 'condition_strength': 'low'}); t += d
    json.dump({'composition_plan': {'chunks': ch}, 'model_id': 'music_v2_5', 'store_for_inpainting': True}, open(W + '/plan.json', 'w'), ensure_ascii=False)
    print(curl('-X', 'POST', API + '?output_format=mp3_44100_192', '-H', 'Content-Type: application/json', '-d', '@' + W + '/plan.json', '-D', W + '/head.txt', '-o', W + '/song.mp3', '-w', '%{http_code}')); print(open(W + '/song.mp3', 'rb').read(400) if os.path.getsize(W + '/song.mp3') < 5000 else 'ok')
if 'stem' in DO:
    print(curl('-X', 'POST', API + '/stem-separation?output_format=mp3_44100_192', '-F', f'file=@{W}/song.mp3', '-F', 'stem_variation_id=two_stems_v1', '-o', W + '/stem.zip', '-w', '%{http_code}')); os.makedirs(W + '/stem', exist_ok=True); zipfile.ZipFile(W + '/stem.zip').extractall(W + '/stem'); print(os.listdir(W + '/stem'))
if 'cut' in DO:
    vo = glob.glob(W + '/stem/*ocal*')[0]; ins = [f for f in glob.glob(W + '/stem/*') if f != vo][0]; t = 0
    for n in ('run', 'chase', 'dawn'):
        d = sum(b for m, b, *_ in S if m == n) * BAR
        for src, name, opt in ((ins, n, ['-b:a', '128k']), (vo, n + '_vo', ['-ac', '1', '-b:a', '80k'])): subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', src, '-ss', f'{t:.4f}', '-t', f'{d:.4f}', *opt, f'{HERE}/../assets/bgm/{name}.mp3'])
        t += d
