$ErrorActionPreference = 'Stop'
$root = $PWD.Path
$outDir = Join-Path $root 'public/video-intro'
$tempDir = Join-Path $root 'video-intro-temp'
New-Item -ItemType Directory -Force -Path $tempDir | Out-Null

$escenas = @(
  @{ Foto = 'bella-vista-3.jpg'; Titulo = 'UNA CIUDAD, MUCHAS HISTORIAS'; Subtitulo = 'Bella Vista • Tucumán' },
  @{ Foto = 'WhatsApp Image 2026-11-24 at 23.27.53.jpeg'; Titulo = 'EL PASADO • LOS ORÍGENES'; Subtitulo = 'Ferrocarril e industria azucarera' },
  @{ Foto = 'WhatsApp Video 2026-11-24 at 23.27.52.mp4'; Titulo = 'LAS PERSONAS - EL CORAZON DE LA HISTORIA'; Subtitulo = 'Educacion - Cultura - Trabajo - Comunidad' },
  @{ Foto = 'WhatsApp Image 2026-11-24 at 23.27.54 (1).jpeg'; Titulo = 'EL PRESENTE • LA MEMORIA CONTINÚA'; Subtitulo = 'Paisajes • Instituciones • Gente' },
  @{ Foto = 'WhatsApp Image 2026-11-24 at 23.27.54.jpeg'; Titulo = 'BELLA VISTA • UNA HISTORIA COMPARTIDA'; Subtitulo = 'Muchas vidas que dejaron huella' }
)

$font = 'C:/Windows/Fonts/seguibl.ttf'
if (-not (Test-Path 'C:/Windows/Fonts/seguibl.ttf')) { $font = 'C:/Windows/Fonts/segoeui.ttf' }

for ($i = 0; $i -lt $escenas.Count; $i++) {
  $numero = $i + 1
  $audio = Join-Path $outDir "audio-$numero.mp3"
  $fuente = Join-Path $outDir $escenas[$i].Foto
  $segment = Join-Path $tempDir ("segment-$numero.mp4")

  $duration = [double](& ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 $audio)
  $durationText = $duration.ToString([System.Globalization.CultureInfo]::InvariantCulture)
  $fadeOut = [Math]::Max(1, $duration - 1)
  $fadeOutText = $fadeOut.ToString([System.Globalization.CultureInfo]::InvariantCulture)

  $frames = [Math]::Ceiling($duration * 25)
  $titulo = $escenas[$i].Titulo.Replace("'", "''")
  $subtitulo = $escenas[$i].Subtitulo.Replace("'", "''")

  $estiloBase = "scale=1400:788:force_original_aspect_ratio=increase,crop=1280:720"
  $tratamiento = "eq=contrast=1.06:saturation=0.78:brightness=-0.02,vignette=PI/5"
  $textos = "setsar=1"

  if ($escenas[$i].Foto -like '*.mp4') {
    $filter = "$estiloBase,$tratamiento,setsar=1,$textos,fade=t=in:st=0:d=1,fade=t=out:st=${fadeOutText}:d=1"
    & ffmpeg -hide_banner -loglevel error -stream_loop -1 -i $fuente -i $audio -t $durationText -vf $filter -r 25 -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest -y $segment
  } else {
    $filter = "scale=1400:788:force_original_aspect_ratio=increase,crop=1280:720,zoompan=z='min(zoom+0.00018,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1280x720:fps=25,$tratamiento,setsar=1,$textos,fade=t=in:st=0:d=1,fade=t=out:st=${fadeOutText}:d=1"
    & ffmpeg -hide_banner -loglevel error -loop 1 -i $fuente -i $audio -t $durationText -vf $filter -r 25 -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest -y $segment
  }

  if (-not (Test-Path $segment)) { throw "No se pudo crear el segmento $numero" }
}

$list = Join-Path $tempDir 'list.txt'
1..5 | ForEach-Object { "file '$((Join-Path $tempDir ("segment-$_.mp4")).Replace("'", "''"))'" } | Set-Content -Encoding ASCII $list

$final = Join-Path $outDir 'video-intro.mp4'
& ffmpeg -hide_banner -loglevel error -f concat -safe 0 -i $list -fflags +genpts -c:v copy -c:a aac -b:a 192k -movflags +faststart -y $final

ffprobe -v error -show_entries format=duration,size:stream=width,height,codec_name -of json $final
Write-Output $final
