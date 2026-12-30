import { reviewNames } from "./ceo-review-periods";

const generic = { title: "FisioFit", body: "Tienes un nuevo aviso. Abre la app para consultarlo." };

// Las notificaciones internas pueden incluir nombres, texto de chat, importes
// o datos clínicos incluso en el título. Nunca copiamos esos campos al móvil.
// Solo distinguimos variantes conocidas y contadores de formatos cerrados.
export function pushPreview(source: "patient" | "team", { type, title }: { type: string; title: string }) {
  if (source === "patient") {
    return type === "daily_reminder"
      ? { title: "FisioFit", body: "Tienes actividades pendientes para hoy. Abre la app para consultarlas." }
      : generic;
  }

  switch (type) {
    case "ceo_sofia_onboarding":
      return { title: "Sofía ha cerrado una venta", body: "Ya puedes dar la bienvenida al nuevo cliente." };
    case "ceo_period_review": {
      const report = title === reviewNames.weekly + " disponible" ? "Informe semanal"
        : title === reviewNames.monthly + " disponible" ? "Cierre mensual"
        : title === reviewNames.quarterly + " disponible" ? "Cierre trimestral"
        : "Informe";
      return { title: report + " del CEO IA ya disponible", body: "Consulta los cambios y las propuestas pendientes." };
    }
    case "grok_ceo_daily":
      return { title: "Informe diario del CEO IA disponible", body: "Ya puedes consultarlo en tu panel." };
    case "ceo_instagram_post":
      if (title === "Publicado en Instagram") return { title: "Publicado en Instagram", body: "Ya puedes ver la publicación en el calendario." };
      if (title === "Instagram · Publicación detenida") return { title: "Publicación de Instagram detenida", body: "Revisa la pieza en el calendario." };
      return { title: "Comprueba el envío a Instagram", body: "Revisa el estado de la publicación en el calendario." };
    case "trial_pilot":
      return title === "Trial Reels · Revisión semanal"
        ? { title: "Trial Reels · Revisión semanal", body: "Revisa las piezas de esta semana antes de programarlas." }
        : { title: "Revisa un Trial Reel", body: "Comprueba su estado en el calendario." };
    case "ceo_buffer": {
      if (title === "Renueva la conexión de Buffer") return { title: "Renueva la conexión de Buffer", body: "Revisa el acceso desde Contenido." };
      const publication = /^(Shorts|TikTok) · (Termina|Revisa) la publicación$/.exec(title);
      if (publication) return { title: publication[2] + " la publicación de " + publication[1], body: "Consulta la pieza en Buffer." };
      const comment = /^(YouTube|TikTok) · (Revisa la conexión|Comentario para ti|Comprueba el envío)$/.exec(title);
      if (comment) return { title: comment[1] + " · " + comment[2], body: "Revisa los comentarios en Contenido." };
      return { title: "Hay novedades en Buffer", body: "Consulta los detalles en Contenido." };
    }
    case "ceo_organic_trial": {
      const version = /^Reel para compartir · Versión ([A-E])$/.exec(title)?.[1];
      if (version) return { title: "Trial Reels · Comparte la versión " + version, body: "Es la recomendada para compartir con todos en Instagram." };
      return { title: title === "Reel sin ganadora clara" ? "Trial Reels · Sin ganadora clara" : "Trial Reels · Resultados disponibles", body: "Compara las versiones antes de compartir el reel." };
    }
    case "support_new":
      return {
        title: title === "Nuevo problema del equipo" ? "El equipo ha comunicado un problema"
          : title === "Nueva propuesta de mejora" ? "Nueva propuesta de mejora" : "Nuevo aviso de soporte",
        body: "Ya puedes revisarlo en Soporte y mejoras.",
      };
    case "support_update":
      return { title: "Hay novedades en tu aviso de soporte", body: "Consulta el seguimiento en Soporte y mejoras." };
    case "lead_new":
      return { title: "Nuevo lead sin contactar", body: "Revisa la ficha para hacer el primer contacto." };
    case "lead_assigned":
      return { title: "Te han asignado un lead", body: "Contacta con él antes de la llamada." };
    case "lead_rescheduled":
      return { title: "Un lead ha cambiado su cita", body: "Consulta la nueva fecha y hora de la llamada." };
    case "call_reminder":
      return { title: "Envía el recordatorio de la llamada", body: "Recuerda incluir el vídeo previo en el WhatsApp." };
    case "community_post_today":
      return { title: "Hoy te toca publicar en la comunidad", body: "Consulta tu publicación en el calendario de la comunidad." };
    case "community_post_assigned":
      return { title: "Te han asignado una publicación", body: "Revisa la fecha y el contenido en Comunidad." };
    case "patient_call_new": {
      const kind = /^📞 Toca llamada de (optimización|renovación)$/.exec(title)?.[1];
      return { title: "Toca agendar una llamada" + (kind ? " de " + kind : ""), body: "Elige fecha y hora en Llamadas." };
    }
    case "patient_new_unassigned":
      if (title === "Nueva reserva de plaza") return { title: "Nueva reserva de plaza", body: "Ya puedes consultar la reserva en la ficha." };
      return { title: "Nueva alta pendiente de asignación", body: "Elige quién se encargará del seguimiento." };
    case "subscription_ended": {
      const status = title === "Suscripción PayPal cancelled" ? "Suscripción de PayPal cancelada"
        : title === "Suscripción PayPal expired" ? "Suscripción de PayPal vencida"
        : title === "Suscripción PayPal suspended" ? "Suscripción de PayPal suspendida"
        : "Ha cambiado una suscripción de PayPal";
      return { title: status, body: "Revisa el estado de la suscripción en la app." };
    }
    case "subscription_payment_failed":
      return { title: "Ha fallado el cobro de una cuota de PayPal", body: "Revisa la suscripción en la app." };
    case "sale_payment_failed":
      return { title: "Ha fallado un cobro", body: "Revisa el estado del pago en la app." };
    case "sale_refunded":
      return { title: "Se ha reembolsado una venta", body: "Ya puedes consultar el reembolso en la app." };
    case "program_ending":
      return { title: "Un programa está a punto de terminar", body: "Revisa los próximos pasos en el calendario." };
    case "chat_mention":
      return { title: "Te han mencionado en el chat", body: "Abre la conversación para leer el mensaje." };
    case "weekly_report_ready": {
      if (title === "Ejecutivo semanal ADVANCE") return { title: "Resumen semanal de ADVANCE disponible", body: "Ya puedes consultar el informe del equipo." };
      const count = /^Nuevos resumenes semanales \(([1-9]\d{0,3})\)$/.exec(title)?.[1];
      return { title: count ? count + " resúmenes semanales disponibles" : "Resumen semanal disponible", body: "Ya puedes revisar la evolución de la semana." };
    }
    case "patient_calls_week":
    case "patient_calls_week_ceo": {
      const team = type === "patient_calls_week_ceo";
      const pattern = team ? /^📞 Llamadas del equipo esta semana \(([1-9]\d{0,3})\)$/ : /^📞 Esta semana: ([1-9]\d{0,3}) llamadas?$/;
      const count = pattern.exec(title)?.[1];
      const calls = count ? count + (count === "1" ? " llamada" : " llamadas") : "Llamadas";
      return { title: calls + (team ? " del equipo" : "") + " esta semana", body: "Consulta la planificación de las llamadas." };
    }
    default:
      return generic;
  }
}
