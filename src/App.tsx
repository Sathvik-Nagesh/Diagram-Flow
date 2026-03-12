import React, { useState, useEffect, useRef, useCallback } from 'react';
// Use global mermaid from CDN to avoid dynamic import issues in this environment
declare const mermaid: any;
import { Download, Copy, RefreshCw, FileCode2, LayoutTemplate, Maximize2, Check, AlertCircle, Image as ImageIcon, ZoomIn, ZoomOut, Move, Upload, Sparkles, X, AlignLeft, Shuffle, GitCommit } from 'lucide-react';
import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch';
import Editor from 'react-simple-code-editor';
import Prism from 'prismjs';
import 'prismjs/components/prism-core';
import 'prismjs/components/prism-clike';
import 'prismjs/components/prism-javascript';
import 'prismjs/themes/prism.css';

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
  const [code, setCode] = useState(() => localStorage.getItem('diagramCode') || DEFAULT_CODE);
  const [svg, setSvg] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem('diagramTheme') || 'default');
  const [activeTemplate, setActiveTemplate] = useState(() => localStorage.getItem('diagramTemplate') || 'ER Diagram');
  const [mermaidErrors, setMermaidErrors] = useState<{ line?: number, message: string, blockIndex?: number }[]>([]);
  const [editingNode, setEditingNode] = useState<{ id: string, text: string, x: number, y: number, rawId: string } | null>(null);
  const [editValue, setEditValue] = useState('');
  const [customPrimaryColor, setCustomPrimaryColor] = useState(() => localStorage.getItem('diagramPrimaryColor') || '#4f46e5');
  const [customTextColor, setCustomTextColor] = useState(() => localStorage.getItem('diagramTextColor') || '#ffffff');
  const containerRef = useRef<HTMLDivElement>(null);

  // Helper function to extract the real mermaid ID from the SVG element
  const extractMermaidId = (group: Element): string => {
    if (!group.id) return Math.random().toString(36).substr(2, 9);
    
    // Flowchart nodes usually look like "flowchart-A-123" where A is the real ID
    if (group.id.startsWith('flowchart-')) {
      const parts = group.id.split('-');
      if (parts.length > 2) return parts[1];
    }
    // Class diagrams
    if (group.id.startsWith('classId-')) {
      return group.id.replace('classId-', '');
    }
    // Fallback
    return group.id;
  };

  // Persistent Storage
  useEffect(() => {
    localStorage.setItem('diagramCode', code);
  }, [code]);
  useEffect(() => {
    localStorage.setItem('diagramTheme', theme);
  }, [theme]);
  useEffect(() => {
    localStorage.setItem('diagramTemplate', activeTemplate);
  }, [activeTemplate]);
  useEffect(() => {
    localStorage.setItem('diagramPrimaryColor', customPrimaryColor);
  }, [customPrimaryColor]);
  useEffect(() => {
    localStorage.setItem('diagramTextColor', customTextColor);
  }, [customTextColor]);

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
      const config: any = {
        theme: theme as any,
      };
      if (theme === 'base') {
        config.themeVariables = {
          primaryColor: customPrimaryColor,
          primaryBorderColor: customPrimaryColor,
          lineColor: customPrimaryColor,
          tertiaryColor: '#fff',
          primaryTextColor: customTextColor,
          nodeTextColor: customTextColor,
          textColor: customTextColor,
        };
      }
      mermaid.initialize(config);
    }
  }, [theme, customPrimaryColor, customTextColor]);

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

    // Use a broad selector for anything that looks like an interactive node
    let group = target.closest('.node, .actor, .entityBox, .entityLabel, g[id^="classId"], .stateGroup, .nodeLabel, g.class, g[id^="flowchart-"], .label');
    let text = '';

    if (group) {
      // Prioritize explicit text container classes, falling back to innerHTML's raw text
      const textNode = group.querySelector('foreignObject div, .nodeLabel, .label, text, tspan') || group;
      text = textNode.textContent?.trim() || group.textContent?.trim() || '';
    } else if (target.tagName.toLowerCase() === 'text' || target.tagName.toLowerCase() === 'tspan') {
      // If clicked absolutely on the text itself
      text = target.textContent?.trim() || '';
      group = target;
    }

    if (text && group) {
        setEditingNode({
          id: group.id || Math.random().toString(36).substr(2, 9),
          rawId: extractMermaidId(group),
          text: text,
          x: e.clientX,
          y: e.clientY
        });
        setEditValue(text);
        e.stopPropagation();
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
  }, [code, renderDiagram, theme, customPrimaryColor, customTextColor]);

  const highlightCode = (input: string) => {
    // Determine if we should use mermaid or javascript highlighting
    const isMarkdown = input.includes('```');
    let html = '';
    if (isMarkdown) {
      html = Prism.highlight(input, Prism.languages.javascript, 'javascript');
    } else {
      html = Prism.highlight(input, Prism.languages.mermaid || Prism.languages.javascript, 'mermaid');
    }

    if (mermaidErrors.length > 0) {
      const lines = html.split('\n');
      mermaidErrors.forEach(err => {
        if (err.line && err.line > 0 && err.line <= lines.length) {
          lines[err.line - 1] = `<span class="bg-red-500/20 border-b border-red-500 inline-block w-full">${lines[err.line - 1]}</span>`;
        }
      });
      html = lines.join('\n');
    }

    return html;
  };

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
        if (format === 'jpeg') {
          ctx.fillStyle = 'white';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        } else {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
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

  const handleFormatCode = () => {
    const lines = code.split('\n');
    let indentLevel = 0;
    const formatted = lines.map(line => {
      let t = line.trim();
      if (!t) return '';
      // Decrease first if needed
      if (t.startsWith('}') || t.startsWith('end')) {
         indentLevel = Math.max(0, indentLevel - 1);
      }
      const currentIndent = '    '.repeat(indentLevel);
      
      // Increase indent for next lines
      if (t.endsWith('{') || t === 'loop' || t === 'alt' || t === 'opt' || t === 'par' || t === 'rect' || t === 'subgraph' || !!t.match(/(?:^|\s)subgraph\b/)) {
         indentLevel++;
      }
      return currentIndent + t;
    }).filter((l, i, a) => !(l === '' && a[i-1] === '')).join('\n');
    setCode(formatted);
  };

  const handleChangeDirection = () => {
    let newCode = code;
    if (/(?:graph|flowchart)\s+(TD|TB)/.test(newCode)) {
      newCode = newCode.replace(/(graph|flowchart)\s+(TD|TB)/g, '$1 LR');
    } else if (/(?:graph|flowchart)\s+LR/.test(newCode)) {
      newCode = newCode.replace(/(graph|flowchart)\s+LR/g, '$1 RL');
    } else if (/(?:graph|flowchart)\s+RL/.test(newCode)) {
      newCode = newCode.replace(/(graph|flowchart)\s+RL/g, '$1 BT');
    } else if (/(?:graph|flowchart)\s+BT/.test(newCode)) {
      newCode = newCode.replace(/(graph|flowchart)\s+BT/g, '$1 TD');
    }
    setCode(newCode);
  };

  const handleShuffleLayout = () => {
    const lines = code.split('\n');
    const nodes: {line: string, index: number}[] = [];
    // Grab declarative lines without nesting to shuffle 
    lines.forEach((line, i) => {
      const t = line.trim();
      if (t.includes('-->') || t.includes('---') || t.includes('-.-') || t.includes('==>') || (t.includes('||--') || t.includes('}o--'))) {
        nodes.push({line, index: i});
      }
    });

    if (nodes.length > 1) {
      const shuffled = [...nodes].sort(() => Math.random() - 0.5);
      const newLines = [...lines];
      for (let i = 0; i < nodes.length; i++) {
        newLines[nodes[i].index] = shuffled[i].line;
      }
      setCode(newLines.join('\n'));
    }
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
          <select
            value={activeTemplate}
            onChange={(e) => {
              setActiveTemplate(e.target.value);
              setCode(TEMPLATES[e.target.value as keyof typeof TEMPLATES]);
            }}
            className="bg-neutral-100 border-none text-sm font-medium text-neutral-700 rounded-lg px-3 py-2 outline-none cursor-pointer"
          >
            {Object.keys(TEMPLATES).map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>

          <div className="h-6 w-px bg-neutral-200 mx-1"></div>

          <div className="flex items-center gap-2">
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value)}
              className="bg-neutral-100 border-none text-sm font-medium text-neutral-700 rounded-lg px-3 py-2 outline-none cursor-pointer"
            >
              <option value="default">Default Theme</option>
              <option value="neutral">Neutral</option>
              <option value="dark">Dark</option>
              <option value="forest">Forest</option>
              <option value="base">Custom Accent</option>
            </select>
            
            {theme === 'base' && (
              <div className="flex items-center gap-1 border border-neutral-200 bg-white rounded-lg p-[2px]">
                <input
                  type="color"
                  title="Global Node Color"
                  value={customPrimaryColor}
                  onChange={(e) => setCustomPrimaryColor(e.target.value)}
                  className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent p-0 flex shrink-0 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch]:rounded-md"
                />
                <input
                  type="color"
                  title="Global Text Color"
                  value={customTextColor}
                  onChange={(e) => setCustomTextColor(e.target.value)}
                  className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent p-0 flex shrink-0 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch]:rounded-md"
                />
              </div>
            )}
          </div>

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
              <span className="text-sm font-medium">Mermaid Code</span>
            </div>
            
            <div className="flex items-center gap-1">
              <button
                onClick={handleFormatCode}
                className="flex items-center gap-1 text-neutral-500 hover:text-indigo-600 hover:bg-neutral-200/50 transition-colors px-2 py-1.5 rounded-md text-xs font-medium"
                title="Format Code"
              >
                <AlignLeft className="w-3.5 h-3.5" />
                Format
              </button>
              <div className="w-px h-4 bg-neutral-200 mx-1"></div>
              <button
                onClick={handleChangeDirection}
                className="flex items-center gap-1 text-neutral-500 hover:text-indigo-600 hover:bg-neutral-200/50 transition-colors px-2 py-1.5 rounded-md text-xs font-medium"
                title="Change Direction (TD -> LR -> RL -> BT)"
              >
                <GitCommit className="w-3.5 h-3.5" />
                Direction
              </button>
              <div className="w-px h-4 bg-neutral-200 mx-1"></div>
              <button
                onClick={handleShuffleLayout}
                className="flex items-center gap-1 text-neutral-500 hover:text-indigo-600 hover:bg-neutral-200/50 transition-colors px-2 py-1.5 rounded-md text-xs font-medium"
                title="Shuffle/Rearrange Elements"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Shuffle
              </button>
              <div className="w-px h-4 bg-neutral-200 mx-1"></div>
              <button
                onClick={handleCopy}
                className="text-neutral-500 hover:text-neutral-700 transition-colors p-1.5 rounded-md hover:bg-neutral-200/50"
                title="Copy code"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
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
                          onDoubleClick={handleSvgClick}
                          className="w-full h-full flex flex-col items-center justify-start p-12 overflow-visible"
                          dangerouslySetInnerHTML={{ __html: svg }}
                        />
                      </TransformComponent>
                    </div>

                    {/* Minimap overlay */}
                    {svg && (
                      <div className="absolute bottom-4 right-4 w-48 h-32 bg-white rounded-lg shadow-lg border border-neutral-200 overflow-hidden pointer-events-none opacity-80 backdrop-blur">
                        <div 
                          className="w-full h-full flex items-center justify-center p-2"
                          style={{ transform: 'scale(0.15)', transformOrigin: 'center' }}
                          dangerouslySetInnerHTML={{ __html: svg }}
                        />
                      </div>
                    )}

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
                        
                        <div className="flex border-l border-neutral-200 pl-2 gap-2">
                          <input
                            type="color"
                            title="Node Background Color"
                            onChange={(e) => {
                              const color = e.target.value;
                              setCode(prev => prev + `\n  style ${editingNode.rawId} fill:${color},color:#ffffff`);
                            }}
                            className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0 flex shrink-0 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch]:rounded-md"
                          />
                          <input
                            type="color"
                            title="Node Font/Text Color"
                            defaultValue="#000000"
                            onChange={(e) => {
                              const color = e.target.value;
                              setCode(prev => prev + `\n  style ${editingNode.rawId} color:${color}`);
                            }}
                            className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0 flex shrink-0 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch]:rounded-md"
                          />
                        </div>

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
    </div>
  );
}
