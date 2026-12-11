$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$projectRoot = Split-Path -Parent $PSScriptRoot
$iconPath = Join-Path $projectRoot 'public\logos'
$source = [System.Drawing.Image]::FromFile((Join-Path $iconPath 'arlotech-mark.png'))
try {
 foreach ($size in @(32,48,96,180,192)) {
  $bitmap = New-Object System.Drawing.Bitmap($size,$size)
  $g = [System.Drawing.Graphics]::FromImage($bitmap)
  try {
   $g.Clear([System.Drawing.Color]::White)
   $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
   $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
   $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
   $g.DrawImage($source,0,0,$size,$size)
   $name = if ($size -eq 180) { 'apple-touch-icon.png' } else { "favicon-${size}x${size}.png" }
   $bitmap.Save((Join-Path $iconPath $name),[System.Drawing.Imaging.ImageFormat]::Png)
  } finally { $g.Dispose(); $bitmap.Dispose() }
 }
} finally { $source.Dispose() }
$png64 = [Convert]::ToBase64String([System.IO.File]::ReadAllBytes((Join-Path $iconPath 'favicon-192x192.png')))
$svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192"><image width="192" height="192" href="data:image/png;base64,' + $png64 + '"/></svg>'
[System.IO.File]::WriteAllText((Join-Path $iconPath 'favicon.svg'), $svg)
$mask = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><path d="M32 6 54 19v26L32 58 10 45V19Z M11 32l21 13 21-13" stroke="#000" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>'
[System.IO.File]::WriteAllText((Join-Path $iconPath 'mask-icon.svg'), $mask)
$frames = @(32,48,96) | ForEach-Object { ,([System.IO.File]::ReadAllBytes((Join-Path $iconPath "favicon-${_}x${_}.png"))) }
$stream = [System.IO.File]::Create((Join-Path $projectRoot 'public\favicon.ico'))
$writer = New-Object System.IO.BinaryWriter($stream)
try {
 $writer.Write([uint16]0); $writer.Write([uint16]1); $writer.Write([uint16]3)
 $offset = 6 + 16 * 3
 for ($i=0;$i -lt 3;$i++) {
  $size = @(32,48,96)[$i]
  $writer.Write([byte]$size); $writer.Write([byte]$size); $writer.Write([byte]0); $writer.Write([byte]0)
  $writer.Write([uint16]1); $writer.Write([uint16]32); $writer.Write([uint32]$frames[$i].Length); $writer.Write([uint32]$offset)
  $offset += $frames[$i].Length
 }
 foreach ($frame in $frames) { $writer.Write([byte[]]$frame) }
} finally { $writer.Dispose(); $stream.Dispose() }
foreach ($name in @('favicon.svg','mask-icon.svg','favicon-32x32.png','favicon-48x48.png','favicon-96x96.png','favicon-192x192.png','apple-touch-icon.png')) {
 Copy-Item -LiteralPath (Join-Path $iconPath $name) -Destination (Join-Path $projectRoot "logos\$name") -Force
}
'Generated matching favicons from the supplied black hexagonal Arlotech logo.'
