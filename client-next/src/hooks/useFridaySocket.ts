"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { OrbState } from "@/components/OrbVisualizer";
import { TaskStep } from "@/components/TaskChecklistPanel";
import { audioTones } from "@/utils/audioTones";

export interface UseFridaySocketReturn {
   orbState: OrbState;
   setOrbState: (state: OrbState) => void;
   isConnected: boolean;
   messages: { id: string; sender: "user" | "friday"; text: string; timestamp: string }[];
   activeTask: {
     taskId: number | string;
     title: string;
     steps: TaskStep[];
     elapsedSeconds: number;
     isOverrun: boolean;
   } | null;
   checkpointInfo: { actionType: string; description: string; taskId?: number | string; onConfirm: () => void; onCancel: () => void } | null;
   smartApproval: {
     taskId: number | string;
     title: string;
     steps: string[];
     summary: string;
     onConfirm: () => void;
     onCancel: () => void;
   } | null;
   sendTurn: (prompt: string) => void;
   cancelStream: () => void;
   dismissSmartApproval: () => void;
   audioLevel: number;
   liveTranscript: string;
   startListening: () => void;
   stopListening: () => void;
   toggleListening: () => void;
   isContinuousMode: boolean;
   toggleContinuousMode: () => void;
   proactiveBriefing: { id: string; headline: string; topic?: string } | null;
   dismissBriefing: () => void;
 }

export function useFridaySocket(): UseFridaySocketReturn {
  const [orbState, setOrbState] = useState<OrbState>("idle");
  const [isConnected, setIsConnected] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [isContinuousMode, setIsContinuousMode] = useState(false);
  const isContinuousModeRef = useRef(false);
  const [proactiveBriefing, setProactiveBriefing] = useState<{ id: string; headline: string; topic?: string } | null>(null);

  const toggleContinuousMode = useCallback(() => {
    setIsContinuousMode((prev) => {
      const next = !prev;
      isContinuousModeRef.current = next;
      return next;
    });
  }, []);

  const dismissBriefing = useCallback(() => {
    setProactiveBriefing(null);
  }, []);

  const [messages, setMessages] = useState<
    { id: string; sender: "user" | "friday"; text: string; timestamp: string }[]
  >([]);
  const [activeTask, setActiveTask] = useState<{
    taskId: number | string;
    title: string;
    steps: TaskStep[];
    elapsedSeconds: number;
    isOverrun: boolean;
  } | null>(null);

  const taskTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [checkpointInfo, setCheckpointInfo] = useState<{
    actionType: string;
    description: string;
    taskId?: number;
    onConfirm: () => void;
    onCancel: () => void;
  } | null>(null);

  // Smart approval flow for complex multi-step tasks
  const [smartApproval, setSmartApproval] = useState<{
    taskId: number | string;
    title: string;
    steps: string[];
    summary: string;
    onConfirm: () => void;
    onCancel: () => void;
  } | null>(null);
  const smartApprovalTimerRef = useRef<NodeJS.Timeout | null>(null);
  const smartApprovalActiveRef = useRef(false);

  // Stream cancellation flag
  const isStreamCancelledRef = useRef(false);

  const socketRef = useRef<WebSocket | null>(null);
  const currentReplyRef = useRef<string>("");

  // Audio Playback State
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioQueueRef = useRef<ArrayBuffer[]>([]);
  const isPlayingRef = useRef(false);
  const nextPlayTimeRef = useRef(0);
  const animationFrameRef = useRef<number>(0);

  // Active Source node tracking to allow immediate audio interruption
  const activeSourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  // Turn end packet flag tracking
  const hasEndedRef = useRef(false);

  // Phase 3: Proactive listening window state
  const PROACTIVE_LISTEN_WINDOW_MS = 6000;
  const proactiveWindowActiveRef = useRef(false);
  const proactiveWindowTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastMessageSourceRef = useRef<string | null>(null);

  // Initialize Audio Context on first interaction
  const initAudio = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      analyserRef.current = audioContextRef.current.createAnalyser();
      analyserRef.current.fftSize = 256;
      analyserRef.current.connect(audioContextRef.current.destination);
      updateAudioLevel();
    }
  };

  const updateAudioLevel = () => {
    if (analyserRef.current && isPlayingRef.current) {
      const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
      analyserRef.current.getByteFrequencyData(dataArray);
      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) {
        sum += dataArray[i];
      }
      const average = sum / dataArray.length;
      // Normalize to 0.0 - 1.0 range (max is 255)
      setAudioLevel(Math.min(1.0, average / 128.0));
    } else {
      setAudioLevel(0);
    }
    animationFrameRef.current = requestAnimationFrame(updateAudioLevel);
  };

  // Helper to stop current audio playback and clear audio queues
  const stopAudio = useCallback(() => {
    if (activeSourceNodeRef.current) {
      try {
        activeSourceNodeRef.current.stop();
      } catch (err) {
        // Source node might have already stopped
      }
      activeSourceNodeRef.current = null;
    }
    audioQueueRef.current = [];
    isPlayingRef.current = false;
    nextPlayTimeRef.current = 0;
    setAudioLevel(0);
  }, []);

  // Cancel the in-flight stream: stop audio, send cancel to backend, remove last user prompt
  const cancelStream = useCallback(() => {
    // Clear proactive window timer if active
    if (proactiveWindowTimerRef.current) {
      clearTimeout(proactiveWindowTimerRef.current);
      proactiveWindowTimerRef.current = null;
    }
    proactiveWindowActiveRef.current = false;

    isStreamCancelledRef.current = true;
    stopAudio();
    currentReplyRef.current = "";
    setOrbState("idle");

    // Remove last user message (the one that triggered the stream)
    setMessages((prev) => {
      const lastUserIdx = prev.length - 1;
      if (lastUserIdx >= 0 && prev[lastUserIdx].sender === "user") {
        return prev.slice(0, lastUserIdx);
      }
      return prev;
    });

    // Remove any partial friday message that was being streamed
    setMessages((prev) => {
      const lastFriIdx = prev.length - 1;
      if (lastFriIdx >= 0 && prev[lastFriIdx].sender === "friday") {
        return prev.slice(0, lastFriIdx);
      }
      return prev;
    });

    // Send cancel to backend
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: "cancel_stream" }));
    }

    // Reset cancellation flag after a short delay
    setTimeout(() => {
      isStreamCancelledRef.current = false;
    }, 100);
  }, [stopAudio]);

  // Phase 3: Start a timed listening window after a proactive notification finishes speaking
  function startProactiveListeningWindow(): void {
    // Guard: don't start if already in conversation or already in a proactive window
    if (orbState !== "idle") return;
    if (proactiveWindowActiveRef.current) return;

    proactiveWindowActiveRef.current = true;
    setOrbState("listening");

    // Auto-start listening to capture user voice
    startListening();

    // Set timer for the window — if user doesn't speak, stop and return to idle
    proactiveWindowTimerRef.current = setTimeout(() => {
      proactiveWindowTimerRef.current = null;

      if (proactiveWindowActiveRef.current) {
        proactiveWindowActiveRef.current = false;
        stopListening();
      }
    }, PROACTIVE_LISTEN_WINDOW_MS);
  }

  // Smart approval: summarize complex task, auto-listen for 5s for voice approval
  function startSmartApproval(task: {
    taskId: number | string;
    title: string;
    steps: string[];
    summary: string;
    onConfirm: () => void;
    onCancel: () => void;
  }): void {
    if (smartApprovalActiveRef.current) return;
    if (orbState !== "idle" && orbState !== "listening") return;

    smartApprovalActiveRef.current = true;
    setSmartApproval(task);
    setOrbState("listening");

    // Auto-start listening to capture user's approval/denial
    startListening();

    // 5-second auto-listen window — if no response, default to deny
    smartApprovalTimerRef.current = setTimeout(() => {
      smartApprovalTimerRef.current = null;
      if (smartApprovalActiveRef.current) {
        smartApprovalActiveRef.current = false;
        stopListening();
      }
    }, 5000);
  }

  function dismissSmartApproval(): void {
    if (smartApprovalTimerRef.current) {
      clearTimeout(smartApprovalTimerRef.current);
      smartApprovalTimerRef.current = null;
    }
    smartApprovalActiveRef.current = false;
    setSmartApproval(null);
  }

  const playNextAudioChunk = async () => {
    if (!audioContextRef.current || audioQueueRef.current.length === 0) {
      isPlayingRef.current = false;
      if (hasEndedRef.current) {
        setOrbState("idle");
        audioTones.playCompletionChime();
        hasEndedRef.current = false;
      }
      return;
    }
    
    isPlayingRef.current = true;
    const arrayBuffer = audioQueueRef.current.shift()!;
    
    try {
      const audioBuffer = await audioContextRef.current.decodeAudioData(arrayBuffer);
      const source = audioContextRef.current.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(analyserRef.current!);
      activeSourceNodeRef.current = source;
      
      const startTime = Math.max(audioContextRef.current.currentTime, nextPlayTimeRef.current);
      source.start(startTime);
      nextPlayTimeRef.current = startTime + audioBuffer.duration;

      // SIMULTANEOUS AUDIO-VISUAL TRIGGER: Orb turns green + Text reveals at exact moment speaker audio begins!
      setOrbState("talking");
      if (currentReplyRef.current) {
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.sender === "friday") {
            return [...prev.slice(0, -1), { ...last, text: currentReplyRef.current }];
          } else {
            return [
              ...prev,
              {
                id: Date.now().toString(),
                sender: "friday",
                text: currentReplyRef.current,
                timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
              },
            ];
          }
        });
      }
      
      source.onended = () => {
        if (activeSourceNodeRef.current === source) {
          activeSourceNodeRef.current = null;
        }
        
        if (audioQueueRef.current.length > 0) {
          playNextAudioChunk();
        } else {
          isPlayingRef.current = false;
          setOrbState("idle");
          audioTones.playCompletionChime();
          hasEndedRef.current = false;

          // Phase 3: Proactive listening window after proactive notification finishes
          if (lastMessageSourceRef.current === "proactive") {
            lastMessageSourceRef.current = null;
            startProactiveListeningWindow();
          }
          // Continuous Conversation Loop
          else if (isContinuousModeRef.current) {
            setTimeout(() => {
              startListening();
            }, 600);
          }
        }
      };
      
    } catch (err) {
      console.error("[Friday Audio] Failed to decode audio chunk:", err);
      playNextAudioChunk();
    }
  };

  useEffect(() => {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const host = window.location.host;
    const wsUrl = `${protocol}//${host}/ws`;

    console.log("[Friday WS] Connecting to:", wsUrl);
    const ws = new WebSocket(wsUrl);
    socketRef.current = ws;

    ws.onopen = () => {
      console.log("[Friday WS] Connected successfully.");
      setIsConnected(true);
    };

    ws.onclose = () => {
      console.log("[Friday WS] Connection closed.");
      setIsConnected(false);
      setOrbState("idle");
    };

    ws.onerror = (err) => {
      console.warn("[Friday WS] Error:", err);
      setIsConnected(false);
    };

    ws.onmessage = async (event) => {
      // Handle Binary Audio Blobs
      if (event.data instanceof Blob) {
         setOrbState("talking");
         initAudio();
         try {
            const arrayBuffer = await event.data.arrayBuffer();
            audioQueueRef.current.push(arrayBuffer);
            if (!isPlayingRef.current) {
               nextPlayTimeRef.current = audioContextRef.current?.currentTime || 0;
               playNextAudioChunk();
            }
         } catch (err) {
            console.error("[Friday Audio] Failed to read blob array buffer:", err);
         }
         return;
      }

      // Handle JSON text payloads
      try {
        const msg = JSON.parse(event.data);
        console.log("[Friday WS Msg]", msg.type, msg);

        if (msg.type === "open_url" && msg.url) {
          console.log("[Friday WS Open URL]", msg.url);
          window.open(msg.url, msg.target || "_blank");
        } else if (msg.type === "ack") {
          const ackText = msg.ack || msg.text || "";
          setOrbState("processing");
          audioTones.playProcessingStart();
          currentReplyRef.current = ackText;
        } else if (msg.type === "followup") {
          const followText = msg.text || "";
          if (followText) {
            setMessages((prev) => [
              ...prev,
              {
                id: Date.now().toString(),
                sender: "friday",
                text: followText,
                timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
              },
            ]);
          }
} else if (msg.type === "token") {
           if (msg.source === "proactive") {
             lastMessageSourceRef.current = "proactive";
           }
           currentReplyRef.current += msg.text;
          setMessages((prev) => {
            const last = prev[prev.length - 1];
            if (last && last.sender === "friday") {
              return [...prev.slice(0, -1), { ...last, text: currentReplyRef.current }];
            } else {
              return [
                ...prev,
                {
                  id: Date.now().toString(),
                  sender: "friday",
                  text: currentReplyRef.current,
                  timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
                },
              ];
            }
          });
        } else if (msg.type === "audio") {
          initAudio();
          if (msg.audio) {
            audioQueueRef.current.push(msg.audio);
            if (!isPlayingRef.current) {
              nextPlayTimeRef.current = audioContextRef.current?.currentTime || 0;
              playNextAudioChunk();
            }
          }
} else if (msg.type === "task_created") {
           if (taskTimerRef.current) clearInterval(taskTimerRef.current);
           const taskPayload = msg.task || msg;
           const initialSteps: TaskStep[] = msg.checklist || taskPayload.checklist || [
             { step_id: 1, title: "Analyze Requirements", status: "completed" },
             { step_id: 2, title: "Perform Background Execution", status: "in_progress" },
             { step_id: 3, title: "Synthesize Results", status: "pending" },
           ];
           const taskId = msg.task_id || taskPayload.task_id || taskPayload.id || Date.now();
           const taskTitle = msg.title || taskPayload.title || "Background Task";
           const stepTitles = initialSteps.map((s) => s.title);
           const isPlanTask = initialSteps.length > 1;

           setActiveTask({
             taskId,
             title: taskTitle,
             steps: initialSteps,
             elapsedSeconds: 0,
             isOverrun: false,
           });

           // Smart approval for complex multi-step plan tasks
           if (isPlanTask) {
             startSmartApproval({
               taskId,
               title: taskTitle,
               steps: stepTitles,
               summary: `I can break this into ${stepTitles.length} steps: ${stepTitles.join(", ")}. Approve to proceed?`,
               onConfirm: () => {
                 ws.send(JSON.stringify({ type: "checkpoint_response", action: "confirm", task_id: taskId }));
                 setOrbState("processing");
               },
               onCancel: () => {
                 ws.send(JSON.stringify({ type: "checkpoint_response", action: "cancel", task_id: taskId }));
                 setActiveTask(null);
                 setOrbState("idle");
               },
             });
           }

           taskTimerRef.current = setInterval(() => {
             setActiveTask((prev) => {
               if (!prev) return null;
               const nextSec = prev.elapsedSeconds + 1;
               return {
                 ...prev,
                 elapsedSeconds: nextSec,
                 isOverrun: nextSec >= 10,
               };
             });
           }, 1000);
        } else if (msg.type === "task_status") {
          if (msg.checklist) {
            setActiveTask((prev) => (prev ? { ...prev, steps: msg.checklist } : null));
          }
        } else if (msg.type === "checkpoint") {
          setOrbState("awaiting_confirmation");
          const cpTaskId = msg.task_id;
          setCheckpointInfo({
            actionType: msg.action_type || "external_irreversible",
            description: msg.description || "Action requires checkpoint approval before sending.",
            taskId: cpTaskId,
            onConfirm: () => {
              ws.send(JSON.stringify({ type: "checkpoint_response", action: "confirm", task_id: cpTaskId }));
              setCheckpointInfo(null);
              setOrbState("processing");
            },
            onCancel: () => {
              ws.send(JSON.stringify({ type: "checkpoint_response", action: "cancel", task_id: cpTaskId }));
              setCheckpointInfo(null);
              setOrbState("idle");
            },
          });
        } else if (msg.type === "end") {
          hasEndedRef.current = true;
          // If we have queued audio, wait for it to finish before returning to idle
          if (audioQueueRef.current.length === 0 && !isPlayingRef.current) {
             setOrbState("idle");
             audioTones.playCompletionChime();
             hasEndedRef.current = false;
          }
          if (taskTimerRef.current) clearInterval(taskTimerRef.current);
        } else if (msg.type === "briefing") {
          setProactiveBriefing({
            id: msg.id || Date.now().toString(),
            headline: msg.headline || msg.text || "Background Update",
            topic: msg.topic || msg.headline,
          });
        } else if (msg.type === "latency_summary") {
           console.log("[Friday Latency]", msg);
         } else if (msg.type === "error") {
          setOrbState("idle");
          setMessages((prev) => [
            ...prev,
            {
              id: Date.now().toString(),
              sender: "friday",
              text: `[Error] ${msg.message || "An engine error occurred."}`,
              timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            },
          ]);
        }
      } catch (err) {
        // Raw text token handling
        currentReplyRef.current += event.data;
      }
    };

    return () => {
      ws.close();
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      if (audioContextRef.current) audioContextRef.current.close();
      if (proactiveWindowTimerRef.current) clearTimeout(proactiveWindowTimerRef.current);
    };
  }, []);

  // Special command handler - immediate stop/pause/mute
  const handleSpecialCommand = useCallback((command: string) => {
    console.log("[Special Command]", command);
    
    // Immediately stop all audio
    stopAudio();
    hasEndedRef.current = false;
    
    // Clear all timers
    if (proactiveWindowTimerRef.current) {
      clearTimeout(proactiveWindowTimerRef.current);
      proactiveWindowTimerRef.current = null;
    }
    proactiveWindowActiveRef.current = false;
    
    if (smartApprovalTimerRef.current) {
      clearTimeout(smartApprovalTimerRef.current);
      smartApprovalTimerRef.current = null;
    }
    smartApprovalActiveRef.current = false;
    setSmartApproval(null);
    
    if (taskTimerRef.current) {
      clearInterval(taskTimerRef.current);
      taskTimerRef.current = null;
    }
    
    // Stop any active listening
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current) {
      try { mediaRecorderRef.current.stop(); } catch {}
      mediaRecorderRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }
    
    // Reset all state to idle
    setOrbState("idle");
    setLiveTranscript("");
    liveTranscriptRef.current = "";
    setSmartApproval(null);
    setCheckpointInfo(null);
    setProactiveBriefing(null);
    setActiveTask(null);
    
    // Send cancel to backend if connected
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: "cancel_stream" }));
    }
    
    // Play stop tone
    audioTones.playPttRelease();
  }, [stopAudio]);

  const sendTurn = useCallback(
    (prompt: string) => {
      if (!prompt.trim()) return;

      // Check for special commands - immediate stop/pause/mute
      const specialCommands = ["pause", "stop", "mute"];
      const normalizedPrompt = prompt.trim().toLowerCase();
      if (specialCommands.includes(normalizedPrompt)) {
        handleSpecialCommand(normalizedPrompt);
        return;
      }

      // Clear proactive window timer if active
      if (proactiveWindowTimerRef.current) {
        clearTimeout(proactiveWindowTimerRef.current);
        proactiveWindowTimerRef.current = null;
      }
      proactiveWindowActiveRef.current = false;

      // Dismiss smart approval if active
      if (smartApprovalTimerRef.current) {
        clearTimeout(smartApprovalTimerRef.current);
        smartApprovalTimerRef.current = null;
      }
      smartApprovalActiveRef.current = false;
      setSmartApproval(null);

      // Unlock context & interrupt any active audio
      initAudio(); 
      stopAudio();
      hasEndedRef.current = false;

      // Add User Message to thread
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now().toString(),
          sender: "user",
          text: prompt,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);

      currentReplyRef.current = "";
      setOrbState("processing");

      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.send(JSON.stringify({ prompt }));
      } else {
        // Fallback REST call if WS disconnected
        fetch("/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt }),
        })
          .then((r) => r.json())
          .then((data) => {
            setOrbState("idle");
            setMessages((prev) => [
              ...prev,
              {
                id: (Date.now() + 1).toString(),
                sender: "friday",
                text: data.reply || data.ack || "Request processed.",
                timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
              },
            ]);
          })
          .catch(() => setOrbState("idle"));
      }
    },
    [stopAudio]
  );

  const [liveTranscript, setLiveTranscript] = useState("");
  const liveTranscriptRef = useRef<string>("");
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const isTransitioningRef = useRef<boolean>(false);

  const startListening = useCallback(async () => {
    if (typeof window === "undefined") return;
    if (isTransitioningRef.current) return;
    isTransitioningRef.current = true;
    setTimeout(() => { isTransitioningRef.current = false; }, 350);
    
    // Unlock context & interrupt active playback
    initAudio();
    stopAudio();
    hasEndedRef.current = false;

    audioTones.playPttStart();
    setOrbState("listening");
    setLiveTranscript("");
    liveTranscriptRef.current = "";

    const isIOS = typeof navigator !== "undefined" && /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
    const isAndroid = typeof navigator !== "undefined" && /Android/.test(navigator.userAgent);
    const isMobile = isIOS || isAndroid;

    const getSupportedMimeType = (): string => {
      if (typeof MediaRecorder === "undefined") return "";
      const types = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/aac",
        "audio/ogg",
        "audio/wav"
      ];
      for (const t of types) {
        if (MediaRecorder.isTypeSupported(t)) return t;
      }
      return "";
    };

    if (isMobile) {
      // ON MOBILE: Always use MediaRecorder + Groq Whisper API (/stt/transcribe)
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        audioChunksRef.current = [];
        
        const mimeType = getSupportedMimeType();
        const options: MediaRecorderOptions = mimeType ? { mimeType } : {};
        const recorder = new MediaRecorder(stream, options);
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
        };

        recorder.start(100);
      } catch (err) {
        console.warn("[MediaRecorder failed to start on mobile]:", err);
        setOrbState("idle");
      }
    } else {
      // ON DESKTOP: Use Web Speech API with deduplicated isFinal/interim logic, or MediaRecorder fallback
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

      if (SpeechRecognition) {
        try {
          const recognition = new SpeechRecognition();
          recognition.continuous = true;
          recognition.interimResults = true;
          recognition.lang = "en-US";

          recognition.onresult = (event: any) => {
            let finalTranscript = "";
            let interimTranscript = "";

            for (let i = 0; i < event.results.length; i++) {
              const res = event.results[i];
              if (res.isFinal) {
                finalTranscript += res[0].transcript;
              } else {
                interimTranscript += res[0].transcript;
              }
            }
            const currentText = (finalTranscript + " " + interimTranscript).replace(/\s+/g, " ").trim();
            liveTranscriptRef.current = currentText;
            setLiveTranscript(currentText);
          };

          recognition.onerror = (err: any) => {
            console.warn("[SpeechRecognition error]:", err);
            if (err.error !== "no-speech") {
              setOrbState("idle");
            }
          };

          recognition.onend = () => {
            if (recognitionRef.current === recognition) {
              recognitionRef.current = null;
            }
          };

          recognition.start();
          recognitionRef.current = recognition;
        } catch (err) {
          console.warn("[SpeechRecognition failed to start on desktop]:", err);
          setOrbState("idle");
        }
      } else {
        // Desktop fallback to MediaRecorder + Groq STT
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          mediaStreamRef.current = stream;
          audioChunksRef.current = [];
          const recorder = new MediaRecorder(stream);
          mediaRecorderRef.current = recorder;

          recorder.ondataavailable = (ev) => {
            if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
          };

          recorder.start(100);
        } catch (err) {
          console.warn("[MediaRecorder fallback failed on desktop]:", err);
          setOrbState("idle");
        }
      }
    }
  }, [stopAudio]);

  const stopListening = useCallback(() => {
    // Clear proactive window timer if active
    if (proactiveWindowTimerRef.current) {
      clearTimeout(proactiveWindowTimerRef.current);
      proactiveWindowTimerRef.current = null;
    }
    proactiveWindowActiveRef.current = false;

    if (isTransitioningRef.current) return;
    isTransitioningRef.current = true;
    setTimeout(() => { isTransitioningRef.current = false; }, 350);

    audioTones.playPttRelease();

    // Smart approval: check for approval/denial keywords
    const checkApprovalKeywords = (text: string): boolean => {
      if (!smartApprovalActiveRef.current) return false;
      const lower = text.toLowerCase().trim();
      const approvalWords = ["yes", "confirm", "go ahead", "do it", "approved", "approve", "proceed", "okay", "ok", "sure", "yeah", "yep", "true"];
      const denialWords = ["no", "cancel", "stop", "reject", "deny", "don't", "never", "wrong", "abort"];
      if (denialWords.some((w) => lower.includes(w))) {
        smartApprovalActiveRef.current = false;
        if (smartApprovalTimerRef.current) {
          clearTimeout(smartApprovalTimerRef.current);
          smartApprovalTimerRef.current = null;
        }
        const onCancel = smartApproval?.onCancel;
        if (onCancel) onCancel();
        setSmartApproval(null);
        setOrbState("idle");
        return true;
      }
      if (approvalWords.some((w) => lower.includes(w))) {
        smartApprovalActiveRef.current = false;
        if (smartApprovalTimerRef.current) {
          clearTimeout(smartApprovalTimerRef.current);
          smartApprovalTimerRef.current = null;
        }
        const onConfirm = smartApproval?.onConfirm;
        if (onConfirm) onConfirm();
        setSmartApproval(null);
        setOrbState("processing");
        return true;
      }
      return false;
    };

    // 1. If Web Speech API recognition was active (Desktop)
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;

      const finalText = liveTranscriptRef.current || liveTranscript;
      if (finalText.trim()) {
        if (checkApprovalKeywords(finalText)) return;
        sendTurn(finalText.trim());
      } else {
        setOrbState("idle");
      }
      setLiveTranscript("");
      liveTranscriptRef.current = "";
      return;
    }

    // 2. If MediaRecorder was active (Mobile or Desktop Fallback)
    if (mediaRecorderRef.current) {
      const recorder = mediaRecorderRef.current;
      mediaRecorderRef.current = null;

      setOrbState("processing");

      recorder.onstop = async () => {
        try {
          const usedMime = recorder.mimeType || "audio/webm";
          const ext = usedMime.includes("mp4") ? "mp4" : usedMime.includes("ogg") ? "ogg" : "webm";
          const audioBlob = new Blob(audioChunksRef.current, { type: usedMime });

          if (mediaStreamRef.current) {
            mediaStreamRef.current.getTracks().forEach((track) => track.stop());
            mediaStreamRef.current = null;
          }

          if (audioBlob.size < 500) {
            setOrbState("idle");
            return;
          }

          const formData = new FormData();
          formData.append("file", audioBlob, `recording.${ext}`);

          const response = await fetch("/stt/transcribe", {
            method: "POST",
            body: formData,
          });

          if (!response.ok) {
            const errJson = await response.json().catch(() => ({}));
            throw new Error(errJson.error || `STT Error ${response.status}`);
          }

          const data = await response.json();
          const transcribedText = (data.text || "").trim();

if (transcribedText) {
             if (checkApprovalKeywords(transcribedText)) return;
             setLiveTranscript(transcribedText);
             liveTranscriptRef.current = transcribedText;
             sendTurn(transcribedText);
           } else {
            setOrbState("idle");
          }
        } catch (err) {
          console.warn("[Mobile/Groq STT error]:", err);
          setOrbState("idle");
        }
      };

      try {
        recorder.stop();
      } catch (err) {
        console.warn("[MediaRecorder stop error]:", err);
        setOrbState("idle");
      }
      return;
    }

    setOrbState("idle");
  }, [sendTurn, liveTranscript]);

  const toggleListening = useCallback(() => {
    if (isTransitioningRef.current) return;
    if (orbState === "listening") {
      stopListening();
    } else if (orbState === "processing" || orbState === "talking") {
      // Cancel the in-flight stream instead of switching to listening
      cancelStream();
    } else {
      startListening();
    }
  }, [orbState, startListening, stopListening, cancelStream]);

return {
     orbState,
     setOrbState,
     isConnected,
     messages,
     activeTask,
     checkpointInfo,
     smartApproval,
     sendTurn,
     cancelStream,
     dismissSmartApproval,
     audioLevel,
     liveTranscript,
     startListening,
     stopListening,
     toggleListening,
     isContinuousMode,
     toggleContinuousMode,
     proactiveBriefing,
     dismissBriefing,
   };
}
