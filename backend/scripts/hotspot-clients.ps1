# Prints the number of devices on the patients' Wi-Fi as JSON.
# Read by the backend for the admin dashboard. Changes nothing.
#
# Two setups are recognised:
#  - Windows Mobile Hotspot on this laptop: the hotspot's own client count.
#  - A separate Wi-Fi router whose DNS points at this laptop (see
#    start-router-demo.ps1): devices on that Wi-Fi that recently talked to this
#    laptop. Every phone there does, since it asks this laptop for addresses.
$ErrorActionPreference = 'Stop'

$null = [Windows.Networking.Connectivity.NetworkInformation, Windows.Networking.Connectivity, ContentType = WindowsRuntime]
$null = [Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager, Windows.Networking.NetworkOperators, ContentType = WindowsRuntime]

$connection = [Windows.Networking.Connectivity.NetworkInformation]::GetInternetConnectionProfile()
if ($connection) {
    $manager = [Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager]::CreateFromConnectionProfile($connection)
    if ("$($manager.TetheringOperationalState)" -eq 'On') {
        @{ active = $true; source = 'hotspot'; count = [int]$manager.ClientCount } | ConvertTo-Json -Compress
        exit 0
    }
}

foreach ($config in Get-NetIPConfiguration -ErrorAction SilentlyContinue) {
    $ip = $config.IPv4Address.IPAddress | Select-Object -First 1
    $dns = @(($config.DNSServer | Where-Object AddressFamily -eq 2).ServerAddresses)
    if (-not $ip -or $dns.Count -ne 1 -or $dns[0] -ne $ip) { continue }

    $prefix = $ip -replace '\.\d+$', '.'
    $gateway = $config.IPv4DefaultGateway.NextHop | Select-Object -First 1
    $devices = Get-NetNeighbor -InterfaceIndex $config.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue |
        Where-Object {
            $_.IPAddress.StartsWith($prefix) -and
            $_.IPAddress -ne $ip -and $_.IPAddress -ne $gateway -and
            -not $_.IPAddress.EndsWith('.255') -and
            $_.State -in 'Reachable', 'Stale', 'Delay', 'Probe'
        }
    @{ active = $true; source = 'router'; count = @($devices).Count } | ConvertTo-Json -Compress
    exit 0
}

@{ active = $false; source = 'none'; count = 0 } | ConvertTo-Json -Compress
