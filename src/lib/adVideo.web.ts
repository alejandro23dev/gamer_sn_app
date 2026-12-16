// Versión web de adVideo.ts: el navegador reproduce desde internet
export const savedVideo = (url: string): string | null => url;
export const videoSource = (url: string) => Promise.resolve(url);
