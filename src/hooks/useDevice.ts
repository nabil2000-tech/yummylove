import { useMemo } from "react";

export function useDevice() {
  return useMemo(() => {
    const ua = navigator.userAgent.toLowerCase();

    const isIOS = /iphone|ipad|ipod/.test(ua);
    const isAndroid = /android/.test(ua);
    const isMobile = isIOS || isAndroid;

    return {
      isIOS,
      isAndroid,
      isDesktop: !isMobile,
    };
  }, []);
}
