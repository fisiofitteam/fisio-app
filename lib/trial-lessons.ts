// Escenas sincronizadas con el dibujo. El piloto conserva la misma enseñanza en cada pareja.
type Lesson = { scenes: [string, string, string, string, string]; visual: string };
export const seriesLessons = {
  kip: {
    scenes: [
      "Mira cómo terminas la primera. Si haces una suelta, pasas la barbilla por encima de la barra y te bajas.",
      "Para enlazar, te separas de la barra, pasas por debajo y aprovechas el balanceo para volver a subir. Eso es un enlace.",
      "Imagina que hoy tocan diez dominadas. De una en una, ¿cuántos enlaces haces? Cero. De dos en dos, cinco.",
      "¿Y si el primer enlace te va bien, pero al quinto ya te molesta? Pues puedes hacer dos seguidas y las otras ocho sueltas.",
      "Siguen siendo diez dominadas, pero solo has hecho un enlace. Así que, además de las repes, apunta cuántos enlaces toleras.",
    ],
    visual:
      "Compara bajarse con iniciar la siguiente dominada. Une los puntos de las repeticiones enlazadas y compara cero, cinco y un enlace.",
  },
  toes: {
    scenes: [
      "Los sit-ups te vienen de lujo para terminar el entreno. Pero hay una diferencia bastante importante. En el suelo, tu hombro no sostiene tu peso.",
      "Y ojo, porque si ya te molesta nada más colgarte, cambiar los pies a la barra por subir las rodillas sigue dejándote colgado.",
      "Ahora imagina que colgarte te va bien. ¿En qué momento empieza a molestarte? ¿Al balancearte o cuando intentas tocar la barra?",
      "Si el balanceo va bien y solo molesta al final, puedes probar a subir las rodillas manteniendo ese mismo balanceo.",
      "Así que antes de elegir la adaptación, separa tres cosas. Colgarte, balancearte y subir los pies. ¿Cuál puedes mantener hoy?",
    ],
    visual:
      "Del sit-up al cuelgue. Destaca la suspensión que se mantiene al levantar las rodillas y compara el balanceo con los dos recorridos.",
  },
  fondos: {
    scenes: [
      "Llevas dos semanas sin hacer fondos. Te vistes, conduces, duermes de ese lado y el hombro va de lujo. Hasta ahí, genial.",
      "Ahora mira esto. Una cosa es sostenerte arriba con los codos estirados y otra, controlar la bajada hasta el fondo.",
      "¿Cómo puedes probarlo sin jugártela con todo tu peso? Baja las anillas hasta que puedas apoyar los pies y ayudarte con las piernas.",
      "Si arriba vas bien, mantén la misma ayuda y prueba una bajada corta. Así puedes ver hasta dónde te resulta cómodo bajar.",
      "Si cada día bajas más y a la vez te ayudas menos, ¿qué ha cambiado? Las dos cosas. Prueba a cambiar una cada vez.",
    ],
    visual:
      "Calendario de dos semanas, apoyo alto y fondo. Baja las anillas para apoyar los pies y separa la ayuda de piernas del recorrido.",
  },
  snatch: {
    scenes: [
      "Mira estos dos levantamientos. En el primero recibes la barra arriba, bloqueas los codos y luego bajas tranquilamente en sentadilla.",
      "En el segundo te metes debajo de la barra y la recibes directamente abajo. Si paro la imagen aquí, son clavados.",
      "Ahora rebobina y fíjate en el momento en que estiras los codos. En uno ya tienes la barra estable antes de bajar. En el otro, todavía estás entrando.",
      "Si haces bien el primero, antes de volverte loco con la movilidad, prueba con un palo a recibir un poquito más abajo de lo habitual.",
      "La pregunta es muy concreta. ¿Te cuesta estar ahí abajo o lo que te da respeto es llegar ahí de golpe?",
    ],
    visual:
      "Compara power más sentadilla y squat snatch. Congela la posición final, rebobina al bloqueo y señala una recepción intermedia con un palo.",
  },
  remo: {
    scenes: [
      "Mira qué pasa al terminar la palada. Si doblas las rodillas nada más acabar el tirón, le estás poniendo un obstáculo al mango.",
      "Para volver hacia delante tienes que levantar las manos y pasar por encima de las rodillas. Fíjate en la curva que dibuja el mango.",
      "Prueba esto en la vuelta. Primero estira los brazos. Después inclina el tronco hacia delante desde la cadera, con las piernas todavía estiradas.",
      "Cuando las manos hayan pasado las rodillas, ya puedes doblarlas y dejar que el asiento se deslice hacia delante.",
      "¿Ves cómo ahora el mango va mucho más recto? Esto no te dice por qué te duele la espalda. Te da una cosa concreta que probar.",
    ],
    visual:
      "Contrasta la trayectoria del mango al adelantar las rodillas con una vuelta por fases. Brazos, cadera y después rodillas.",
  },
  muerto: {
    scenes: [
      "El lunes acabas la fuerza con cinco pesos muertos pesados. Todo bien. El miércoles tienes bastante menos peso y acabas con la espalda frita.",
      "Venga, mira la pizarra. Cinco pesos muertos por ronda y te han salido seis rondas. ¿Cuántas veces has levantado la barra?",
      "Treinta. Ahora añade lo que hay entre medias. Por ejemplo, cada vez que sueltas la barra te subes al remo.",
      "Si solo anotas los kilos, el miércoles parece el día fácil. Pero has cambiado el peso, la cantidad de trabajo y lo que haces entre series.",
      "En el próximo entreno apunta también en qué ronda empieza a molestarte y qué ejercicio acabas de hacer. Ahí ya tienes una pista.",
    ],
    visual:
      "Contrasta cinco levantamientos en fuerza con seis rondas de cinco. Registra el ejercicio previo y la ronda en la que empieza a molestar.",
  },
  wall: {
    scenes: [
      "Mira las dos mitades de un wall ball. Haces la sentadilla, empujas el balón y lo mandas a la diana. Hasta ahí, todo bien.",
      "Ahora viene la otra mitad. El balón cae, lo recoges delante de la cara y frenas su bajada mientras entras en la siguiente sentadilla.",
      "Si dejas que caiga al suelo en cada repetición, puedes darle diez veces a la diana sin practicar ni una sola recepción.",
      "¿Cómo puedes trabajar esa parte por separado? Por ejemplo, con un balón ligero, un lanzamiento corto y una recepción a la altura de la cara.",
      "Así puedes comprobar cómo te sienta recogerlo antes de volver a lanzarlo tan alto. La diana solo te cuenta la mitad de la historia.",
    ],
    visual:
      "Separa el lanzamiento de la recepción. Cuenta diez dianas con cero recepciones y enseña la vuelta del balón en un recorrido corto.",
  },
  press: {
    scenes: [
      "En la primera repetición tienes la barra colocada en los hombros. Flexionas un poco las rodillas, empujas con las piernas y terminas arriba.",
      "Ahora mira lo que pasa entre la primera y la segunda. La barra viene bajando y tienes que volver a recibirla sobre los hombros.",
      "Si la dejas caer de golpe y justo ahí notas la molestia, hacer otro press suelto te da muy poca información sobre esa bajada.",
      "Prueba con una barra ligera a separar los dos momentos. Primero vuelve a apoyar la barra, haz una pausa y después vuelve a empujar.",
      "Fíjate en cuándo aparece la molestia. ¿Al bajar la barra, al apoyarla o cuando vuelves a empujar? Cada respuesta te da una pista distinta.",
    ],
    visual:
      "Subida aislada, recepción en hombros y pausa antes del segundo impulso. Señala la fase en que aparecen las molestias.",
  },
  clean: {
    scenes: [
      "Mira dónde empieza el movimiento en un hang clean. Tienes la barra en las manos, la llevas por encima de las rodillas y desde ahí tiras.",
      "Ahora ponla en el suelo. Para llegar a esa misma altura tienes que despegarla y pasar las rodillas. Ese trozo antes te lo saltabas.",
      "Si lo que te da respeto es justo ese primer tirón, hay más opciones que salir siempre desde arriba o irte directo al suelo.",
      "Por ejemplo, puedes colocar la barra sobre bloques para empezar justo por debajo de las rodillas y practicar solo el despegue, con poco peso.",
      "Así puedes ir cambiando la altura de salida sin tener que cambiar también los kilos. ¿Desde dónde vuelves a tirar con confianza?",
    ],
    visual:
      "Recorre el espacio entre el suelo y el hang. Muestra una altura intermedia como alternativa para practicar el primer tirón.",
  },
  squat: {
    scenes: [
      "El otro día hiciste una sentadilla pesada sin problema. Hoy tienes cinco rondas de diez sentadillas y en la cuarta ya te molesta la lumbar.",
      "Mira el detalle que se pierde si solo comparas el peso. En la primera prueba bajas una vez y vuelves a subir.",
      "En la segunda ya llevas treinta sentadillas antes de empezar esa cuarta ronda. Y cuando termines el entreno llevarás cincuenta.",
      "Para comparar dos días, fíjate también en la profundidad. Imagina que con la barra pesada bajas hasta aquí y en el entreno bajas bastante más.",
      "Pon una referencia a la misma altura en los dos casos. Así podrás ver si la diferencia aparece al bajar más o al acumular trabajo.",
    ],
    visual:
      "Una repetición de fuerza frente a cinco rondas. Señala una referencia común de profundidad y observa la diferencia con el paso de las rondas.",
  },
} satisfies Record<string, Lesson>;
