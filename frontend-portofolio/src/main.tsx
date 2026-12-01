import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import App from "./App";
import { installErrorReporter } from "./errorReporter";
import "./index.css";

installErrorReporter();

// the head tags baked in at build time (scripts/prerender.mjs) are for
// crawlers that don't run JavaScript; from here on <SEO> manages the head
document.head.querySelectorAll("[data-pr]").forEach((node) => node.remove());

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <HelmetProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </HelmetProvider>
  </React.StrictMode>,
);
