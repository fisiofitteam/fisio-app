import { NextRequest, NextResponse } from "next/server";

const PUBLIC_PATHS = [
  "/login",
  "/reset",
  "/paciente/login",
  "/api/auth/login",
  "/api/auth/logout",
  "/api/auth/forgot",
  "/api/auth/reset",
  "/api/auth/patient-code",
  "/api/auth/patient-verify",
  "/acceso",        // magic link 1-clic del paciente (/acceso/[token]) — el
                    //   propio route handler crea la sesión y redirige; si
                    //   el middleware lo bloquea, el handler nunca corre.
  "/agenda",        // landing pública de reserva (legacy)
  "/api/agenda",    // endpoints públicos slots + book (legacy)
  "/agendar-fisio", // landing pública de reserva de llamada del fisio
                    //   (/agendar-fisio/[token]) — el paciente accede
                    //   con un link generado desde la ficha.
  "/api/booking",   // endpoints públicos slots + reserve del flujo
                    //   /agendar-fisio (usados por la landing sin sesión).
  "/contratar",     // landing pública de contratación post-pago
  "/pagar",         // página de gracias tras pago (/pagar/gracias)
  "/api/sale",      // endpoints públicos del flujo de venta (status, checkout, create-account)
  "/renovar",       // landing pública de renovación (paciente existente)
  "/api/renewal",   // endpoints públicos del flujo de renovación (status, checkout)
  "/prevention",    // landing pública Prevention + páginas de gracias
  "/api/prevention",// endpoints públicos del flujo Prevention (checkout, confirm)
  "/api/recordings/upload", // Blob callbacks verify their signature; upload tokens require a professional.
  "/api/assessments/upload", // Blob callback verifies signature; token requests require the assigned patient.
  "/api/webhooks",  // webhooks externos (Stripe) — los llama Stripe sin cookie
  "/api/cron/installment-reconcile", // autentica CRON_SECRET en el handler; Vercel no envía cookie de equipo
  "/privacidad",    // política de privacidad pública (requerida por App Store)
  "/terminos",     // términos y condiciones públicos
  "/eliminar-cuenta", // instrucciones de borrado de cuenta (requerida por Google Play)
  "/semaforo",      // lead magnet "El Semáforo del Hombro" — landing pública
                    //   sin login, distribuido por Instagram/Skalex.
  "/api/semaforo",  // endpoints del semáforo (create, update, whatsapp click)
  "/autotest-hombro",     // lead magnet "Autotest Funcional del Hombro para CrossFit"
  "/api/autotest-hombro", // endpoints del autotest (create, update, whatsapp click)
];

const STATIC_PREFIXES = ["/_next", "/api/_internal", "/favicon", "/icon-", "/box.jpg", "/manifest.json"];

// Count only public HTML document loads, not a platform fetching a social
// card, a Next router prefetch, a background refresh or a monitoring probe.
function registrationResponse(req: NextRequest) {
  const headers = new Headers(req.headers);
  const ua = headers.get("user-agent") || "";
  const dest = headers.get("sec-fetch-dest");
  const documentLoad =
    req.method === "GET" &&
    (!dest || dest === "document") &&
    /text\/html|application\/xhtml\+xml/i.test(headers.get("accept") || "") &&
    !headers.has("rsc") && !headers.has("next-router-prefetch") &&
    !headers.has("x-middleware-prefetch") &&
    !/prefetch|prerender/i.test([headers.get("purpose"), headers.get("sec-purpose"), headers.get("x-purpose")].join(" ")) &&
    !/bot\b|crawler|spider|slurp|facebookexternalhit|facebookcatalog|meta-external|whatsapp\/|telegrambot|skypeuripreview|bingpreview|Google-InspectionTool|GoogleOther|Google-Read-Aloud|Google-PageRenderer|HeadlessChrome|lighthouse|uptimerobot|vercel-screenshot/i.test(ua);
  // Overwrite any external value, even on requests that do not qualify.
  headers.set("x-recupera-document", documentLoad ? "1" : "0");
  return NextResponse.next({ request: { headers } });
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Public launch shell. Each data handler checks the account and enrollment;
  // staff preview and launch-admin deliberately stay outside this allowlist.
  if (["/reto-recupera", "/reto-recupera/registro", "/reto-recupera/registro/og", "/reto-recupera/privacidad", "/api/reto-recupera", "/api/reto-recupera/access", "/api/reto-recupera/activity"].includes(pathname.replace(/\/$/, ""))) {
    const isLanding = pathname.replace(/\/$/, "") === "/reto-recupera/registro";
    const res = isLanding ? registrationResponse(req) : NextResponse.next();
    res.headers.set("Cache-Control", "private, no-store, max-age=0");
    res.headers.set("Referrer-Policy", "no-referrer");
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    res.headers.set("X-Frame-Options", "DENY");
    res.headers.set("X-Content-Type-Options", "nosniff");
    return res;
  }

  // Exact public surface for the methodology. Admin endpoints never share this allowlist.
  if (["/metodo", "/metodo/privacidad", "/metodo/og", "/api/metodo/visit", "/api/metodo/event", "/api/metodo/contact", "/api/cron/metodo-retention"].includes(pathname.replace(/\/$/, ""))) {
    const page = pathname === "/metodo" || pathname.startsWith("/metodo/");
    if (page && req.method !== "GET" && req.method !== "HEAD") return new NextResponse("Método no permitido.", { status: 405 });
    const res = NextResponse.next();
    res.headers.set("Cache-Control", "private, no-store, max-age=0");
    res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    res.headers.set("X-Content-Type-Options", "nosniff");
    res.headers.set("X-Frame-Options", "DENY");
    return res;
  }

  // Exact public surface for external WOD users. Staff/setup endpoints stay protected.
  if (pathname === "/" || pathname === "/adaptador-wod" || pathname === "/adaptador-wod/entrar" || pathname === "/adaptador-wod/privacidad" || pathname === "/adaptador-wod/condiciones" ||
      /^\/api\/public-wod\/(profile|session|adapt|from-image|feedback|contact|checkout|confirm-payment|community|recover|account|guidance)\/?$/.test(pathname) ||
      pathname === "/api/cron/public-wod-retention") {
    const res = NextResponse.next();
    res.headers.set("Cache-Control", "private, no-store, max-age=0");
    res.headers.set("Referrer-Policy", "no-referrer");
    res.headers.set("X-Content-Type-Options", "nosniff");
    res.headers.set("X-Frame-Options", "DENY");
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    return res;
  }

  // Public shell preserves the extension fragment through login. The page only
  // reads folders/patients after getActiveProfessional; uploads retain all guards.
  if (pathname === "/grabador-extension") {
    const res = req.method === "GET" || req.method === "HEAD" ? NextResponse.next() : new NextResponse("Método no permitido.", { status: 405 });
    res.headers.set("Cache-Control", "private, no-store");
    res.headers.set("Referrer-Policy", "no-referrer");
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    res.headers.set("X-Frame-Options", "DENY");
    return res;
  }

  // Read-only, revocable capability for one recording; no clinical fields are exposed.
  if (pathname === "/grabacion" || pathname.startsWith("/grabacion/")) {
    const ok = /^\/grabacion\/[A-Za-z0-9_-]{43}(?:\/video)?\/?$/.test(pathname);
    const res = ok && (req.method === "GET" || req.method === "HEAD")
      ? NextResponse.next() : new NextResponse("Grabación no disponible.", { status: 404 });
    res.headers.set("Cache-Control", "private, no-store, max-age=0");
    res.headers.set("Referrer-Policy", "no-referrer");
    res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
    res.headers.set("X-Content-Type-Options", "nosniff");
    res.headers.set("X-Frame-Options", "DENY");
    res.headers.set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; media-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    return res;
  }

  // A capability opens exactly one view, never a public API subtree. Do not redirect
  // malformed links to a login URL containing a copy of the bearer token.
  if (pathname === "/informe-hombro" || pathname.startsWith("/informe-hombro/")) {
    const ok = /^\/informe-hombro\/[A-Za-z0-9_-]{43}\/?$/.test(pathname);
    const res = ok && (req.method === "GET" || req.method === "HEAD")
      ? NextResponse.next() : new NextResponse("Informe no disponible.", {status:404});
    res.headers.set("Cache-Control", "private, no-store, max-age=0");
    res.headers.set("Referrer-Policy", "no-referrer");
    res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
    res.headers.set("X-Frame-Options", "DENY");
    res.headers.set("X-Content-Type-Options", "nosniff");
    res.headers.set("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    return res;
  }

  // A recommendation is public information, never a patient-access capability.
  if(pathname === "/recomienda" || pathname.startsWith("/recomienda/")){
    const res = (req.method === "GET" || req.method === "HEAD") ? NextResponse.next() : new NextResponse("Método no permitido.", {status:405});
    res.headers.set("Cache-Control","private, no-store");
    res.headers.set("Referrer-Policy","no-referrer");
    res.headers.set("X-Robots-Tag","noindex, nofollow");
    return res;
  }

  // Exact machine-to-machine routes; authentication is mandatory in each handler.
  if ((["/api/cron/instagram-direct", "/api/cron/social-setter", "/api/cron/buffer-status", "/api/cron/organic-trials", "/api/cron/trial-pilot", "/api/cron/trial-reels", "/api/cron/sync-content-metrics", "/api/cron/ponto-sync", "/api/cron/ceo-agents", "/api/cron/push-dispatch", "/api/cron/patient-daily-reminder"].includes(pathname) && req.method === "GET") ||
      (pathname === "/api/integrations/organic-media" && ["GET","HEAD"].includes(req.method)) ||
      (pathname === "/api/integrations/trial-render" && req.method === "POST") ||
      (pathname === "/api/integrations/grok-ceo/metrics" && req.method === "GET") ||
      (pathname === "/api/integrations/grok-ceo/report" && req.method === "POST") ||
      (pathname === "/api/integrations/grok-ceo/exchange" && ["GET", "POST"].includes(req.method)) ||
      (pathname === "/api/integrations/expense-candidates" && req.method === "POST")) {
    const res = NextResponse.next();
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  }

  // Estáticos: pasan
  if (STATIC_PREFIXES.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  // Rutas públicas: pasan
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    return NextResponse.next();
  }

  // En desarrollo, si está activado FISIO_DEV_BYPASS, dejamos pasar TODO
  // (sólo se usa la cookie legacy de "switch user" para identificar al usuario)
  if (process.env.FISIO_DEV_BYPASS === "true") {
    return NextResponse.next();
  }

  // Hay cookie de sesión?
  const session = req.cookies.get("fisio-session");
  if (!session) {
    // Si es ruta paciente → redirige a login paciente
    if (pathname.startsWith("/paciente/")) {
      const url = new URL("/paciente/login", req.url);
      return NextResponse.redirect(url);
    }
    // Resto → login equipo
    const url = new URL("/login", req.url);
    url.searchParams.set("redirect", pathname);
    return NextResponse.redirect(url);
  }

  // La validez real de la sesión la comprueba cada página/server action.
  // El middleware sólo bloquea peticiones sin cookie alguna.
  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all paths except:
     * - api/_internal (internals)
     * - _next/static, _next/image (next internals)
     * - favicon, icons
     * - root /
     */
    "/((?!_next/static|_next/image|favicon|icon-|box.jpg|manifest.json).*)",
  ],
};
