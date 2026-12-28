param([string]$Parent, [switch]$EditorOnly)
$ErrorActionPreference='Stop'
$report=[ordered]@{}
$step='Workspace'
function RunTool($name,[string[]]$options) {
    & $name @options
    if($LASTEXITCODE -ne 0){throw "$name $options exited with code $LASTEXITCODE"}
}
function Versions {
    foreach($cmd in 'node','npm.cmd','git','ffmpeg','ffprobe','python','hyperframes.cmd'){
        $found=Get-Command $cmd -ErrorAction SilentlyContinue
        if(!$found -or $found.Source -like '*\WindowsApps\python.exe'){Write-Host "$cmd not detected";continue}
        Write-Host $cmd
        if($cmd -like 'ff*'){ (RunTool $cmd @('-version'))[0] }
        else {RunTool $cmd @('--version')}
        if($cmd -eq 'python'){RunTool python @('-m','pip','list','--disable-pip-version-check')}
    }
}
function Launcher($file,$command){
    @('@echo off','cd /d "%~dp0"',$command,'pause') | Set-Content -Encoding ASCII $file
}
try {
    Write-Host 'Plan: inspect tools > prerequisites > project > official skills > captions > folders and editor > reference editor > optional Wan > verify test render > choose vision model'
    if(![Environment]::Is64BitProcess -or $env:PROCESSOR_ARCHITECTURE -ne 'AMD64'){throw 'Use Windows x64 PowerShell.'}
    Add-Type -AssemblyName System.Windows.Forms
    if(!$Parent){
        $pick=New-Object Windows.Forms.FolderBrowserDialog
        $pick.Description='Choose a parent folder. Setup creates ReelForge inside it.'
        if($pick.ShowDialog() -ne 'OK'){exit 0}
        $Parent=$pick.SelectedPath
    }
    $root=Join-Path $Parent ReelForge
    if($root -match '[%!\[\]]'){throw 'Choose a short folder without %, ! or brackets.'}
    if((Test-Path $root) -and !(Test-Path "$root\.reelforge-v1")){throw "Choose another parent. Unmanaged directory at $root"}
    [IO.Directory]::CreateDirectory($root) | Out-Null
    Set-Location -LiteralPath $root
    '1' | Set-Content .reelforge-v1
    $env:TEMP=$env:TMP=[IO.Directory]::CreateDirectory("$root\temp").FullName
    $env:npm_config_cache="$root\npm-cache"
    $env:PIP_CACHE_DIR="$root\pip-cache"
    $env:SKILLS_NO_TELEMETRY='1'
    $env:REMOTION_DISABLE_TELEMETRY='1'
    $ProgressPreference='SilentlyContinue'
    $step='Inventory'
    Versions
    $wan=$false
    if(!$EditorOnly){
        $gpu='NVIDIA GPU not detected'
        if(Get-Command nvidia-smi -ErrorAction SilentlyContinue){
            $gpu=RunTool nvidia-smi @('--query-gpu=name,memory.total','--format=csv,noheader')
        }
        Write-Host $gpu
        $choice=[Windows.Forms.MessageBox]::Show("GPU: $gpu`nInclude local Wan generation? Recommended: NVIDIA RTX 30 series or newer, 12 GB VRAM, 32 GB RAM, 50 GB free. Select No to skip Wan.",'ReelForge', 'YesNoCancel','Question')
        if($choice -eq 'Cancel'){exit 0}
        $wan=$choice -eq 'Yes'
        if($wan -and !(Get-Command nvidia-smi -ErrorAction SilentlyContinue)){throw 'Install a compatible NVIDIA driver first or choose No.'}
    }
    $deps=[ordered]@{'node'='OpenJS.NodeJS.LTS';'git'='Git.Git';'ffmpeg'='Gyan.FFmpeg'}
    if($wan){$deps['python']='Python.Python.3.11'}
    foreach($cmd in $deps.Keys){
        $step=$cmd
        $found=Get-Command $cmd -ErrorAction SilentlyContinue
        $need=(!$found -or $found.Source -like '*\WindowsApps\python.exe')
        if($cmd -eq 'node' -and !$need){$need=([int](node -p 'parseInt(process.versions.node)') -lt 18) -or !(Get-Command npm.cmd -ErrorAction SilentlyContinue)}
        if($cmd -eq 'ffmpeg' -and !(Get-Command ffprobe -ErrorAction SilentlyContinue)){$need=$true}
        if(!$need){$report[$step]='already there';continue}
        $id=$deps[$cmd]
        if([Windows.Forms.MessageBox]::Show("Missing prerequisite $id. Allow winget to install it in your Windows user profile outside the workspace? Choose No to stop.",'Prerequisite','YesNo') -ne 'Yes'){throw "Install $id and reopen Setup.cmd"}
        Write-Host "If elevation or restart is required, cancel, install $id separately with winget install -e --id $id and reopen Setup.cmd."
        RunTool winget @('install','--exact','--id',$id,'--source','winget','--scope','user','--disable-interactivity')
        $env:Path=[Environment]::GetEnvironmentVariable('Path','User')+';'+[Environment]::GetEnvironmentVariable('Path','Machine')+';'+$env:Path
        $report[$step]='installed'
    }
    $step='Terminal tools'
    RunTool powershell.exe @('-NoProfile','-Command','Get-Command node,npm.cmd,git,ffmpeg,ffprobe -ErrorAction Stop; if ([int]((node -v).Substring(1).Split([char]46)[0]) -lt 18) {exit 1}')
    $step='Remotion'
    if(!(Test-Path reel-editor\package.json)){
        RunTool npx.cmd @('--yes','create-video@latest','--yes','--blank','reel-editor')
        $report[$step]='installed'
    }else{$report[$step]='already there'}
    Set-Location reel-editor
    if(!(Test-Path node_modules\.bin\remotion.cmd)){RunTool npm.cmd @('install')}
    $ver=(Get-Content node_modules\remotion\package.json -Raw | ConvertFrom-Json).version
    if(!$ver){throw 'Missing Remotion version'}
    $step='Official Remotion skills'
    if(!(Test-Path .agents\skills\remotion-best-practices\SKILL.md)){
        RunTool npx.cmd @('--yes','skills@latest','add','remotion-dev/skills','--skill','*','--agent','codex','--yes')
        $report[$step]='installed'
    }else{$report[$step]='already there'}
    [IO.Directory]::CreateDirectory("$root\.agents\skills") | Out-Null
    Copy-Item .agents\skills\* "$root\.agents\skills" -Force -Recurse
    if(!(Test-Path "$root\.agents\skills\remotion-best-practices\SKILL.md")){throw 'Official skill missing'}
    $step='Whisper medium'
    $existing=Test-Path whisper.cpp\ggml-medium.bin
    if(!(Test-Path 'node_modules\@remotion\install-whisper-cpp') -or !(Test-Path 'node_modules\@remotion\captions')){
        RunTool npm.cmd @('install','--save-exact',"@remotion/captions@$ver","@remotion/install-whisper-cpp@$ver")
    }
    Copy-Item "$PSScriptRoot\whisper.mjs","$PSScriptRoot\portrait.tsx" . -Force
    RunTool node @('whisper.mjs','setup')
    $report[$step]=if($existing){'already there'}else{'installed'}
    Set-Location $root
    $step='Workspace folders'
    foreach($dir in 'raw','broll','music','sfx','memes','out'){[IO.Directory]::CreateDirectory("$root\$dir") | Out-Null}
    Launcher Studio.cmd 'cd reel-editor && call node_modules\.bin\remotion.cmd studio src/index.ts'
    Launcher Captions.cmd 'if "%~1"=="" (echo Drag a media file onto Captions.cmd) else (cd reel-editor && node whisper.mjs "%~f1")'
    $step='Reference editor'
    [IO.Directory]::CreateDirectory("$root\reference") | Out-Null
    [IO.Directory]::CreateDirectory("$root\director") | Out-Null
    if(!(Test-Path brief.txt)){New-Item brief.txt -ItemType File | Out-Null}
    Copy-Item "$PSScriptRoot\director.mjs","$PSScriptRoot\render.mjs","$PSScriptRoot\effects.cjs" .\director -Force
    Copy-Item "$PSScriptRoot\director-package.json" .\director\package.json -Force
    Set-Location director
    $cached=Test-Path models
    RunTool npm.cmd @('install','--no-audit','--no-fund')
    RunTool node @('director.mjs','--setup')
    Set-Location $root
    Copy-Item "$PSScriptRoot\vision.mjs","$PSScriptRoot\verify.mjs" .\director -Force
    Copy-Item "$PSScriptRoot\ProEdit.ps1" . -Force
    Launcher ChooseModel.cmd 'powershell.exe -NoProfile -STA -ExecutionPolicy RemoteSigned -File ".\ProEdit.ps1" -Choose'
    Launcher ProEdit.cmd 'powershell.exe -NoProfile -STA -ExecutionPolicy RemoteSigned -File ".\ProEdit.ps1"'
    Launcher UpdateSFX.cmd 'node director\effects.cjs'
    RunTool node @('director\effects.cjs')
    Launcher AutoEdit.cmd 'node director\director.mjs'
    Launcher ReRender.cmd 'if "%~1"=="" (echo Drag timeline.json here) else (node director\render.mjs "%~f1")'
    $report[$step]=if($cached){'already there'}else{'installed'}
    $step='Reel Editor and Feedback'
    & "$PSScriptRoot\panel\setup.ps1"
    Launcher ReelEditor.cmd 'start "" "panel\node_modules\electron\dist\electron.exe" "%~dp0panel"'
    Launcher Templates.cmd 'start "" "panel\node_modules\electron\dist\electron.exe" "%~dp0panel" --auto'
    $report[$step]='installed'
    $step='Shotcut'
    $exe=Get-ChildItem .\timeline -Filter shotcut.exe -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
    if(!$exe){
        $url='https://github.com/mltframework/shotcut/releases/download/v26.11.15/shotcut-win64-26.11.15.zip'
        Invoke-WebRequest $url -UseBasicParsing -OutFile timeline.zip
        if((Get-FileHash timeline.zip).Hash -ne 'd704c12a8ce6d1fbe1a13155578ee5cf36b749a26503500cce38d8e68f900b0d'){throw 'Shotcut checksum mismatch'}
        Expand-Archive timeline.zip -DestinationPath timeline -Force
        $exe=Get-ChildItem .\timeline -Filter shotcut.exe -Recurse | Select-Object -First 1
        if(!$exe){throw 'Shotcut executable missing'}
        $report[$step]='installed'
    }else{$report[$step]='already there'}
    Launcher Edit.cmd 'start "" "panel\node_modules\electron\dist\electron.exe" "%~dp0panel" --timeline'
    Launcher Shotcut.cmd ('start "" "'+$exe.FullName.Substring($root.Length+1)+'"')
    if($wan){
        $step='Wan 2.1'
        $py='.\venv\Scripts\python.exe'
        if(!(Test-Path $py)){
            RunTool python @('-c','import sys; assert (3,10)<=sys.version_info[:2]<=(3,12), sys.version')
            RunTool python @('-m','venv','venv')
        }
        Copy-Item "$PSScriptRoot\wan.py" . -Force
        RunTool $py @('-m','pip','install','--index-url','https://download.pytorch.org/whl/cu128','torch==2.8.0','torchvision==0.23.0')
        RunTool $py @('-m','pip','install','diffusers==0.35.2','transformers==4.56.2','accelerate==1.10.1','sentencepiece','protobuf','ftfy','imageio','imageio-ffmpeg')
        $existing=Test-Path wan\model_index.json
        RunTool $py @('wan.py','setup')
        Launcher Generate.cmd 'venv\Scripts\python.exe wan.py'
        $report[$step]=if($existing){'already there'}else{'installed'}
    }
    $step='Verification'
    Versions
    Get-ChildItem .agents\skills -Recurse -Filter SKILL.md -Force | ForEach-Object {Write-Host "Skill: $($_.Directory.Name)"}
    Set-Location reel-editor
    Write-Host "Remotion $ver"
    $cli='.\node_modules\.bin\remotion.cmd'
    $test="$root\out\test.mp4"
    RunTool $cli @('render','portrait.tsx','SetupOK',$test,'--codec=h264','--overwrite','--concurrency=2')
    if(!(Test-Path $test)){throw 'Missing test.mp4'}
    $probe=(RunTool ffprobe @('-v','error','-select_streams','v:0','-show_streams','-of','json',$test)) -join ' ' | ConvertFrom-Json
    $s=$probe.streams[0]
    if($s.width -ne 1080 -or $s.height -ne 1920 -or $s.avg_frame_rate -ne '30/1' -or $s.nb_frames -ne '90' -or [double]$s.duration -ne 3){throw "Unexpected test format: $($s | ConvertTo-Json)"}
    Write-Host "Verified $test - 90 frames at 30 fps, 1080x1920"
    $report[$step]='installed'
    Set-Location $root
    if(!$EditorOnly){
        $step='Qwen3-VL'
        $hadModel=Test-Path vision-runtime\model.txt
        & "$root\ProEdit.ps1" -Install
        if(Test-Path vision-runtime\model.txt){
            $report[$step]=if($hadModel){'already there'}else{'installed'}
        }
    }
}catch{
    $report[$step]='failed'
    Write-Host $_.Exception.Message -ForegroundColor Red
    Write-Host $_.InvocationInfo.PositionMessage
    exit 1
}finally{
    $report.GetEnumerator() | Format-Table @{n='Item';e={$_.Key}},@{n='Status';e={$_.Value}} -AutoSize | Out-Host
}
