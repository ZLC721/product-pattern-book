import html from "eslint-plugin-html";

const BROWSER_GLOBALS = {
  window: "readonly",
  document: "readonly",
  navigator: "readonly",
  location: "readonly",
  history: "readonly",
  localStorage: "readonly",
  sessionStorage: "readonly",
  console: "readonly",
  setTimeout: "readonly",
  clearTimeout: "readonly",
  setInterval: "readonly",
  clearInterval: "readonly",
  requestAnimationFrame: "readonly",
  cancelAnimationFrame: "readonly",
  getComputedStyle: "readonly",
  ResizeObserver: "readonly",
  MutationObserver: "readonly",
  IntersectionObserver: "readonly",
  CustomEvent: "readonly",
  Event: "readonly",
  HTMLElement: "readonly",
  Element: "readonly",
  Node: "readonly",
  NodeList: "readonly",
  URL: "readonly",
  Blob: "readonly",
  FileReader: "readonly",
  alert: "readonly",
  confirm: "readonly",
  prompt: "readonly",
  fetch: "readonly",
  performance: "readonly"
};

export default [
  {
    files: ["patterns/**/*.js", "app.html", "index.html"],
    plugins: { html },
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "script",
      globals: BROWSER_GLOBALS
    },
    rules: {
      "no-undef": "error",
      "no-dupe-keys": "error",
      "no-dupe-args": "error",
      "no-unreachable": "error",
      "no-redeclare": "error",
      "use-isnan": "error",
      "valid-typeof": "error"
    }
  }
];
