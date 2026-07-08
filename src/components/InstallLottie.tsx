import { useEffect, useState } from "react";
import Lottie from "lottie-react";

export default function InstallLottie() {
  const [data, setData] = useState<any>(null);
  useEffect(() => {
    fetch("/lottie-install.json")
      .then((r) => r.json())
      .then(setData)
      .catch(() => {});
  }, []);
  if (!data) return <div className="w-[220px] h-[220px] mx-auto" />;
  return (
    <div className="w-[220px] mx-auto">
      <Lottie animationData={data} loop />
    </div>
  );
}
