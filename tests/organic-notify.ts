import assert from "node:assert/strict";
import test from "node:test";
import type { Prisma } from "@prisma/client";
import { notificationTypesForRole } from "../lib/notification-types";
import { notifyOrganicTrial } from "../lib/organic-notify";
import { prisma } from "../lib/prisma";
import { safePushPath, teamPushVisible } from "../lib/push-policy";

test("El aviso de publicación llega una sola vez al fundador y abre la comparativa", async (t) => {
  const old = process.env.GROK_CEO_FOUNDER_ID;
  const findMany = prisma.professional.findMany;
  const createMany = prisma.teamNotification.createMany;
  t.after(() => {
    if (old === undefined) delete process.env.GROK_CEO_FOUNDER_ID;
    else process.env.GROK_CEO_FOUNDER_ID = old;
    prisma.professional.findMany = findMany;
    prisma.teamNotification.createMany = createMany;
  });

  // Solo datos en memoria. Nunca se llama al transporte nativo ni a la base de datos.
  const founder = { id: "founder", role: "ceo", active: true, notificationPrefs: {} };
  const notices = new Map<string, Prisma.TeamNotificationCreateManyInput>();
  let ceos = [{ id: founder.id, fullName: "  Ales   Faus Sánchez " }];
  let offline = false;
  Object.assign(prisma.professional, {
    findMany: async ({ where, take }: Prisma.ProfessionalFindManyArgs) => {
      const id = process.env.GROK_CEO_FOUNDER_ID;
      assert.deepEqual(where, { ...(id ? { id } : {}), role: "ceo", active: true, deletedAt: null });
      assert.equal(take, 2);
      return ceos.filter((c) => !id || c.id === id);
    },
  });
  Object.assign(prisma.teamNotification, {
    createMany: async ({ data, skipDuplicates }: Prisma.TeamNotificationCreateManyArgs) => {
      assert.equal(skipDuplicates, true);
      if (offline) throw new Error("offline");
      for (const n of Array.isArray(data) ? data : [data]) {
        assert.ok(n.id);
        if (!notices.has(n.id)) notices.set(n.id, n);
      }
    },
  });

  const args = {
    id: "trial:04&x=1",
    title: "Snatch",
    version: "B",
    reason: "Más comentarios por cada mil cuentas.",
  };
  delete process.env.GROK_CEO_FOUNDER_ID;
  const ales = ceos[0];
  const other = { id: "other-ceo", fullName: "Otra Persona" };
  for (ceos of [[], [other], [ales, other]]) await assert.rejects(notifyOrganicTrial(args), /CEO/);
  ceos = [ales];
  process.env.GROK_CEO_FOUNDER_ID = "former-ceo";
  await assert.rejects(notifyOrganicTrial(args), /CEO/);
  process.env.GROK_CEO_FOUNDER_ID = founder.id;
  ceos = [ales, other];
  offline = true;
  await assert.rejects(notifyOrganicTrial(args), /offline/);
  assert.equal(notices.size, 0);

  offline = false;
  await Promise.all([notifyOrganicTrial(args), notifyOrganicTrial(args)]);
  assert.equal(notices.size, 1);
  const [notice] = notices.values();
  assert.match(notice.id!, /^[a-zA-Z0-9_-]{1,100}$/);
  assert.equal(notice.targetProfessionalId, founder.id);
  assert.equal(notice.targetRole, null);
  assert.match(notice.title, /Versión B/);
  assert.ok(notice.body.includes(args.title) && notice.body.includes(args.reason));
  assert.match(notice.body, /Compartir con todos/);
  assert.equal(
    safePushPath(notice.actionUrl, "/fisio"),
    "/fisio/contenido/calendario?organic=trial%3A04%26x%3D1",
  );
  const target = {
    targetProfessionalId: notice.targetProfessionalId,
    targetRole: notice.targetRole,
    type: notice.type,
  };
  assert.ok(teamPushVisible(target, founder));
  assert.ok(!teamPushVisible(target, { ...founder, id: "other-ceo" }));
  assert.ok(!teamPushVisible(target, { ...founder, notificationPrefs: { [notice.type]: false } }));
  assert.deepEqual(notificationTypesForRole("ceo").find((n) => n.value === notice.type)?.roles, ["ceo"]);

  notice.readAt = new Date();
  await notifyOrganicTrial(args);
  assert.ok(notices.get(notice.id!)?.readAt);
  delete process.env.GROK_CEO_FOUNDER_ID;
  ceos = [ales];
  await notifyOrganicTrial({ ...args, id: "10", reason: "Alcance insuficiente.", version: null });
  const [, pending] = notices.values();
  assert.match(pending.title, /sin ganadora/);
  assert.match(pending.body, /Alcance insuficiente/);
  assert.doesNotMatch(pending.body, /Compartir con todos/);
});
