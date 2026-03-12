import React, { useState, useEffect, useRef, useCallback } from 'react';
// Use global mermaid from CDN to avoid dynamic import issues in this environment
declare const mermaid: any;
import { Download, Copy, RefreshCw, FileCode2, LayoutTemplate, Maximize2, Check, AlertCircle, Image as ImageIcon, ZoomIn, ZoomOut, Move, Upload, Sparkles, X } from 'lucide-react';
import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch';
import Editor from 'react-simple-code-editor';
import Prism from 'prismjs';
import 'prismjs/components/prism-core';
import 'prismjs/components/prism-clike';
import 'prismjs/components/prism-javascript';
import 'prismjs/themes/prism.css';
import JSZip from 'jszip';
import { GoogleGenAI } from '@google/genai';

const DEFAULT_CODE = `erDiagram
    ROOM ||--o{ USER : "contains"
    USER ||--o{ PEER : "connects to"
    TRANSFER_HISTORY ||--|| USER : "logged for"

    USER {
        string id PK
        string nickname "Dessert-style"
        string socketId
        string networkState
    }

    ROOM {
        string roomCode PK
        datetime expiresAt
        int memberCount
    }

    PEER {
        string peerId PK
        string connectionState "connected/disconnected"
        boolean isE2EEEnabled
    }

    TRANSFER_HISTORY {
        string id PK
        string fileName
        number totalSize
        string transferType "incoming/outgoing"
        string status "completed/failed"
        datetime timestamp
    }
`;

const TEMPLATES = {
  'ER Diagram': DEFAULT_CODE,
  'Flowchart': `graph TD
    A[Start] --> B{Is it raining?}
    B -- Yes --> C[Take an umbrella]
    B -- No --> D[Enjoy the sun]
    C --> E[Go outside]
    D --> E
`,
  'Data Flow Diagram': `graph TD
    A[User] -->|Input Data| B(Process Data)
    B --> C{Valid?}
    C -- Yes --> D[(Database)]
    C -- No --> E[Error Log]
    D --> F[Generate Report]
    F --> A
`,
  'Sequence Diagram': `sequenceDiagram
    participant Alice
    participant Bob
    Alice->>John: Hello John, how are you?
    loop Healthcheck
        John->>John: Fight against hypochondria
    end
    Note right of John: Rational thoughts <br/>prevail!
    John-->>Alice: Great!
    John->>Bob: How about you?
    Bob-->>John: Jolly good!
`,
  'Class Diagram': `classDiagram
    Animal <|-- Duck
    Animal <|-- Fish
    Animal <|-- Zebra
    Animal : +int age
    Animal : +String gender
    Animal: +isMammal()
    Animal: +mate()
    class Duck{
      +String beakColor
      +swim()
      +quack()
    }
    class Fish{
      -int sizeInFeet
      -canEat()
    }
    class Zebra{
      +bool is_wild
      +run()
    }
`,
  'Gantt Chart': `gantt
    title Project Development Plan
    dateFormat  YYYY-MM-DD
    section Planning
    Requirements gathering :a1, 2023-10-01, 7d
    Design phase          :after a1, 10d
    section Development
    Frontend implementation :2023-10-15, 14d
    Backend API setup     :2023-10-15, 14d
    Integration testing   :5d
    section Deployment
    Production release    :2023-11-05, 2d
`,
  'State Diagram': `stateDiagram-v2
    [*] --> Idle
    Idle --> Processing : Start Job
    Processing --> Success : Job Complete
    Processing --> Failed : Error Occurred
    Failed --> Idle : Reset
    Success --> [*]
`,
  'Architecture': `architecture
    service web_server(internet) [Web Server]
    service db(database) [Database]
    service cache(memory) [Redis Cache]

    web_server:right -- db
    web_server:down -- cache
`,
  'Activity Diagram': `graph TD
    Start((Start)) --> Process1[Initialize System]
    Process1 --> Decision{User Authenticated?}
    Decision -- No --> Login[Show Login Page]
    Login --> Process1
    Decision -- Yes --> Dashboard[Load Dashboard]
    Dashboard --> End((End))
`
};

export default function App() {
  const [code, setCode] = useState(DEFAULT_CODE);
  const [svg, setSvg] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [theme, setTheme] = useState('default');
  const [activeTemplate, setActiveTemplate] = useState('ER Diagram');
  const [mermaidErrors, setMermaidErrors] = useState<{ line?: number, message: string, blockIndex?: number }[]>([]);
  const [editingNode, setEditingNode] = useState<{ id: string, text: string, x: number, y: number } | null>(null);
  const [editValue, setEditValue] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Define Mermaid language for Prism
  useEffect(() => {
    Prism.languages.mermaid = {
      'comment': /%%.*/,
      'string': {
        pattern: /"(?:\\.|[^"\\\r\n])*"/,
        greedy: true
      },
      'keyword': /\b(?:graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie|gitGraph|journey|requirementDiagram|mindmap|timeline|quadrantChart|xychart|architecture|packet|kanban|block-beta|subgraph|end|participant|as|Note|loop|rect|opt|alt|else|par|and|critical|option|break|try|catch|finally|class|style|linkStyle|callback|click|direction|state|choice|fork|join|title|dateFormat|section|excludes|axisFormat|tickInterval|weekday|compact|todayMarker|includes|excludes|showData|rect|line|point|bar|pie|scatter|bubble|heatmap|radar|polar|area|stacked|percent|horizontal|vertical|legend|tooltip|grid|axis|label|color|width|height|padding|margin|fontFamily|fontSize|fontWeight|fontStyle|stroke|strokeWidth|strokeDasharray|fill|opacity|rx|ry|shape|icon|image|link|text|html|markdown|css|js|json|yaml|xml|sql|python|java|cpp|csharp|go|rust|swift|kotlin|ruby|php|javascript|typescript|html|css|scss|less|stylus|bash|shell|powershell|dockerfile|makefile|git|yaml|json|xml|sql|markdown|mermaid)\b/i,
      'operator': /--?>|==?>|--|==|<-?--|<-?==|<-?->|<-?=>|--x|==x|x--|x==|--o|==o|o--|o==|--\)|==\)|--\}|==\}|\+\+|--|<<|>>|::|:=|=>|->|~>|--\||==\||\|--|\|==|\|--\||\|==\||\|/,
      'punctuation': /[(){}\[\]]/
    };
  }, []);

  // AI Modal State
  const [showAiModal, setShowAiModal] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiStatus, setAiStatus] = useState('');
  const [aiGeneratedCode, setAiGeneratedCode] = useState('');

  // Initialize Mermaid once
  useEffect(() => {
    if (typeof mermaid !== 'undefined') {
      mermaid.initialize({
        startOnLoad: false,
        theme: theme as any,
        securityLevel: 'loose',
        fontFamily: 'Inter, sans-serif',
      });
    }
  }, []);

  // Re-initialize when theme changes
  useEffect(() => {
    if (typeof mermaid !== 'undefined') {
      mermaid.initialize({
        theme: theme as any,
      });
    }
  }, [theme]);

  const renderDiagram = useCallback(async (inputCode: string) => {
    try {
      const trimmedCode = inputCode.trim();
      if (!trimmedCode) {
        setSvg('');
        setError('');
        setMermaidErrors([]);
        return;
      }

      // Extract all mermaid blocks if it looks like Markdown
      const mermaidBlocks: { content: string, startLine: number }[] = [];
      const lines = inputCode.split('\n');
      let currentBlock: string[] = [];
      let inBlock = false;
      let blockStartLine = 0;

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (line.trim().startsWith('```mermaid')) {
          inBlock = true;
          blockStartLine = i + 1;
          currentBlock = [];
        } else if (line.trim() === '```' && inBlock) {
          inBlock = false;
          mermaidBlocks.push({ content: currentBlock.join('\n').trim(), startLine: blockStartLine });
        } else if (inBlock) {
          currentBlock.push(line);
        }
      }

      // If no blocks found, check if the whole input is a diagram
      if (mermaidBlocks.length === 0) {
        const isDiagram = /^(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie|gitGraph|journey|requirementDiagram|mindmap|timeline|quadrantChart|xychart|architecture|packet|kanban|block-beta)/i.test(trimmedCode);
        if (isDiagram) {
          mermaidBlocks.push({ content: trimmedCode, startLine: 1 });
        }
      }

      if (mermaidBlocks.length === 0) {
        // Fallback for ``` without mermaid tag
        inBlock = false;
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          if (line.trim() === '```') {
            if (inBlock) {
              const content = currentBlock.join('\n').trim();
              if (/^(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie|gitGraph|journey|requirementDiagram|mindmap|timeline|quadrantChart|xychart|architecture|packet|kanban|block-beta)/i.test(content)) {
                mermaidBlocks.push({ content, startLine: blockStartLine });
              }
              inBlock = false;
            } else {
              inBlock = true;
              blockStartLine = i + 1;
              currentBlock = [];
            }
          } else if (inBlock) {
            currentBlock.push(line);
          }
        }
      }

      if (mermaidBlocks.length === 0) {
        setError('No valid Mermaid diagram detected. If you are using Markdown, wrap your diagrams in ```mermaid blocks.');
        setSvg('');
        setMermaidErrors([]);
        return;
      }

      let combinedSvg = '';
      const errors: { line?: number, message: string, blockIndex?: number }[] = [];

      if (typeof mermaid === 'undefined') {
        setError('Mermaid library is still loading. Please wait a moment...');
        return;
      }

      for (let i = 0; i < mermaidBlocks.length; i++) {
        const block = mermaidBlocks[i];
        try {
          // Validate syntax first
          await mermaid.parse(block.content);

          const id = `mermaid-${Date.now()}-${i}`;
          const { svg } = await mermaid.render(id, block.content);
          combinedSvg += `<div class="mermaid-diagram-container mb-12 last:mb-0 flex flex-col items-center">
            ${mermaidBlocks.length > 1 ? `<div class="text-xs font-mono text-neutral-400 mb-2 uppercase tracking-widest">Diagram ${i + 1}</div>` : ''}
            ${svg}
          </div>`;
        } catch (err: any) {
          console.error(`Error rendering diagram ${i + 1}:`, err);

          // Extract line number from error if possible
          let errorLine = undefined;
          if (err.hash && err.hash.line) {
            errorLine = block.startLine + err.hash.line;
          }

          errors.push({
            line: errorLine,
            message: err.message || 'Syntax error',
            blockIndex: i + 1
          });

          combinedSvg += `<div class="bg-red-50 border border-red-100 rounded-lg p-4 mb-8 text-red-600 text-xs font-mono">
            Error in Diagram ${i + 1}${errorLine ? ` (Line ${errorLine})` : ''}: ${err.message || 'Syntax error'}
          </div>`;
        }
      }

      setSvg(combinedSvg);
      setError('');
      setMermaidErrors(errors);
    } catch (err: any) {
      console.error('Mermaid render error:', err);
      if (err.message?.includes('Failed to fetch dynamically imported module')) {
        setError('Diagram type not supported or failed to load. Please try refreshing the page.');
      } else {
        setError(err.message || 'Syntax error in Mermaid code');
      }
      setMermaidErrors([{ message: err.message || 'Syntax error' }]);
    }
  }, []);

  const handleSvgClick = useCallback((e: React.MouseEvent) => {
    const target = e.target as HTMLElement;

    // Find the closest group that might represent an editable node
    const group = target.closest('.node, .actor, .entityBox, .entityLabel, g[id^="classId"], .stateGroup, .nodeLabel');

    if (group) {
      // Try to find text in various ways (text content, tspan, or nested divs in foreignObject)
      const textElement = group.querySelector('text, .label, div, span, tspan');
      if (textElement) {
        const text = textElement.textContent?.trim() || '';
        if (!text) return;

        // Use client coordinates for fixed positioning
        setEditingNode({
          id: group.id || Math.random().toString(36).substr(2, 9),
          text: text,
          x: e.clientX,
          y: e.clientY
        });
        setEditValue(text);
        e.stopPropagation();
      }
    } else if (!target.closest('input, button')) {
      setEditingNode(null);
    }
  }, []);

  const handleUpdateNodeText = useCallback(() => {
    if (!editingNode || editValue === undefined) return;

    const oldText = editingNode.text;
    const newText = editValue;

    if (oldText === newText) {
      setEditingNode(null);
      return;
    }

    // Escape special characters for regex
    const escapedOldText = oldText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    // Look for the text in various contexts: 
    // 1. Inside brackets/parents: [Text], (Text), {Text}
    // 2. Behind a colon: "contains" -> "included"
    // 3. Just as a standalone word/entity name

    let newCode = code;

    // Try contextual replacements first (more specific)
    const contexts = [
      { pattern: `([\\[\\(\\{"'])${escapedOldText}([\\]\\)\\}"'])`, replacement: `$1${newText}$2` },
      { pattern: `(:\\s*)${escapedOldText}(\\b)`, replacement: `$1${newText}$2` },
      { pattern: `(\\b)${escapedOldText}(\\b)`, replacement: `${newText}` }
    ];

    for (const ctx of contexts) {
      const regex = new RegExp(ctx.pattern, 'g');
      if (regex.test(newCode)) {
        newCode = newCode.replace(regex, ctx.replacement);
        break; // Only apply the most specific match
      }
    }

    if (newCode !== code) {
      setCode(newCode);
    }
    setEditingNode(null);
  }, [code, editingNode, editValue]);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      renderDiagram(code);
    }, 500); // Debounce rendering
    return () => clearTimeout(timeoutId);
  }, [code, renderDiagram]);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadSVG = () => {
    if (!svg) return;
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'diagram.svg';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const exportImage = (format: 'png' | 'jpeg') => {
    if (!svg || !containerRef.current) return;

    const svgElement = containerRef.current.querySelector('svg');
    if (!svgElement) return;

    // Get the "natural" dimensions of the SVG from viewBox or bounding box
    const viewBox = svgElement.viewBox.baseVal;
    let width = viewBox.width;
    let height = viewBox.height;

    // Fallback to bounding client rect if viewBox is missing or zero
    if (!width || !height) {
      const rect = svgElement.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
    }

    // If still zero, we can't export
    if (!width || !height) {
      alert('Could not determine diagram dimensions. Please try again.');
      return;
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const img = new Image();

    // Clone the SVG to modify it for export
    const clonedSvg = svgElement.cloneNode(true) as SVGSVGElement;
    clonedSvg.setAttribute('width', width.toString());
    clonedSvg.setAttribute('height', height.toString());

    // Ensure the viewBox is set correctly on the clone
    if (!clonedSvg.getAttribute('viewBox') && width && height) {
      clonedSvg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    }

    // Get SVG data
    let svgData = new XMLSerializer().serializeToString(clonedSvg);

    // Remove external resources (like Google Fonts @import) that taint the canvas
    svgData = svgData.replace(/@import\s+url\([^)]+\);?/g, '');

    // Convert to data URI
    const url = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgData)));

    const scale = 4; // 4x for high quality

    img.onload = () => {
      canvas.width = width * scale;
      canvas.height = height * scale;

      if (ctx) {
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0, width, height);

        try {
          const imgUrl = canvas.toDataURL(`image/${format}`, 1.0);
          const a = document.createElement('a');
          a.href = imgUrl;
          a.download = `diagram.${format === 'jpeg' ? 'jpg' : 'png'}`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        } catch (err: any) {
          console.error('Export failed:', err);
          alert('Failed to export image due to security restrictions. Try exporting as SVG instead.');
        }
      }
    };
    img.src = url;
  };

  const handleZipUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsAnalyzing(true);
    setShowAiModal(true);
    setAiGeneratedCode('');
    setAiStatus('Reading ZIP file...');

    try {
      const zip = await JSZip.loadAsync(file);
      const filesToAnalyze: { name: string, content: string }[] = [];

      const validExtensions = ['.ts', '.tsx', '.js', '.jsx', '.py', '.java', '.go', '.rb', '.php', '.cs', '.sql', '.prisma', '.json'];

      for (const [filename, zipEntry] of Object.entries(zip.files)) {
        if (zipEntry.dir) continue;
        if (filename.includes('node_modules/') || filename.includes('.git/') || filename.includes('dist/') || filename.includes('build/')) continue;

        const ext = filename.substring(filename.lastIndexOf('.'));
        if (validExtensions.includes(ext)) {
          const content = await zipEntry.async('string');
          filesToAnalyze.push({ name: filename, content });
        }
      }

      setAiStatus(`Analyzing ${filesToAnalyze.length} files...`);

      let promptText = "Analyze the following project files and generate a Mermaid.js diagram that best represents its architecture, data models, or flow. Prefer ER Diagrams for database-heavy apps, or Class/Flow diagrams for others. Return ONLY the valid Mermaid code inside a ```mermaid block.\n\n";

      let totalLength = 0;
      for (const f of filesToAnalyze) {
        const fileText = `\n--- ${f.name} ---\n${f.content}\n`;
        if (totalLength + fileText.length > 100000) {
          promptText += `\n... (truncated due to size)\n`;
          break;
        }
        promptText += fileText;
        totalLength += fileText.length;
      }

      setAiStatus('Generating diagram with Gemini AI...');

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        throw new Error("GEMINI_API_KEY is not set.");
      }

      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({
        model: "gemini-3.1-pro-preview",
        contents: promptText,
      });

      const text = response.text || '';
      const match = text.match(/```(?:mermaid)?\n([\s\S]*?)```/);
      const mermaidCode = match ? match[1].trim() : text.trim();

      setAiGeneratedCode(mermaidCode);
      setAiStatus('Review and edit the generated diagram:');
    } catch (err: any) {
      setAiStatus(`Error: ${err.message}`);
    } finally {
      setIsAnalyzing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const applyAiCode = () => {
    setCode(aiGeneratedCode);
    setShowAiModal(false);
  };

  const highlightCode = (input: string) => {
    // Determine if we should use mermaid or javascript highlighting
    const isMarkdown = input.includes('```');
    if (isMarkdown) {
      return Prism.highlight(input, Prism.languages.javascript, 'javascript');
    }
    return Prism.highlight(input, Prism.languages.mermaid || Prism.languages.javascript, 'mermaid');
  };

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col font-sans">
      {/* Header */}
      <header className="bg-white border-b border-neutral-200 px-6 py-4 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <div className="bg-indigo-600 p-2 rounded-lg">
            <LayoutTemplate className="w-5 h-5 text-white" />
          </div>
          <h1 className="text-xl font-semibold text-neutral-900 tracking-tight">DiagramFlow</h1>
        </div>

        <div className="flex items-center gap-3">
          <input
            type="file"
            accept=".zip"
            className="hidden"
            ref={fileInputRef}
            onChange={handleZipUpload}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-2 bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            AI Generate from ZIP
          </button>

          <div className="h-6 w-px bg-neutral-200 mx-1"></div>

          <select
            value={activeTemplate}
            onChange={(e) => {
              setActiveTemplate(e.target.value);
              setCode(TEMPLATES[e.target.value as keyof typeof TEMPLATES]);
            }}
            className="bg-neutral-100 border-none text-sm font-medium text-neutral-700 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 outline-none cursor-pointer"
          >
            {Object.keys(TEMPLATES).map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>

          <select
            value={theme}
            onChange={(e) => setTheme(e.target.value)}
            className="bg-neutral-100 border-none text-sm font-medium text-neutral-700 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 outline-none cursor-pointer"
          >
            <option value="default">Default Theme</option>
            <option value="neutral">Neutral</option>
            <option value="dark">Dark</option>
            <option value="forest">Forest</option>
            <option value="base">Base</option>
          </select>

          <div className="h-6 w-px bg-neutral-200 mx-1"></div>

          <button
            onClick={() => exportImage('jpeg')}
            className="flex items-center gap-2 bg-white border border-neutral-200 hover:bg-neutral-50 text-neutral-700 px-3 py-2 rounded-lg text-sm font-medium transition-colors"
            title="Export as JPG"
          >
            <ImageIcon className="w-4 h-4" />
            JPG
          </button>

          <button
            onClick={() => exportImage('png')}
            className="flex items-center gap-2 bg-white border border-neutral-200 hover:bg-neutral-50 text-neutral-700 px-3 py-2 rounded-lg text-sm font-medium transition-colors"
            title="Export as PNG"
          >
            <ImageIcon className="w-4 h-4" />
            PNG
          </button>

          <button
            onClick={handleDownloadSVG}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors shadow-sm"
          >
            <Download className="w-4 h-4" />
            Export SVG
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex overflow-hidden">
        {/* Editor Pane */}
        <div className="w-1/3 min-w-[400px] flex flex-col border-r border-neutral-200 bg-white">
          <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-100 bg-neutral-50/50">
            <div className="flex items-center gap-2 text-neutral-600">
              <FileCode2 className="w-4 h-4" />
              <span className="text-sm font-medium">Mermaid Syntax</span>
            </div>
            <button
              onClick={handleCopy}
              className="text-neutral-500 hover:text-neutral-700 transition-colors p-1.5 rounded-md hover:bg-neutral-200/50"
              title="Copy code"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>
          <div className="flex-1 overflow-auto bg-[#f5f2f0] relative flex flex-col">
            <div className="flex-1">
              <Editor
                value={code}
                onValueChange={code => setCode(code)}
                highlight={highlightCode}
                padding={24}
                className="font-mono text-[13px] leading-relaxed text-neutral-800 min-h-full"
                style={{
                  fontFamily: '"JetBrains Mono", "Fira Code", monospace',
                }}
              />
            </div>

            {mermaidErrors.length > 0 && (
              <div className="sticky bottom-0 left-0 right-0 bg-red-50 border-t border-red-200 p-4 max-h-48 overflow-auto z-20">
                <div className="flex items-center gap-2 text-red-700 font-semibold text-xs uppercase tracking-wider mb-2">
                  <AlertCircle className="w-3.5 h-3.5" />
                  Syntax Errors ({mermaidErrors.length})
                </div>
                <div className="space-y-2">
                  {mermaidErrors.map((err, idx) => (
                    <div key={idx} className="text-[11px] font-mono text-red-600 bg-white/50 p-2 rounded border border-red-100">
                      {err.line && <span className="font-bold mr-2">Line {err.line}:</span>}
                      {err.message}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Preview Pane */}
        <div className="flex-1 flex flex-col bg-neutral-50/50 overflow-hidden relative">
          <div className="flex-1 overflow-hidden flex items-center justify-center p-8">
            {error ? (
              <div className="bg-red-50 border border-red-200 rounded-xl p-6 max-w-lg w-full flex flex-col items-center text-center">
                <div className="bg-red-100 p-3 rounded-full mb-4">
                  <AlertCircle className="w-6 h-6 text-red-600" />
                </div>
                <h3 className="text-red-800 font-semibold mb-2">Syntax Error</h3>
                <p className="text-red-600 text-sm font-mono bg-red-100/50 p-3 rounded-lg w-full text-left overflow-x-auto whitespace-pre-wrap">
                  {error}
                </p>
              </div>
            ) : (
              <TransformWrapper
                initialScale={1}
                minScale={0.1}
                maxScale={8}
                centerOnInit={true}
                wheel={{ step: 0.1 }}
              >
                {({ zoomIn, zoomOut, resetTransform }) => (
                  <div className="w-full h-full flex flex-col relative">
                    <div className="absolute top-0 right-0 z-10 flex gap-2">
                      <button
                        onClick={() => zoomIn()}
                        className="bg-white/80 backdrop-blur border border-neutral-200 p-2 rounded-lg text-neutral-500 hover:text-neutral-900 shadow-sm transition-all"
                        title="Zoom In"
                      >
                        <ZoomIn className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => zoomOut()}
                        className="bg-white/80 backdrop-blur border border-neutral-200 p-2 rounded-lg text-neutral-500 hover:text-neutral-900 shadow-sm transition-all"
                        title="Zoom Out"
                      >
                        <ZoomOut className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => resetTransform()}
                        className="bg-white/80 backdrop-blur border border-neutral-200 p-2 rounded-lg text-neutral-500 hover:text-neutral-900 shadow-sm transition-all"
                        title="Reset View"
                      >
                        <Maximize2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex-1 w-full h-full bg-white rounded-2xl shadow-sm border border-neutral-200 overflow-hidden cursor-grab active:cursor-grabbing">
                      <TransformComponent wrapperClass="!w-full !h-full" contentClass="!w-full !h-full flex items-start justify-center">
                        <div
                          ref={containerRef}
                          onClick={handleSvgClick}
                          className="w-full h-full flex flex-col items-center justify-start p-12 overflow-visible"
                          dangerouslySetInnerHTML={{ __html: svg }}
                        />
                      </TransformComponent>
                    </div>

                    {/* Floating Editor */}
                    {editingNode && (
                      <div
                        className="fixed z-50 bg-white rounded-lg shadow-xl border border-neutral-200 p-2 flex gap-2 animate-in fade-in zoom-in duration-200"
                        style={{
                          left: `${editingNode.x}px`,
                          top: `${editingNode.y}px`,
                          transform: 'translate(-50%, -120%)'
                        }}
                      >
                        <input
                          autoFocus
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleUpdateNodeText();
                            if (e.key === 'Escape') setEditingNode(null);
                          }}
                          className="px-3 py-1.5 bg-neutral-50 border border-neutral-200 rounded-md text-sm font-medium focus:ring-2 focus:ring-indigo-500 outline-none min-w-[150px]"
                        />
                        <button
                          onClick={handleUpdateNodeText}
                          className="bg-indigo-600 text-white p-1.5 rounded-md hover:bg-indigo-700 transition-colors"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setEditingNode(null)}
                          className="bg-neutral-100 text-neutral-500 p-1.5 rounded-md hover:bg-neutral-200 transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </TransformWrapper>
            )}
          </div>
        </div>
      </main>

      {/* AI Modal */}
      {showAiModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-6">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between bg-neutral-50">
              <div className="flex items-center gap-3">
                <div className="bg-emerald-100 p-2 rounded-lg text-emerald-600">
                  <Sparkles className="w-5 h-5" />
                </div>
                <h2 className="text-lg font-semibold text-neutral-900">AI Diagram Generator</h2>
              </div>
              <button
                onClick={() => setShowAiModal(false)}
                className="text-neutral-400 hover:text-neutral-600 transition-colors p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 flex-1 overflow-hidden flex flex-col gap-4">
              <div className="flex items-center gap-3 text-sm font-medium text-neutral-700">
                {isAnalyzing ? (
                  <RefreshCw className="w-4 h-4 animate-spin text-indigo-600" />
                ) : (
                  <Check className="w-4 h-4 text-emerald-600" />
                )}
                {aiStatus}
              </div>

              {!isAnalyzing && aiGeneratedCode && (
                <div className="flex-1 flex flex-col border border-neutral-200 rounded-xl overflow-hidden">
                  <div className="bg-neutral-100 px-4 py-2 border-b border-neutral-200 text-xs font-semibold text-neutral-500 uppercase tracking-wider">
                    Human-in-the-loop: Review & Edit
                  </div>
                  <div className="flex-1 overflow-auto bg-[#f5f2f0]">
                    <Editor
                      value={aiGeneratedCode}
                      onValueChange={code => setAiGeneratedCode(code)}
                      highlight={highlightCode}
                      padding={16}
                      className="font-mono text-[13px] leading-relaxed text-neutral-800 min-h-full"
                      style={{
                        fontFamily: '"JetBrains Mono", "Fira Code", monospace',
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-neutral-200 bg-neutral-50 flex justify-end gap-3">
              <button
                onClick={() => setShowAiModal(false)}
                className="px-4 py-2 text-sm font-medium text-neutral-600 hover:text-neutral-900 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={applyAiCode}
                disabled={isAnalyzing || !aiGeneratedCode}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white rounded-lg text-sm font-medium transition-colors shadow-sm flex items-center gap-2"
              >
                <Check className="w-4 h-4" />
                Apply to Canvas
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
