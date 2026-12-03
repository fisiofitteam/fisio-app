"use client";

import { Activity, History, UserRound, Zap } from "lucide-react";

export function HomeActions({
  hasPendingFeedback,
  onAdapt,
  onFeedback,
  onHistory,
  onProfile,
}: {
  hasPendingFeedback: boolean;
  onAdapt: () => void;
  onFeedback: () => void;
  onHistory: () => void;
  onProfile: () => void;
}) {
  const actions = [
    { title: "Adaptar WOD", detail: "Sube una foto o pega el texto", Icon: Zap, onClick: onAdapt, highlight: true },
    { title: "Mis sensaciones", detail: "Registra cómo te ha ido", Icon: Activity, onClick: onFeedback, pending: hasPendingFeedback },
    { title: "Mi historial", detail: "Tus WODs y sus adaptaciones", Icon: History, onClick: onHistory },
    { title: "Mi perfil", detail: "Tus respuestas y tu acceso", Icon: UserRound, onClick: onProfile },
  ];

  return <nav className="pw-home-actions" aria-label="Accesos del adaptador">
    {actions.map(({ title, detail, Icon, onClick, highlight, pending }) => <button
      key={title}
      type="button"
      className={`pw-home-action${highlight ? " pw-home-action-primary" : ""}`}
      onClick={onClick}
    >
      {pending && <span className="pw-home-action-badge">Pendiente</span>}
      <Icon size={28} strokeWidth={2} aria-hidden="true" />
      <strong>{title}</strong>
      <span className="pw-home-action-detail">{detail}</span>
    </button>)}
  </nav>;
}
