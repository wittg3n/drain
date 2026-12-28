/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: ["./index.html", "./preview.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        /*
          drain is strictly monochrome — luminance carries hierarchy.
          One restrained desaturated red is reserved for error indication.
        */
        ink: {
          950: "#0b0b0b", // application background · default row
          900: "#111111", // dialog background
          850: "#151515", // expanded row background
          800: "#1c1c1c", // hover surface
          750: "#212121", // interactive surface
        },
        ln: {
          900: "#292929", // subtle divider
          700: "#363636", // standard border
          500: "#494949", // input border
        },
        fg: {
          DEFAULT: "#f0f0f0", // primary text
          soft: "#b3b3b3", // secondary text
          mute: "#929292", // muted text
          faint: "#6e6e6e", // disabled / placeholder
          action: "#f2f2f2", // primary button
          onaction: "#101010", // primary button text
          data: "#343434", // remaining progress segments
          seg: "#e6e6e6", // completed progress segments
          error: "#e58b85", // error indication
          errorfill: "#2a1d1d", // error hover surface
        },
      },
      fontFamily: {
        sans: [
          "Inter",
          "Geist",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
        mono: [
          "Geist Mono",
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Consolas",
          "monospace",
        ],
      },
      borderRadius: {
        DEFAULT: "6px",
        sm: "5px",
        md: "6px",
        lg: "10px",
        xl: "12px",
      },
      transitionTimingFunction: {
        out: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
      transitionDuration: {
        hover: "120ms",
        expand: "200ms",
        collapse: "180ms",
        dialog: "180ms",
        dropdown: "130ms",
        chevron: "160ms",
      },
      keyframes: {
        "fade-up": {
          from: { opacity: "0", transform: "translateY(4px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "toast-in": {
          from: { opacity: "0", transform: "translateY(6px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "fade-up": "fade-up 180ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "toast-in": "toast-in 180ms cubic-bezier(0.22, 1, 0.36, 1) both",
      },
    },
  },
  plugins: [],
};
