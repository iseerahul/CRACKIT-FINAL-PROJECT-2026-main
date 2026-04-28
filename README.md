# Crack-it: AI Experience Audit & Technical Interviewer

Crack-it is a production-grade, AI-powered interview preparation platform designed to conduct forensic technical audits of your professional experience. Unlike generic interview bots, Crack-it deconstructs your actual resume to generate high-stakes, implementation-focused questions and provides real-time behavioral telemetry.

## 🚀 Key Features

### 1. Forensic Experience Audit
- **Resume Deconstruction:** Upload multiple resumes or paste text to have the AI map your core tech stacks, notable projects, and implicit soft skills.
- **Dynamic Questioning:** Questions are 100% anchored in your actual history. No generic "Tell me about yourself"—expect deep probes into the architecture of your listed projects.
- **Llama 3.3 Intelligence:** Powered by high-context LLMs via Groq/Gemini for ultra-fast, intelligent follow-up questions.

### 2. Scientific Telemetry & Atmosphere Logs
- **Visual Intelligence:** Uses Mediapipe FaceMesh to track visual focus and eye contact in real-time.
- **Vocal Analysis:** Monitors speech confidence, fumbling (hesitation markers), and verbal fluency.
- **Hybrid Scoring:** A rigorous 70/30 weighted score (Technical Depth vs. Delivery Authority) modeled after industry-standard senior technical evaluations.

### 3. Integrated Recovery & Reports
- **Executive Summaries:** Merged technical and behavioral feedback providing blunt, honest insights.
- **Next Move Strategy:** Strategic career advice tailored to your performance audit.
- **PDF Generation:** Download professional-grade performance reports for your personal review.
- **Training Streaks:** Gamified daily practice metrics to keep your interview sharp.

## 🛠️ Tech Stack

- **Frontend:** React 18, Vite, Tailwind CSS, Framer Motion (animations).
- **Backend/Auth:** Firebase (Authentication, Firestore).
- **AI/ML:** 
    - **Vision:** Mediapipe (FaceMesh).
    - **Intelligence:** Groq (Llama 3.3/3.1), Google Gemini.
    - **Audio:** Web Speech API (Recognition/Synthesis).
- **Libraries:** jsPDF (Reporting), Recharts (Analytics), Lucide React (Iconography).

## 📦 Getting Started

### Prerequisites
- Node.js (Latest LTS recommended)
- Firebase Project (for Authentication and Firestore)

### Environment Variables
Create a `.env` file or set the following in your environment:
```env
VITE_FIREBASE_API_KEY=your_key
VITE_FIREBASE_AUTH_DOMAIN=your_domain
VITE_FIREBASE_PROJECT_ID=your_id
VITE_FIREBASE_STORAGE_BUCKET=your_bucket
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
VITE_GROQ_API_KEY=your_groq_key
GEMINI_API_KEY=your_gemini_key
```

### Installation
1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the development server:
   ```bash
   npm run dev
   ```

## 🔒 Security
The application leverages expert-reviewed Firestore Security Rules protecting user data and session history. All AI processing is handled via secure API gateways.

## 📄 License
MIT
