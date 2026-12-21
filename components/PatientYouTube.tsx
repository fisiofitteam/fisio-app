"use client";

import { useEffect, useState } from "react";

// A client-side navigation from the login screen can retain no-referrer.
// Identify only our origin to YouTube, never a patient or session URL.
export function PatientYouTube({ videoId, title, className }: {
  videoId: string;
  title: string;
  className?: string;
}) {
  const [origin, setOrigin] = useState<string | null>(null);
  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  if (!/^[\w-]{11}$/.test(videoId)) return null;
  const watch = "https://www.youtube.com/watch?v=" + videoId;
  // Wait for the real origin before mounting the frame. Avoid a first
  // request without identification and a second load on hydration.
  const src = origin && origin !== "null"
    ? `https://www.youtube.com/embed/${videoId}?playsinline=1&origin=${encodeURIComponent(origin)}`
    : null;

  return (
    <div className={className}>
      <div className="aspect-video w-full rounded-lg overflow-hidden bg-black">
        {src && (
          <iframe
            key={videoId}
            title={title || "Vídeo de YouTube"}
            className="block h-full w-full border-0"
            referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
            src={src}
          />
        )}
      </div>
      <a
        href={watch}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-10 items-center gap-1 text-xs font-medium underline underline-offset-2"
        aria-label={title ? `Abrir en YouTube · ${title}` : "Abrir en YouTube"}
      >
        Abrir en YouTube <span aria-hidden="true">↗</span>
      </a>
    </div>
  );
}
