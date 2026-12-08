# Points the addresses phones use for their Wi-Fi internet test at the laptop's
# hotspot, for the wifi-signin-demo.js demo. Needs administrator rights.
#
# Turn on:  powershell -ExecutionPolicy Bypass -File wifi-signin-hosts.ps1
# Undo:     powershell -ExecutionPolicy Bypass -File wifi-signin-hosts.ps1 -Remove

param([switch]$Remove)

$hostsPath = "$env:SystemRoot\System32\drivers\etc\hosts"
$begin = '# BEGIN Q-Guide Wi-Fi sign-in demo'
$end = '# END Q-Guide Wi-Fi sign-in demo'
$hotspotIp = '192.168.137.1'
$testAddresses = @(
    'connectivitycheck.gstatic.com',
    'connectivitycheck.android.com',
    'clients3.google.com',
    'connect.rom.miui.com',
    'conn1.oppomobile.com',
    'conn2.oppomobile.com',
    'wifi.vivo.com.cn',
    'connectivitycheck.platform.hicloud.com',
    'captive.apple.com'
)

$lines = @(Get-Content $hostsPath)
$kept = New-Object System.Collections.Generic.List[string]
$inside = $false
foreach ($line in $lines) {
    if ($line -eq $begin) { $inside = $true; continue }
    if ($line -eq $end) { $inside = $false; continue }
    if (-not $inside) { $kept.Add($line) }
}

if (-not $Remove) {
    $backup = "$hostsPath.qguide-backup"
    if (-not (Test-Path $backup)) { Copy-Item $hostsPath $backup }
    $kept.Add($begin)
    foreach ($address in $testAddresses) { $kept.Add("$hotspotIp $address") }
    $kept.Add($end)
}

Set-Content -Path $hostsPath -Value $kept -Encoding Ascii
ipconfig /flushdns | Out-Null
