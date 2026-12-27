param([switch]$Choose,[switch]$Install)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$base=Join-Path $PSScriptRoot 'vision-runtime'
$conf="$base\model.txt"
$exe="$base\ollama.exe"
$server=$null
try {
    $selected=$null
    if(Test-Path $conf){$selected=(Get-Content -LiteralPath $conf -Raw).Trim()}
    if($Choose -or !$selected){
        Add-Type -AssemblyName System.Windows.Forms
        $vram=0
        if(Get-Command nvidia-smi -ErrorAction SilentlyContinue){
            $list=& nvidia-smi --query-gpu=memory.total --format=csv,noheader,nounits
            if($LASTEXITCODE){throw 'NVIDIA memory check failed'}
            $vram=[math]::Round((($list | ForEach-Object {[int]$_} | Measure-Object -Maximum).Maximum/1024),1)
        }
        $ram=[math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory/1GB)
        $free=[math]::Floor((Get-Item .).PSDrive.Free/1GB)
        $sizes=235,32,8,4,2
        $minimum=160,28,10,7,5
        $disk=160,32,16,14,12
        $labels='235B   ~143 GB','32B   ~21 GB','8B   ~6.2 GB','4B   ~3.3 GB','2B   ~2 GB'
        $f=New-Object Windows.Forms.Form
        $f.Text='ReelForge | Local vision editor'
        $f.StartPosition='CenterScreen'
        $f.ClientSize=New-Object Drawing.Size(520,260)
        $l=New-Object Windows.Forms.Label
        $l.SetBounds(20,15,480,104)
        $l.Font=New-Object Drawing.Font('Segoe UI',10)
        $l.Text="Qwen3-VL for reference-guided edits. Detected $vram GB NVIDIA VRAM, $ram GB RAM, $free GB free disk. The initial choice estimates a practical fit. CPU offload can be very slow. Sizes exclude the portable Ollama runtime. No paid API."
        $box=New-Object Windows.Forms.ComboBox
        $box.SetBounds(20,125,470,30)
        $box.DropDownStyle='DropDownList'
        $pick=-1
        for($i=0;$i -lt $sizes.Count;$i++){
            [void]$box.Items.Add($labels[$i])
            if($pick -eq -1 -and $free -ge $disk[$i] -and ($vram -ge $minimum[$i] -or ($ram -ge ($minimum[$i]+10) -and $sizes[$i] -le 8))){$pick=$i}
        }
        if($pick -ge 0){$box.SelectedIndex=$pick}
        $btn=New-Object Windows.Forms.Button
        $btn.Text='Install selected model'
        $btn.SetBounds(175,190,175,43)
        $btn.DialogResult='OK'
        $skip=New-Object Windows.Forms.Button
        $skip.Text='Skip for now'
        $skip.SetBounds(360,190,130,43)
        $skip.DialogResult='Cancel'
        $f.Controls.AddRange(@($l,$box,$btn,$skip))
        $f.CancelButton=$skip
        if($f.ShowDialog() -ne 'OK'){return}
        $i=$box.SelectedIndex
        if($i -lt 0){throw 'Choose a model or skip.'}
        if($free -lt $disk[$i]){throw "Allow $($disk[$i]) GB free for setup."}
        if(($ram+$vram) -lt $minimum[$i]){throw 'Insufficient estimated combined memory. Choose a smaller size.'}
        $selected=if($i -eq 0){'qwen3-vl:235b-a22b-instruct'}else{"qwen3-vl:$($sizes[$i])b-instruct"}
        $Choose=$true
    }
    if($selected -notmatch '^qwen3-vl:((2|4|8|32)b|235b-a22b)-instruct$'){throw 'Invalid model, run ChooseModel.cmd'}
    if($Install -and !$Choose -and (Test-Path $exe)){Write-Host "Keeping $selected";return}
    [IO.Directory]::CreateDirectory($base) | Out-Null
    if(!(Test-Path $exe)){
        if(!$Choose){throw 'Runtime missing. Run ChooseModel.cmd'}
        $rel=Invoke-RestMethod 'https://api.github.com/repos/ollama/ollama/releases/latest' -Headers @{'User-Agent'='ReelForge'}
        $zip=$rel.assets | Where-Object name -eq 'ollama-windows-amd64.zip'
        if($zip.digest -notmatch '^sha256:[0-9a-f]{64}$' -or $zip.browser_download_url -notmatch '^https://github.com/ollama/ollama/releases/download/'){throw 'Missing Ollama release or checksum'}
        Write-Host 'Downloading official portable Ollama runtime'
        $pkg="$base\runtime.zip"
        & curl.exe -fL --retry 3 -o $pkg $zip.browser_download_url
        if($LASTEXITCODE){throw "Ollama download failed: $LASTEXITCODE"}
        if(('sha256:'+(Get-FileHash $pkg).Hash) -ne $zip.digest){throw 'Ollama checksum mismatch'}
        & tar.exe -xf $pkg -C $base
        if($LASTEXITCODE){throw "Ollama extraction failed: $LASTEXITCODE"}
    }
    $sock=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,0)
    $sock.Start()
    $env:REEL_PORT=[string]$sock.LocalEndpoint.Port
    $sock.Stop()
    $env:REEL_MODEL=$selected
    $env:OLLAMA_NO_CLOUD='1'
    $env:OLLAMA_MODELS="$base\models"
    $env:OLLAMA_HOST="127.0.0.1:$env:REEL_PORT"
    $server=Start-Process -FilePath $exe -ArgumentList 'serve' -WindowStyle Hidden -PassThru -RedirectStandardError "$base\server-$env:REEL_PORT.log"
    $ready=$false
    for($j=0;$j -lt 60;$j++){
        if($server.HasExited){throw 'Ollama stopped. Check the server log in vision-runtime.'}
        try{
            $version=Invoke-RestMethod "http://$env:OLLAMA_HOST/api/version" -TimeoutSec 2
            if($version.version){$ready=$true;break}
        }catch{Start-Sleep -Milliseconds 500}
    }
    if(!$ready){throw 'Ollama failed to start'}
    if($Choose){
        & $exe pull $selected
        if($LASTEXITCODE){throw "Model download failed: $LASTEXITCODE"}
        & node director\verify.mjs
        if($LASTEXITCODE){throw 'Model inference failed. Check available memory or select another model.'}
        Set-Content -LiteralPath $conf -Value $selected -Encoding ASCII
        Write-Host "Verified $selected. Use ProEdit.cmd to edit."
    }
    if(!$Install -and !$PSBoundParameters.ContainsKey('Choose')){
        & node director\director.mjs --pro
        if($LASTEXITCODE){throw "Pro edit failed: $LASTEXITCODE"}
    }
}finally{
    if($server -and !$server.HasExited){Stop-Process -InputObject $server}
}
