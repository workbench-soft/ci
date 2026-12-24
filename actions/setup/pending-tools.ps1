# mise install lists the versions of each conda tool named to it, even with the pinned one on disk,
# so a job failed whenever conda-forge answered 403. This prints only the tools left to install.
# setup runs it under the shared install lock.
param([string[]]$Tools)

$json = & mise ls --current --json
if ($LASTEXITCODE -ne 0) {
  Write-Warning 'mise ls failed, so mise install checks each tool'
  return $Tools
}
$current = ($json -join "`n") | ConvertFrom-Json
foreach ($tool in $Tools) {
  $entry = $current.PSObject.Properties[$tool]
  $copies = @(if ($entry) { $entry.Value })
  # A loose pin such as "24" can move to a newer version, and rust can lack a component or a target.
  $open = @($copies | Where-Object { -not $_.installed -or $_.version -ne $_.requested_version })
  if ($tool -eq 'rust' -or $copies.Count -eq 0 -or $open.Count -gt 0) { $tool }
}
