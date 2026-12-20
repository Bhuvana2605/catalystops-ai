---
name: "CatalystOps Editorial Workspace"
description: "A warm, editorial productivity and business operations design system inspired by fine stationery and calm executive workspaces."
---

## Overview

CatalystOps AI is designed as a calm, human, editorial productivity workspace. Rather than cold, futuristic, or neon-accented dashboards, the interface draws from fine stationery, warm linen paper, and dark walnut deskware. Every surface, border, and typographic pairing prioritizes clarity, breathing room, and effortless executive scanning.

- **Brand Personality:** Calm, organized, editorial, and deeply capable.
- **Target Audience:** Founders, operations leads, and executive teams managing events, partnerships, tasks, and AI-assisted workflows.
- **Design Style:** Warm Editorial Minimalism — flat tonal layering on pastel cream paper (`#F7F2E9`), crisp vanilla cards (`#FFFCF6`), hairline warm sand borders (`#E7DED2`), and high-contrast dark chocolate (`#382820`) anchors.

### Do's and Don'ts

- **Do** use Pastel Cream (`#F7F2E9`) as the primary workspace canvas and Vanilla (`#FFFCF6`) for elevated cards.
- **Do** use Dark Chocolate (`#382820`) for the collapsible sidebar, primary headings, selected states, and primary action buttons.
- **Do** use Muted Sage (`#B8C5AD`), Soft Caramel (`#DCC4AA`), and Dusty Terracotta (`#DDB6A5`) for charts and meaningful status indicators.
- **Do** pair `Lora` (restrained serif) for major editorial page headings with `Manrope` for all interface text, tables, and metrics.
- **Don't** use purple, neon accents, blue gradients, or glassmorphism (`backdrop-blur`).
- **Don't** use oversized hero headings, excessive uppercase text, decorative sidebar badges, or promotional banners.

## Colors

The palette pairs warm paper neutrals with grounded earth tones and restrained botanical/clay status accents.

```yaml
colors:
  dark-chocolate: "#382820"
  cocoa-brown: "#795548"
  pastel-cream: "#F7F2E9"
  vanilla-card: "#FFFCF6"
  soft-caramel: "#DCC4AA"
  muted-sage: "#B8C5AD"
  dusty-terracotta: "#DDB6A5"
  warm-sand: "#E7DED2"
  primary-text: "#30251F"
  secondary-text: "#796C63"
  sage-surface: "#E8EFE2"
  on-sage-surface: "#283322"
  caramel-surface: "#F4E9DC"
  on-caramel-surface: "#46291E"
  terracotta-surface: "#F6E5DE"
  on-terracotta-surface: "#5C2A1E"
  sidebar-surface: "#382820"
  on-sidebar: "#F7F2E9"
  on-sidebar-muted: "#C8B8AC"
  sidebar-active: "#4D392F"
  light:
    primary: "#382820"
    on-primary: "#FFFCF6"
    secondary: "#795548"
    on-secondary: "#FFFCF6"
    surface: "#F7F2E9"
    on-surface: "#30251F"
    surface-card: "#FFFCF6"
    on-surface-card: "#30251F"
    surface-subtle: "#EFE8DC"
    on-surface-subtle: "#30251F"
    outline: "#E7DED2"
    error: "#93000A"
    on-error: "#FFFFFF"
```

## Typography

A dual-font editorial hierarchy: **Lora** brings quiet authority to major page headings and personalized executive greetings, while **Manrope** provides crisp, geometric legibility across tables, compact labels, and tabular operational metrics.

```yaml
typography:
  editorial-lg:
    fontFamily: "Lora"
    fontSize: 30px
    fontWeight: 500
    lineHeight: 38px
    letterSpacing: -0.4px
  editorial-lg-mobile:
    fontFamily: "Lora"
    fontSize: 24px
    fontWeight: 500
    lineHeight: 32px
    letterSpacing: -0.25px
  editorial-md:
    fontFamily: "Lora"
    fontSize: 22px
    fontWeight: 500
    lineHeight: 28px
    letterSpacing: -0.2px
  metric-lg:
    fontFamily: "Manrope"
    fontSize: 30px
    fontWeight: 600
    lineHeight: 36px
    letterSpacing: -0.5px
  headline-md:
    fontFamily: "Manrope"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.2px
  title-md:
    fontFamily: "Manrope"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: -0.1px
  title-sm:
    fontFamily: "Manrope"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  body-md:
    fontFamily: "Manrope"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 21px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Manrope"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 19px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Manrope"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0px
  label-md:
    fontFamily: "Manrope"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Manrope"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
```

## Layout & Spacing

Desktop-first 12-column fluid workspace grid paired with a collapsible `232px` left sidebar (`72px` collapsed on desktop, slide-over drawer on mobile/tablet). Spacing follows a strict `4px` / `8px` base rhythm with generous breathing room around cards (`24px` grid gaps, `20px`–`24px` card padding).

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 32px
  page-margin: 28px
```

## Elevation & Depth

Hierarchy is achieved through **tonal layering** and **hairline warm sand borders** (`1px solid #E7DED2`) rather than heavy drop shadows or frosted glass. Cards sit cleanly in `#FFFCF6` against the `#F7F2E9` pastel cream background, with an ultra-subtle warm shadow only on interactive popovers or focused input wells.

## Shapes

Restrained, stationery-inspired corners: `12px` for primary cards and containers, `8px` for inputs, buttons, and sidebar navigation items, and `9999px` for status pills and avatars.

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

Interactions feel crisp, quiet, and deliberate. No decorative looping animations.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Executive, calm, concise, and helpful. Never robotic or hype-driven.
- **Capitalisation:** Sentence case for headings, greetings, and labels; concise verb-noun phrasing for actions (e.g., `Extract tasks`, `Draft update`, `Generate report`).
- **Numbers & dates:** Use `tabular-nums` for all KPIs, chart axes, and timestamps. Dates use concise editorial format (`Dec 15, 2026`, `2:30 PM`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
