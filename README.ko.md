# Romajin

[English](README.md) | 한국어

![로고](docs/romajin.png)

Spotify의 일본어 가사에 후리가나, 로마자 발음, 번역을 보여주고 화면을 Apple Music처럼 바꿔주는 [Spicetify](https://spicetify.app) 확장 프로그램입니다.

[Richie-Z/romajin](https://github.com/Richie-Z/romajin)을 최신 Spotify에 맞게 고친 포크입니다. macOS의 Spotify 1.3.14와 Spicetify 2.46.7에서 테스트했고, Windows에서는 설치 과정을 자동으로 테스트합니다.

![플레이어 옆에 표시되는 후리가나 가사](docs/screenshots/lyrics.jpg)

## 설치

컴퓨터용 Spotify에서만 쓸 수 있습니다. 휴대폰과 웹에서는 쓸 수 없습니다.

### Windows

1. [spotify.com](https://www.spotify.com/download)에서 Spotify를 받아 설치하고 로그인합니다. Microsoft Store에서 받은 Spotify는 지우고 다시 설치해야 합니다.
2. Spotify를 1분쯤 켜 두었다가 완전히 종료합니다.
3. 시작 메뉴에서 `PowerShell`을 검색해 엽니다. **관리자 권한으로 실행하지 마세요.**
4. 아래 명령을 붙여넣고 Enter 키를 누릅니다. Marketplace를 설치하겠냐고 물으면 `N`을 입력합니다.

```powershell
iwr -useb https://raw.githubusercontent.com/chorok446/romajin/master/install.ps1 | iex
```

"설치 완료!"가 나오면 끝입니다. Spotify에서 일본어 노래를 틀고 가사를 열어 보세요.

### Mac

1. Spotify를 설치하고 로그인한 다음 완전히 종료합니다.
2. `터미널` 앱을 열고 아래 명령으로 Spicetify를 설치합니다. Marketplace를 설치하겠냐고 물으면 `n`을 입력합니다.

```sh
curl -fsSL https://raw.githubusercontent.com/spicetify/cli/main/install.sh | sh
```

3. 이어서 아래 명령을 실행합니다.

```sh
mkdir -p ~/.config/spicetify/Extensions
curl -fsSL https://github.com/chorok446/romajin/releases/latest/download/romajin.js -o ~/.config/spicetify/Extensions/romajin.js
~/.spicetify/spicetify config extensions romajin.js
~/.spicetify/spicetify backup apply
```

### Spotify가 업데이트된 뒤 사라졌다면

Windows에서는 설치 명령을 다시 실행하세요. Mac에서는 터미널에서 `spicetify backup apply`를 실행하세요.

### 원래대로 되돌리기

PowerShell이나 터미널을 새로 열고 `spicetify restore`를 실행하세요.

## 기능

### 가사

- 한자 위에 후리가나를 표시하거나, 가사 아래에 히라가나, 가타카나, 로마자로 발음을 표시합니다
- 가사 위에 번역을 표시합니다. Google 번역을 쓰거나, 본인의 API 키로 Gemini, OpenAI, Claude를 쓸 수 있습니다
- 일본어 노래 제목을 오른쪽 클릭하고 **읽는 법과 번역 보기**를 선택하면 제목의 발음과 번역을 보여줍니다

발음은 사전을 바탕으로 하므로, 가수가 특이하게 읽는 부분은 틀릴 수 있습니다.

### Apple Music 스타일 화면

- 흐린 앨범 커버를 배경으로 플레이어와 가사를 나란히 보여줍니다
- 지금 부르는 줄을 강조하고, 먼 줄일수록 흐리게 표시합니다
- 앨범 커버, 아티스트 사진, Canvas 영상 모드도 같은 스타일로 보여줍니다
- 플레이어에서 재생목록과 기기 연결 창을 바로 열 수 있습니다
- 홈은 큰 커버로, 검색은 사진 타일로 보여주고 재생바는 화면 위에 띄웁니다
- 앱 전체의 색상, 글꼴, 모서리, 움직임을 바꿉니다

설정에서 앱 전체와 가사 화면의 스타일을 각각 끌 수 있습니다. 켜져 있으면 Marketplace의 색상 테마보다 우선 적용됩니다.

![아티스트 사진 모드](docs/screenshots/artist.jpg)
![앨범 페이지](docs/screenshots/album.jpg)

## 설정

오른쪽 위 프로필 메뉴에서 **Romajin 설정**을 선택하세요. Spotify 언어가 한국어, 일본어, 영어이면 그 언어로, 그 외에는 영어로 표시됩니다.

| 설정 | 설명 |
| --- | --- |
| 번역 사용 | 번역을 켜거나 끕니다 |
| 번역 엔진 | Google 번역, Gemini, OpenAI, Claude 중에서 고릅니다 |
| 번역할 언어 | 기본값은 Spotify 언어입니다 |
| 번역 글자 크기 | 가사 위에 표시하는 번역의 크기입니다 |
| 표기 문자 | 히라가나, 가타카나, 로마자 중에서 고릅니다 |
| 표시 방식 | 발음을 한자 위에 표시할지, 가사 아래에 표시할지 고릅니다 |
| 후리가나 크기 | 한자 위에 표시하는 발음의 크기입니다 |
| Apple Music 스타일 | 앱의 색상, 홈, 검색, 재생바를 바꿉니다 |
| 가사 화면 | 가사 옆에 플레이어를 보여주고 지금 부르는 줄을 강조합니다 |
| 지난 가사 숨기기 | 지나간 줄을 숨깁니다. 스크롤하면 다시 보입니다 |
| 다른 줄 흐리게 | 지금 부르는 줄에서 멀수록 흐리게 표시합니다 |
| 가사 글자 크기 | 가사 화면의 글자 크기입니다 |

번역을 켜면 선택한 번역 엔진으로 가사가 전송됩니다. 발음 사전은 jsDelivr에서 받아옵니다.

### AI 번역

Gemini, OpenAI, Claude는 곡 전체를 읽고 번역하므로 대체로 Google 번역보다 자연스럽습니다. **번역 엔진**에서 고르고 API 키를 입력하세요. 키를 발급받는 페이지는 설정에서 열 수 있습니다.

| 설정 | 설명 |
| --- | --- |
| API 키 저장 | 기본값은 꺼짐이며, Spotify를 닫으면 키가 지워집니다. 저장한 키는 암호화되지 않고 다른 Spicetify 확장이 읽을 수 있습니다 |
| 모델 | 맨 위가 가장 저렴합니다 |
| 번역 스타일 | 직역, 자연스럽게, 감성적으로, 의미 중심 중에서 고르거나 지침을 직접 씁니다 |
| 실패하면 Google 번역 사용 | 기본값은 꺼짐입니다 |
| 번역 저장 | 번역한 곡을 컴퓨터에 저장해 요금이 한 번만 들게 합니다 |
| 이 곡 다시 번역 | 번역을 새로 요청합니다 |

가사와 함께 곡 제목과 아티스트도 전송됩니다. 사용 요금은 각 서비스에서 청구합니다. Gemini에는 무료 등급도 있지만, 이때 보낸 내용은 Google의 제품 개선에 사용됩니다.

## 문제 해결

**발음이나 번역이 나오지 않을 때**: **Romajin 설정**을 여세요. 불러오지 못한 것이 있으면 맨 위에 표시되며, 거기서 다시 시도할 수 있습니다.

**가사를 불러올 수 없다고 나올 때**: Spotify를 여러 번 재시작하면 가사 요청이 잠시 제한될 수 있습니다. 조금 기다렸다가 다시 시도하세요.

## 개발

```sh
npm install
npm run typecheck    # 타입 검사
npm run build        # romajin.js 빌드
npm test             # 빌드한 romajin.js 테스트
npm run build-local  # Spicetify의 Extensions 폴더에 빌드
```

소스와 함께 `romajin.js`도 커밋하세요. CI가 최신 상태인지 확인하고 Windows에서 설치를 테스트합니다. `master`에 푸시했을 때 검사를 통과하고 `romajin.js`가 바뀌었으면 자동으로 릴리스됩니다.

## 만든 사람들

Romajin은 [Richie-Z](https://github.com/Richie-Z)가 만들었습니다. 발음 변환에는 [Kuroshiro](https://github.com/hexenq/kuroshiro)와 [kuromoji.js](https://github.com/takuyaa/kuromoji.js)를 사용합니다.
