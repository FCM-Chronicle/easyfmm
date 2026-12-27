Add-Type -AssemblyName System.Drawing
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$outDir = Join-Path $PSScriptRoot "..\assets\bg"
$headers = @{ "User-Agent" = "EasyFMMStadiumUpdater/1.0 (https://github.com/easyfmm; contact: local)" }

$targets = @(
    @{ key = "알베르카"; title = "Complexo Desportivo FC Alverca" },
    @{ key = "로리앙"; title = "Stade du Moustoir" },
    @{ key = "고_어헤드_이글스"; title = "De Adelaarshorst" },
    @{ key = "비제우"; title = "Estádio Municipal do Fontelo" },
    @{ key = "우디네세"; title = "Stadio Friuli" },
    @{ key = "헤이렌베인"; title = "Abe Lenstra Stadion" },
    @{ key = "가지안테프"; title = "Gaziantep Stadium" },
    @{ key = "프라이부르크"; title = "Europa-Park Stadion" },
    @{ key = "버밍엄_시티"; title = "St Andrew's (stadium)" },
    @{ key = "베네치아"; title = "Stadio Pier Luigi Penzo" },
    @{ key = "알_힐랄"; title = "Kingdom Arena" },
    @{ key = "광주_FC"; title = "Gwangju Football Stadium" },
    @{ key = "르망"; title = "Stade Marie-Marvingt" },
    @{ key = "에르주룸스포르"; title = "Kazım Karabekir Stadium" },
    @{ key = "카슴파샤"; title = "Recep Tayyip Erdoğan Stadium" },
    @{ key = "오세르"; title = "Stade de l'Abbé-Deschamps" },
    @{ key = "트루아"; title = "Stade de l'Aube" },
    @{ key = "나시오날"; title = "Estádio da Madeira" },
    @{ key = "파말리캉"; title = "Estádio Municipal 22 de Junho" }
)

$ok = 0
$fail = 0

foreach ($t in $targets) {
    $encoded = [System.Uri]::EscapeDataString($t.title)
    $apiUrl = "https://en.wikipedia.org/w/api.php?action=query&titles=$encoded&prop=pageimages&piprop=thumbnail|original&pithumbsize=1200&redirects=1&format=json"
    try {
        $resp = Invoke-RestMethod -Uri $apiUrl -Headers $headers -TimeoutSec 20
        $pages = $resp.query.pages
        $imgUrl = $null
        foreach ($prop in $pages.PSObject.Properties) {
            $page = $prop.Value
            if ($page.thumbnail -and $page.thumbnail.source) {
                $imgUrl = $page.thumbnail.source
            } elseif ($page.original -and $page.original.source) {
                $imgUrl = $page.original.source
            }
        }
        if (-not $imgUrl -or $imgUrl -match '\.svg$') {
            Write-Host "[MISS] $($t.key) ($($t.title)): no raster image"
            $fail++
            continue
        }

        $tmpFile = Join-Path $env:TEMP ("easyfmm_bg_" + [guid]::NewGuid().ToString() + ".img")
        Invoke-WebRequest -Uri $imgUrl -Headers $headers -OutFile $tmpFile -TimeoutSec 30

        $src = [System.Drawing.Image]::FromFile($tmpFile)
        $side = [Math]::Min($src.Width, $src.Height)
        $x = [Math]::Floor(($src.Width - $side) / 2)
        $y = [Math]::Floor(($src.Height - $side) / 2)
        $size = 1024

        $bmp = New-Object System.Drawing.Bitmap($size, $size)
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $srcRect = New-Object System.Drawing.Rectangle($x, $y, $side, $side)
        $dstRect = New-Object System.Drawing.Rectangle(0, 0, $size, $size)
        $g.DrawImage($src, $dstRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)

        $outPath = Join-Path $outDir ($t.key + ".png")
        $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)

        $g.Dispose()
        $bmp.Dispose()
        $src.Dispose()
        Remove-Item $tmpFile -Force -ErrorAction SilentlyContinue

        Write-Host "[OK]   $($t.key) <- $($t.title)"
        $ok++
    } catch {
        Write-Host "[ERR]  $($t.key) ($($t.title)): $($_.Exception.Message)"
        $fail++
    }
}

Write-Host "`nDone: $ok succeeded, $fail failed."
