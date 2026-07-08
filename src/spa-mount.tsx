import { BrowserRouter } from "react-router-dom";
import { Toaster } from "sonner";
import { useEffect } from "react";
import App from "./spa-app";
import "./spa-styles.css";
import { registerAppServiceWorker } from "./lib/register-sw";

export function SpaMount() {
  useEffect(() => {
    registerAppServiceWorker();
  }, []);
  return (
    <BrowserRouter>
      <App />
      <Toaster position="top-center" richColors />
    </BrowserRouter>
  );
}
