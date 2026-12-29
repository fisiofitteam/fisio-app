const accessUrl = "https://app.fisiofitteam.com/reto-recupera#entrar";

export type MessageContent = {
  title: string;
  text: string;
  poll?: { question: string; options: string[] };
};

export type Schedule = { date: string; time: string };
export type SavedMessage = MessageContent & {
  revision: number;
  // Earlier edits contain only the copy. A null schedule is the pinned welcome.
  schedule?: Schedule | null;
};
export type ScheduledMessage = MessageContent & {
  id: string;
  schedule: Schedule | null;
};
export type MessageDay = {
  key: string;
  label: string;
  day: string;
  messages: ScheduledMessage[];
};

// Los saltos de línea y asteriscos se conservan al pegar en WhatsApp.
export const templates: ScheduledMessage[] = [
  {
    id: "welcome",
    schedule: null,
    title: "Bienvenida al grupo",
    text: `¡Muy buenas, equipo! Soy Ales, el fisio de FisioFitCross 👋🏻

Lo primero, guardadme un hueco el *jueves 14 de enero a las 19:30 h* (hora peninsular). Ese día vamos a ver en directo cómo volver a meter en un WOD ese movimiento que ahora cambiáis por el hombro.

Del lunes 11 al miércoles 13 os pasaré una actividad cada mañana. En 5-10 minutillos la tenéis hecha.

El grupo está cerrado para que no se pierdan los avisos. Las preguntas se contestan en la app y vuestras respuestas no se publican aquí.

Ya podéis entrar en *Bienvenida* 👇🏻
${accessUrl}`,
  },
  {
    id: "coach",
    schedule: { date: "2027-01-08", time: "18:30" },
    title: "Hoy os toca hacer de coach",
    text: `A ver, equipo, hoy os toca hacer de coach un momento 😂

Imaginad que estoy calentando el squat snatch y el hombro va de lujo. Empieza el WOD y en la tercera ronda ya lo estoy notando.

Y ahí voy yo a preguntaros si le quito kilos a la barra.

Antes de contestarme, solo podéis hacerme una pregunta 👇🏻`,
    poll: {
      question: "¿Qué me preguntaríais primero?",
      options: [
        "¿Con cuántos kilos has calentado y cuántos llevas ahora?",
        "¿Cuántas repes seguidas estás haciendo?",
        "¿En qué parte del snatch te molesta?",
        "¿Qué tal acabaste la última vez que hiciste snatch?",
      ],
    },
  },
  {
    id: "clue",
    schedule: { date: "2027-01-10", time: "19:00" },
    title: "La pista que faltaba",
    text: `¿Os acordáis de lo de quitarle kilos a la barra?

Imaginad que he calentado con 20 kg y en el WOD llevo 50.

Ahora imaginad que sigo con los mismos 20 kg, pero calentando he hecho 3 repes sueltas y en el WOD llevo 3 rondas de 10.

¿Le quitaríais kilos a la barra en los dos casos? 😅

Mañana arrancamos con vuestro movimiento. Intentad recordar la última vez que salió en la pizarra y qué acabasteis haciendo ese día.

Con eso me vale. No hace falta que vayáis al box a probar nada 😉`,
  },
  {
    id: "starting-point",
    schedule: { date: "2027-01-11", time: "08:30" },
    title: "Tu punto de partida",
    text: `¡Buenos días, equipo! Al lío 💪🏻

Ya tenéis abierta *Tu punto de partida*.

Si dudáis entre varios movimientos, elegid el que más rabia os da cambiar cuando sale en la pizarra.

Y aquí sed sinceros, ¿eh? Que del “hoy voy a probar” a lo que acabáis haciendo cuando quedan 10 segundos para que pite el reloj hay un mundo 😂

Contadme qué hacéis cuando toca, qué habéis probado hasta ahora y dónde os atascáis 👇🏻
${accessUrl}`,
  },
  {
    id: "missing",
    schedule: { date: "2027-01-12", time: "08:30" },
    title: "Lo que estás echando de menos",
    text: `“¿Te apunto a las siete?”
“Espera, que voy a mirar el WOD.”

¿Os suena? 😅

Igual seguís entrenando cuatro días a la semana, pero hace meses que no le decís que sí a un colega sin mirar antes qué toca.

Y a lo mejor cuando más os acordáis del dichoso hombro es por la noche, al daros la vuelta en la cama.

Hoy quiero saber qué es lo que más os fastidia y cómo lo lleváis. En la última pregunta escribidlo tal cual me lo contaríais tomando un café al salir del box.

👉🏻 *Lo que estás echando de menos*
${accessUrl}`,
  },
  {
    id: "back-to-box",
    schedule: { date: "2027-01-13", time: "08:30" },
    title: "Tu vuelta al box",
    text: `Venga, equipo, ¡última actividad! 🙌🏻

Si quiero volver a hacer snatch y ayer hice tres con la barra vacía… ¿ya lo he recuperado?

Pues depende de para qué lo quiera, ¿no? 😂

Os pongo un ejemplo para *Tu vuelta al box* 👇🏻

*¿Qué quiero conseguir?* Hacer las cuatro rondas del WOD del viernes sin tener que cambiar los squat snatch.

*¿Qué sería ya un puntazo para mí?* Volver a recibir la barra abajo sin pensármelo tres veces.

Ahora pensad en vuestro entreno. ¿Por qué os hace tanta ilusión volver a hacerlo? ¿Qué sería para vosotros ese primer avance?

${accessUrl}`,
  },
  {
    id: "class-question",
    schedule: { date: "2027-01-13", time: "19:30" },
    title: "La pregunta para la clase",
    text: `Mañana a esta hora ya estaremos en directo 👀

Me interesa especialmente la última pregunta de hoy. *¿Qué duda te gustaría resolver en la clase del jueves?*

“Ales, calentando hago los toes-to-bar sin problema, pero en cuanto los meto en el WOD me molesta el hombro. ¿Cómo doy ese paso?”

Podéis elegir una de las preguntas o escribir la vuestra. Así puedo tenerlas en cuenta al preparar los ejemplos.

Si se os ha quedado alguna actividad a medias, sigue abierta 👇🏻
${accessUrl}`,
  },
  {
    id: "class-preview",
    schedule: { date: "2027-01-14", time: "09:00" },
    title: "Qué veremos en directo",
    text: `¡Buenos días, equipo! Hoy sí que sí 😏

Esta tarde voy a dibujar en la pizarra el WOD de la encuesta. Vamos a empezar por la última ronda de squat snatch e iremos hacia atrás.

Si con esos 20 kg la primera repe va de lujo, pero a la quinta me molesta, ¿le quito peso? ¿Parto la serie en dos? ¿Pruebo a recibir la barra más arriba?

Tened delante *Mi resumen*. Cuando yo cambie algo del snatch, quiero que penséis “Vale, ¿y esto cómo lo haría yo con mi movimiento?”.

Nos vemos a las *19:30 h, hora peninsular*. Reservaos entre 60 y 90 minutos 🙌🏻`,
  },
  {
    id: "summary",
    schedule: { date: "2027-01-14", time: "19:15" },
    title: "Preparar el resumen",
    text: `¡En 15 minutillos arrancamos! 🙌🏻

Abrid *Mi resumen* aquí 👇🏻
${accessUrl}

Si vais a seguir la clase desde el móvil, haced una captura de vuestro objetivo, vuestro primer avance y la pregunta que habéis dejado para hoy. Así lo tenéis a mano.

El botón para entrar en la clase se activa a las *19:30 h*. Si aún no os sale, todo en orden 😉`,
  },
  {
    id: "live",
    schedule: { date: "2027-01-14", time: "19:30" },
    title: "Acceso al directo",
    text: `¡Estamos en directo, equipo! 🔥

Entrad por aquí 👇🏻
${accessUrl}

Pulsad *La clase contigo* y después *Entrar en la clase*.

Si os falta alguna actividad, entrad igualmente, que empezamos ya 😉`,
  },
];

export function isCustomMessage(id: string) {
  return /^custom-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
    id,
  );
}

export const welcomeKey = "welcome";

// Store calendar days and local clock times separately. They never shift with
// the device time zone. Only use UTC to compute the weekday of a calendar date.
function dayNames(key: string) {
  if (key === welcomeKey)
    return { label: "Al inscribirse", day: "Al inscribirse" };
  const date = new Date(key + "T00:00:00Z");
  const format = (options: Intl.DateTimeFormatOptions) => {
    const value = date.toLocaleDateString("es-ES", {
      timeZone: "UTC",
      ...options,
    });
    return value.charAt(0).toUpperCase() + value.slice(1);
  };
  const year = key.startsWith("2027-") ? undefined : "numeric";
  return {
    label: format({
      weekday: "short",
      day: "numeric",
      month: key.startsWith("2027-01-") ? undefined : "short",
      year,
    }).replace(/[.,]/g, ""),
    day: format({ weekday: "long", day: "numeric", month: "long", year }),
  };
}

export function calendarDays(
  overrides: Record<string, SavedMessage>,
): MessageDay[] {
  const messages = templates.map((template) => ({
    ...template,
    ...overrides[template.id],
  }));
  for (const [id, saved] of Object.entries(overrides)) {
    if (isCustomMessage(id) && saved.schedule) {
      messages.push({ ...saved, id, schedule: saved.schedule });
    }
  }
  const slot = ({ schedule }: ScheduledMessage) =>
    schedule ? schedule.date + "T" + schedule.time : "";
  messages.sort((a, b) => slot(a).localeCompare(slot(b)));
  const days = new Map<string, MessageDay>();
  for (const message of messages) {
    const key = message.schedule?.date ?? welcomeKey;
    let group = days.get(key);
    if (!group) {
      group = { key, ...dayNames(key), messages: [] };
      days.set(key, group);
    }
    group.messages.push(message);
  }
  return Array.from(days.values());
}
