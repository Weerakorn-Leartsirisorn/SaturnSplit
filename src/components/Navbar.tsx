import { NavLink } from "react-router-dom";
import { truncateKey } from "../format";

export default function Navbar({
  activeRoute,
  walletAddress,
  minimal = false,
}: {
  activeRoute: "dashboard" | "create" | "verify" | "pay";
  walletAddress?: string;
  minimal?: boolean;
}) {
  return (
    <header className="navbar">
      <div className={`navbar-inner ${minimal ? "checkout" : ""}`}>
        <div className="navbar-left">
          <NavLink to="/" className="brand" aria-label="SaturnSplit">
            <img className="brand-wordmark" src="/assets/saturnsplit-wordmark.svg" alt="SaturnSplit" />
          </NavLink>
          {!minimal ? (
            <nav className="nav-tabs">
              <NavLink to="/" end className={activeRoute === "dashboard" ? "active" : ""}>
                Dashboard
              </NavLink>
              <NavLink to="/create" className={activeRoute === "create" ? "active" : ""}>
                Create Invoice
              </NavLink>
              <NavLink to="/verify" className={activeRoute === "verify" ? "active" : ""}>
                Verify
              </NavLink>
            </nav>
          ) : null}
        </div>
        <div className="navbar-right">
          {minimal ? (
            <NavLink to="/verify" className="verify-link">
              Verify a Receipt ↗
            </NavLink>
          ) : null}
          <span className="testnet-pill">
            <i />
            Stellar Testnet
          </span>
          {!minimal && walletAddress ? (
            <span className="wallet-pill">{truncateKey(walletAddress)}</span>
          ) : null}
        </div>
      </div>
    </header>
  );
}
