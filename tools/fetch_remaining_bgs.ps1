Add-Type -AssemblyName System.Drawing
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$outDir = Join-Path $PSScriptRoot "..\assets\bg"
$headers = @{ "User-Agent" = "EasyFMMStadiumUpdater/1.0 (https://github.com/easyfmm; contact: local)" }

$targets = @(
    @{ key = "알베르카"; lang = "pt"; title = "Complexo Desportivo FC Alverca"; commons = "Complexo Desportivo FC Alverca" },
    @{ key = "비제우"; lang = "pt"; title = "Estádio do Fontelo"; commons = "Estádio Municipal do Fontelo" },
    @{ key = "광주_FC"; lang = "ko"; title = "광주축구전용구장"; commons = "Gwangju Football Stadium" },
    @{ key = "트루아"; lang = "fr"; title = "Stade de l'Aube"; commons = "Stade de l'Aube" }
)

function Get-FirstCommonsImage($query) {
    $enc = [System.Uri]::EscapeDataString($query)
    $url = "https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=5&gsrsearch=$enc&prop=imageinfo&iiprop=url|mime&iiurlwidth=1200&format=json"
    $resp = Invoke-RestMethod -Uri $url -Headers $headers -TimeoutSec 20
    if (-not $resp.query -or -not $resp.query.pages) { return $null }
    foreach ($prop in $resp.query.pages.PSObject.Properties) {
        $ii = $prop.Value.imageinfo
        if ($ii -and $ii.Count -gt 0) {
            $mime = $ii[0].mime
            if ($mime -eq "image/jpeg" -or $mime -eq "image/png") {
                if ($ii[0].thumburl) { return $ii[0].thumburl }
                if ($ii[0].url) { return $ii[0].url }
            }
        }
    }
    return $null
}

foreach ($t in $targets) {
    try {
        $enc = [System.Uri]::EscapeDataString($t.title)
        $apiUrl = "https://$($t.lang).wikipedia.org/w/api.php?action=query&titles=$enc&prop=pageimages&piprop=thumbnail|original&pithumbsize=1200&redirects=1&format=json"
        $resp = Invoke-RestMethod -Uri $apiUrl -Headers $headers -TimeoutSec 20
        $imgUrl = $null
        if ($resp.query -and $resp.query.pages) {
            foreach ($prop in $resp.query.pages.PSObject.Properties) {
                $p = $prop.Value
                if ($p.thumbnail -and $p.thumbnail.source) { $imgUrl = $p.thumbnail.source }
                elseif ($p.original -and $p.original.source) { $imgUrl = $p.original.source }
            }
        }
        if (-not $imgUrl -or $imgUrl -match '\.svg$') {
            $imgUrl = Get-FirstCommonsImage $t.commons
        }
        if (-not $imgUrl) {
            Write-Host "[MISS] $($t.key)"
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

        $g.Dispose(); $bmp.Dispose(); $src.Dispose()
        Remove-Item $tmpFile -Force -ErrorAction SilentlyContinue

        Write-Host "[OK]   $($t.key) <- $imgUrl"
    } catch {
        Write-Host "[ERR]  $($t.key): $($_.Exception.Message)"
    }
}
