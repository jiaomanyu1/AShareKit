/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        muted: "var(--muted)",
        "muted-foreground": "var(--muted-foreground)",
        accent: "var(--accent)",
        "accent-secondary": "var(--accent-secondary)",
        border: "var(--border)",
        card: "var(--card)",
        ring: "var(--ring)"
      },
      boxShadow: {
        serifSm: "0 1px 2px rgba(26,26,26,0.04)",
        serifMd: "0 4px 12px rgba(26,26,26,0.06)",
        serifLg: "0 8px 24px rgba(26,26,26,0.08)"
      },
      fontFamily: {
        serifDisplay: ["Georgia", "Times New Roman", "serif"],
        sansBody: ["system-ui", "-apple-system", "Segoe UI", "Microsoft YaHei", "sans-serif"],
        monoLabel: ["Consolas", "Courier New", "monospace"]
      }
    }
  },
  plugins: []
};
