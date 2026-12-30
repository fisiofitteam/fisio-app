import Link from "next/link";
export const metadata = {
  title: "Política de privacidad · FisioFit YouTube",
  description: "Privacidad y controles de la conexión de FisioFit Team con la API de YouTube.",
};
export default function Datos() {
  return (
    <main className="min-h-screen bg-neutral-50 text-neutral-900">
      <article className="mx-auto max-w-3xl space-y-4 px-6 py-10 leading-relaxed [&_a]:underline [&_a]:underline-offset-4 [&_h2]:pt-3 [&_h2]:text-xl [&_h2]:font-bold">
        <Link className="text-sm font-bold" href="/privacidad/youtube">
          ← FisioFit YouTube
        </Link>
        <h1 className="text-3xl font-black tracking-tight">Política de privacidad de FisioFit YouTube</h1>
        <p className="text-sm text-neutral-600">30 de diciembre de 2026</p>
        <p>
          Ales Faus Sánchez, bajo la marca FisioFit Team, gestiona esta integración privada con los servicios
          de la API de YouTube. Se aplican también las{" "}
          <a href="https://www.youtube.com/t/terms">condiciones de YouTube</a> y la{" "}
          <a href="https://policies.google.com/privacy">política de privacidad de Google</a>.
        </p>
        <h2>Datos y finalidad</h2>
        <p>
          La dirección de FisioFit conecta la cuenta de su canal mediante Google. FisioFit lee el
          identificador de canal, los identificadores y la visibilidad de los vídeos, el texto de los
          comentarios públicos y sus respuestas, el autor, el estado y la fecha. Usa estos datos para
          verificar el canal, reconocer consultas sencillas, evitar duplicados, avisar a dirección o responder
          públicamente desde el canal autorizado. Si comentas, evita publicar datos de salud o contacto.
        </p>
        <h2>Qué se comparte</h2>
        <p>
          El servidor contrasta el identificador del canal con el que facilita Buffer. Para componer una
          respuesta entre frases revisadas, Claude, de Anthropic, recibe la categoría de consulta, la red y un
          indicador sobre el registro del reto. No recibe tu nombre, identificadores, enlaces ni el texto del
          comentario. YouTube recibe las respuestas públicas. Los avisos del móvil son genéricos.
        </p>
        <h2>Conservación y seguridad</h2>
        <p>
          Se utilizan cookies de sesión y una cookie temporal para validar el acceso de Google. Las
          credenciales y el permiso renovable se guardan cifrados. Solo dirección tiene acceso al historial,
          que se depura automáticamente a los 30 días. Incluye la categoría, una referencia para evitar
          duplicados, el enlace público, el estado y la respuesta, sin guardar el texto original del
          comentario ni el nombre del autor.
        </p>
        <h2>Cómo retirar el acceso</h2>
        <p>
          En <Link href="/fisio/contenido/buffer#comentarios">Respuestas automáticas</Link>, la dirección
          puede pausar los envíos o elegir “Desvincular YouTube” para revocar el permiso y eliminar de
          FisioFit el acceso renovable, el identificador del canal vinculado y el historial de YouTube.
          También puede retirar el permiso en la{" "}
          <a href="https://security.google.com/settings/security/permissions">
            configuración de seguridad de Google
          </a>
          . La app comprueba si el acceso sigue vigente incluso cuando las respuestas están pausadas. Las
          respuestas ya publicadas se gestionan desde YouTube.
        </p>
        <p>
          Para consultar, corregir o solicitar la eliminación de tus datos escribe a{" "}
          <a href="mailto:fisiofitteam@fisiofitteam.com">fisiofitteam@fisiofitteam.com</a>. Consulta también
          la <Link href="/privacidad">política general de FisioFit App</Link>.
        </p>
      </article>
    </main>
  );
}
