$ErrorActionPreference='Stop'
$revision='368f08ef41013ea4f7ed193dc1e4e8ea9d6a6092'
$root=(Get-Location).Path
$dir=Join-Path $root 'panel'
[IO.Directory]::CreateDirectory($dir) | Out-Null
Copy-Item "$PSScriptRoot\main.cjs","$PSScriptRoot\bridge.js","$PSScriptRoot\prepare.cjs","$PSScriptRoot\package.json" $dir -Force
Push-Location $dir
try {
    if(!(Test-Path ".ready-v3-$revision")){
        & curl.exe -fL --retry 3 -o panel.zip "https://codeload.github.com/aayushpoudel877-collab/caption-panel/zip/$revision"
        if($LASTEXITCODE){throw "Panel download failed: $LASTEXITCODE"}
        [IO.Directory]::CreateDirectory("$dir\source") | Out-Null
        & tar.exe -xf panel.zip --strip-components 1 -C source
        if($LASTEXITCODE){throw "Panel extraction failed: $LASTEXITCODE"}
        & node prepare.cjs
        if($LASTEXITCODE){throw 'Panel adaptation failed'}
        Set-Content ".ready-v3-$revision" $revision
    }
    [IO.Directory]::CreateDirectory("$dir\source\studio") | Out-Null
    Copy-Item "$PSScriptRoot\..\effects.cjs" "$dir\source" -Force
    Copy-Item "$PSScriptRoot\studio\*" "$dir\source\studio" -Force
    Copy-Item "$PSScriptRoot\bridge.js" "$dir\source\bridge.js" -Force
    & npm.cmd install --no-audit --no-fund
    if($LASTEXITCODE){throw 'Electron installation failed'}
    if(!(Get-Command uv.exe -ErrorAction SilentlyContinue) -and !(Test-Path .\uv.exe)){
        $release=Invoke-RestMethod 'https://api.github.com/repos/astral-sh/uv/releases/latest' -Headers @{'User-Agent'='ReelForge'}
        $asset=$release.assets | Where-Object name -eq 'uv-x86_64-pc-windows-msvc.zip'
        if($asset.digest -notmatch '^sha256:[0-9a-f]{64}$' -or $asset.browser_download_url -notmatch '^https://github\.com/astral-sh/uv/releases/download/'){throw 'Missing uv asset or checksum'}
        & curl.exe -fL --retry 3 -o uv.zip $asset.browser_download_url
        if($LASTEXITCODE -or ('sha256:'+(Get-FileHash uv.zip).Hash) -ne $asset.digest){throw 'uv download or checksum failed'}
        Expand-Archive uv.zip -DestinationPath . -Force
    }
    $uv=if(Test-Path .\uv.exe){"$dir\uv.exe"}else{(Get-Command uv.exe).Source}
    @{uv=$uv;ffmpeg=(Get-Command ffmpeg.exe).Source} | ConvertTo-Json | Set-Content source\config.json -Encoding UTF8
    if(!(Test-Path node_modules\electron\dist\electron.exe)){throw 'Electron runtime missing'}
}finally{Pop-Location}
