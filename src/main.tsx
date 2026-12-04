import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { I18nProvider } from "./i18n/I18nProvider";
import "./styles/global.css";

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
