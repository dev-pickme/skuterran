const LOCK_SCREEN_KEEP_ALIVE_KEY = "skuterran_lock_screen_keep_alive";
export const LOCK_SCREEN_KEEP_ALIVE_EVENT = "skuterran:lock-keepalive-changed";

interface KeepAliveCallbacks {
  onPlay?: () => void;
  onPause?: () => void;
}

let silentAudioEl: HTMLAudioElement | null = null;
let silentWavUrl: string | null = null;

export function readLockScreenKeepAlive(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = localStorage.getItem(LOCK_SCREEN_KEEP_ALIVE_KEY);
    return raw === null ? true : raw !== "false";
  } catch {
    return true;
  }
}

export function writeLockScreenKeepAlive(enabled: boolean) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCK_SCREEN_KEEP_ALIVE_KEY, enabled ? "true" : "false");
    window.dispatchEvent(new Event(LOCK_SCREEN_KEEP_ALIVE_EVENT));
  } catch {
    // Ignore storage quota issues
  }
}

/**
 * Generates a valid 1-second 8kHz 8-bit mono silent PCM WAV data URL (byte 0x80 = 0 amplitude).
 * A genuine non-muted <audio loop> track keeps the PWA media session active on mobile
 * browsers without emitting audible sound.
 */
function getSilentWavDataUrl(): string {
  if (silentWavUrl) return silentWavUrl;
  const sampleRate = 8000;
  const numSamples = sampleRate; // 1 second
  const dataSize = numSamples;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true); // Byte rate
  view.setUint16(32, 1, true); // Block align
  view.setUint16(34, 8, true); // Bits per sample
  writeAscii(36, "data");
  view.setUint32(40, dataSize, true);

  const bytes = new Uint8Array(buffer, 44);
  bytes.fill(0x80);

  let binary = "";
  const rawBytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  for (let i = 0; i < rawBytes.length; i += chunkSize) {
    binary += String.fromCharCode(...rawBytes.subarray(i, i + chunkSize));
  }
  silentWavUrl = `data:audio/wav;base64,${btoa(binary)}`;
  return silentWavUrl;
}

function getOrCreateAudio(): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  if (!silentAudioEl) {
    const audio = new Audio(getSilentWavDataUrl());
    audio.loop = true;
    audio.preload = "auto";
    audio.volume = 0.01;
    audio.setAttribute("playsinline", "true");
    silentAudioEl = audio;
  }
  return silentAudioEl;
}

function setMediaSessionHandlers(callbacks?: KeepAliveCallbacks) {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
  try {
    navigator.mediaSession.setActionHandler(
      "play",
      callbacks?.onPlay ? () => callbacks.onPlay?.() : null
    );
    navigator.mediaSession.setActionHandler(
      "pause",
      callbacks?.onPause ? () => callbacks.onPause?.() : null
    );
  } catch {
    // Ignore unsupported media session actions
  }
}

export async function startBackgroundKeepAlive(
  callbacks?: KeepAliveCallbacks
): Promise<boolean> {
  const audio = getOrCreateAudio();
  if (!audio) return false;

  setMediaSessionHandlers(callbacks);

  try {
    if (audio.paused) {
      await audio.play();
    }
    if ("mediaSession" in navigator) {
      navigator.mediaSession.playbackState = "playing";
    }
    return true;
  } catch {
    return false;
  }
}

export function pauseBackgroundKeepAlive() {
  if (silentAudioEl && !silentAudioEl.paused) {
    try {
      silentAudioEl.pause();
    } catch {
      // Ignore pause errors
    }
  }
  if (typeof navigator !== "undefined" && "mediaSession" in navigator) {
    try {
      navigator.mediaSession.playbackState = "paused";
    } catch {
      // Ignore
    }
  }
}

export function stopBackgroundKeepAlive() {
  if (silentAudioEl) {
    try {
      silentAudioEl.pause();
      silentAudioEl.currentTime = 0;
    } catch {
      // Ignore reset errors
    }
  }
  if (typeof navigator !== "undefined" && "mediaSession" in navigator) {
    try {
      navigator.mediaSession.playbackState = "none";
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.setActionHandler("play", null);
      navigator.mediaSession.setActionHandler("pause", null);
    } catch {
      // Ignore
    }
  }
}

export function updateBackgroundKeepAliveMetadata(params: {
  title: string;
  subtitle: string;
  isActive: boolean;
}) {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
  try {
    if (typeof MediaMetadata !== "undefined") {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: params.title,
        artist: params.subtitle,
        album: "SKUTERRAN",
        artwork: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
        ],
      });
    }
    navigator.mediaSession.playbackState = params.isActive ? "playing" : "paused";
  } catch {
    // Ignore unsupported MediaMetadata implementations
  }
}
