"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { Mic, Paperclip, Type, Send, X, FileText, FileCode, Loader2 } from "lucide-react";
import { audioTones } from "@/utils/audioTones";

export interface StagedFile {
  id: string;
  file: File;
  name: string;
  size: number;
  type: string;
  previewUrl?: string;
  textData?: string;
}

export interface OrbInputWidgetProps {
  onSendMessage: (payload: {
    text: string;
    attachments: StagedFile[];
    isLongContent: boolean;
    combinedPrompt: string;
  }) => void;
  disabled?: boolean;
}

export function OrbInputWidget({ onSendMessage, disabled = false }: OrbInputWidgetProps) {
  const isIOS = typeof navigator !== "undefined" && /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
  const isAndroid = typeof navigator !== "undefined" && /Android/.test(navigator.userAgent);
  const isMobile = isIOS || isAndroid;

  const [isHovered, setIsHovered] = useState(false);
  const [isLockedOpen, setIsLockedOpen] = useState(false);
  const [showTextInput, setShowTextInput] = useState(false);
  const [text, setText] = useState("");
  const [attachments, setAttachments] = useState<StagedFile[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [sttError, setSttError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const widgetRef = useRef<HTMLDivElement>(null);

  const isOpen = isHovered || isLockedOpen || showTextInput;
  const isLongContent = text.length > 300 || text.includes("\n\n");

  // Handle Spacebar PTT
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === "Space" &&
        !isRecording &&
        !isTranscribing &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA" &&
        !showTextInput
      ) {
        e.preventDefault();
        startVoiceRecording();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space" && isRecording) {
        e.preventDefault();
        stopVoiceRecording();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [isRecording, isTranscribing, showTextInput]);

  // Click outside to close widget
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (widgetRef.current && !widgetRef.current.contains(e.target as Node)) {
        if (!text && attachments.length === 0) {
          setShowTextInput(false);
          setIsLockedOpen(false);
        }
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, [text, attachments]);

  const processFiles = useCallback((files: FileList | File[]) => {
    const newAttachments: StagedFile[] = [];
    Array.from(files).forEach((file) => {
      const id = `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const staged: StagedFile = {
        id,
        file,
        name: file.name,
        size: file.size,
        type: file.type,
      };

      if (file.type.startsWith("image/")) {
        staged.previewUrl = URL.createObjectURL(file);
      } else if (
        file.type === "text/plain" ||
        file.name.endsWith(".json") ||
        file.name.endsWith(".md") ||
        file.name.endsWith(".csv")
      ) {
        const reader = new FileReader();
        reader.onload = (e) => {
          staged.textData = e.target?.result as string;
        };
        reader.readAsText(file);
      }
      newAttachments.push(staged);
    });

    setAttachments((prev) => [...prev, ...newAttachments]);
    setShowTextInput(true);
    setIsLockedOpen(true);
  }, []);

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (e.clipboardData.files && e.clipboardData.files.length > 0) {
      e.preventDefault();
      processFiles(e.clipboardData.files);
    }
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const startVoiceRecording = async (e?: React.SyntheticEvent) => {
    if (e) e.preventDefault();
    if (isRecording || isTranscribing) return;

    try {
      setSttError(null);
      audioTones.playPttStart();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.start(100);
      setIsRecording(true);
      setRecordingDuration(0);

      timerRef.current = setInterval(() => {
        setRecordingDuration((prev) => prev + 1);
      }, 1000);

      // Web Speech API - Desktop only
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

      if (SpeechRecognition && !isMobile) {
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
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
          const fullText = (finalTranscript + " " + interimTranscript).replace(/\s+/g, " ").trim();
          if (fullText) {
            setText(fullText);
          }
        };
        recognition.start();
        (recorder as any)._speechRec = recognition;
      }
    } catch (err) {
      console.warn("Microphone access unavailable:", err);
    }
  };

  const stopVoiceRecording = (e?: React.SyntheticEvent) => {
    if (e) e.preventDefault();
    if (mediaRecorderRef.current && isRecording) {
      audioTones.playPttRelease();
      const recorder = mediaRecorderRef.current;
      const rec = recorder as any;
      if (rec._speechRec) {
        try {
          rec._speechRec.stop();
        } catch {}
      }

      if (isMobile) {
        setIsTranscribing(true);
        recorder.onstop = async () => {
          try {
            const usedMime = recorder.mimeType || "audio/webm";
            const ext = usedMime.includes("mp4") ? "mp4" : usedMime.includes("ogg") ? "ogg" : "webm";
            const audioBlob = new Blob(audioChunksRef.current, { type: usedMime });

            const formData = new FormData();
            formData.append("file", audioBlob, `recording.${ext}`);

            const response = await fetch("/stt/transcribe", {
              method: "POST",
              body: formData,
            });

            if (!response.ok) {
              const errJson = await response.json().catch(() => ({}));
              throw new Error(errJson.error || `Server error ${response.status}`);
            }

            const data = await response.json();
            if (data.text) {
              const transcribedText = data.text.trim();
              if (transcribedText) {
                let updatedText = "";
                setText((prev) => {
                  updatedText = prev ? `${prev} ${transcribedText}` : transcribedText;
                  return updatedText;
                });
                setIsTranscribing(false);
                handleSubmit(undefined, true, updatedText || transcribedText);
                return;
              }
            }
            setIsTranscribing(false);
            handleSubmit(undefined, true);
          } catch (err: any) {
            console.warn("Mobile STT transcription error:", err);
            setSttError(err.message || "Voice transcription failed.");
            setIsTranscribing(false);
            // Do NOT call handleSubmit on failure — let user retry or type manually
          }
        };

        recorder.stop();
        recorder.stream.getTracks().forEach((track) => track.stop());
        setIsRecording(false);
        if (timerRef.current) clearInterval(timerRef.current);
      } else {
        recorder.stop();
        recorder.stream.getTracks().forEach((track) => track.stop());
        setIsRecording(false);
        if (timerRef.current) clearInterval(timerRef.current);

        setTimeout(() => {
          handleSubmit(undefined, true);
        }, 300);
      }
    }
  };

  const handleSubmit = (e?: React.FormEvent, forceSubmit?: boolean, overrideText?: string) => {
    if (e) e.preventDefault();
    const currentText = overrideText !== undefined ? overrideText : text;
    if (!currentText.trim() && attachments.length === 0) return;

    audioTones.playProcessingStart();

    let combinedPrompt = currentText.trim();

    if (attachments.length > 0) {
      const fileSummaries = attachments
        .map((att, idx) => {
          let snippet = `[Attachment #${idx + 1}: ${att.name} (${(att.size / 1024).toFixed(
            1
          )} KB, type: ${att.type})]`;
          if (att.textData) {
            snippet += `\nFile Content:\n${att.textData}`;
          }
          return snippet;
        })
        .join("\n\n");

      combinedPrompt = `[STAGED ATTACHMENTS & REFERENCE MATERIAL]\n${fileSummaries}\n\n[USER INSTRUCTION]\n${
        currentText.trim() || "Analyze attached reference material."
      }`;
    }

    onSendMessage({
      text: currentText.trim(),
      attachments,
      isLongContent: currentText.length > 300 || currentText.includes("\n\n"),
      combinedPrompt,
    });

    setText("");
    setAttachments([]);
    setShowTextInput(false);
    setIsLockedOpen(false);
    setSttError(null);
  };

  const handleKeyDownTextarea = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const planetClasses =
    "absolute flex items-center justify-center w-11 h-11 rounded-full bg-zinc-900 border border-zinc-700/80 text-zinc-300 shadow-2xl transition-all duration-300 hover:bg-zinc-800 hover:text-white hover:scale-110 active:scale-95 z-20 cursor-pointer select-none touch-none";

  const textPlanetStyle = isOpen
    ? { transform: "translate(65px, -45px) scale(1)", opacity: 1 }
    : { transform: "translate(0px, 0px) scale(0.3)", opacity: 0, pointerEvents: "none" as const };

  const micPlanetStyle = isOpen
    ? { transform: "translate(85px, 15px) scale(1)", opacity: 1 }
    : { transform: "translate(0px, 0px) scale(0.3)", opacity: 0, pointerEvents: "none" as const };

  const filePlanetStyle = isOpen
    ? { transform: "translate(30px, -75px) scale(1)", opacity: 1 }
    : { transform: "translate(0px, 0px) scale(0.3)", opacity: 0, pointerEvents: "none" as const };

  return (
    <div
      ref={widgetRef}
      className="fixed bottom-8 left-8 z-[50] p-4 -m-4"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Expanded Text/File Input Panel */}
      <div
        className={`absolute bottom-full left-0 mb-4 bg-zinc-950/95 backdrop-blur-xl border border-zinc-800/90 rounded-2xl shadow-2xl transition-all duration-300 overflow-hidden ${
          showTextInput ? "w-80 opacity-100 translate-y-0" : "w-0 opacity-0 translate-y-4 pointer-events-none"
        }`}
      >
        <div className="p-3">
          {sttError && (
            <div className="flex items-center justify-between gap-2 px-2 py-1 mb-2 bg-red-950/80 border border-red-800/80 rounded-lg text-[11px] text-red-300">
              <span className="truncate">{sttError}</span>
              <button onClick={() => setSttError(null)} className="hover:text-white">
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          {attachments.length > 0 && (
            <div className="flex items-center gap-2 mb-3 pb-3 border-b border-zinc-800/80 overflow-x-auto">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="flex items-center gap-2 px-2 py-1 bg-zinc-900 rounded-lg text-[10px] text-zinc-300 border border-zinc-800 whitespace-nowrap"
                >
                  {att.type.includes("pdf") ? (
                    <FileText className="w-3 h-3 text-red-400" />
                  ) : (
                    <FileCode className="w-3 h-3 text-cyan-400" />
                  )}
                  <span className="max-w-[60px] truncate">{att.name}</span>
                  <button onClick={() => removeAttachment(att.id)} className="hover:text-white">
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="relative">
            <textarea
              autoFocus={showTextInput}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleKeyDownTextarea}
              onPaste={handlePaste}
              placeholder="Type a prompt or attach files..."
              className="w-full bg-transparent text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none resize-none min-h-[60px]"
            />
            <div className="flex justify-end pt-2">
              <button
                onClick={(e) => handleSubmit(e)}
                disabled={disabled || (!text.trim() && attachments.length === 0)}
                className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/40 hover:bg-amber-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Solar System Core */}
      <div className="relative w-14 h-14 select-none">
        {/* The Sun (Main small orb) */}
        <div 
          className="absolute inset-0 rounded-full bg-gradient-to-br from-[#1d4ed8] to-[#0f172a] shadow-[0_0_30px_rgba(29,78,216,0.4)] z-30 flex items-center justify-center cursor-pointer hover:shadow-[0_0_40px_rgba(29,78,216,0.6)] transition-all duration-300"
          onClick={() => {
            setIsLockedOpen((prev) => !prev);
            setShowTextInput((prev) => !prev);
          }}
        >
          <div className="w-8 h-8 rounded-full bg-gradient-to-tl from-[#3b82f6]/40 to-transparent blur-sm" />
          {isRecording && (
            <div className="absolute inset-0 rounded-full border-2 border-red-500 animate-ping opacity-60" />
          )}
          {isTranscribing && (
            <div className="absolute inset-0 rounded-full border-2 border-amber-400 animate-pulse opacity-80" />
          )}
        </div>

        {/* Orbiting Planets */}
        
        {/* Planet 1: Text Input */}
        <div
          style={textPlanetStyle}
          className={planetClasses}
          onClick={() => {
            setShowTextInput(true);
            setIsLockedOpen(true);
          }}
        >
          <Type className="w-4 h-4" />
        </div>

        {/* Planet 2: File Upload */}
        <div
          style={filePlanetStyle}
          className={planetClasses}
          onClick={() => fileInputRef.current?.click()}
        >
          <Paperclip className="w-4 h-4" />
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => e.target.files && processFiles(e.target.files)}
            multiple
            className="hidden"
          />
        </div>

        {/* Planet 3: Voice PTT (Desktop Mouse + Mobile Touch Support) */}
        <div
          style={micPlanetStyle}
          className={`${planetClasses} ${
            isRecording
              ? "bg-red-500 text-white border-red-400"
              : isTranscribing
              ? "bg-amber-500/80 text-white border-amber-400 animate-pulse"
              : ""
          }`}
          onMouseDown={startVoiceRecording}
          onMouseUp={stopVoiceRecording}
          onTouchStart={startVoiceRecording}
          onTouchEnd={stopVoiceRecording}
          onTouchCancel={stopVoiceRecording}
        >
          {isTranscribing ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Mic className={`w-4 h-4 ${isRecording ? "animate-pulse" : ""}`} />
          )}
        </div>
      </div>
    </div>
  );
}
