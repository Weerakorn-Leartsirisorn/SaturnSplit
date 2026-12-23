import { useTheme } from "../theme-context";
import { wordmarkSrc } from "../theme";

export default function BrandLogo({
  className,
  variant = "auto",
}: {
  className?: string;
  variant?: "auto" | "dark";
}) {
  const { theme } = useTheme();
  const src = variant === "dark" ? "/assets/saturnsplit-wordmark-dark.svg" : wordmarkSrc(theme);
  return <img className={className} src={src} alt="SaturnSplit" />;
}
