<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# DiagramFlow

DiagramFlow is a modern, AI-powered diagramming tool that lets you effortlessly generate, edit, and export architecture, flow, and schema diagrams using [Mermaid.js](https://mermaid.js.org/).

Whether you're writing Mermaid syntax manually or using our **Gemini AI integration** to auto-generate diagrams directly from your project's source code, DiagramFlow streamlines your documentation process.

## 🚀 Features

- **AI-Powered Generation**: Upload a `.zip` of your codebase, and our Gemini AI integration will analyze your files to automatically generate architectural, flow, or ER diagrams.
- **Live Mermaid Editor**: A robust built-in code editor with Mermaid syntax highlighting and real-time error reporting.
- **Interactive Previews**: Instantly view your diagrams. Includes Pan & Zoom capabilities and interactive inline node text editing (click a node to easily rename it!).
- **Rich Templates**: Get started quickly with templates for ER Diagrams, Flowcharts, Sequence Diagrams, Gantt Charts, State Diagrams, and more.
- **Multi-Format Export**: Export your beautiful diagrams as `PNG`, `JPG`, or `SVG` for easy sharing and embedding.
- **Theming**: Instantly switch between multiple diagram themes (Default, Neutral, Dark, Forest, Base).

## 🛠️ Run Locally

**Prerequisites:** Node.js installed on your machine.

1. **Clone the repository and install dependencies:**
   ```bash
   npm install
   ```

2. **Set up your environment variables:**
   Create a `.env.local` (or `.env`) file in the root directory and add your Gemini API key:
   ```env
   GEMINI_API_KEY="your_gemini_api_key_here"
   ```

3. **Run the development server:**
   ```bash
   npm run dev
   ```
   The app will run locally (typically at `http://localhost:3001` based on your Vite config).

## 💻 Tech Stack
- React & TypeScript
- Vite
- Tailwind CSS
- Mermaid.js
- Google Gen AI SDK (`@google/genai`)
- JSZip for local code parsing
