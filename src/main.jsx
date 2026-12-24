import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";

try {
  localStorage.removeItem("sp:local:smudphok:session");
  localStorage.removeItem("smudphok:session");
} catch { /* Storage can be disabled. */ }
window.addEventListener("pageshow", e => {
  if (e.persisted) location.reload();
});
createRoot(document.getElementById("root")).render(<App />);
