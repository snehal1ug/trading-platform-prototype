/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        slate: {
          900: "#0f172a",
          950: "#020617",
          800: "#1e293b",
          700: "#334155",
        },
        violet: {
          500: "#8b5cf6",
          400: "#a78bfa",
          300: "#c4b5fd",
        },
        emerald: {
          500: "#10b981",
          400: "#34d399",
        },
      },
    },
  },
  plugins: [],
};
