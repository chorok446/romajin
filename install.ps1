# Windows: iwr -useb https://raw.githubusercontent.com/chorok446/romajin/master/install.ps1 | iex
# Safe to run again, e.g. after a Spotify update.
& {
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue'
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

  if (-not (Test-Path "$env:APPDATA\Spotify\Spotify.exe") -or -not (Test-Path "$env:APPDATA\Spotify\prefs")) {
    Write-Host 'spotify.com에서 Spotify를 설치하고 로그인한 다음 다시 실행하세요. (Microsoft Store 버전은 안 돼요)' -ForegroundColor Red
    return
  }

  $spicetify = "$env:LOCALAPPDATA\spicetify\spicetify.exe"
  if (-not (Test-Path $spicetify)) {
    Write-Host 'Marketplace를 설치하겠냐고 물으면 N을 입력하세요.' -ForegroundColor Yellow
    iwr -useb https://raw.githubusercontent.com/spicetify/cli/main/install.ps1 | iex
  }

  $extensions = "$env:APPDATA\spicetify\Extensions"
  New-Item -ItemType Directory -Force $extensions | Out-Null
  # Keep the installed version unless the new one is complete.
  $download = "$extensions\romajin.js.download"
  try {
    iwr -useb https://github.com/chorok446/romajin/releases/latest/download/romajin.js -OutFile $download
    if (-not (Select-String -Quiet -SimpleMatch 'romajin:translator' $download)) { throw 'romajin.js가 아닌 파일을 받았습니다.' }
    Move-Item -Force $download "$extensions\romajin.js"
  } catch {
    Remove-Item -Force -ErrorAction SilentlyContinue $download
    Write-Host "romajin.js를 받지 못했습니다. 인터넷 연결을 확인하고 다시 실행하세요. ($_)" -ForegroundColor Red
    return
  }

  & $spicetify config extensions romajin.js
  if ($LASTEXITCODE -ne 0) {
    Write-Host 'Spicetify 설정을 바꾸지 못했습니다. 이 창을 캡처해서 보내주세요.' -ForegroundColor Red
    return
  }
  & $spicetify backup apply
  # "backup" fails when a backup already exists, so start over from the original files
  if ($LASTEXITCODE -ne 0) { & $spicetify restore backup apply }

  if ($LASTEXITCODE -eq 0) { Write-Host '설치 완료!' -ForegroundColor Green }
  else { Write-Host '설치 실패. 이 창을 캡처해서 보내주세요.' -ForegroundColor Red }
}
