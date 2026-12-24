import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import grades from "./api/grades.js";

function mount(server) {
  server.middlewares.use("/api/grades", grades);
}

export default defineConfig({
  plugins: [react(), {
    name: "grades-api",
    configureServer: mount,
    configurePreviewServer: mount
  }],
});
