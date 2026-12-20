import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The React plugin enables the automatic JSX runtime, so components
// don't need `import React from "react"` in scope.
export default defineConfig({
  plugins: [react()],
});
