"use client";

import { useEffect, useState } from "react";
import { Icon } from "./Icon";

export function FullscreenButton() {
  const [active, setActive] = useState(false);

  useEffect(() => {
    const sync = () => setActive(Boolean(document.fullscreenElement));
    sync();
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  const toggle = async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      return;
    }
    await document.documentElement.requestFullscreen?.().catch(() => {});
  };

  return (
    <button
      type="button"
      aria-label={active ? "退出全屏" : "全屏"}
      onClick={() => void toggle()}
      className="inline-flex h-9 w-9 items-center justify-center rounded-md border transition-colors hover:border-[color:var(--color-primary)] hover:text-[color:var(--color-primary)]"
      style={{
        borderColor: "var(--color-outline-variant)",
        color: "var(--color-outline)",
      }}
    >
      <Icon name={active ? "fullscreen_exit" : "fullscreen"} size={20} />
    </button>
  );
}
