import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        surf: "#0f3d53",
        foam: "#f7f5ef",
        tide: "#79c7c5",
        ember: "#f0875b",
        slate: "#153040",
      },
      boxShadow: {
        panel: "0 18px 48px rgba(15, 61, 83, 0.14)",
      },
      backgroundImage: {
        "sweep-grid":
          "radial-gradient(circle at 1px 1px, rgba(15, 61, 83, 0.12) 1px, transparent 0)",
      },
      fontFamily: {
        display: ["IBM Plex Sans", "Avenir Next", "sans-serif"],
        body: ["Manrope", "IBM Plex Sans", "sans-serif"],
      },
    },
  },
  plugins: [],
} satisfies Config;
