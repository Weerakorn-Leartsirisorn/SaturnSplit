import { useEffect, useState } from "react";
import QRCode from "qrcode";

export default function QrCode({ value }: { value: string }) {
  const [src, setSrc] = useState("");

  useEffect(() => {
    QRCode.toDataURL(value, { margin: 1, width: 160, color: { dark: "#0F172A", light: "#F8FAFC" } })
      .then(setSrc)
      .catch(() => setSrc(""));
  }, [value]);

  if (!src) return null;
  return <img className="qr" src={src} alt="QR code for the client pay link" />;
}
