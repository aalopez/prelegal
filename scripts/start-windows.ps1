# Build and start Prelegal in Docker.
# Host port: $env:PRELEGAL_PORT (default 8001). Only the "prelegal" container is touched.
$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

$Image = "prelegal"
$Container = "prelegal"
$Port = if ($env:PRELEGAL_PORT) { $env:PRELEGAL_PORT } else { "8001" }
$PortNum = 0
if (-not [int]::TryParse($Port, [ref]$PortNum) -or $PortNum -lt 1 -or $PortNum -gt 65535) {
    throw "PRELEGAL_PORT must be a port number (1-65535), got '$Port'"
}

# Removes only the container named exactly $Container. Checking first avoids
# docker's "No such container" stderr, which Windows PowerShell 5.1 turns into
# a terminating error under ErrorActionPreference=Stop.
function Remove-OwnContainer {
    $ids = docker ps -aq --filter "name=^${Container}$"
    if ($LASTEXITCODE -ne 0) { throw "docker ps failed (is Docker running?)" }
    if ($ids) {
        docker rm -f $Container | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "docker rm failed" }
    }
}

docker build -t $Image .
if ($LASTEXITCODE -ne 0) { throw "docker build failed" }

# Replace our own previous container, if any.
Remove-OwnContainer

# Something else listening on the port? Report it instead of failing in docker run.
$client = New-Object System.Net.Sockets.TcpClient
$inUse = $false
try { $client.Connect("127.0.0.1", $PortNum); $inUse = $true } catch { } finally { $client.Dispose() }
if ($inUse) {
    throw "Port $PortNum is already in use by another process or container. Free it, or set another port, e.g.: `$env:PRELEGAL_PORT=8001"
}

$envArgs = @()
if (Test-Path .env) { $envArgs = @("--env-file", ".env") }
docker run -d --name $Container -p "${PortNum}:8000" @envArgs $Image | Out-Null
if ($LASTEXITCODE -ne 0) {
    Remove-OwnContainer
    throw "docker run failed"
}

for ($i = 0; $i -lt 30; $i++) {
    try {
        Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 "http://localhost:$PortNum/api/health" | Out-Null
        Write-Host "Backend available at http://localhost:$PortNum"
        exit 0
    } catch { Start-Sleep -Seconds 1 }
}
Write-Error "Prelegal did not become healthy; see: docker logs $Container"
exit 1
