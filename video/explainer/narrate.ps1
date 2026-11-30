# Synthesise one WAV of narration with Windows SAPI (System.Speech).
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File narrate.ps1 -TextFile s01.txt -Out s01.wav [-Voice "Microsoft Zira Desktop"] [-Rate 0]
param(
  [Parameter(Mandatory = $true)][string]$TextFile,
  [Parameter(Mandatory = $true)][string]$Out,
  [string]$Voice = "",
  [int]$Rate = 0,
  [int]$Volume = 100,
  [switch]$ListVoices
)

Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer

if ($ListVoices) {
  $synth.GetInstalledVoices() | ForEach-Object {
    if ($_.Enabled) {
      $info = $_.VoiceInfo
      Write-Output ("{0} | {1} | {2}" -f $info.Name, $info.Culture.Name, $info.Gender)
    }
  }
  $synth.Dispose()
  exit 0
}

$installed = @($synth.GetInstalledVoices() | Where-Object { $_.Enabled } | ForEach-Object { $_.VoiceInfo.Name })
if ($Voice -ne "") {
  if ($installed -notcontains $Voice) {
    Write-Error "Voice not installed: $Voice. Available: $($installed -join '; ')"
    exit 2
  }
  $synth.SelectVoice($Voice)
} else {
  $preferred = @("Microsoft Zira Desktop", "Microsoft Aria Desktop", "Microsoft David Desktop")
  foreach ($p in $preferred) {
    if ($installed -contains $p) { $synth.SelectVoice($p); break }
  }
}

$synth.Rate = $Rate
$synth.Volume = $Volume

# 22.05 kHz, 16-bit, mono PCM keeps the WAVs small and easy to concatenate.
$format = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(
  22050,
  [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,
  [System.Speech.AudioFormat.AudioChannel]::Mono
)

$text = [System.IO.File]::ReadAllText((Resolve-Path $TextFile), [System.Text.Encoding]::UTF8)
$synth.SetOutputToWaveFile($Out, $format)
$synth.Speak($text)
$synth.SetOutputToNull()
$synth.Dispose()

Write-Output ("OK {0}" -f $Out)
