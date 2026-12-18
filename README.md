# 2027 학습 플래너 (앱 버전)

선생님과 학생 둘만 쓰는 홈 화면 앱. 화면은 `docs/` (GitHub Pages로 공개), 서버는 Firebase(로그인, 저장소, 알림).

- `docs/index.html` 플래너 화면
- `docs/config.js` Firebase 설정 (공개돼도 되는 값)
- `src/` Firebase 연결 코드 → `npm install && ./build.sh` 로 `docs/app.js`, `docs/sw.js` 생성
