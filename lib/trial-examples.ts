// Propuestas de revisión. No son publicaciones ni trabajos de la cola.
type Example = {
  title: string;
  angle: string;
  hooks: [string, string];
  scenes: [string, string, string];
  visual: string;
  ref: string;
};

export const trialExamples: [Example, ...Example[]] = [
  {
    title: "Dominadas",
    angle: "Volver a enlazar sin tener que hacer toda la serie seguida",
    hooks: [
      "¿Puedes hacer dominadas sueltas, pero cuando las enlazas te duele el hombro?",
      "Una dominada, sin problema. Enlazas dos y te pincha el hombro.",
    ],
    scenes: [
      "Hoy tocan diez. Si las haces de una en una, practicas cero enlaces.",
      "De dos en dos, cinco.",
      "¿Y si de momento tu hombro solo tolera uno? Pues dos seguidas y las otras ocho sueltas. Siguen siendo diez.",
    ],
    visual:
      "Un atleta de perfil en la barra y diez puntos. Une solo los que van seguidos. El contador de enlaces pasa de cero a cinco y después a uno.",
    ref: "https://www.instagram.com/reel/DgQdviitVki/",
  },
  {
    title: "Toes to bar",
    angle: "Adaptar el WOD y saber qué te queda por recuperar",
    hooks: [
      "¿Cambias los toes to bar por sit-ups porque te duele el hombro?",
      "¿Llevas meses haciendo sit-ups y echas de menos los toes to bar?",
    ],
    scenes: [
      "Los sit-ups te resuelven el WOD.",
      "Para volver a la barra, concreta.",
      "¿Te molesta al colgarte, al balancearte o al subir los pies?",
    ],
    visual:
      "Del suelo a la barra. El dibujo se detiene tres veces. Se ilumina el hombro al colgarse, al balancearse y al subir los pies, como tres posibilidades.",
    ref: "https://www.instagram.com/reel/DfUs3BwNFJW/",
  },
  {
    title: "Fondos",
    angle: "Lo que sabemos después de descansar",
    hooks: [
      "¿El hombro ya no te duele o llevas dos semanas sin hacer fondos?",
      "Dos semanas sin dolor de hombro. Dos semanas sin tocar las anillas.",
    ],
    scenes: [
      "Que no te moleste en el día a día es buena señal.",
      "Ahora falta saber qué pasa",
      "cuando vuelves a sostener tu peso en las anillas.",
    ],
    visual:
      "El calendario avanza catorce días. Las anillas siguen quietas. Al volver al apoyo, la atención pasa de los días al hombro.",
    ref: "https://www.instagram.com/reel/DfhY4bIOqZj/",
  },
  {
    title: "Snatch",
    angle: "Recuperar la confianza al recibir la barra",
    hooks: [
      "¿Te da miedo meterte debajo de la barra en el snatch?",
      "El power snatch te sale. El squat snatch te da respeto.",
    ],
    scenes: [
      "Haces un power y bajas en sentadilla.",
      "Misma barra. Acabas en la misma posición.",
      "Pero ¿te fías del hombro para recibirla directamente ahí?",
    ],
    visual:
      "Dos siluetas llegan a la misma sentadilla. Repite solo la recepción y marca con una línea amarilla a qué altura se fija la barra en cada intento.",
    ref: "https://www.instagram.com/reel/DfpV8UFNgtj/",
  },
  {
    title: "Remo",
    angle: "Medir lo que ya toleras en el remo",
    hooks: [
      "¿Te molesta la lumbar en el remo? Hay un dato que igual no apuntas.",
      "¿Te molesta la espalda desde la primera palada o al final del remo?",
    ],
    scenes: [
      "Mismo ritmo. Ayer empezó en el metro cien. Hoy, en el cuatrocientos.",
      "Si solo apuntas “dolor”, parecen dos días iguales.",
      "Anota el metro en que empezó.",
    ],
    visual:
      "Dos recorridos de 500 m al mismo ritmo. Un punto señala cuándo apareció la molestia en cada ejemplo, a los 100 y a los 400 m.",
    ref: "https://www.instagram.com/reel/DfDFGZyNNuW/",
  },
];
