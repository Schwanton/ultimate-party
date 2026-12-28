"""
Macht aus den Aufnahmen eines Erklär-Films fertige Klänge: Stille weg, gleiche Lautstärke, MP3, Länge in erzaehler.json.
  python3 scripts/erklaerfilm/aufbereiten.py <spiel> <ordner-mit-wavs>
Braucht ffmpeg und numpy. Schreibt games/<spiel>/klaenge/film-<satz>.mp3.
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

RATE = 24000
FRAME = 480
LEVEL = -16.1  # dB, so laut wie die Erzählerstimme beim Werwolf

game, folder = Path('games') / sys.argv[1], Path(sys.argv[2])
book = game / 'erzaehler.json'
texts = json.loads(book.read_text())
missing = [k for k in texts if not (folder / f'{k}.wav').exists()]
if missing:
    sys.exit('Es fehlen Aufnahmen: ' + ', '.join(missing))
(game / 'klaenge').mkdir(exist_ok=True)

for key, text in texts.items():
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', folder / f'{key}.wav', '-ac', '1', '-ar', str(RATE), '-f', 's16le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, '<i2').astype('f4') / 32768
    loud = np.sqrt((x[: len(x) // FRAME * FRAME].reshape(-1, FRAME) ** 2).mean(1))
    speech = np.where(loud > loud.max() * 0.02)[0]
    y = x[max(0, speech[0] * FRAME - 960) : speech[-1] * FRAME + FRAME + 2400].copy()
    y[:240] *= np.linspace(0, 1, 240)
    y[-1200:] *= np.linspace(1, 0, 1200)
    y *= 10 ** ((LEVEL - 20 * np.log10(np.sqrt((loud[loud > loud.max() * 0.1] ** 2).mean()))) / 20)
    # Spitzen weich begrenzen, statt sie abzuschneiden
    y = np.where(abs(y) > 0.8, np.sign(y) * (0.8 + 0.17 * np.tanh((abs(y) - 0.8) / 0.17)), y)
    text['sec'] = round(len(y) / RATE, 2)
    speed = len(text['de']) / text['sec']
    print(f"{key:18}{text['sec']:5.2f} s  {speed:4.1f} Zeichen/s{'   <- ungewöhnlich, bitte prüfen' if not 9 < speed < 21 else ''}")
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-b:a', '64k', game / 'klaenge' / f'film-{key}.mp3'], input=(y * 32767).astype('<i2').tobytes(), check=True)

book.write_text('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}' for k, v in texts.items()) + '\n}\n')
