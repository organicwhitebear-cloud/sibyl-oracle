# 🔮 SIBYL ORACLE - 실행 가이드

**역사의 패턴으로 미래를 예측하는 AI 예언가 앱**

---

## 📦 프로젝트 구조

```
sibyl-app/
├── server.js           ← 백엔드 (Groq/Claude 라우팅)
├── package.json        ← Node.js 의존성
├── .env.example        ← API 키 입력 템플릿
├── .gitignore
├── README.md           ← 이 파일
└── public/
    └── index.html      ← 프론트엔드 (브라우저에 보이는 화면)
```

---

## 🚀 5분 실행 가이드

### 1단계: Node.js 설치 확인

PowerShell 열고:
```powershell
node --version
```
**v18 이상** 나오면 OK. 없으면 https://nodejs.org (LTS 버전) 설치.

### 2단계: 프로젝트 폴더로 이동하고 의존성 설치

```powershell
cd C:\경로\sibyl-app
npm install
```

2~3개 패키지만 깔리고 끝나요 (express, cors, dotenv).

### 3단계: Groq API 키 발급 (2분, 무료)

1. https://console.groq.com/keys 접속
2. Google 계정으로 로그인 (신용카드 불필요)
3. **"Create API Key"** 클릭
4. 키 이름 자유롭게 입력 → 생성
5. **`gsk_...` 로 시작하는 키 복사** ⚠️ 한 번만 보여줌!

### 4단계: .env 파일 만들기

프로젝트 폴더에서:
```powershell
copy .env.example .env
notepad .env
```

메모장에서:
```
GROQ_API_KEY=gsk_여기에_발급받은_키_붙여넣기
```
저장 후 닫기.

### 5단계: 서버 실행

```powershell
npm start
```

이런 메시지 나오면 성공:
```
╔════════════════════════════════════════════╗
║   ✦ SIBYL ORACLE - Server Running        ║
╠════════════════════════════════════════════╣
║   URL:    http://localhost:3000            ║
║   Groq:   ✓ configured                    ║
║   Claude: ✗ missing (optional)            ║
╚════════════════════════════════════════════╝
```

### 6단계: 브라우저에서 접속

http://localhost:3000

끝! 질문 입력하고 "점지하라" 눌러보세요 🔮

---

## 💡 작동 원리

```
[브라우저] → [Node.js 서버] → [Groq API (무료)]
                ↓
         API 키는 서버에만 저장 (안전)
                ↓
         일 3회 무료 제한 자동 관리
                ↓
         JSON 응답 검증 후 브라우저로 전달
```

### 무료 vs 유료 전환

- **지금**: 모든 사용자가 Groq 무료 (일 3회 제한)
- **나중에**: `.env`에 `ANTHROPIC_API_KEY` 추가하고, 프론트에서 `tier: 'premium'` 보내면 Claude로 자동 전환

---

## 🔧 자주 묻는 질문

**Q. 포트 3000이 이미 사용 중이라고 나와요**  
A. `.env`에서 `PORT=3001`로 변경

**Q. API 키가 노출되면?**  
A. Groq 콘솔에서 키 삭제 후 재발급. `.env`는 절대 GitHub에 올리지 마세요 (`.gitignore`에 이미 포함됨)

**Q. 일 1,000회 한도를 넘으면?**  
A. Groq 콘솔에서 카드 등록 (Developer 티어) → 한도 10배 증가 + 25% 할인

**Q. 예언이 너무 허황되게 나와요**  
A. `server.js`의 `buildSystemPrompt` 함수에서 톤/규칙 조정 가능

---

## 🚢 Vercel 배포 (다음 단계)

준비되면 GitHub 푸시 → Vercel 연결 → 환경변수 등록 → `https://sibyl.vercel.app` 🎉

---

## 📝 다음 할 일 (우선순위)

- [ ] Groq API 키 발급 & 로컬 테스트
- [ ] 공유카드 PNG 다운로드 (html2canvas)
- [ ] 프리미엄 결제 연동 (토스페이먼츠 or Stripe)
- [ ] Vercel 배포
- [ ] 도메인 연결 (sibyl.app)
- [ ] 적중 추적 DB (Supabase 무료)
- [ ] 친구 초대 링크 추적
