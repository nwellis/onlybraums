const defaultTheme = require("tailwindcss/defaultTheme");

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}"],
  theme: {
    extend: {
      fontFamily: {
        header: ["Pacifico", ...defaultTheme.fontFamily.sans],
        body: ["Figtree Variable", ...defaultTheme.fontFamily.sans],
      },
      container: {
        center: true,
      },
      colors: {
        ink: "#3b1636",
        // For actions and titles.
        magenta: "#B441A8",
        plum: {
          DEFAULT: "#43163d",
          deep: "#2e0e2a",
        },
        cream: "#fff8f1",
        pink: "#f4d3ea",
      },
    },
  },
  plugins: [],
};
