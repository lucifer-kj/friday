"use client";

import { useState, useEffect, useRef } from "react";

export interface AudioDevice {
  deviceId: string;
  label: string;
  kind: "audioinput" | "audiooutput";
}

export interface VoiceOption {
  id: string;
  name: string;
  lang: string;
  quality: string;
}

const DEFAULT_PIPER_VOICES: VoiceOption[] = [
  { id: "en_US-lessac-medium", name: "Piper Lessac (US English - Medium)", lang: "en-US", quality: "Medium" },
  { id: "en_US-amy-medium", name: "Piper Amy (US English - Medium)", lang: "en-US", quality: "Medium" },
  { id: "en_GB-alan-medium", name: "Piper Alan (UK English - Medium)", lang: "en-GB", quality: "Medium" },
  { id: "de_DE-thorsten-high", name: "Piper Thorsten (German - High)", lang: "de-DE", quality: "High" },
  { id: "fr_FR-siwis-medium", name: "Piper Siwis (French - Medium)", lang: "fr-FR", quality: "Medium" }
];

export function VoiceLabView() {
  // Input / Output Devices
  const [inputDevices, setInputDevices] = useState<AudioDevice[]>([]);
  const [outputDevices, setOutputDevices] = useState<AudioDevice[]>([]);
  const [selectedInput, setSelectedInput] = useState<string>("");
  const [selectedOutput, setSelectedOutput] = useState<string>("");

  // Piper TTS Synth State
  const [selectedVoice, setSelectedVoice] = useState<string>(DEFAULT_PIPER_VOICES[0].id);
  const [ttsText, setTtsText] = useState<string>("System voice engine operational. All signal paths verified.");
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const [speechPitch, setSpeechPitch] = useState<number>(1.0);
  const [isSynthesizing, setIsSynthesizing] = useState<boolean>(false);
  const [synthStatus, setSynthStatus] = useState<string>("IDLE");

  // Gain & Volume Toggles
  const [micGain, setMicGain] = useState<number>(80);
  const [micMuted, setMicMuted] = useState<boolean>(false);
  const [outputVolume, setOutputVolume] = useState<number>(100);
  const [outputMuted, setOutputMuted] = useState<boolean>(false);

  // Audio Buffer Size & Latency
  const [bufferSize, setBufferSize] = useState<number>(512);

  // Live Meter Visualizer
  const [inputLevel, setInputLevel] = useState<number>(0);
  const [outputLevel, setOutputLevel] = useState<number>(0);
  const animFrameRef = useRef<number | null>(null);

  // Load Available Media Devices
  const refreshDevices = async () => {
    try {
      if (typeof window !== "undefined" && navigator?.mediaDevices?.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const inputs = devices
          .filter((d) => d.kind === "audioinput")
          .map((d, i) => ({
            deviceId: d.deviceId || `input-default-${i}`,
            label: d.label || `Audio Input ${i + 1} (${d.deviceId ? d.deviceId.slice(0, 8) : "Default"})`,
            kind: "audioinput" as const,
          }));

        const outputs = devices
          .filter((d) => d.kind === "audiooutput")
          .map((d, i) => ({
            deviceId: d.deviceId || `output-default-${i}`,
            label: d.label || `Audio Output ${i + 1} (${d.deviceId ? d.deviceId.slice(0, 8) : "Default"})`,
            kind: "audiooutput" as const,
          }));

        setInputDevices(
          inputs.length > 0
            ? inputs
            : [
                { deviceId: "default-mic", label: "System Default Microphone", kind: "audioinput" },
                { deviceId: "usb-mic-1", label: "Studio USB Condenser Mic", kind: "audioinput" },
              ]
        );

        setOutputDevices(
          outputs.length > 0
            ? outputs
            : [
                { deviceId: "default-spk", label: "System Default Audio Output", kind: "audiooutput" },
                { deviceId: "headphones-1", label: "Monitor Headphones (High-Res)", kind: "audiooutput" },
              ]
        );

        if (inputs.length > 0 && !selectedInput) setSelectedInput(inputs[0].deviceId);
        if (outputs.length > 0 && !selectedOutput) setSelectedOutput(outputs[0].deviceId);
      } else {
        // Fallback simulated list
        setInputDevices([
          { deviceId: "default-mic", label: "System Default Microphone", kind: "audioinput" },
          { deviceId: "usb-mic-1", label: "Studio USB Condenser Mic", kind: "audioinput" },
        ]);
        setOutputDevices([
          { deviceId: "default-spk", label: "System Default Audio Output", kind: "audiooutput" },
          { deviceId: "headphones-1", label: "Monitor Headphones (High-Res)", kind: "audiooutput" },
        ]);
      }
    } catch (e) {
      console.warn("Could not enumerate audio devices", e);
    }
  };

  useEffect(() => {
    refreshDevices();
  }, []);

  // Live Meter Simulation & Audio Monitor Loop
  useEffect(() => {
    let phase = 0;
    const updateMeter = () => {
      phase += 0.05;
      if (micMuted) {
        setInputLevel(0);
      } else {
        const baseMic = (micGain / 100) * 40;
        const noise = Math.sin(phase) * 15 + Math.random() * 10;
        setInputLevel(Math.max(0, Math.min(100, baseMic + noise)));
      }

      if (outputMuted || synthStatus === "IDLE") {
        setOutputLevel(0);
      } else {
        const baseOut = (outputVolume / 100) * 65;
        const noiseOut = Math.cos(phase * 1.5) * 20 + Math.random() * 15;
        setOutputLevel(Math.max(0, Math.min(100, baseOut + noiseOut)));
      }

      animFrameRef.current = requestAnimationFrame(updateMeter);
    };

    animFrameRef.current = requestAnimationFrame(updateMeter);
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [micMuted, micGain, outputMuted, outputVolume, synthStatus]);

  // Piper TTS Synthesis Trigger
  const handleSynthesize = () => {
    if (!ttsText.trim()) return;

    setIsSynthesizing(true);
    setSynthStatus("SYNTHESIZING");

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(ttsText);
      utterance.rate = speechRate;
      utterance.pitch = speechPitch;

      utterance.onstart = () => {
        setSynthStatus("PLAYING");
      };

      utterance.onend = () => {
        setIsSynthesizing(false);
        setSynthStatus("IDLE");
      };

      utterance.onerror = () => {
        setIsSynthesizing(false);
        setSynthStatus("ERROR");
      };

      window.speechSynthesis.speak(utterance);
    } else {
      // Fallback timer if SpeechSynthesis API is unavailable
      setTimeout(() => {
        setSynthStatus("PLAYING");
        setTimeout(() => {
          setIsSynthesizing(false);
          setSynthStatus("IDLE");
        }, 3000);
      }, 800);
    }
  };

  // Latency calculation based on 48kHz sample rate
  const calculatedLatencyMs = ((bufferSize / 48000) * 1000).toFixed(2);

  return (
    <div className="w-full max-w-5xl mx-auto p-6 md:p-12 font-sans bg-[#f5f5f5] text-[#0c0a09] space-y-8">
      {/* Header Section */}
      <div className="border-b border-[#e7e5e4] pb-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-widest text-[#777169] font-semibold mb-2">
              Voice Lab // Diagnostics
            </div>
            <h1 className="text-4xl font-serif font-light text-[#0c0a09] tracking-tight">
              Audio Synthesis & Routing
            </h1>
          </div>
          <div className="text-left md:text-right text-xs text-[#777169] font-semibold space-y-0.5">
            <div>DSP STATUS: <span className="text-[#0c0a09] font-bold">{synthStatus}</span></div>
            <div>SAMPLE RATE: <span className="text-[#0c0a09]">48000 HZ</span></div>
          </div>
        </div>
      </div>

      {/* Grid Layout: I/O Hardware & Gain Meter */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Section: Audio Input / Output Hardware */}
        <div className="p-6 bg-white border border-[#e7e5e4] rounded-xl space-y-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-[#e7e5e4] pb-3">
            <span className="text-xs font-semibold text-[#0c0a09] uppercase tracking-wider">[ Audio I/O Routing ]</span>
            <button
              onClick={refreshDevices}
              className="text-xs font-semibold text-[#0c0a09] hover:underline uppercase tracking-wider"
            >
              Refresh Devices
            </button>
          </div>

          {/* Audio Input Selector */}
          <div className="space-y-2">
            <label className="text-xs text-[#777169] uppercase font-semibold block">Audio Input Device (Mic)</label>
            <select
              value={selectedInput}
              onChange={(e) => setSelectedInput(e.target.value)}
              className="w-full text-sm bg-[#fafafa] border border-[#e7e5e4] rounded-lg text-[#0c0a09] p-3 focus:outline-none focus:border-[#292524] transition-all"
            >
              {inputDevices.length === 0 ? (
                <option value="">NO INPUT DEVICES DETECTED</option>
              ) : (
                inputDevices.map((dev) => (
                  <option key={dev.deviceId} value={dev.deviceId}>
                    {dev.label}
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Audio Output Selector */}
          <div className="space-y-2">
            <label className="text-xs text-[#777169] uppercase font-semibold block">Audio Output Device (Speaker)</label>
            <select
              value={selectedOutput}
              onChange={(e) => setSelectedOutput(e.target.value)}
              className="w-full text-sm bg-[#fafafa] border border-[#e7e5e4] rounded-lg text-[#0c0a09] p-3 focus:outline-none focus:border-[#292524] transition-all"
            >
              {outputDevices.length === 0 ? (
                <option value="">NO OUTPUT DEVICES DETECTED</option>
              ) : (
                outputDevices.map((dev) => (
                  <option key={dev.deviceId} value={dev.deviceId}>
                    {dev.label}
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Buffer Size & Latency Settings */}
          <div className="pt-3 border-t border-[#e7e5e4] space-y-3">
            <div className="flex justify-between items-center text-xs font-semibold text-[#777169]">
              <span className="uppercase">AUDIO BUFFER SIZE</span>
              <span className="text-[#0c0a09] font-bold">{bufferSize} SAMPLES ({calculatedLatencyMs} ms)</span>
            </div>
            <input
              type="range"
              min="128"
              max="4096"
              step="128"
              value={bufferSize}
              onChange={(e) => setBufferSize(Number(e.target.value))}
              className="w-full accent-[#292524] bg-[#f0efed] h-1 rounded-full cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-[#a8a29e] font-mono">
              <span>128 (2.67ms)</span>
              <span>1024 (21.33ms)</span>
              <span>4096 (85.33ms)</span>
            </div>
          </div>
        </div>

        {/* Section: Live Gain Meter & Volume Toggles */}
        <div className="p-6 bg-white border border-[#e7e5e4] rounded-xl space-y-5 shadow-sm">
          <div className="border-b border-[#e7e5e4] pb-3">
            <span className="text-xs font-semibold text-[#0c0a09] uppercase tracking-wider">[ Live Gain Meter & Level Control ]</span>
          </div>

          {/* Input Gain Controls & Meter */}
          <div className="space-y-3">
            <div className="flex justify-between items-center text-xs font-semibold text-[#777169]">
              <span className="uppercase">INPUT MIC GAIN: {micMuted ? "MUTED" : `${micGain}%`}</span>
              <button
                onClick={() => setMicMuted(!micMuted)}
                className={`text-xs px-2.5 py-1 rounded-full border ${
                  micMuted
                    ? "bg-[#292524] text-white border-transparent font-bold"
                    : "bg-[#f0efed] text-[#0c0a09] border-transparent hover:bg-[#e7e5e4]"
                }`}
              >
                {micMuted ? "Unmute Mic" : "Mute Mic"}
              </button>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={micGain}
              disabled={micMuted}
              onChange={(e) => setMicGain(Number(e.target.value))}
              className="w-full accent-[#292524] bg-[#f0efed] h-1 cursor-pointer disabled:opacity-30"
            />
            {/* Input Audio Level Meter Bar */}
            <div className="w-full bg-[#f0efed] rounded-full h-3 p-0.5 flex items-center">
              <div
                className="h-full bg-[#292524] rounded-full transition-all duration-75"
                style={{ width: `${inputLevel}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-[#a8a29e] font-mono">
              <span>-60 dB</span>
              <span>-18 dB</span>
              <span>0 dB</span>
            </div>
          </div>

          {/* Master Output Volume & Meter */}
          <div className="space-y-3 pt-3 border-t border-[#e7e5e4]">
            <div className="flex justify-between items-center text-xs font-semibold text-[#777169]">
              <span className="uppercase">MASTER OUTPUT VOL: {outputMuted ? "MUTED" : `${outputVolume}%`}</span>
              <button
                onClick={() => setOutputMuted(!outputMuted)}
                className={`text-xs px-2.5 py-1 rounded-full border ${
                  outputMuted
                    ? "bg-[#292524] text-white border-transparent font-bold"
                    : "bg-[#f0efed] text-[#0c0a09] border-transparent hover:bg-[#e7e5e4]"
                }`}
              >
                {outputMuted ? "Unmute Audio" : "Mute Audio"}
              </button>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={outputVolume}
              disabled={outputMuted}
              onChange={(e) => setOutputVolume(Number(e.target.value))}
              className="w-full accent-[#292524] bg-[#f0efed] h-1 cursor-pointer disabled:opacity-30"
            />
            {/* Output Audio Level Meter Bar */}
            <div className="w-full bg-[#f0efed] rounded-full h-3 p-0.5 flex items-center">
              <div
                className="h-full bg-[#292524] rounded-full transition-all duration-75"
                style={{ width: `${outputLevel}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-[#a8a29e] font-mono">
              <span>-60 dB</span>
              <span>-18 dB</span>
              <span>0 dB</span>
            </div>
          </div>
        </div>
      </div>

      {/* Section: Piper TTS Voice Preview Synthesizer */}
      <div className="p-6 bg-white border border-[#e7e5e4] rounded-xl space-y-5 shadow-sm">
        <div className="flex justify-between items-center border-b border-[#e7e5e4] pb-3">
          <span className="text-xs font-semibold text-[#0c0a09] uppercase tracking-wider">[ Piper TTS Voice Synthesizer ]</span>
          <span className="text-xs text-[#777169] font-semibold">Engine: Piper Neural v1.2</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Voice Model Selection */}
          <div className="space-y-2">
            <label className="text-xs text-[#777169] uppercase font-semibold block">Voice Model</label>
            <select
              value={selectedVoice}
              onChange={(e) => setSelectedVoice(e.target.value)}
              className="w-full text-sm bg-[#fafafa] border border-[#e7e5e4] rounded-lg text-[#0c0a09] p-3 focus:outline-none focus:border-[#292524] transition-all"
            >
              {DEFAULT_PIPER_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </div>

          {/* Speech Rate Slider */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs font-semibold text-[#777169]">
              <span className="uppercase">Speed / Rate</span>
              <span className="text-[#0c0a09]">{speechRate.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min="0.5"
              max="2.0"
              step="0.05"
              value={speechRate}
              onChange={(e) => setSpeechRate(parseFloat(e.target.value))}
              className="w-full accent-[#292524] bg-[#f0efed] h-1 cursor-pointer"
            />
          </div>

          {/* Speech Pitch Slider */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs font-semibold text-[#777169]">
              <span className="uppercase">Pitch / Tone</span>
              <span className="text-[#0c0a09]">{speechPitch.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min="0.5"
              max="1.5"
              step="0.05"
              value={speechPitch}
              onChange={(e) => setSpeechPitch(parseFloat(e.target.value))}
              className="w-full accent-[#292524] bg-[#f0efed] h-1 cursor-pointer"
            />
          </div>
        </div>

        {/* Text Input Prompt for Synthesis */}
        <div className="space-y-2">
          <label className="text-xs text-[#777169] uppercase font-semibold block">Synthesis Prompt Text</label>
          <textarea
            rows={3}
            value={ttsText}
            onChange={(e) => setTtsText(e.target.value)}
            placeholder="Type text for Piper TTS preview synthesis..."
            className="w-full text-sm bg-[#fafafa] border border-[#e7e5e4] rounded-lg text-[#0c0a09] p-3.5 focus:outline-none focus:border-[#292524] font-sans resize-none"
          />
        </div>

        {/* Action Button & Synthesis Status */}
        <div className="flex items-center justify-between pt-3">
          <button
            onClick={handleSynthesize}
            disabled={isSynthesizing || !ttsText.trim()}
            className="px-6 py-2.5 bg-[#292524] hover:bg-[#0c0a09] text-white text-xs font-semibold uppercase tracking-wider rounded-full transition-colors disabled:opacity-40"
          >
            {isSynthesizing ? "Synthesizing..." : "Synthesize Speech"}
          </button>

          <div className="text-xs text-[#777169] font-semibold">
            STATUS: <span className="text-[#0c0a09] font-bold uppercase">{synthStatus}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default VoiceLabView;
