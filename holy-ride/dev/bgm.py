"""BGM を ElevenLabs Music で 1 曲ぶん作り、区間ごとに切って assets/bgm/ に置く。使い方：python3 bgm.py <作業フォルダ>
174BPM（1 小節 60/174*4=1.3793 秒）。run=夜の滑走 64 小節、chase=雪崩 40 小節、dawn=夜明け 32 小節。"""
import json, sys, subprocess, os
W = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__)); BAR = 60 / 174 * 4
S = [('run', 64, ['dark cinematic intro bells for 4 bars then explosive drum and bass drop', 'fast rolling breakbeats', 'gritty distorted bass', 'icy music box melody', 'exhilarating downhill rush']),
     ('chase', 40, ['maximum intensity', 'pounding double-time drums', 'brass stabs and roaring bass', 'urgent string ostinato', 'huge avalanche chase tension']),
     ('dawn', 32, ['euphoric major key release', 'soaring synth lead and wide strings', 'uplifting liquid drum and bass', 'sunrise triumph', 'final big ending hit'])]
plan = {'positive_global_styles': ['instrumental', 'high energy drum and bass', '174 BPM', 'E minor resolving to G major', 'winter night', 'cinematic', 'modern snowboard film soundtrack', 'punchy mix'],
        'negative_global_styles': ['vocals', 'lyrics', 'slow', 'lo-fi', 'chiptune'],
        'sections': [{'section_name': n, 'positive_local_styles': st, 'negative_local_styles': ['vocals', 'long silence'], 'duration_ms': round(b * BAR * 1000), 'lines': []} for n, b, st in S]}
json.dump({'composition_plan': plan, 'model_id': 'music_v1', 'respect_sections_durations': True}, open(W + '/plan.json', 'w'))
if not os.path.exists(W + '/full.mp3'):
    c = subprocess.run(['curl', '-s', '-X', 'POST', 'https://api.elevenlabs.io/v1/music?output_format=mp3_44100_192', '-H', 'Content-Type: application/json', '-d', '@' + W + '/plan.json', '-o', W + '/full.mp3', '-w', '%{http_code}'], capture_output=True, text=True).stdout
    print('music', c)
    if c != '200': print(open(W + '/full.mp3', 'rb').read()[:600]); os.remove(W + '/full.mp3'); sys.exit(1)
t = 0
for n, b, _ in S:
    d = b * BAR
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-ss', f'{t:.4f}', '-i', W + '/full.mp3', '-t', f'{d:.4f}', '-b:a', '128k', f'{HERE}/../assets/bgm/{n}.mp3']); t += d
