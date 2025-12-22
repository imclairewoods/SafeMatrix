import { ConnectButton } from '@rainbow-me/rainbowkit';
import '../styles/DocumentApp.css';

export function AppHeader() {
  return (
    <header className="sm-header">
      <div className="sm-hero">
        <p className="sm-kicker">Private docs on-chain</p>
        <h1 className="sm-title">SafeMatrix encrypted workspace</h1>
        <p className="sm-subtitle">
          Generate a secret, encrypt it with Zama, and keep your document body opaque on-chain while sharing access
          with editors you trust.
        </p>
      </div>
      <div className="sm-connect">
        <ConnectButton />
      </div>
    </header>
  );
}
