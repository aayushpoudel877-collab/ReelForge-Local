param([switch]$Offer)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms
$form=New-Object Windows.Forms.Form
$form.Text='ReelForge | Optional add-on'
$form.StartPosition='CenterScreen'
$form.ClientSize=New-Object Drawing.Size(510,240)
$form.FormBorderStyle='FixedDialog'
$form.MaximizeBox=$false
$label=New-Object Windows.Forms.Label
$label.SetBounds(20,18,470,150)
$label.Font=New-Object Drawing.Font('Segoe UI',10)
$label.Text=@'
Add LTX Desktop for AI video generation and retakes?

This opens the official Windows installer. The app and settings may be installed outside ReelForge. Gated models require Hugging Face sign-in and separate downloads. Choose local models and a local text encoder to avoid paid API calls.

You can also use Add-LTX.cmd later.
'@
$form.Controls.Add($label)
$yes=New-Object Windows.Forms.Button
$yes.Text='Add LTX Desktop'
$yes.SetBounds(195,182,165,38)
$yes.DialogResult='OK'
$no=New-Object Windows.Forms.Button
$no.Text='Skip'
$no.SetBounds(370,182,115,38)
$no.DialogResult='Cancel'
$form.Controls.AddRange(@($yes,$no))
$form.CancelButton=$no
if($form.ShowDialog() -ne 'OK'){return}
$ProgressPreference='SilentlyContinue'
$release=Invoke-RestMethod 'https://api.github.com/repos/Lightricks/LTX-Desktop/releases/latest' -Headers @{'User-Agent'='ReelForge-Windows'}
$assets=@($release.assets | Where-Object {$_.name -match '^LTX[-. ]Desktop.*Setup.*\.exe$' -and $_.name -notmatch 'arm64'})
if($assets.Count -ne 1){throw "Cannot identify a unique Windows installer at $($release.html_url)"}
$asset=$assets[0]
if($asset.browser_download_url -notmatch '^https://github\.com/Lightricks/LTX-Desktop/releases/download/' -or $asset.digest -notmatch '^sha256:[0-9a-f]{64}$'){throw 'Missing trusted source or SHA256 digest'}
$installer=Join-Path $PSScriptRoot 'LTX-Desktop-Setup.exe'
Write-Host "Downloading $($asset.name) $($release.tag_name)"
Invoke-WebRequest $asset.browser_download_url -OutFile $installer -UseBasicParsing
if(('sha256:'+(Get-FileHash -LiteralPath $installer).Hash) -ne $asset.digest){throw 'LTX installer checksum mismatch'}
$proc=Start-Process -FilePath $installer -Wait -PassThru
if($proc.ExitCode -ne 0){throw "LTX installer returned $($proc.ExitCode)"}
Write-Host 'Installer exited successfully. Complete model setup in LTX Desktop.'
