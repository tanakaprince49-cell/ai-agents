import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: {
          DEFAULT: "#0b1120",
          raised: "#111a2e",
          border: "#1e293b",
        },
      },
      boxShadow: {
        glow: "0 0 24px -6px rgba(99, 102, 241, 0.45)",
      },
    },
  },
  plugins: [],
};

export default config;
