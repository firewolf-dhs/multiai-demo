#Requires -Version 5.1
<#
.SYNOPSIS
  用 Codex 执行一张任务卡。

.DESCRIPTION
  Windows 上 Codex 的沙箱只能读（-s workspace-write 会被降级成 read-only），
  所以这里用 --dangerously-bypass-approvals-and-sandbox 让它真正能写文件。
  它产出后必须人工审 diff、跑测试，再走 PR。

.PARAMETER Task
  任务卡编号，对应 tasks/<Task>.md，例如 T15。

.PARAMETER Model
  Codex 使用的模型，默认 DeepSeek-V4-Pro（已验证兼容 Codex 工具协议）。

.PARAMETER Repo
  仓库目录，默认本脚本的上一级。

.PARAMETER DryRun
  只打印将要执行的命令，不真正调用 Codex。

.EXAMPLE
  .\scripts\run-codex.ps1 -Task T15 -DryRun

.EXAMPLE
  .\scripts\run-codex.ps1 -Task T16
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$Task,

  [string]$Model = 'deepseek-ai/DeepSeek-V4-Pro',

  [string]$Repo,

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
  Write-Host "repo : $repoRoot"
  Write-Host "task : $Task"
  Write-Host "model: $Model"
  Write-Host 'command: codex exec -m <model> --dangerously-bypass-approvals-and-sandbox --skip-git-repo-check <prompt>'
  return
}

Push-Location $repoRoot
try {
  & $codex.Source exec -m $Model --dangerously-bypass-approvals-and-sandbox --skip-git-repo-check $prompt
  $code = $LASTEXITCODE
} finally {
  Pop-Location
}

Write-Host ''
Write-Host '--- git status ---' -ForegroundColor Cyan
git -C $repoRoot status --short
Write-Host ''
Write-Host "codex 退出码：$code。请先审 diff、跑 npm test 和 npm run typecheck，再提交。" -ForegroundColor Yellow

exit $code
