import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/plus-jakarta-sans";
import App from "./App";
import AdminPage from "./components/admin/AdminPage";
import "./index.css";
import { initPwa } from "./lib/pwa";
import { initTheme } from "./lib/theme";

initTheme();
initPwa();

// Admin is a separate address with its own sign-in; it never opens the ledger database or starts sync.
const isAdminPath = /^\/admin\/?$/.test(window.location.pathname);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {isAdminPath ? <AdminPage /> : <App />}
  </React.StrictMode>
);
