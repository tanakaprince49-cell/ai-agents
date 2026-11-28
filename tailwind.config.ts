import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-body)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        canvas: "#F6F9FE",
        cobalt: {
          50: "#EFF6FF",
          100: "#DBEAFE",
          200: "#BFDBFE",
          500: "#3B82F6",
          600: "#2563EB",
          700: "#1D4ED8",
          900: "#1E3A8A",
        },
      },
      boxShadow: {
        glass:
          "0 10px 36px -8px rgba(15, 23, 42, 0.07), 0 2px 10px -2px rgba(37, 99, 235, 0.06), inset 0 1px 0 rgba(255, 255, 255, 0.92)",
        "glass-hover":
          "0 18px 44px -10px rgba(37, 99, 235, 0.14), 0 4px 14px -2px rgba(15, 23, 42, 0.06), inset 0 1px 0 rgba(255, 255, 255, 0.96)",
        glow: "0 8px 24px -6px rgba(37, 99, 235, 0.42)",
      },
    },
  },
  plugins: [],
};

export default config;
