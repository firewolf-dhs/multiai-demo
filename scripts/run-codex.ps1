#Requires -Version 5.1
<#
.SYNOPSIS
  用 Codex 执行一张任务卡，带超时保护。

.DESCRIPTION
  Windows 上 Codex 的沙箱只能读（-s workspace-write 会被降级成 read-only），
  所以这里用 --dangerously-bypass-approvals-and-sandbox 让它真正能写文件。
  它产出后必须人工审 diff、跑测试，再走 PR。

  超时后只终止 Codex，已写入的改动保留在仓库里，方便人工接管。

.PARAMETER Task
  任务卡编号，对应 tasks/<Task>.md，例如 T16。

.PARAMETER Model
  Codex 使用的模型，默认 DeepSeek-V4-Pro（已验证兼容 Codex 工具协议）。

.PARAMETER Repo
  仓库目录，默认本脚本的上一级。

.PARAMETER TimeoutMinutes
  最长运行时间，默认 20 分钟。超时会终止 Codex 并返回退出码 124。

.PARAMETER DryRun
  只打印将要执行的命令，不真正调用 Codex。

.EXAMPLE
  .\scripts\run-codex.ps1 -Task T16 -DryRun

.EXAMPLE
  .\scripts\run-codex.ps1 -Task T17 -TimeoutMinutes 15
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$Task,

  [string]$Model = 'deepseek-ai/DeepSeek-V4-Pro',

  [string]$Repo,

  [ValidateRange(0.1, 600)]
  [double]$TimeoutMinutes = 20,

  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'

$repoRoot = if ($Repo) { (Resolve-Path $Repo).Path } else { Split-Path -Parent $PSScriptRoot }
$taskFile = Join-Path $repoRoot "tasks\$Task.md"

if (-not (Test-Path $taskFile)) {
  throw "找不到任务卡：$taskFile"
}

if (-not $env:SILICONFLOW_API_KEY) {
  $env:SILICONFLOW_API_KEY = (Get-ItemProperty 'HKCU:\Environment' -ErrorAction SilentlyContinue).SILICONFLOW_API_KEY
}
if (-not $env:SILICONFLOW_API_KEY) {
  throw '没有 SILICONFLOW_API_KEY：请先设置环境变量，或在 Codex 里配置其它 provider。'
}

$codex = Get-Command codex -ErrorAction SilentlyContinue
if (-not $codex) {
  throw '找不到 codex 命令：请先安装 Codex CLI。'
}

$prompt = @"
你在仓库 $repoRoot 中完成任务 $Task。沙箱已放开，可以直接改文件。

1. 先读 AGENTS.md、tasks/$Task.md，以及任务涉及的文件。
2. 只修改任务卡「写范围」里的文件，其他文件一律不动。
3. 按任务卡的验收命令自测，必须全绿；不要 npm install，不要执行任何 git 命令。
4. 完成后输出：改了哪些文件、测试数量、typecheck 结果。
"@

if ($DryRun) {
  Write-Host "repo    : $repoRoot"
  Write-Host "task    : $Task"
  Write-Host "model   : $Model"
  Write-Host "timeout : $TimeoutMinutes 分钟"
  Write-Host 'command : codex exec -m <model> --dangerously-bypass-approvals-and-sandbox --skip-git-repo-check <prompt>'
  return
}

$job = Start-Job -ScriptBlock {
  param($codexPath, $model, $prompt, $repo)

  Set-Location $repo
  & $codexPath exec -m $model --dangerously-bypass-approvals-and-sandbox --skip-git-repo-check $prompt 2>&1
  Write-Output "CODEX_EXIT=$LASTEXITCODE"
} -ArgumentList $codex.Source, $Model, $prompt, $repoRoot

$waitSeconds = [Math]::Max(1, [int]($TimeoutMinutes * 60))
Wait-Job -Job $job -Timeout $waitSeconds | Out-Null

$timedOut = $job.State -ne 'Completed'
if ($timedOut) {
  Stop-Job -Job $job -ErrorAction SilentlyContinue
}

$output = @(Receive-Job -Job $job -ErrorAction SilentlyContinue)
$output | Where-Object { $_ -notmatch '^CODEX_EXIT=' } | ForEach-Object { Write-Host $_ }

$sentinel = $output | Where-Object { $_ -match '^CODEX_EXIT=' } | Select-Object -Last 1
$code = if ($timedOut) { 124 } elseif ($sentinel) { [int]($sentinel -replace '^CODEX_EXIT=', '') } else { 1 }

Remove-Job -Job $job -Force -ErrorAction SilentlyContinue

Write-Host ''
if ($timedOut) {
  Write-Host "Codex 超过 $TimeoutMinutes 分钟未结束，已终止。已写入的改动保留在仓库里。" -ForegroundColor Yellow
}
Write-Host '--- git status ---' -ForegroundColor Cyan
if (Test-Path (Join-Path $repoRoot '.git')) {
  git -C $repoRoot status --short
} else {
  Write-Host '(不是 git 仓库，跳过)'
}
Write-Host ''
Write-Host "codex 退出码：$code。请先审 diff、跑 npm test 和 npm run typecheck，再提交。" -ForegroundColor Yellow

exit $code
