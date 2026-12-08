# Runs Q-Guide on a USB-connected Android phone.
# The phone reaches the backend through the USB cable (adb reverse), because
# the home router blocks Wi-Fi devices from talking to each other.
#
# Usage (from the mobile_app folder):  .\run_phone.ps1
# Optional device id:                  .\run_phone.ps1 -Device 0891125261003346

param(
    [string]$Device = "0891125261003346"
)

$adb = Join-Path $env:LOCALAPPDATA "Android\Sdk\platform-tools\adb.exe"

& $adb -s $Device reverse tcp:3000 tcp:3000
if ($LASTEXITCODE -ne 0) {
    Write-Host "Could not reach the phone. Check the USB cable and that USB debugging is allowed." -ForegroundColor Red
    exit 1
}
Write-Host "Phone port 3000 now forwards to this PC's backend over USB." -ForegroundColor Green

Set-Location $PSScriptRoot
flutter run -d $Device --dart-define=QGUIDE_API_BASE_URL=http://localhost:3000/api
