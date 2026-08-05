const fs = require('fs');
const path = 'C:\\Users\\USER\\Documents\\Builds\\friday\\client-next\\src\\components\\views\\DashboardView.tsx';
let content = fs.readFileSync(path, 'utf8');

// Add thinkingText state after displayedText state
const old1 = '  const [displayedText, setDisplayedText] = useState("");\n  targetTextRef = useRef("");';
const new1 = '  const [displayedText, setDisplayedText] = useState("");\n  const [thinkingText, setThinkingText] = useState("Thinking...");\n  targetTextRef = useRef("");';

if (content.includes(old1)) {
  content = content.replace(old1, new1, 1);
  console.log('State addition successful');
} else {
  console.log('State addition FAILED');
}

// Add thinkingText cycling useEffect after the status text useEffect
const old2 = '  // Dynamic status text using ElevenLabs style names\n  useEffect(() => {\n    if (orbState === "idle") setStatusText("IDLE");\n    else if (orbState === "listening") setStatusText("LISTENING");\n    else if (orbState === "processing") setStatusText("THINKING");\n    else if (orbState === "talking") setStatusText("SPEAKING");\n    else if (orbState === "awaiting_confirmation") setStatusText("AWAITING CONFIRMATION");\n  }, [orbState]);';

const new2 = '  // Dynamic status text using ElevenLabs style names\n  useEffect(() => {\n    if (orbState === "idle") setStatusText("IDLE");\n    else if (orbState === "listening") setStatusText("LISTENING");\n    else if (orbState === "processing") setStatusText("THINKING");\n    else if (orbState === "talking") setStatusText("SPEAKING");\n    else if (orbState === "awaiting_confirmation") setStatusText("AWAITING CONFIRMATION");\n  }, [orbState]);\n\n  // Cycle thinking text during processing\n  useEffect(() => {\n    if (orbState !== "processing") return;\n    const messages = ["Thinking...", "Searching the web...", "Analyzing...", "Processing..."];\n    let idx = 0;\n    setThinkingText(messages[0]);\n    const interval = setInterval(() => {\n      idx = (idx + 1) % messages.length;\n      setThinkingText(messages[idx]);\n    }, 2000);\n    return () => clearInterval(interval);\n  }, [orbState]);';

if (content.includes(old2)) {
  content = content.replace(old2, new2, 1);
  console.log('Cycling effect addition successful');
} else {
  console.log('Cycling effect addition FAILED');
}

fs.writeFileSync(path, content);
console.log('File saved');