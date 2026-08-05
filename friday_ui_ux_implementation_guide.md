# System FRIDAY: UI/UX "Editorial & Liquid Glass" Implementation Guide

This guide details the step-by-step process required to elevate the `client-next` frontend into a premium, ElevenLabs-inspired, modern design system.

## 1. Global CSS & Tailwind Configuration

The foundation of the new design system requires overhauling `client-next/src/app/globals.css`. We need to introduce the new typography, specific color tokens, and utility classes for the frosted glass effects.

### A. Typography Imports
Update the font imports at the top of `globals.css` to include the high-contrast display serif (`EB Garamond`) and the clean sans-serif (`Inter`):

```css
@import url('https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,300..800;1,300..800&family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&display=swap');
```

### B. Color Tokens
Define the new monochrome canvas and atmospheric gradient colors in the `:root` variables:

```css
:root {
  /* Deep monochrome canvas */
  --background: #09090b;
  --foreground: #fafafa;

  --color-canvas: #09090b;
  --color-canvas-soft: rgba(255, 255, 255, 0.02);

  /* Hairlines for borders */
  --color-hairline: rgba(255, 255, 255, 0.05);

  /* Atmospheric Orb Gradients */
  --color-gradient-mint: #a7e5d3;
  --color-gradient-peach: #f4c5a8;
  --color-gradient-lavender: #c8b8e0;
  --color-gradient-sky: #a8c8e8;
  --color-gradient-rose: #e8b8c4;
}
```

### C. Glassmorphism Utilities
Create reusable Tailwind-style utility classes in `globals.css` for the soft cards:

```css
.glass-card {
  background: var(--color-canvas-soft);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid var(--color-hairline);
  border-radius: 16px; /* Soft rounding */
  transition: all 0.3s ease;
}

.pill-button {
  border-radius: 9999px;
  background-color: var(--foreground);
  color: var(--background);
  font-weight: 500;
  padding: 10px 20px;
}
```

## 2. Refactoring Layout & Typography

Across all component files (e.g., `DashboardView.tsx`, `SettingsView.tsx`), you must enforce the new typographic hierarchy:

*   **Display Headers (H1/H2):** Use the serif font, strictly at weight 300 (light), with negative letter spacing.
    *   *Tailwind Example:* `className="font-serif font-light tracking-tight text-4xl"`
*   **Body & UI Text:** Use Inter, standard weight, with slight positive letter spacing.
    *   *Tailwind Example:* `className="font-sans font-normal tracking-wide text-gray-300"`
*   **Buttons:** Must use the `.pill-button` class instead of standard slightly rounded boxes.

## 3. Upgrading the Orb (`OrbVisualizer.tsx`)

The Orb must become the interactive centerpiece. The current implementation uses basic colors; it needs to be tied deeply to the WebSocket state and audio context.

### A. State-Driven Animations
Modify `client-next/src/components/OrbVisualizer.tsx` to handle fluid transitions between states.

```tsx
// Inside OrbVisualizer.tsx
const orbConfig = {
  idle: { color: ["#a8c8e8", "#c8b8e0"], speed: "slow", scale: 1 },
  listening: { color: ["#a7e5d3", "#06b6d4"], speed: "medium", scale: 1.1 },
  processing: { color: ["#f59e0b", "#b45309"], speed: "fast", scale: 0.9 },
  talking: { color: ["#f4c5a8", "#e8b8c4"], speed: "synced_to_audio", scale: 1.2 },
  awaiting_confirmation: { color: ["#ef4444", "#f59e0b"], speed: "pulsing", scale: 1 }
};
```
*Note: You will need to pass these configuration parameters down to the actual WebGL `<Orb />` component, ensuring the shader reacts to `speed` and `scale` changes, not just colors.*

## 4. Audio-Synced Text Streaming

This is the most complex UX fix. Currently, text might arrive via WebSocket in chunks and render instantly, causing a disconnect between what the user reads and what Friday is currently *saying* out loud.

### The Fix in `useFridaySocket.ts`:
1.  **Separate Buffers:** Maintain two state variables: `receivedText` (the raw text arriving from the WebSocket) and `displayedText` (what is actually shown on screen).
2.  **Audio Context API:** Use the Web Audio API to track the exact playback time of the Piper TTS audio chunks.
3.  **Reveal Animation:** Calculate the average duration of a word (~220ms). As the audio plays, run a `requestAnimationFrame` loop that slowly moves words from `receivedText` into `displayedText` at the exact speed of the audio playback.

```typescript
// Conceptual logic for useFridaySocket.ts
useEffect(() => {
  if (state === "talking" && isAudioPlaying) {
    const timer = setInterval(() => {
      // Logic to append the next word from the buffer to the displayed text
      setDisplayedText((prev) => prev + nextWord);
    }, 220); // Sync to human speech speed
    return () => clearInterval(timer);
  }
}, [state, isAudioPlaying, nextWordBuffer]);
```

## 5. Adding "Atmospheric Backgrounds"

To prevent the UI from looking flat, we need background gradient orbs that drift slowly behind the content.

Create a new component `client-next/src/components/Atmosphere.tsx`:

```tsx
export default function Atmosphere() {
  return (
    <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
      {/* Soft, blurred background orbs */}
      <div className="absolute top-[-10%] left-[-10%] w-[50vw] h-[50vw] bg-[var(--color-gradient-lavender)] opacity-10 blur-[120px] mix-blend-screen animate-slow-drift" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[60vw] h-[60vw] bg-[var(--color-gradient-sky)] opacity-10 blur-[150px] mix-blend-screen animate-slow-drift-reverse" />
    </div>
  );
}
```
Inject this `<Atmosphere />` component directly into `client-next/src/app/layout.tsx` behind the `{children}`.

## 6. Layout & Whitespace

Finally, enforce the "breathing room" principle across all views (e.g., `DashboardView.tsx`):
- Increase padding between sections from `p-4` to `p-8` or `p-12`.
- Ensure main content max-widths do not exceed `1200px` for optimal readability.
- When displaying cards (like tasks or memories), arrange them in grids with generous `gap-6` or `gap-8` spacing.
