# EcoAssist AI

A calm, nature-inspired sustainability chatbot, living ecosystem visualizer (2D SVG + 3D Three.js), camera problem solver, voice companion, image-to-video studio, and honest live dashboard built for student hackathons.

## Features
- **Living Ecosystem (2D SVG + 3D Three.js)**: River, solar panels, trees & canopy, clean streets, and sky visibly improve in real time as you complete matching daily actions (respects `prefers-reduced-motion` and includes a manual Motion toggle).
- **Grounded Knowledge Base (`src/data/knowledgeBase.json`)**: 30 curated entries (6 each for `water`, `electricity`, `waste`, `recycling`, `climate change`), tagged with SDGs `4, 6, 7, 11, 12, 13`, Home/Hostel actions, and ecosystem layers.
- **Low-Latency Grounded Chat (`POST /api/chat`)**: Server-side SSE streaming via `gemini-3.5-flash-lite` (with automatic offline keyword search fallback). Never guesses or invents savings metrics; unmatched questions honestly suggest the five topics.
- **Voice Conversations (`POST /api/live-token`)**: Real-time bidirectional voice using Gemini 4 Live (`gemini-4-live`) over `v1beta` ephemeral tokens so `GEMINI_API_KEY` stays server-side, plus a browser speech + offline KB fallback.
- **Camera Problem Solver (`POST /api/analyze-image`)**: Attach your device camera (front/rear switch, mirror toggle, capture frame) or upload an image for grounded analysis with `gemini-4-hydrogen` and Home/Hostel solutions.
- **Animate Images into Video (`POST /api/animate-video`)**: Turn any camera snapshot, uploaded image, or captured 2D/3D ecosystem frame into a short video with `gemini-omni-1.2-flash`.
- **Live Session Dashboard & History**: Real session data only — questions asked, answered, unanswered, topic breakdown chart, SDG progress rings, actions completed, and searchable session history. No login, no database, no invented litres/kWh/CO₂ numbers.

## Quick Start

1. Copy `.env.example` to `.env` and optionally add your server-side key:
   ```bash
   cp .env.example .env
   # Edit .env and set GEMINI_API_KEY=your_key
   ```
   *(Works immediately in offline KB fallback mode even without a key!)*

2. Build and run the full-stack app:
   ```bash
   npm run build
   npm start
   ```
   Open `http://localhost:3001`.

   For development with hot reload:
   ```bash
   npm run dev
   ```
   Frontend runs on `http://localhost:5173` (proxying `/api` to Express on `http://localhost:3001`).

## Security Notes
- `GEMINI_API_KEY` is read strictly on the server in `server/index.js`.
- Browser voice sessions request short-lived, single-use `v1beta` ephemeral tokens from `/api/live-token`.
- Grounded chat validates every returned KB entry ID server-side before streaming any text.
