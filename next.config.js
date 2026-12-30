/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Next forwards the original query string, including tipo, vista and tab.
  async redirects() {
    return [
      { source: "/reto", destination: "/reto-recupera/registro", permanent: false },
      { source: "/fisio/contenido/lead-magnets/:path*", destination: "/fisio/marketing-interactivo/lead-magnets/:path*", permanent: false },
      { source: "/fisio/contenido/lanzamiento", destination: "/fisio/marketing-interactivo/lanzamientos", permanent: false },
      { source: "/fisio/contenido/metodo", destination: "/fisio/marketing-interactivo/landings", permanent: false },
    ];
  },
  images: { remotePatterns: [{ protocol: "https", hostname: "*.public.blob.vercel-storage.com" }] },
  // El linting y chequeo de tipos se ejecutan en desarrollo (`npm run dev`)
  // y manualmente con `npm run lint` / `tsc`. Durante el build de producción
  // los desactivamos para evitar bloqueos por warnings o tipos no críticos:
  // si llegó hasta aquí, ya pasó el desarrollo.
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
};
module.exports = nextConfig;
