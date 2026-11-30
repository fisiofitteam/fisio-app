"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type TeamMember = {
  id: string;
  fullName: string;
  email: string | null;
  role: string;
  extraRoles: string[];
  active: boolean;
  hasPassword: boolean;
  pendingInvite: boolean;
  lastLoginAt: string | null;
};

const ROLE_LABELS: Record<string, string> = {
  ceo: "CEO",
  head_success: "Head of Success",
  fisio: "Fisioterapeuta",
  setter: "Setter",
  closer: "Closer",
};

const ROLE_OPTIONS = [
  { value: "fisio", label: "Fisioterapeuta" },
  { value: "head_success", label: "Head of Success" },
  { value: "setter", label: "Setter" },
  { value: "closer", label: "Closer" },
];

export function InviteView({ currentUserId, canDelete = false, team, canEditCompensation = false, canEditRoles = false }: { currentUserId: string; canDelete?: boolean; team: TeamMember[]; canEditCompensation?: boolean; canEditRoles?: boolean }) {
  const router = useRouter();
  const [showNew, setShowNew] = useState(false);
  const [compFor, setCompFor] = useState<TeamMember | null>(null);
  const [extraRolesFor, setExtraRolesFor] = useState<TeamMember | null>(null);

  const [deleting, setDeleting] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");
  async function removeMember(m: TeamMember) {
    if (!confirm('¿Eliminar a ' + m.fullName + ' del equipo? Perderá el acceso al confirmar. Sus pacientes terminados conservarán su nombre en el historial.')) return;
    setDeleting(m.id);
    setDeleteError("");
    try {
      const res = await fetch('/api/professionals/' + m.id, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo eliminar');
      router.refresh();
    } catch (e) { setDeleteError(e instanceof Error ? e.message : 'Error de conexión'); }
    finally { setDeleting(null); }
  }

  async function impersonate(m: TeamMember) {
    if (!confirm(`Vas a entrar en el panel de ${m.fullName} como si fueras esa persona. Podrás volver a tu cuenta en cualquier momento. ¿Continuar?`)) return;
    const res = await fetch("/api/admin/impersonate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ professionalId: m.id }),
    });
    if (res.ok) {
      window.location.href = "/fisio";
    } else {
      const d = await res.json().catch(() => ({}));
      alert(d.error || "No se pudo entrar.");
    }
  }

  async function resendInvite(id: string) {
    if (!confirm("¿Reenviar invitación por email?")) return;
    const res = await fetch("/api/admin/invite", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      alert("Invitación reenviada");
      router.refresh();
    } else {
      alert("Error al reenviar");
    }
  }

  return (
    <>
      <div className="flex justify-end mb-3">
        <button onClick={() => setShowNew(true)} className="btn btn-primary text-xs">
          + Invitar profesional
        </button>
      </div>

      {deleteError && <p role="alert" className="text-sm text-red-600 mb-3">{deleteError}</p>}
      <section className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-neutral-500 uppercase border-b border-neutral-200">
              <th className="text-left py-2 px-2 font-medium">Nombre</th>
              <th className="text-left py-2 px-2 font-medium">Email</th>
              <th className="text-left py-2 px-2 font-medium">Rol</th>
              <th className="text-left py-2 px-2 font-medium">Estado</th>
              <th className="text-right py-2 px-2 font-medium">Último acceso</th>
              <th className="text-right py-2 px-2"></th>
            </tr>
          </thead>
          <tbody>
            {team.map((m) => (
              <tr key={m.id} className={`border-b border-neutral-100 ${!m.active ? "opacity-50" : ""}`}>
                <td className="py-2 px-2 font-medium">{m.fullName}</td>
                <td className="py-2 px-2 text-neutral-600 font-mono text-xs">{m.email ?? <span className="text-neutral-300">—</span>}</td>
                <td className="py-2 px-2">
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className="text-[10px] uppercase bg-neutral-100 text-neutral-700 px-2 py-0.5 rounded">
                      {ROLE_LABELS[m.role] ?? m.role}
                    </span>
                    {m.extraRoles.map((r) => (
                      <span
                        key={r}
                        className="text-[10px] uppercase bg-amber-100 text-amber-800 px-2 py-0.5 rounded"
                        title="Rol adicional"
                      >
                        + {ROLE_LABELS[r] ?? r}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="py-2 px-2">
                  {!m.active ? (
                    <span className="text-[10px] uppercase bg-neutral-100 text-neutral-500 px-2 py-0.5 rounded">Inactivo</span>
                  ) : m.hasPassword ? (
                    <span className="text-[10px] uppercase bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">✓ Activo</span>
                  ) : m.pendingInvite ? (
                    <span className="text-[10px] uppercase bg-amber-100 text-amber-800 px-2 py-0.5 rounded">⏳ Invitación pendiente</span>
                  ) : (
                    <span className="text-[10px] uppercase bg-red-100 text-red-800 px-2 py-0.5 rounded">Invitación caducada</span>
                  )}
                </td>
                <td className="text-right py-2 px-2 text-xs text-neutral-500">
                  {m.lastLoginAt ? new Date(m.lastLoginAt).toLocaleDateString("es-ES", { day: "numeric", month: "short" }) : <span className="text-neutral-300">—</span>}
                </td>
                <td className="text-right py-2 px-2 whitespace-nowrap">
                  {(!m.hasPassword || m.pendingInvite) && m.active && (
                    <button onClick={() => resendInvite(m.id)} className="text-[11px] text-blue-600 hover:underline mr-3">
                      Reenviar
                    </button>
                  )}
                  {canEditCompensation && m.active && m.role !== "ceo" && (
                    <button onClick={() => impersonate(m)} className="text-[11px] text-blue-600 hover:underline mr-3">
                      ↪ Entrar como
                    </button>
                  )}
                  {canEditRoles && m.active && m.role !== "ceo" && (
                    <button onClick={() => setExtraRolesFor(m)} className="text-[11px] text-neutral-600 hover:underline mr-3">
                      🎭 Roles
                    </button>
                  )}
                  {canDelete && m.id !== currentUserId && m.role !== "ceo" && (
                    <button disabled={deleting !== null} onClick={() => removeMember(m)} className="text-[11px] text-red-600 hover:underline mr-3 disabled:opacity-50">
                      {deleting === m.id ? "Eliminando…" : "Eliminar"}
                    </button>
                  )}
                  {canEditCompensation && (
                    <button onClick={() => setCompFor(m)} className="text-[11px] text-neutral-600 hover:underline">
                      ⚙️ Condiciones
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {showNew && (
        <NewInviteModal
          onClose={() => setShowNew(false)}
          onCreated={() => {
            setShowNew(false);
            router.refresh();
          }}
        />
      )}

      {compFor && (
        <CompensationModal member={compFor} onClose={() => setCompFor(null)} />
      )}

      {extraRolesFor && (
        <ExtraRolesModal
          member={extraRolesFor}
          onClose={() => setExtraRolesFor(null)}
          onSaved={() => { setExtraRolesFor(null); router.refresh(); }}
        />
      )}
    </>
  );
}

function ExtraRolesModal({ member, onClose, onSaved }: { member: TeamMember; onClose: () => void; onSaved: () => void }) {
  // El rol principal no se edita aquí (se muestra como info); los extras
  // son el array editable. Las opciones son todos los roles menos el
  // principal (sería redundante).
  const options = ROLE_OPTIONS.filter((o) => o.value !== member.role);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(member.extraRoles));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggle(v: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(v)) next.delete(v);
      else next.add(v);
      return next;
    });
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const r = await fetch(`/api/professionals/${member.id}/extra-roles`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ extraRoles: Array.from(selected) }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d?.ok) {
        setError(d?.error ?? "No se pudo guardar");
        setSaving(false);
        return;
      }
      onSaved();
    } catch (e: any) {
      setError(e?.message ?? "Error de red");
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl max-w-md w-full p-5" onClick={(e) => e.stopPropagation()}>
        <h3 className="font-semibold text-base mb-1">🎭 Roles de {member.fullName}</h3>
        <p className="text-xs text-neutral-500 mb-3">
          Rol principal: <b>{ROLE_LABELS[member.role] ?? member.role}</b> (no editable). Marca aquí los roles adicionales — las pestañas y permisos de todos ellos se suman en el panel de esta persona.
        </p>
        <div className="space-y-2 mb-4">
          {options.map((o) => (
            <label key={o.value} className="flex items-center gap-2 cursor-pointer select-none p-2 rounded hover:bg-neutral-50">
              <input
                type="checkbox"
                checked={selected.has(o.value)}
                onChange={() => toggle(o.value)}
                className="h-4 w-4 accent-neutral-900"
              />
              <span className="text-sm">{o.label}</span>
            </label>
          ))}
        </div>
        {error && (
          <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-md px-2 py-1.5 mb-3">⚠ {error}</div>
        )}
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="text-sm px-3 py-2 rounded-lg border border-neutral-200 hover:bg-neutral-50">
            Cancelar
          </button>
          <button
            onClick={save}
            disabled={saving}
            className="text-sm font-semibold px-4 py-2 rounded-lg disabled:opacity-40"
            style={{ background: "#0A0A0A", color: "#FAFAFA" }}
          >
            {saving ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}

function CompensationModal({ member, onClose }: { member: TeamMember; onClose: () => void }) {
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [callBlockAmount, setCallBlockAmount] = useState("0");
  const [callsPerBlock, setCallsPerBlock] = useState("0");
  const [callBonusStartMonth, setCallBonusStartMonth] = useState("");
  const [baseSalary, setBaseSalary] = useState("0");
  const [perActivePatient, setPerActivePatient] = useState("0");
  const [renewalOwnPct, setRenewalOwnPct] = useState("0");
  const [renewalOthersPct, setRenewalOthersPct] = useState("0");
  const [newSaleCommissionPct, setNewSaleCommissionPct] = useState("0");
  const [newSaleScope, setNewSaleScope] = useState<"own" | "all">("own");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    fetch(`/api/compensation?professionalId=${member.id}`)
      .then((r) => { if (!r.ok) throw new Error("No se pudieron cargar las condiciones"); return r.json(); })
      .then((c) => {
        if (c && !c.error) {
          setCallBlockAmount(String(c.callBlockAmount ?? 0));
          setCallsPerBlock(String(c.callsPerBlock ?? 0));
          setCallBonusStartMonth(c.callBonusStartMonth ?? "");
          setBaseSalary(String(c.baseSalary ?? 0));
          setPerActivePatient(String(c.perActivePatient ?? 0));
          setRenewalOwnPct(String(c.renewalOwnPct ?? 0));
          setRenewalOthersPct(String(c.renewalOthersPct ?? 0));
          setNewSaleCommissionPct(String(c.newSaleCommissionPct ?? 0));
          setNewSaleScope(c.newSaleScope === "all" ? "all" : "own");
          setNotes(c.notes ?? "");
        }
      })
      .catch(() => setLoadError(true))
      .finally(() => setLoaded(true));
  }, [member.id]);

  async function save() {
    setSaving(true);
    setMsg("");
    try {
      const res = await fetch("/api/compensation", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          professionalId: member.id,
          baseSalary, perActivePatient, renewalOwnPct, renewalOthersPct,
          newSaleCommissionPct, newSaleScope, notes,
          callBlockAmount, callsPerBlock, callBonusStartMonth,
        }),
      });
      if (res.ok) {
        setMsg("Guardado ✓");
        setTimeout(onClose, 600);
      } else {
        const d = await res.json().catch(() => ({}));
        setMsg(d.error || "No se pudo guardar");
        setSaving(false);
      }
    } catch {
      setMsg("No se pudo guardar. Comprueba la conexión e inténtalo de nuevo.");
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl max-w-md w-full p-5 max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-center mb-1">
          <h3 className="font-semibold">Condiciones laborales</h3>
          <button onClick={onClose} className="text-neutral-400 text-xl leading-none">✕</button>
        </div>
        <p className="text-xs text-neutral-500 mb-4">{member.fullName} · {[member.role, ...member.extraRoles].map(role => ROLE_LABELS[role] ?? role).join(" + ")}</p>

        {!loaded ? (
          <p className="text-sm text-neutral-400 italic py-6 text-center">Cargando...</p>
        ) : loadError ? (
          <p className="text-sm text-red-600 py-4">No se pudieron cargar las condiciones. Cierra esta ventana y vuelve a abrirla.</p>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-neutral-500 block mb-1">Sueldo fijo (€/mes)</label>
                <input type="number" min="0" step="any" className="input text-sm" value={baseSalary} onChange={(e) => setBaseSalary(e.target.value)} />
              </div>
              <div>
                <label className="text-xs text-neutral-500 block mb-1">€ por paciente activo</label>
                <input type="number" min="0" step="any" className="input text-sm" value={perActivePatient} onChange={(e) => setPerActivePatient(e.target.value)} />
              </div>
            </div>

            <div className="border-t border-neutral-100 pt-3">
              <label className="text-xs text-neutral-500 block mb-1">Comisión por renovaciones</label>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center gap-1">
                    <input type="number" min="0" step="any" className="input text-sm" value={renewalOwnPct} onChange={(e) => setRenewalOwnPct(e.target.value)} />
                    <span className="text-sm text-neutral-500">%</span>
                  </div>
                  <p className="text-[11px] text-neutral-400 mt-1">de SUS pacientes</p>
                </div>
                <div>
                  <div className="flex items-center gap-1">
                    <input type="number" min="0" step="any" className="input text-sm" value={renewalOthersPct} onChange={(e) => setRenewalOthersPct(e.target.value)} />
                    <span className="text-sm text-neutral-500">%</span>
                  </div>
                  <p className="text-[11px] text-neutral-400 mt-1">del resto del equipo</p>
                </div>
              </div>
              <p className="text-[11px] text-neutral-400 mt-1">% sobre el importe € renovado en el mes. Deja 0 el que no aplique.</p>
            </div>

            <div className="border-t border-neutral-100 pt-3">
              <h4 className="text-sm font-semibold mb-1">Complemento de closer</h4>
              <p className="text-xs text-neutral-500 mb-3">Se suma al sueldo, los pacientes activos y las renovaciones.</p>
              <div className="grid grid-cols-2 gap-3 mb-3">
                <div>
                  <label htmlFor="call-block-amount" className="text-xs text-neutral-500 block mb-1">€ por bloque de llamadas</label>
                  <input id="call-block-amount" type="number" min="0" step="0.01" className="input text-sm" value={callBlockAmount} onChange={(e) => setCallBlockAmount(e.target.value)} />
                </div>
                <div>
                  <label htmlFor="calls-per-block" className="text-xs text-neutral-500 block mb-1">Cada cuántas llamadas</label>
                  <input id="calls-per-block" type="number" min="0" step="1" className="input text-sm" value={callsPerBlock} onChange={(e) => setCallsPerBlock(e.target.value)} />
                </div>
              </div>
              <label htmlFor="call-bonus-start" className="text-xs text-neutral-500 block mb-1">Plus por llamadas desde el mes</label>
              <input id="call-bonus-start" type="month" className="input text-sm" value={callBonusStartMonth} onChange={(e) => setCallBonusStartMonth(e.target.value)} />
              <p className="text-[11px] text-neutral-500 mt-2 mb-3">Bloques completos por mes, sin acumular sobrantes. Cuenta sus llamadas con venta, pérdida, reserva o follow-up, según fecha de cita. Excluye canceladas, no presentados y pendientes. Deja el importe en 0 para desactivarlo.</p>
              <label className="text-xs text-neutral-500 block mb-1">Comisión por venta nueva</label>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex items-center gap-1">
                  <input type="number" min="0" step="any" className="input text-sm" value={newSaleCommissionPct} onChange={(e) => setNewSaleCommissionPct(e.target.value)} />
                  <span className="text-sm text-neutral-500">%</span>
                </div>
                <select className="input text-sm" value={newSaleScope} onChange={(e) => setNewSaleScope(e.target.value as "own" | "all")}>
                  <option value="own">Solo SUS ventas</option>
                  <option value="all">Totales (todas)</option>
                </select>
              </div>
              <p className="text-[11px] text-neutral-400 mt-1">% sobre el importe contratado de las ventas nuevas atribuidas al mes. «Solo SUS ventas» usa el closer asignado a la venta.</p>
            </div>

            <div>
              <label className="text-xs text-neutral-500 block mb-1">Notas (opcional)</label>
              <input className="input text-sm" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>

            {msg && <p className={`text-sm ${msg.includes("✓") ? "text-emerald-700" : "text-red-600"}`}>{msg}</p>}

            <div className="flex justify-end gap-2 pt-2 border-t border-neutral-100">
              <button onClick={onClose} className="text-sm text-neutral-500">Cancelar</button>
              <button onClick={save} disabled={saving} className="btn btn-primary text-sm">{saving ? "Guardando..." : "Guardar"}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function NewInviteModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("fisio");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!fullName || !email) return;
    setLoading(true);
    setError("");
    const res = await fetch("/api/admin/invite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fullName, email, role }),
    });
    if (res.ok) {
      onCreated();
    } else {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Error al invitar");
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl max-w-md w-full p-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-center mb-4">
          <h3 className="font-medium">Invitar profesional</h3>
          <button onClick={onClose} className="text-neutral-400 text-xl">✕</button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="text-xs text-neutral-500 block mb-1">Nombre completo</label>
            <input className="input text-sm" value={fullName} onChange={(e) => setFullName(e.target.value)} autoFocus />
          </div>
          <div>
            <label className="text-xs text-neutral-500 block mb-1">Email</label>
            <input type="email" className="input text-sm" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nombre@fisiofitteam.com" />
          </div>
          <div>
            <label className="text-xs text-neutral-500 block mb-1">Rol</label>
            <select className="input text-sm" value={role} onChange={(e) => setRole(e.target.value)}>
              {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
          <p className="text-xs text-neutral-500 bg-neutral-50 p-2 rounded">
            Recibirá un email con un enlace para establecer su contraseña. El enlace caduca en 7 días.
          </p>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button onClick={onClose} className="text-sm text-neutral-500">Cancelar</button>
            <button onClick={submit} disabled={!fullName || !email || loading} className="btn btn-primary text-sm">
              {loading ? "Enviando..." : "Enviar invitación"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
