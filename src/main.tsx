import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { I18nProvider } from "./i18n/I18nProvider";
import "./styles/global.css";

const PRELOAD_RELOAD_KEY = "asharekit.preloadReloadAt";
const PRELOAD_RELOAD_COOLDOWN_MS = 30_000;

window.addEventListener("vite:preloadError", (event) => {
  const lastReloadAt = Number(window.sessionStorage.getItem(PRELOAD_RELOAD_KEY) || 0);
  if (Date.now() - lastReloadAt < PRELOAD_RELOAD_COOLDOWN_MS) {
    return;
  }

  event.preventDefault();
  window.sessionStorage.setItem(PRELOAD_RELOAD_KEY, String(Date.now()));
  window.location.reload();
});

window.addEventListener("error", (event) => {
  const msg = event.error ? `${event.error.message}\n${event.error.stack}` : event.message;
  document.getElementById("root")!.textContent = msg;
});

class ErrorFallback extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return <pre style={{ color: "red", padding: 20, whiteSpace: "pre-wrap" }}>{this.state.error.message}</pre>;
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <ErrorFallback>
    <I18nProvider>
      <App />
    </I18nProvider>
  </ErrorFallback>
);
