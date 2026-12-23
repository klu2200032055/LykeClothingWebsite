import { useEffect, useState } from 'react';

interface WebGLInfo {
  supported: boolean;
  isMobile: boolean;
  isLowPower: boolean;
}

export function useWebGLSupport(): WebGLInfo {
  const [info, setInfo] = useState<WebGLInfo>({
    supported: true,
    isMobile: false,
    isLowPower: false,
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let supported = false;
    try {
      const canvas = document.createElement('canvas');
      const gl =
        canvas.getContext('webgl2') ||
        canvas.getContext('webgl') ||
        canvas.getContext('experimental-webgl');
      supported = Boolean(gl);
    } catch {
      supported = false;
    }

    const isMobile = window.innerWidth < 768 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    const cores = navigator.hardwareConcurrency || 4;
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 4;
    const isLowPower = cores <= 2 || memory <= 2;

    setInfo({ supported, isMobile, isLowPower });
  }, []);

  return info;
}
