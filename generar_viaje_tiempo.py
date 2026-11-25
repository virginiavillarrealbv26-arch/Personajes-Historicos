import os
import subprocess
from pathlib import Path

ROOT = Path.cwd()
MEDIA = ROOT / 'public' / 'video-intro'
TEMP = ROOT / 'video-intro-temp'
TEMP.mkdir(exist_ok=True)

escenas = [
    ('1850-1900', ['bella-vista-3.jpg', 'WhatsApp Image 2026-11-24 at 23.27.53.jpeg'], 'origen'),
    ('1900-1950', ['WhatsApp Image 2026-11-24 at 23.27.53 (1).jpeg', 'WhatsApp Image 2026-11-24 at 23.27.53 (2).jpeg'], 'historia'),
    ('1950-2000', ['WhatsApp Video 2026-11-24 at 23.27.52.mp4', 'WhatsApp Image 2026-11-24 at 23.27.54 (1).jpeg'], 'transformacion'),
    ('2000-2020', ['WhatsApp Image 2026-11-24 at 23.27.54.jpeg', 'WhatsApp Image 2026-11-24 at 23.27.54 (1).jpeg'], 'comunidad'),
    ('ACTUALIDAD', ['bella-vista-3.jpg', 'WhatsApp Image 2026-11-24 at 23.27.54.jpeg'], 'actualidad'),
]


def run(args):
    result = subprocess.run(args, capture_output=True, text=True)
    if result.returncode != 0:
        raise RuntimeError(result.stderr)


def media_duration(path):
    result = subprocess.run([
        'ffprobe', '-v', 'error', '-show_entries', 'format=duration',
        '-of', 'default=noprint_wrappers=1:nokey=1', str(path)
    ], capture_output=True, text=True, check=True)
    return float(result.stdout.strip())


def make_image_clip(image, output, duration, direction, vintage=False):
    frames = int(duration * 25)
    if direction == 'in':
        zoompan = f"zoompan=z='min(zoom+0.00018,1.12)':d={frames}:s=1280x720:fps=25"
    else:
        zoompan = f"zoompan=z='if(lte(zoom,1.12),max(1.02,zoom-0.00018),1.12)':d={frames}:s=1280x720:fps=25"

    filtros = [
        'scale=1600:900:force_original_aspect_ratio=increase,crop=1280:720',
        zoompan,
        'unsharp=5:5:1.2:5:5:0.4',
    ]
    if vintage:
        filtros.append('eq=contrast=1.08:brightness=-0.03:saturation=0.62')
    else:
        filtros.append('eq=contrast=1.06:brightness=0.01:saturation=0.92')

    filtros += ['vignette=PI/5', 'fade=t=in:st=0:d=0.5', f'fade=t=out:st={max(0.5, duration-0.7):.2f}:d=0.7']
    vf = ','.join(filtros)

    run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-loop', '1', '-i', str(image),
         '-t', f'{duration:.2f}', '-vf', vf, '-r', '25', '-c:v', 'libx264',
         '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-an', '-y', str(output)])


def make_video_clip(video, output, duration):
    vf = (
        'scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,'
        'eq=contrast=1.08:brightness=0.01:saturation=0.88,'
        'unsharp=5:5:1.1:5:5:0.3,vignette=PI/5,'
        'fade=t=in:st=0:d=0.5,'
        f'fade=t=out:st={max(0.5, duration-0.7):.2f}:d=0.7'
    )
    run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-stream_loop', '-1', '-i', str(video),
         '-t', f'{duration:.2f}', '-vf', vf, '-r', '25', '-c:v', 'libx264',
         '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-an', '-y', str(output)])


segments = []
for i, (epoca, archivos, tema) in enumerate(escenas, 1):
    audio = MEDIA / f'audio-{i}.mp3'
    total = media_duration(audio)
    clip_duration = total / len(archivos)

    first = TEMP / f'clip-{i}-1.mp4'
    second = TEMP / f'clip-{i}-2.mp4'

    fuente1 = MEDIA / archivos[0]
    fuente2 = MEDIA / archivos[1]

    vintage = i <= 2
    if fuente1.suffix.lower() == '.mp4':
        make_video_clip(fuente1, first, clip_duration)
    else:
        make_image_clip(fuente1, first, clip_duration, 'in', vintage)

    if fuente2.suffix.lower() == '.mp4':
        make_video_clip(fuente2, second, clip_duration)
    else:
        make_image_clip(fuente2, second, clip_duration, 'out', vintage)

    combined = TEMP / f'visual-{i}.mp4'
    offset = max(0.5, clip_duration - 1.0)
    vf = f'[0:v][1:v]xfade=transition=fade:duration=1.0:offset={offset:.2f}[v];[0:a][1:a]acrossfade=d=0.8[a]'

    # Los clips visuales no tienen audio; añadimos el audio completo al montaje combinado.
    run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-i', str(first), '-i', str(second),
         '-i', str(audio), '-filter_complex',
         f'[0:v][1:v]xfade=transition=fade:duration=1.0:offset={offset:.2f}[v]',
         '-map', '[v]', '-map', '2:a', '-t', f'{total:.2f}', '-c:v', 'libx264',
         '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-c:a', 'aac',
         '-b:a', '192k', '-y', str(combined)])

    segments.append(combined)

list_file = TEMP / 'journey.txt'
with list_file.open('w', encoding='ascii') as f:
    for segment in segments:
        f.write(f"file '{segment.as_posix().replace(chr(39), chr(39)*2)}'\n")

final = MEDIA / 'video-intro.mp4'
run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', str(list_file),
     '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-c:a', 'aac', '-b:a', '192k',
     '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-y', str(final)])

print(final)
