# Download GURS's latest sales, build the site and publish it to Cloudflare Pages, with the functions in functions/.
# Runs every Tuesday from Windows Task Scheduler (task "cenenepremicnin weekly"); can also be run by hand.
# It runs on this PC, not on GitHub: since November 2026 GURS answers GitHub's servers with 403 Forbidden.
# Needs: Python 3, wrangler (npm install -g wrangler) logged in, and the Street View key in .streetview-key.
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
New-Item -ItemType Directory -Force logs | Out-Null
$log = "logs\publish-$(Get-Date -Format yyyy-MM-dd).log"
Start-Transcript -Path $log -Append | Out-Null
try {
    if (Test-Path .streetview-key) { $env:STREETVIEW_KEY = (Get-Content .streetview-key -Raw).Trim() }
    python build.py public
    if ($LASTEXITCODE) { throw "build.py failed ($LASTEXITCODE)" }
    wrangler pages deploy --project-name cenenepremicnin --branch main --commit-dirty=true
    if ($LASTEXITCODE) { throw "wrangler deploy failed ($LASTEXITCODE)" }
} finally {
    Stop-Transcript | Out-Null
}
