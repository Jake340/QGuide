# Runs the Wi-Fi sign-in demo on a separate Wi-Fi router that has no internet.
# Starts the backend, dashboard and sign-in demo in their own windows, tests
# them, says what to change on the router, and saves a report to
# backup\router-demo-report.txt.
#
# Usage, with the laptop connected to the router's Wi-Fi:
#   powershell -ExecutionPolicy Bypass -File backend\scripts\start-router-demo.ps1
#
# Hybrid mode (system online, router connected to the internet): the popup opens
# the ONLINE check-in page and this laptop only acts as the Wi-Fi gatekeeper.
#   powershell -ExecutionPolicy Bypass -File backend\scripts\start-router-demo.ps1 -OnlineUrl https://YOUR-APP.up.railway.app

param([string]$OnlineUrl = '')
$OnlineUrl = $OnlineUrl.Trim().TrimEnd('/')
$hybrid = [bool]$OnlineUrl

$root = Split-Path (Split-Path $PSScriptRoot)
$report = Join-Path $root 'backup\router-demo-report.txt'
$lines = New-Object System.Collections.Generic.List[string]

function Say($text, $color = 'Gray') {
    Write-Host $text -ForegroundColor $color
    $lines.Add($text)
}

function Check($ok, $text, $fix) {
    if ($ok) { Say "  OK   $text" 'Green' }
    else {
        Say "  FIX  $text" 'Yellow'
        if ($fix) { Say "       $fix" 'Yellow' }
    }
}

function Listening($port, $address) {
    $found = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    if ($address) { $found = $found | Where-Object { $_.LocalAddress -eq $address -or $_.LocalAddress -eq '0.0.0.0' } }
    return [bool]$found
}

function Start-Window($title, $folder, $command) {
    $script = "`$Host.UI.RawUI.WindowTitle = '$title'; Set-Location '$folder'; $command"
    Start-Process powershell -ArgumentList '-NoExit', '-Command', $script | Out-Null
}

function Wait-For($test) {
    for ($i = 0; $i -lt 40; $i++) {
        if (& $test) { return $true }
        Start-Sleep -Milliseconds 500
    }
    return $false
}

Say "Q-Guide router demo - $(Get-Date)"
if ($hybrid) { Say "Mode: HYBRID - patients are sent to $OnlineUrl" 'Cyan' } else { Say 'Mode: LOCAL - everything runs on this laptop' 'Cyan' }

$wifi = Get-NetIPConfiguration -InterfaceAlias 'Wi-Fi' -ErrorAction SilentlyContinue
$ssid = ((netsh wlan show interfaces) -match '^\s+SSID\s*:' | Select-Object -First 1) -replace '^\s+SSID\s*:\s*', ''
$ip = $wifi.IPv4Address.IPAddress | Select-Object -First 1
$gateway = $wifi.IPv4DefaultGateway.NextHop | Select-Object -First 1
$dns = @(($wifi.DNSServer | Where-Object AddressFamily -eq 2).ServerAddresses)
$mac = (Get-NetAdapter -Name 'Wi-Fi' -ErrorAction SilentlyContinue).MacAddress

Say ''
Say "Wi-Fi network   : $ssid"
Say "Laptop address  : $ip   (Wi-Fi MAC $mac)"
Say "Router address  : $gateway   (router settings: http://$gateway)"
Say "DNS from router : $($dns -join ', ')"
Say ''

if (-not $ip -or $ip -like '169.254.*') {
    Say 'The laptop has no address from the router. Connect to the router''s Wi-Fi and run this again.' 'Red'
    $lines | Set-Content -Path $report -Encoding UTF8
    exit 1
}

Say 'Router settings'
Check ($gateway -eq '192.168.0.1') "Laptop is on the OPD-Check-in router (TP-Link 192.168.0.1)" "The laptop is on '$ssid' ($gateway). Connect the laptop to the OPD-Check-in Wi-Fi, then run this again."
Check (($dns.Count -eq 1) -and ($dns[0] -eq $ip)) "Router gives out this laptop ($ip) as the only DNS" `
    "Router: DHCP Server > Primary DNS = $ip, Secondary DNS empty. Address Reservation: MAC $mac = $ip. Save, then disconnect and reconnect the laptop's Wi-Fi and run this again."
Say "  ?    AP / client isolation is off (only the phone test shows this)" 'Cyan'
Say ''

Say 'Starting Q-Guide'
if (-not $hybrid) {
    Check (Listening 3306) 'MySQL is running' 'Open XAMPP Control Panel and click Start next to MySQL, then run this again.'
    if (-not (Listening 3000)) { Start-Window 'Q-Guide backend' (Join-Path $root 'backend') 'npm run dev' }
    if (-not (Listening 4173)) { Start-Window 'Q-Guide dashboard' (Join-Path $root 'staff_dashboard') 'npm run dev' }
}

# A demo from an earlier run may still be tied to an old address.
Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
    Where-Object { $_.CommandLine -match 'wifi-signin-demo' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Seconds 1
Start-Window 'Q-Guide Wi-Fi sign-in' (Join-Path $root 'backend') "`$env:QGUIDE_HOTSPOT_IP = '$ip'; `$env:QGUIDE_ONLINE_URL = '$OnlineUrl'; node scripts/wifi-signin-demo.js"

if (-not $hybrid) {
    Check (Wait-For { Listening 3000 }) 'Backend started (port 3000)' 'See the "Q-Guide backend" window for the error.'
    Check (Wait-For { Listening 4173 }) 'Dashboard started (port 4173)' 'See the "Q-Guide dashboard" window for the error.'
}
Check (Wait-For { Listening 80 $ip }) "Wi-Fi sign-in demo started on $ip" 'See the "Q-Guide Wi-Fi sign-in" window for the error.'
Say ''

Say 'Tests (what a phone on this Wi-Fi gets)'
# Retried for a while: right after joining the Wi-Fi or a router restart the
# laptop's address can take some seconds to answer.
$wifiFix = 'Wait until the laptop''s Wi-Fi shows connected to the router, then run this again.'

if ($hybrid) {
    $onlineHost = ([Uri]$OnlineUrl).Host
    $internet = try { [bool](Resolve-DnsName 'www.google.com' -Server 8.8.8.8 -Type A -DnsOnly -QuickTimeout -ErrorAction Stop) } catch { $false }
    Check $internet 'Router is connected to the internet' 'Plug the internet cable into the router''s WAN (blue) port and check the router''s status page.'
    $health = try { Invoke-RestMethod -Uri "$OnlineUrl/api/health" -TimeoutSec 10 } catch { $null }
    Check ($health -and $health.database.status -eq 'connected') "Online system is running ($OnlineUrl)" 'Open the Railway project and check the QGuide service and the MySQL database.'
    $onlineLookup = try { (Resolve-DnsName $onlineHost -Server $ip -Type A -DnsOnly -QuickTimeout -ErrorAction Stop | Where-Object Type -eq 'A').IPAddress } catch { $null }
    Check ($onlineLookup -and -not ($onlineLookup -contains $ip)) "Phones can reach the online address $onlineHost" 'Check the "Q-Guide Wi-Fi sign-in" window and the internet connection.'
    $expected = "302 $OnlineUrl/checkin/"
} else {
    $health = try { Invoke-RestMethod -Uri 'http://localhost:3000/api/health' -TimeoutSec 5 } catch { $null }
    Check ($health -and $health.database.status -eq 'connected') 'Backend is connected to the database' 'Check MySQL in XAMPP and the "Q-Guide backend" window.'
    $pageOk = Wait-For {
        $status = try { (Invoke-WebRequest -UseBasicParsing -Uri "http://${ip}:3000/checkin/" -TimeoutSec 3).StatusCode } catch { 0 }
        $status -eq 200
    }
    Check $pageOk "Check-in page opens at http://${ip}:3000/checkin" "$wifiFix If it still fails, check the ""Q-Guide backend"" window."
    $expected = "302 http://${ip}:3000/checkin/"
}

$lookup = $null
$lookupOk = Wait-For {
    $script:lookup = try { (Resolve-DnsName 'connectivitycheck.gstatic.com' -Server $ip -Type A -DnsOnly -QuickTimeout -ErrorAction Stop | Where-Object Type -eq 'A').IPAddress } catch { $null }
    $script:lookup -contains $ip
}
Check $lookupOk "Phone internet checks are answered with this laptop ($lookup)" "$wifiFix If it still fails, check the ""Q-Guide Wi-Fi sign-in"" window."

$redirect = ''
$redirectOk = Wait-For {
    $script:redirect = curl.exe -s -m 3 -o NUL -w '%{http_code} %{redirect_url}' -H 'Host: connectivitycheck.gstatic.com' "http://$ip/generate_204"
    $script:redirect -eq $expected
}
Check $redirectOk "Phone's internet check is sent to the check-in page ($redirect)" "$wifiFix If it still fails, check the ""Q-Guide Wi-Fi sign-in"" window."
Say ''

Say 'Phone test'
Say '  1. Turn off mobile data on the phone.'
Say "  2. Forget the network '$ssid' on the phone if it was joined before, then join it."
Say "  3. Tap 'Sign in to Wi-Fi network' when it appears (or look in the notification shade)."
Say '  4. Each phone check shows as a line in the "Q-Guide Wi-Fi sign-in" window.'
Say ''
if ($hybrid) {
    Say "Dashboard (any device with internet): $OnlineUrl"
    Say "TV board: $OnlineUrl/display/?clinic=FAMED"
} else {
    Say "Dashboard on this laptop: http://localhost:4173"
}
Say "Report saved to $report"

$lines | Set-Content -Path $report -Encoding UTF8
