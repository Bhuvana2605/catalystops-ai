import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        sidebar: "#382820",
        "dark-chocolate": "#382820",
        "cocoa-brown": "#795548",
        "pastel-cream": "#F7F2E9",
        "vanilla-card": "#FFFCF6",
        "soft-caramel": "#DCC4AA",
        "muted-sage": "#B8C5AD",
        "dusty-terracotta": "#DDB6A5",
        "warm-sand": "#E7DED2",
        background: "var(--background)",
        foreground: "var(--foreground)",
        card: {
          DEFAULT: "var(--card)",
          foreground: "var(--card-foreground)",
        },
        primary: {
          DEFAULT: "#382820",
          foreground: "#FFFCF6",
          soft: "#F4E9DC",
        },
        muted: {
          DEFAULT: "var(--muted)",
          foreground: "var(--muted-foreground)",
        },
        border: "var(--border)",
        success: "#283322",
        warning: "#46291E",
        destructive: "#93000A",
      },
      fontFamily: {
        sans: ['"Manrope"', "system-ui", "sans-serif"],
        editorial: ['"Lora"', "Georgia", "serif"],
        body: ['"Manrope"', "system-ui", "sans-serif"],
      },
      borderRadius: {
        sm: "6px",
        DEFAULT: "8px",
        md: "12px",
        lg: "16px",
      },
    },
  },
  plugins: [],
};

export default config;
