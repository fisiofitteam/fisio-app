// Creates synthetic records only. Never updates an existing real patient.
// Run with production DATABASE_URL and --apply; re-running keeps tester edits.
const { PrismaClient } = require("@prisma/client");
const db = new PrismaClient();
const email = "play-review@fisiofitteam.com";
async function main() {
  if (!process.argv.includes("--apply")) throw new Error("Pass --apply to create the synthetic review account");
  const existing = await db.patient.findUnique({ where: { email }, select: { id: true, isTest: true } });
  if (existing && !existing.isTest) throw new Error("Refusing to modify a real patient");
  const start = new Date("2026-11-30T00:00:00.000Z");
  const result = await db.$transaction(async tx => {
    const patient = await tx.patient.upsert({
      where: { email }, update: {},
      create: {
        fullName: "Alex Demo", email, isTest: true, sport: "CrossFit",
        programType: "RECUPERA", programMode: "fixed", bodyZone: "hombro",
        startedAt: start, subscriptionStartDate: start, programStartDate: start,
        programEndDate: new Date("2027-03-31T00:00:00.000Z"),
        assignedProfessionalId: "cmpg095ba000034a2hhdurrze",
        onboardingStatus: "active", onboardingTasks: { anamnesis: true, contract: true, firstSession: true },
        week0CompletedAt: start, giftsAlreadySent: true, dailyReminderEnabled: false,
        country: "España", timezone: "Europe/Madrid",
        fisioNotes: "Cuenta sintética para revisión de Google Play y pruebas externas. No es un paciente real ni una prescripción clínica."
      },
      select: { id: true, isTest: true }
    });
    const program = await tx.program.upsert({
      where: { id: "play-review-program-20261202" }, update: {},
      create: { id: "play-review-program-20261202", name: "Programa de demostración", bodyZone: "hombro", type: "Demostración", weeksCount: 8, isStandalone: true, description: "Datos ficticios para probar la aplicación. No realizar ejercicios ni introducir información personal." }
    });
    const assignment = await tx.programAssignment.upsert({
      where: { id: "play-review-assignment-20261202" }, update: {},
      create: { id: "play-review-assignment-20261202", patientId: patient.id, programId: program.id, startDate: start, weeksCount: 8 }
    });
    const tasks = [
      { id: "play-review-workout", type: "WORKOUT", order: 0, title: "Movilidad y control", bodyText: "Sesión de demostración. Revisa las indicaciones y los controles de la aplicación. No es necesario realizar ejercicios físicos para probarla.", exercises: [] },
      { id: "play-review-form", type: "FORM", order: 1, title: "Sensaciones de la sesión", questions: [
        { id: "demo-effort", text: "Esfuerzo percibido (dato de ejemplo)", type: "scale", min: 0, max: 10 },
        { id: "demo-feedback", text: "¿Cómo ha ido la sesión? Escribe una respuesta ficticia.", type: "text" }
      ] },
      { id: "play-review-evolution", type: "EVOLUTION", order: 2, title: "Tu evolución", instructions: "Registra únicamente valores ficticios para comprobar el seguimiento." }
    ];
    for (let week = 0; week < 8; week++) for (const dow of [1, 3, 5]) {
      const date = new Date(+start + (week * 7 + dow - 1) * 86400000);
      const id = "play-review-session-" + week + "-" + dow;
      await tx.programSession.upsert({
        where: { id }, update: {},
        create: { id, assignmentId: assignment.id, scheduledDate: date, weekNumber: week + 1, dayOfWeek: dow, tasksSnapshot: JSON.stringify(tasks) }
      });
    }
    for (const [key, name, order, values] of [["pain", "Dolor", 0, [4, 3, 3, 2]], ["rpe", "Esfuerzo", 1, [5, 5, 4, 4]]]) {
      const metric = await tx.patientMetric.upsert({
        where: { patientId_key: { patientId: patient.id, key } }, update: {},
        create: { patientId: patient.id, key, name, unit: "0-10", isPreset: true, order }
      });
      for (let i = 0; i < values.length; i++) await tx.metricEntry.upsert({
        where: { id: "play-review-metric-" + key + "-" + i }, update: {},
        create: { id: "play-review-metric-" + key + "-" + i, metricId: metric.id, value: values[i], recordedAt: new Date(+start - (3 - i) * 86400000), source: "manual" }
      });
    }
    return { patientId: patient.id, synthetic: patient.isTest, sessions: 24 };
  }, { timeout: 30000 });
  console.log(JSON.stringify(result));
}
main().catch(e => { console.error(e.code || e.message); process.exitCode = 1; }).finally(() => db.$disconnect());