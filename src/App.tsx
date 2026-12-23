import { useEffect, useState } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import BrandLogo from "./components/BrandLogo";
import Navbar from "./components/Navbar";
import Dashboard from "./pages/Dashboard";
import CreateInvoice from "./pages/CreateInvoice";
import PayInvoice from "./pages/PayInvoice";
import Receipt from "./pages/Receipt";
import Verify from "./pages/Verify";
import { listInvoices } from "./api";
import { getDemoPublicKey } from "./wallet";

function activeRoute(pathname: string): "dashboard" | "create" | "verify" | "pay" {
  if (pathname.startsWith("/create")) return "create";
  if (pathname.startsWith("/verify")) return "verify";
  if (pathname.startsWith("/pay") || pathname.startsWith("/receipt")) return "pay";
  return "dashboard";
}

export default function App() {
  const location = useLocation();
  const route = activeRoute(location.pathname);
  const [walletAddress, setWalletAddress] = useState<string | undefined>(getDemoPublicKey() ?? undefined);

  useEffect(() => {
    const demo = getDemoPublicKey();
    if (demo) {
      setWalletAddress(demo);
      return;
    }
    listInvoices()
      .then((data) => setWalletAddress(data.invoices[0]?.issuerAddress))
      .catch(() => undefined);
  }, [location.pathname]);

  return (
    <>
      <Navbar activeRoute={route} minimal={route === "pay"} walletAddress={walletAddress} />
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/create" element={<CreateInvoice />} />
        <Route path="/pay/:id" element={<PayInvoice />} />
        <Route path="/receipt/:id" element={<Receipt />} />
        <Route path="/verify" element={<Verify />} />
      </Routes>
      <footer className="site-footer">
        <BrandLogo className="footer-wordmark" variant="dark" />
        <span>Stellar Testnet auto-split invoicing and MEMO_HASH verification</span>
      </footer>
    </>
  );
}
