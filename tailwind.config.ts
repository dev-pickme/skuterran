import type { Config } from "tailwindcss";

// Tailwind v4 uses CSS-first @theme in globals.css; keeping postcss config minimal.
const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
};

export default config;
