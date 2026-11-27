# Stems en plus, choisis dans la fenêtre « Stems à séparer » (appelé par run-analysis.ps1, ne touche pas à l'analyse ni aux animations).
# Chaque choix donne un jeu complet dont la somme redonne la piste, rangé dans mixes\<mix>\ambisonie\stems\ :
#   6s     -> <piste>\        batterie, basse, voix, guitare, piano, reste (Demucs htdemucs_6s)
#   wind   -> <piste>-vents\  vents (bois) et sans-vents (UVR 17_HP-Wind_Inst, via audio-separator)
#   reverb -> <piste>-reverb\ réverb et son sec (MelBand Roformer de-reverb, via audio-separator)
# Les fichiers sont remis à la fréquence de la piste (l'encodeur ambisonique exige une seule fréquence), en WAV 24 bits.
param([Parameter(Mandatory)][string]$MixDir, [Parameter(Mandatory)][string]$Source, [Parameter(Mandatory)][string]$Py, [string]$Extra = '')
$ErrorActionPreference = 'Continue'
$want = @($Extra -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ })
if (-not $want.Count) { exit 0 }
$name = [IO.Path]::GetFileNameWithoutExtension($Source)
$root = Join-Path (Join-Path $MixDir 'ambisonie') 'stems'
$sep = Join-Path (Split-Path -Parent $Py) 'audio-separator.exe'
$info = & ffmpeg -hide_banner -i $Source 2>&1 | Out-String
$rate = 48000; if ($info -match '(\d{4,6}) Hz') { $rate = [int]$Matches[1] }
$work = Join-Path $env:TEMP ('animadome_stems_' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force $work | Out-Null

function Keep($from, $dir, $to) {
  New-Item -ItemType Directory -Force $dir | Out-Null
  & ffmpeg -hide_banner -nostdin -loglevel error -y -i $from -ar $rate -c:a pcm_s24le -rf64 auto (Join-Path $dir $to) 2>&1 | Out-Null
}
function Separate($model, $out) {   # audio-separator : renvoie les fichiers produits
  New-Item -ItemType Directory -Force $out | Out-Null
  & $sep $Source -m $model --output_dir $out --output_format WAV 2>&1 | Out-Null
  return @(Get-ChildItem -LiteralPath $out -Filter *.wav)
}

try {
  if ($want -contains '6s') {
    'Stems en plus : guitare et piano (Demucs 6 stems)'
    & $Py -I -X utf8 -m demucs -n htdemucs_6s --float32 -o $work $Source 2>&1 | Out-Null
    $d = Join-Path (Join-Path $work 'htdemucs_6s') $name
    $fr = @{ drums = 'batterie'; bass = 'basse'; vocals = 'voix'; guitar = 'guitare'; piano = 'piano'; other = 'reste' }
    if (Test-Path -LiteralPath (Join-Path $d 'guitar.wav')) { foreach ($k in $fr.Keys) { Keep (Join-Path $d "$k.wav") (Join-Path $root $name) ($fr[$k] + '.wav') } }
    else { 'Stems en plus : séparation en 6 stems impossible' }
  }
  if ($want -contains 'wind') {
    'Stems en plus : instruments à vent'
    if (-not (Test-Path -LiteralPath $sep)) { 'Stems en plus : audio-separator absent, vents ignorés' }
    else {
      $f = Separate '17_HP-Wind_Inst-UVR.pth' (Join-Path $work 'vents')
      $w = $f | Where-Object { $_.Name -match '\(Woodwinds\)' } | Select-Object -First 1; $nw = $f | Where-Object { $_.Name -match '\(No Woodwinds\)' } | Select-Object -First 1
      if ($w -and $nw) { Keep $w.FullName (Join-Path $root "$name-vents") 'vents.wav'; Keep $nw.FullName (Join-Path $root "$name-vents") 'sans-vents.wav' } else { 'Stems en plus : séparation des vents impossible' }
    }
  }
  if ($want -contains 'reverb') {
    'Stems en plus : réverb / son sec'
    if (-not (Test-Path -LiteralPath $sep)) { 'Stems en plus : audio-separator absent, réverb ignorée' }
    else {
      $f = Separate 'dereverb_mel_band_roformer_anvuew_sdr_19.1729.ckpt' (Join-Path $work 'reverb')
      $r = $f | Where-Object { $_.Name -match '\(reverb\)' } | Select-Object -First 1; $dry = $f | Where-Object { $_.Name -match '\(noreverb\)' } | Select-Object -First 1
      if ($r -and $dry) { Keep $r.FullName (Join-Path $root "$name-reverb") 'reverb.wav'; Keep $dry.FullName (Join-Path $root "$name-reverb") 'son-sec.wav' } else { 'Stems en plus : séparation de la réverb impossible' }
    }
  }
} finally { Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue }
exit 0
