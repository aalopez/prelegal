# Stop and remove the "prelegal" container only (the temporary database goes with it).
$Container = "prelegal"
$ids = docker ps -aq --filter "name=^${Container}$"
if ($LASTEXITCODE -ne 0) { Write-Error "docker ps failed (is Docker running?)"; exit 1 }
if ($ids) {
    docker rm -f $Container | Out-Null
    if ($LASTEXITCODE -ne 0) { Write-Error "docker rm failed"; exit 1 }
}
Write-Host "Prelegal stopped"
exit 0
