Add-Type -AssemblyName System.Drawing

$src = "D:\影片\新增資料夾\對戰模擬器\.seer-cache\hathaway-suit\crop\_full2x.png"
$outDir = "D:\影片\新增資料夾\對戰模擬器\.seer-cache\hathaway-suit\crop"
$img = New-Object System.Drawing.Bitmap($src)
$W = $img.Width; $H = $img.Height
Write-Host "image ${W}x${H}"

# 四個搜尋區（2x 座標，粗框）
$regions = @(
  @{ name = "xianguan";  x0 = 630; y0 = 150; x1 = 740; y1 = 232 },
  @{ name = "xianyi";    x0 = 810; y0 = 150; x1 = 920; y1 = 232 },
  @{ name = "xianlv";    x0 = 630; y0 = 365; x1 = 740; y1 = 447 },
  @{ name = "xianzhang"; x0 = 810; y0 = 365; x1 = 920; y1 = 447 }
)

foreach ($r in $regions) {
  # 找出區內「亮且飽和」像素（道具圖示通常比深紫背景亮）
  $minX = 99999; $minY = 99999; $maxX = -1; $maxY = -1
  for ($y = $r.y0; $y -lt $r.y1; $y++) {
    for ($x = $r.x0; $x -lt $r.x1; $x++) {
      $c = $img.GetPixel($x, $y)
      $lum = 0.299 * $c.R + 0.587 * $c.G + 0.114 * $c.B
      if ($lum -gt 110) {
        if ($x -lt $minX) { $minX = $x }; if ($x -gt $maxX) { $maxX = $x }
        if ($y -lt $minY) { $minY = $y }; if ($y -gt $maxY) { $maxY = $y }
      }
    }
  }
  if ($maxX -lt 0) { Write-Host "$($r.name): no bright pixels"; continue }
  $cx = [int](($minX + $maxX) / 2); $cy = [int](($minY + $maxY) / 2)
  $bw = $maxX - $minX + 1; $bh = $maxY - $minY + 1
  Write-Host "$($r.name): bbox=($minX,$minY)-($maxX,$maxY) ${bw}x${bh} center=($cx,$cy)"

  # 以中心裁 72x72（2x 座標）→ 160x160
  $half = 36
  $x = [Math]::Max(0, $cx - $half); $y = [Math]::Max(0, $cy - $half)
  $rect = New-Object System.Drawing.Rectangle($x, $y, 72, 72)
  $big = New-Object System.Drawing.Bitmap(160, 160)
  $g = [System.Drawing.Graphics]::FromImage($big)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.DrawImage($img, (New-Object System.Drawing.Rectangle(0, 0, 160, 160)), $rect, [System.Drawing.GraphicsUnit]::Pixel)
  $g.Dispose()
  $path = Join-Path $outDir "$($r.name)_auto2.png"
  $big.Save($path, [System.Drawing.Imaging.ImageFormat]::Png); $big.Dispose()
  Write-Host "  saved $path"
}
$img.Dispose()
