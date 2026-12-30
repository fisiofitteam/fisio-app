import Link from "next/link";
export const metadata = {
  title: "FisioFit YouTube · Datos y permisos",
  description:
    "Cómo gestiona FisioFit Team los comentarios públicos de su canal de YouTube y cómo retirar el acceso.",
};
export default function InfoYouTube() {
  return (
    <main className="min-h-screen bg-neutral-50 text-neutral-900">
      <header className="bg-neutral-950 text-white">
        <div className="mx-auto max-w-3xl px-6 py-10 sm:py-14">
          <div className="flex items-center gap-2 text-sm font-bold tracking-widest">
            <span aria-hidden className="h-3 w-3 rounded-sm bg-yellow-400" />
            FISIOFIT TEAM
          </div>
          <h1 className="mt-6 text-4xl font-black tracking-tight sm:text-5xl">FisioFit YouTube</h1>
          <p className="mt-4 max-w-xl leading-relaxed text-neutral-200">
            Herramienta de FisioFit App para que la dirección de FisioFit Team atienda los comentarios
            públicos de su canal, tanto en Shorts como en vídeos largos.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-5 text-sm font-semibold">
            <Link
              href="/privacidad/youtube/datos"
              className="rounded-lg bg-yellow-400 px-4 py-3 text-neutral-950"
            >
              Política de privacidad
            </Link>
            <Link href="/fisio/contenido/buffer#comentarios" className="underline underline-offset-4">
              Acceso de dirección
            </Link>
          </div>
        </div>
      </header>
      <article className="mx-auto max-w-3xl space-y-4 px-6 py-9 leading-relaxed [&_a]:underline [&_a]:underline-offset-4 [&_h2]:text-xl [&_h2]:font-bold">
        <h2>Qué hace la conexión</h2>
        <p>
          La dirección autoriza un canal de YouTube en Google. FisioFit comprueba que es el mismo que se ha
          seleccionado en Buffer. Solo la dirección puede activar, pausar o desvincular las respuestas
          automáticas.
        </p>
        <p>
          Si están activadas, FisioFit lee los comentarios nuevos de primer nivel y puede responder en el
          propio vídeo a agradecimientos y consultas sencillas sobre el reto RECUPERA, el programa y sus
          precios. Las consultas sobre lesiones, las críticas y las dudas que no reconoce pasan a revisión
          personal.
        </p>
        <h2>Qué puede hacer con el permiso de Google</h2>
        <p>
          FisioFit usa los servicios de la API de YouTube para identificar el canal autorizado, comprobar los
          vídeos públicos y sus comentarios y publicar respuestas. El permiso de Google incluye otras
          acciones, como modificar y eliminar vídeos. La herramienta no realiza esas acciones.
        </p>
        <p>
          Consulta las <a href="https://www.youtube.com/t/terms">condiciones de YouTube</a>, la{" "}
          <a href="https://policies.google.com/privacy">política de privacidad de Google</a> y{" "}
          <Link href="/privacidad/youtube/datos">cómo tratamos los datos de YouTube</Link>.
        </p>
      </article>
    </main>
  );
}
