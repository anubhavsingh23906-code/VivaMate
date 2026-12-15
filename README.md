# 🎙️ VivaMate
### Your Personal AI-Powered Voice Viva Examiner

<p align="center">
  **Practice. Speak. Improve.**
  <br/>
  An intelligent voice-based examination platform that transforms the way students prepare for technical vivas.
</p>

<p align="center">
  <a href="https://vivamate-frontend.onrender.com"><strong>🚀 Live Demo</strong></a> ·
  <a href="https://vivamate-backend-e80b.onrender.com/health"><strong>⚡ API Status</strong></a> ·
  <a href="https://github.com/anubhavsingh23906-code/VivaMate"><strong>💻 Source Code</strong></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" />
  <img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" />
  <img src="https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white" />
  <img src="https://img.shields.io/badge/Gradium-Voice_AI-7C3AED?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Render-Deployed-46E3B7?style=for-the-badge&logo=render&logoColor=black" />
</p>

---

## ✨ What is VivaMate?

**VivaMate** is an AI-powered voice examination platform designed to help students prepare for technical interviews and academic vivas.

Unlike traditional question banks, VivaMate creates an interactive examination experience. Students speak naturally, an AI examiner listens and evaluates their answers, and relevant follow-up questions help test their actual understanding.

The goal is simple:

> Turn passive exam preparation into an interactive conversation with an AI examiner.

---

## 🖥️ Product Preview

<p align="center">
  <img src="docs/images/vivamate-dashboard.png" width="90%" alt="VivaMate Dashboard Screenshot"/>
</p>

<p align="center">
  <em>Replace this image with a screenshot of your actual VivaMate dashboard.</em>
</p>

### Inside VivaMate

| Experience | Preview |
|---|---|
| 🎯 Exam Setup | `docs/images/exam-setup.png` |
| 🎙️ Live Viva Room | `docs/images/viva-room.png` |
| 📊 Performance Report | `docs/images/results.png` |

<p align="center">
  <em>Add screenshots to docs/images/ using the filenames above.</em>
</p>

---

## 🚀 Key Features

<table>
<tr>
<td width="50%">

### 🎙️ Voice Interaction
Speak your answers naturally using your microphone.

</td>
<td width="50%">

### 🧠 AI Evaluation
Get AI-powered analysis of your technical responses.

</td>
</tr>
<tr>
<td width="50%">

### 🔊 Realistic AI Voice
Hear questions and feedback through Gradium text-to-speech.

</td>
<td width="50%">

### 🔄 Adaptive Questions
Receive relevant follow-up questions based on your answers.

</td>
</tr>
<tr>
<td width="50%">

### ⚙️ Custom Viva Sessions
Configure subject, difficulty and examination duration.

</td>
<td width="50%">

### 📈 Performance Feedback
Understand strengths, weaknesses and improvement areas.

</td>
</tr>
</table>

---

## ⚡ How It Works

<p align="center">
  <img src="https://img.shields.io/badge/01-Configure_Viva-6366F1?style=for-the-badge"/>
  <img src="https://img.shields.io/badge/02-Listen-8B5CF6?style=for-the-badge"/>
  <img src="https://img.shields.io/badge/03-Speak-0EA5E9?style=for-the-badge"/>
  <img src="https://img.shields.io/badge/04-Evaluate-10B981?style=for-the-badge"/>
  <img src="https://img.shields.io/badge/05-Improve-F59E0B?style=for-the-badge"/>
</p>

```mermaid
flowchart TD
    A["🎓 Student"] --> B["⚙️ Configure Viva"]
    B --> C["🤖 AI Examiner"]
    C --> D["🔊 Spoken Question"]
    D --> E["🎙️ Student Response"]
    E --> F["📝 Speech Recognition"]
    F --> G["🧠 LLM Evaluation"]
    G --> H{"Follow-up Needed?"}
    H -->|Yes| C
    H -->|No| I["📊 Feedback & Results"]
    I --> J["🚀 Improve Knowledge"]
```

---

## 🏗️ System Architecture

VivaMate uses a separate frontend and backend architecture, with external AI services handling language and voice processing.

```mermaid
flowchart TB
    U["👨‍🎓 Student"]
    FE["React + TypeScript Frontend"]
    API["FastAPI Backend"]
    STT["Gradium Speech Processing"]
    LLM["Groq LLM API"]
    TTS["Gradium Text-to-Speech"]
    R["Feedback & Viva Results"]

    U <-->|Voice and Interface| FE
    FE <-->|HTTP Requests| API
    API --> STT
    STT --> API
    API --> LLM
    LLM --> API
    API --> TTS
    TTS --> API
    API --> R
    R --> FE
```

---

## 🛠️ Tech Stack

### Frontend
- React
- TypeScript
- Vite
- TanStack Start
- Tailwind CSS

### Backend
- Python
- FastAPI
- Pydantic
- HTTPX
- Uvicorn

### AI & Voice
- **Gradium:** Speech-to-Text and Text-to-Speech integration.
- **Groq API:** Language model inference.
- **GPT-OSS-20B:** Configured LLM for AI-powered examination workflows.

### Infrastructure
- Render — Frontend and backend hosting.
- GitHub — Source control.

---

## 📂 Project Structure

```text
VivaMate/
│
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   └── ...
│   ├── requirements.txt
│   └── .env
│
├── src/
│   ├── components/
│   ├── routes/
│   └── lib/
│
├── public/
├── docs/
│   └── images/
│
├── package.json
├── vite.config.ts
├── render.yaml
└── README.md
```

---

## 💻 Run Locally

### Prerequisites

- Node.js 22.12.0+
- Python 3.12
- npm
- Gradium API key
- Groq API key

### 1. Clone the repository

```bash
git clone https://github.com/anubhavsingh23906-code/VivaMate.git
cd VivaMate
```

### 2. Configure the backend

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Create `backend/.env`:

```env
ENVIRONMENT=development

GRADIUM_API_KEY=your_gradium_api_key
GRADIUM_API_BASE=https://api.gradium.ai/api
GRADIUM_VOICE_ID=Bla6SbVMczYnOhfK

LLM_API_KEY=your_groq_api_key
LLM_API_BASE=https://api.groq.com/openai/v1
LLM_MODEL=openai/gpt-oss-20b

CORS_ORIGINS=http://localhost:8080,http://127.0.0.1:8080
```

### 3. Start the backend

```powershell
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Backend URL:

`http://127.0.0.1:8000`

### 4. Configure the frontend

Open another terminal in the project root:

```bash
npm install
```

Create a root `.env` file:

```env
VITE_API_BASE_URL=http://127.0.0.1:8000
```

### 5. Start the frontend

```bash
npm run dev -- --host localhost --port 8080
```

Open:

`http://localhost:8080`

---

## ☁️ Live Deployment

| Service | URL | Platform |
|---|---|---|
| Frontend | [VivaMate](https://vivamate-frontend.onrender.com) | Render |
| Backend | [Backend API](https://vivamate-backend-e80b.onrender.com) | Render |
| Health Check | [API Health](https://vivamate-backend-e80b.onrender.com/health) | Render |

### Production Configuration

Frontend:

```env
VITE_API_BASE_URL=https://vivamate-backend-e80b.onrender.com
```

Backend:

```env
CORS_ORIGINS=https://vivamate-frontend.onrender.com
```

Provider API credentials must be configured securely in the backend's Render environment variables.

---

## 🔮 What's Next?

Our roadmap for making VivaMate more intelligent and useful:

- [ ] Expanded subject-wise question bank.
- [ ] Advanced adaptive questioning.
- [ ] More detailed viva performance analytics.
- [ ] Personalized learning recommendations.
- [ ] Multi-language voice support.
- [ ] Improved evaluation and feedback.
- [ ] Practice history and progress tracking.

---

## 🔐 Security

- API keys are kept on the backend.
- Provider credentials are configured using environment variables.
- CORS restricts browser access to approved frontend origins.
- Never commit `.env` files or private credentials.

---

## 👨‍💻 Developer

<p align="center">
  <strong>Anubhav Singh</strong><br/>
  B.Tech — Computer Science & Engineering<br/>
  JSS Academy of Technical Education, Noida
</p>

<p align="center">
  <a href="https://github.com/anubhavsingh23906-code">
    <img src="https://img.shields.io/badge/GitHub-AnubhavSingh-181717?style=for-the-badge&logo=github"/>
  </a>
  <a href="https://www.linkedin.com/in/anubhav-singh-0097b8372/">
    <img src="https://img.shields.io/badge/LinkedIn-Connect-0A66C2?style=for-the-badge&logo=linkedin"/>
  </a>
</p>

---

## 🙏 Acknowledgements

- [Gradium](https://gradium.ai/) — Voice AI infrastructure.
- [Groq](https://groq.com/) — LLM inference.
- [Render](https://render.com/) — Cloud deployment.
- [FastAPI](https://fastapi.tiangolo.com/) — Backend framework.
- [React](https://react.dev/) — Frontend framework.

---

<p align="center">
  <strong>🎙️ VivaMate — Speak Your Knowledge. Prove Your Understanding.</strong>
  <br/><br/>
  If you find this project interesting, consider giving the repository a ⭐
</p>
