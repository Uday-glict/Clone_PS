import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";


// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  base: "/pathsmart-admin/",

  plugins: [
    react(),
    componentTagger(), // keep this if you're using lovable
  ],

  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },

  build: {
    outDir: "dist",
  },

  server: {
    host: true,
    port: 8080,
  },
}));
