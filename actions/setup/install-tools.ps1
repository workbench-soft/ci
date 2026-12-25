# Installs the tools of MISE_INSTALL_ARGS into the folder that each job on this PC shares.
# One job at a time writes there. local-ci takes the same lock when it sets a runner up.
param([string]$LockName = 'Global\WorkbenchSoftMiseInstall', [double]$LimitSeconds = 1800)

$ErrorActionPreference = 'Stop'
$tools = @($env:MISE_INSTALL_ARGS -split '\s+' | Where-Object { $_ })
if ($tools.Count -gt 0 -and -not ($tools | Where-Object { $_ -notin 'node', 'pnpm' })) {
  $ready = $true
  foreach ($tool in $tools) {
    try {
      $resolved = & mise which $tool 2>$null
      if ($LASTEXITCODE -ne 0 -or -not $resolved -or -not (Test-Path -LiteralPath $resolved -PathType Leaf)) {
        $ready = $false
      }
    } catch {
      $ready = $false
    }
  }
  if ($ready) {
    Write-Output "Requested mise tools already installed: $($tools -join ', ')"
    return
  }
}
$mutex = [System.Threading.Mutex]::new($false, $LockName)
$acquired = $false
try {
  try { $acquired = $mutex.WaitOne([TimeSpan]::FromSeconds($LimitSeconds)) }
  catch [System.Threading.AbandonedMutexException] { $acquired = $true }
  if (-not $acquired) { throw 'Timed out waiting for the shared mise install lock' }
  & (Join-Path $PSScriptRoot 'refresh-linked-tools.ps1')
  if ($tools.Count -gt 0) {
    $pending = @(& (Join-Path $PSScriptRoot 'pending-tools.ps1') -Tools $tools)
    $ready = @($tools | Where-Object { $_ -notin $pending })
    if ($ready.Count -gt 0) { Write-Output "Already installed at the pinned version: $($ready -join ', ')" }
    if ($pending.Count -eq 0) {
      # mise install with no names would install each tool in mise.toml. The job's shim folder still needs its shims.
      & mise reshim
      if ($LASTEXITCODE -ne 0) { throw "mise reshim failed with exit code $LASTEXITCODE" }
      return
    }
    $tools = $pending
  }
  & mise install @tools
  if ($LASTEXITCODE -ne 0) { throw "mise install failed with exit code $LASTEXITCODE" }
} finally {
  if ($acquired) { $mutex.ReleaseMutex() }
  $mutex.Dispose()
}
