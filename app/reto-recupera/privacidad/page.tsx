import Link from "next/link";
import "@/components/launch/launch.css";
export default function Page() {
  return (
    <main className="reto-app">
      <article className="reto-privacy">
        <Link href="/reto-recupera">← Volver a mi reto</Link>
        <h1>Tus respuestas en RECUPERA</h1>
        <p>
          Información específica del reto de enero de 2027, complementaria a la{" "}
          <Link href="/privacidad">política de privacidad de FisioFit</Link>.
        </p>
        <h2>Qué guardamos</h2>
        <p>
          Tu nombre, email, inscripción y progreso. Las actividades guardan tus
          respuestas sobre molestias, entrenamiento y objetivos, incluidos los
          borradores, para que puedas continuar desde otro dispositivo y
          consultar tu resumen. La contraseña se guarda como una huella segura;
          nunca en texto legible. Si entras con tu cuenta de paciente o del
          adaptador, se utiliza ese acceso.
        </p>
        <h2>Quién puede ver las respuestas</h2>
        <p>
          Tú y los perfiles autorizados de dirección y Head Success de FisioFit.
          Los demás participantes no las ven. Se utilizan para acompañar el reto
          y preparar la clase. No se envían a un modelo de inteligencia
          artificial ni se publican como testimonios.
        </p>
        <h2>Tu decisión</h2>
        <p>
          El tratamiento de las respuestas de salud se solicita mediante
          consentimiento explícito al inscribirte. Participar no te suscribe
          automáticamente a comunicaciones comerciales ni activa un programa de
          pago. Puedes retirar tu consentimiento y pedir que eliminemos tu
          participación a través del contacto indicado en la política de
          privacidad.
        </p>
        <h2 id="medicion">Visitas a la página de registro</h2>
        <p>
          FisioFit cuenta las visitas y estima cuántos navegadores abren la
          página. Para distinguir una primera visita de una recarga, usamos la
          cookie propia «ff-recupera-2027-seen». Solo se aplica a esta página
          de registro. Su valor es el mismo para todos (1). Caduca al finalizar
          el 31 de enero de 2027, hora peninsular española, sin renovarse.
        </p>
        <p>
          Guardamos dos contadores para todo el reto, sin identificadores de
          visitantes ni historial individual. La cookie no se envía al
          formulario ni se vincula a tu cuenta o a tus respuestas. Puedes
          eliminarla o bloquearla desde tu navegador y seguir apuntándote.
          La inscripción indica si se completó desde la página de registro.
          Comparamos los totales para estimar la conversión.
        </p>
        <h2>Grupo de WhatsApp</h2>
        <p>
          Tú decides si te unes. Al pulsar la invitación se abre WhatsApp y
          marcamos en tu inscripción que has pulsado el enlace para contar
          cuántas personas llegan a ese paso. No verificamos tu pertenencia al
          grupo ni enviamos tus respuestas a WhatsApp. Si te unes, los demás
          miembros pueden ver tu número. Puedes seguir el reto desde la app.
        </p>
        <h2>Vídeos y acceso</h2>
        <p>
          Al reproducir un vídeo incrustado, tu navegador conecta con el
          proveedor que lo aloja. Tu sesión del reto utiliza una cookie
          necesaria para reconocer tu cuenta, con una duración máxima de 90
          días. Cerrar sesión en el reto invalida esa sesión.
        </p>
        <h2>Responsable y derechos</h2>
        <p>
          Consulta los datos del responsable, proveedores, conservación y cómo
          ejercer tus derechos en la{" "}
          <Link href="/privacidad">política de privacidad de FisioFit</Link>.
          Estas actividades ayudan a reflexionar sobre tu vuelta al
          entrenamiento; no sustituyen una valoración individual ni garantizan
          recuperar un movimiento en una semana.
        </p>
      </article>
    </main>
  );
}
