---
name: Aetheris AI
colors:
  surface: '#111318'
  surface-dim: '#111318'
  surface-bright: '#37393e'
  surface-container-lowest: '#0c0e12'
  surface-container-low: '#1a1c20'
  surface-container: '#1e2024'
  surface-container-high: '#282a2e'
  surface-container-highest: '#333539'
  on-surface: '#e2e2e8'
  on-surface-variant: '#b9cacb'
  inverse-surface: '#e2e2e8'
  inverse-on-surface: '#2f3035'
  outline: '#849495'
  outline-variant: '#3b494b'
  surface-tint: '#00dbe9'
  primary: '#dbfcff'
  on-primary: '#00363a'
  primary-container: '#00f0ff'
  on-primary-container: '#006970'
  inverse-primary: '#006970'
  secondary: '#d1bcff'
  on-secondary: '#3c0090'
  secondary-container: '#7000ff'
  on-secondary-container: '#ddcdff'
  tertiary: '#fff3f3'
  on-tertiary: '#67001d'
  tertiary-container: '#ffcdd0'
  on-tertiary-container: '#be003d'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#7df4ff'
  primary-fixed-dim: '#00dbe9'
  on-primary-fixed: '#002022'
  on-primary-fixed-variant: '#004f54'
  secondary-fixed: '#e9ddff'
  secondary-fixed-dim: '#d1bcff'
  on-secondary-fixed: '#23005b'
  on-secondary-fixed-variant: '#5700c9'
  tertiary-fixed: '#ffdadb'
  tertiary-fixed-dim: '#ffb2b8'
  on-tertiary-fixed: '#40000f'
  on-tertiary-fixed-variant: '#91002d'
  background: '#111318'
  on-background: '#e2e2e8'
  surface-variant: '#333539'
typography:
  display-lg:
    fontFamily: Geist
    fontSize: 48px
    fontWeight: '700'
    lineHeight: '1.1'
    letterSpacing: -0.04em
  headline-md:
    fontFamily: Geist
    fontSize: 32px
    fontWeight: '600'
    lineHeight: '1.2'
    letterSpacing: -0.02em
  headline-sm:
    fontFamily: Geist
    fontSize: 24px
    fontWeight: '500'
    lineHeight: '1.3'
  body-lg:
    fontFamily: Geist
    fontSize: 18px
    fontWeight: '400'
    lineHeight: '1.6'
  body-md:
    fontFamily: Geist
    fontSize: 16px
    fontWeight: '400'
    lineHeight: '1.5'
  label-mono:
    fontFamily: JetBrains Mono
    fontSize: 12px
    fontWeight: '500'
    lineHeight: '1'
    letterSpacing: 0.1em
  headline-md-mobile:
    fontFamily: Geist
    fontSize: 28px
    fontWeight: '600'
    lineHeight: '1.2'
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  base: 8px
  xs: 4px
  sm: 12px
  md: 24px
  lg: 48px
  xl: 80px
  sidebar-width: 280px
  max-content-width: 1200px
---

## Brand & Style

This design system is built for the next generation of human-computer interaction: the "AI-first" interface. It draws inspiration from cinematic science fiction (the Jarvis aesthetic) and high-fidelity audio synthesis (ElevenLabs). The personality is **Sophisticated, Vigilant, and Fluid**.

The design style is a hybrid of **Glassmorphism** and **Minimalism**. It utilizes deep tonal layering to create a sense of infinite space, where the AI agent resides as a luminous core. Surfaces are treated like smoked obsidian—highly polished, semi-translucent, and defined by light rather than mass. Movement is essential; every interaction should feel like a ripple in a digital pool, emphasizing the "local" nature of the agent through instantaneous, low-latency visual feedback.

## Colors

The palette is strictly dark-mode, centered on a "Void" background that allows luminous accents to pop with maximum contrast.

- **Primary (Electric Cyan):** Used for the active state of the AI agent, voice waveframes, and critical status indicators.
- **Secondary (Neon Violet):** Used for background tasks, processing states, and secondary depth layers.
- **Neutral (Slate & Charcoal):** A range of grays from `#050608` (Canvas) to `#2D333B` (Borders) provides structure without distracting from the content.
- **Semantic Colors:** Success is mapped to the Primary Cyan; warnings to a sharp Amber; and errors to a high-saturation Crimson.

Surfaces must utilize `backdrop-filter: blur(20px)` combined with a subtle 1px border of `rgba(255, 255, 255, 0.1)` to simulate high-end glass.

## Typography

The typography strategy emphasizes clarity and a "technical" feel. 

- **Geist** is the primary typeface, chosen for its ultra-modern geometric construction and excellent readability in dark environments. It should be used for all natural language content.
- **JetBrains Mono** is used for system status, metadata, and "machine" output (like timestamps or process IDs), reinforcing the local-compute narrative.

Use tight letter-spacing for large display text to create a more premium, editorial look. For body text, ensure line height is generous (1.5x+) to prevent the white-on-black text from feeling claustrophobic.

## Layout & Spacing

The layout follows a **Fluid Grid** model with high internal margins to evoke a sense of "breathing room."

- **Desktop:** A 12-column grid with a fixed-width sidebar (280px) on the left. The central stage is reserved for the AI agent (the Orb). Secondary panels float on the right or slide in as "drawers."
- **Mobile:** A single-column layout where the AI agent moves to the top third of the screen. Margins reduce to 16px.
- **Gaps:** Use a standard 24px gutter for card layouts. Use 8px (base) increments for all internal component padding.

The layout should feel "weightless." Elements should not appear pinned to the edges; rather, they should float within a safe-area margin of 48px on large screens.

## Elevation & Depth

Hierarchy is established through **Tonal Layering** and **Luminance**, rather than traditional shadows.

1.  **Level 0 (Canvas):** Pure black/near-black background.
2.  **Level 1 (Submerged):** Slight gray tint (`#0F1218`) with no blur. Used for grouped background areas.
3.  **Level 2 (Floating Glass):** Semi-transparent surfaces with heavy backdrop blur. These are the primary containers for interaction.
4.  **Level 3 (Active Glow):** Elements that are "Powered On." These utilize an `outer-glow` (box-shadow with high blur, low opacity) using the Primary Cyan color.

The AI Orb occupies the highest elevation, acting as a light source that casts subtle, colored ambient light onto the surfaces immediately surrounding it.

## Shapes

The design system uses **Rounded** geometry (`0.5rem` base) to balance the technical "coldness" of the dark theme with a sense of approachability.

- **Standard Cards/Buttons:** 8px (0.5rem) corner radius.
- **Outer Containers/Panels:** 16px (1rem) corner radius.
- **Status Pills/Orb:** Fully circular (pill-shaped) to represent organic, fluid intelligence.

Avoid sharp corners to maintain the "Glassmorphic" feel; light catches more naturally on rounded edges.

## Components

### The Core Agent (Orb)
A multi-layered circular component using radial gradients. It must pulse gently when idle and expand/distort into waveframes when capturing voice input.

### Sleek Sidebar
A glassmorphic panel with a `1px` right-border. Navigation items use a subtle "hover-glow" effect where the text brightens and a small cyan dot appears to the left of the label.

### Refined Cards
Containers for data (like "System Vitals" or "Task Logs"). They should have a background of `rgba(255, 255, 255, 0.03)` and a top-down linear gradient border to simulate a "rim light" from above.

### Interactive Status Indicators
Small pills using `JetBrains Mono`. For "Active" states, include a CSS-animated breathing effect on the background color.

### Input Fields
Dark, recessed fields with a `1px` border that transitions from Gray to Primary Cyan on focus. The cursor should be a thick, non-blinking block to maintain the terminal/pro-tool aesthetic.

### Action Buttons
Primary buttons should be "Solid Cyan" with black text for maximum punch. Secondary buttons should be "Ghost" style (border only) with a glass blur behind them.