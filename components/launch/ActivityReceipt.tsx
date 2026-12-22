import { ArrowRight, Check, PencilLine } from "lucide-react";
import {
  answerText,
  formatDate,
  type ActivityDTO,
} from "@/lib/launch/contracts";

const labels: Record<string, string> = {
  movement: "Movimiento que quiero recuperar",
  duration: "Tiempo con molestias",
  training: "Qué hago cuando toca ese movimiento",
  tried: "Qué he probado",
  evolution: "Cómo he evolucionado",
  obstacles: "Lo que más me cuesta",
  moments: "Cuándo lo noto más",
  miss: "Lo que más me fastidia",
  feeling: "Cómo me siento",
  outside: "Cómo me afecta fuera del box",
  situation: "Qué me habría gustado hacer",
  setting: "Dónde quiero volver a hacerlo",
  future: "Mi objetivo",
  meaning: "Por qué me importa",
  firstWin: "Mi primer avance",
  classQuestion: "Mi duda para la clase",
};

function ClosingMessage({
  id,
  name,
  classOpen,
}: {
  id: string;
  name?: string;
  classOpen: boolean;
}) {
  const firstName = name?.trim().split(/\s+/)[0];
  const greeting = firstName ? `, ${firstName}` : "";
  if (classOpen)
    return (
      <p>
        Gracias por completar esta actividad{greeting}. Puedes consultar tus
        respuestas aquí y en "Mi resumen".
      </p>
    );
  switch (id) {
    case "punto-partida":
      return (
        <>
          <p>
            Gracias por dedicarle este rato{greeting}. El equipo leerá tus
            respuestas para preparar las siguientes actividades y la clase del
            jueves.
          </p>
          <p>
            Ya tienes tu punto de partida. Cuando expliquemos las progresiones,
            estas respuestas te ayudarán a saber por dónde empezar.
          </p>
          <p>
            El martes veremos qué echas de menos al entrenar y el miércoles
            concretaremos tu objetivo.
          </p>
        </>
      );
    case "echas-menos":
      return (
        <>
          <p>Gracias por contarnos cómo lo estás viviendo{greeting}.</p>
          <p>
            Fíjate en la última respuesta. El miércoles te pediremos que pienses
            en esa situación y nos cuentes qué te gustaría poder hacer la
            próxima vez que se repita.
          </p>
        </>
      );
    default:
      return (
        <>
          <p>
            Gracias{greeting}. Ya has definido qué quieres volver a hacer y qué
            sería para ti un primer avance.
          </p>
          <p>
            El jueves 14 a las 19:30 h (hora peninsular) veremos cómo pasar de
            ese primer avance a tu objetivo. Abre "Mi resumen" al empezar la
            clase para tener tu caso delante mientras vemos los ejemplos.
          </p>
        </>
      );
  }
}

export function ActivityReceipt({
  activity,
  name,
  classOpen,
  onEdit,
  onSummary,
}: {
  activity: ActivityDTO;
  name?: string;
  classOpen: boolean;
  onEdit: () => void;
  onSummary: () => void;
}) {
  const answers = activity.response?.answers || {};
  const rows = activity.questions
    .map((q) => ({
      id: q.id,
      title: labels[q.id] || q.title,
      value: answerText(answers, q.id),
    }))
    .filter((row) => row.value.trim());
  return (
    <article className="reto-receipt">
      <header>
        <span className="reto-kicker">
          {activity.eyebrow} · {formatDate(activity.date)}
        </span>
        <span className="reto-saved" role="status">
          <Check size={15} strokeWidth={2.5} /> Guardado
        </span>
      </header>
      <h1>
        Actividad <em>completada</em>
      </h1>
      <div className="reto-receipt-copy">
        <ClosingMessage id={activity.id} name={name} classOpen={classOpen} />
      </div>
      <h2>{activity.title}</h2>
      <dl className="reto-receipt-grid">
        {rows.map(({ id, title, value }) => (
          <div key={id}>
            <dt>{title}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="reto-button-row">
        <button type="button" className="reto-secondary" onClick={onEdit}>
          <PencilLine size={16} /> Revisar respuestas
        </button>
        <button type="button" className="reto-primary" onClick={onSummary}>
          Ver mi resumen <ArrowRight size={17} />
        </button>
      </div>
    </article>
  );
}
