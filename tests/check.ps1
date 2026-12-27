$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot\.."
$errors=$null
$tokens=$null
$tree=[Management.Automation.Language.Parser]::ParseFile((Resolve-Path install.ps1).Path,[ref]$tokens,[ref]$errors)
if($errors.Count){throw ($errors | Out-String)}
$src=$tree.Extent.Text
foreach($item in 'remotion-dev/skills','ggml-medium.bin','SetupOK','ffprobe','1080','1920','30/1','90','exit 1'){
    if(!$src.Contains($item)){throw "Missing installer check: $item"}
}
if($src -match 'RunAs|Remove-Item|--global'){throw 'Unexpected elevated, destructive, or global action'}
node --check whisper.mjs
if($LASTEXITCODE){throw 'Invalid caption module'}
python -c "import ast,pathlib; ast.parse(pathlib.Path('wan.py').read_text())"
if($LASTEXITCODE){throw 'Invalid generator module'}
Write-Host 'Source checks passed'
