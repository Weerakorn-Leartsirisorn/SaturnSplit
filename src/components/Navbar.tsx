import { NavLink } from "react-router-dom";
import { truncateKey } from "../format";
import { useTheme } from "../theme-context";
import BrandLogo from "./BrandLogo";

export default function Navbar({
  activeRoute,
  walletAddress,
  minimal = false,
}: {
  activeRoute: "dashboard" | "create" | "verify" | "pay";
  walletAddress?: string;
  minimal?: boolean;
}) {
  const { theme, toggleTheme } = useTheme();
  const nextTheme = theme === "dark" ? "light" : "dark";

  return (
    <header className="navbar">
      <div className={`navbar-inner ${minimal ? "checkout" : ""}`}>
        <div className="navbar-left">
          <NavLink to="/" className="brand" aria-label="SaturnSplit">
            <BrandLogo className="brand-wordmark" />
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
          <button
            className="theme-toggle"
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${nextTheme} theme`}
            title={`Switch to ${nextTheme} theme`}
          >
            {theme === "dark" ? (
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <circle cx="12" cy="12" r="4" fill="currentColor" />
                <path
                  d="M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path
                  d="M16.5 13.2A6.2 6.2 0 0 1 10.8 4.4 7 7 0 1 0 19.6 14a6.1 6.1 0 0 1-3.1-.8Z"
                  fill="currentColor"
                />
              </svg>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
