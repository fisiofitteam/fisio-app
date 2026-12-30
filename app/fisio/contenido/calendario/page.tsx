import {OrganicPanel} from "@/components/OrganicPanel";
import {type Experiment,verdict} from "@/lib/organic-trials";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getActiveProfessional } from "@/lib/session";
import { ContentNav } from "@/components/ContentNav";
import { CalendarView } from "@/components/CalendarView";
import { instagramKind } from "@/lib/instagram-format";

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: { view?: string; month?: string; year?: string; zone?: string; type?: string; organic?: string; testPiece?: string; instagram?: string };
}) {
  const user = (await getActiveProfessional())!;
  if (user.role !== "ceo" && user.role !== "setter") redirect("/fisio");

  const view = searchParams.view === "table" ? "table" : "month";
  const today = new Date();
  const month = Number(searchParams.month) || (today.getMonth() + 1);
  const year = Number(searchParams.year) || today.getFullYear();
  const zoneFilter = searchParams.zone || "all";
  const typeFilter = searchParams.type || "all";

  // Filtros base
  const where: any = {};
  if (zoneFilter !== "all") where.bodyZone = zoneFilter;
  if (typeFilter !== "all") where.weekType = typeFilter;

  // Rango de eventos ampliado: mes mostrado +/- 2 meses, así el cliente
  // tiene datos listos al auto-avanzar meses mientras arrastra una pieza.
  const monthStart = new Date(Date.UTC(year, month - 1, 1));
  const monthEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59));
  const rangeStart = new Date(Date.UTC(year, month - 3, 1));
  const rangeEnd = new Date(Date.UTC(year, month + 2, 0, 23, 59, 59));

  const [weeks, events, trials,organic] = await Promise.all([
    prisma.contentWeek.findMany({
      where,
      orderBy: [{ year: "desc" }, { weekNumber: "desc" }],
      include: {
        pieces: {
          select: {
            id: true, dayOfWeek: true, format: true, title: true, goals: true, status: true, hook: true,
            igMediaId: true, assignedCaseId: true, consentSigned: true,
          },
          orderBy: { dayOfWeek: "asc" },
        },
      },
    }),
    prisma.calendarEvent.findMany({
      where: { date: { gte: rangeStart, lte: rangeEnd } },
      orderBy: { date: "asc" },
    }),
    prisma.trialReel.findMany({
      where: { status: { not: "Archivado" }, planned: { gte: rangeStart.toISOString().slice(0,10), lte: rangeEnd.toISOString().slice(0,10) } },
      select: { planned: true },
    }).catch(error => { if (error.code === "P2021") return []; throw error; }),
    user.role==="ceo"?prisma.organicTrial.findMany({
      orderBy:{shareAt:"desc"},take:100,select:{id:true,title:true,status:true,pieceId:true,shareAt:true,payload:true}
    }).catch(error=>{ if(error.code==="P2021")return [];throw error }):[],
  ]);
  const byPiece=new Map(organic.map(o=>[o.pieceId,o]));
  const perDay = new Map<string,number>();
  for (const t of trials) if(t.planned) perDay.set(t.planned,(perDay.get(t.planned)??0)+1);

  return (
    <main>
      <ContentNav active="calendar" role={user.role} />
      {user.role==="ceo" && <OrganicPanel key={(searchParams.organic||searchParams.testPiece||"index")}
        id={searchParams.organic} pieceId={searchParams.testPiece}
        list={organic.map(({id,title,status,shareAt,payload})=>{
          const data:Experiment=JSON.parse(payload);
          const win=verdict(data).version;
          return {id,title,status,shareAt:shareAt.toISOString(),goal:data.goal,keyword:data.keyword,
            versions:data.cuts.map(c=>({name:c.name,style:c.style})),winner:win,shared:data.shared}
        })} />}
      <CalendarView
        canManageInstagram={user.role === "ceo"}
        instagramPieceId={user.role === "ceo" ? searchParams.instagram : undefined}
        view={view}
        month={month}
        year={year}
        zoneFilter={zoneFilter}
        typeFilter={typeFilter}
        weeks={weeks.map((w) => ({
          id: w.id,
          year: w.year,
          weekNumber: w.weekNumber,
          startDate: w.startDate.toISOString(),
          endDate: w.endDate.toISOString(),
          centralTheme: w.centralTheme,
          bodyZone: w.bodyZone,
          weekType: w.weekType,
          leadMagnetName: w.leadMagnetName,
          leadMagnetKeyword: w.leadMagnetKeyword,
          status: w.status,
          pieces: w.pieces.map((p) => ({
            id: p.id,
            dayOfWeek: p.dayOfWeek,
            format: p.format,
            title: p.title,
            goals: p.goals,
            status: p.status,
            hook: p.hook,
            canScheduleInstagram: user.role === "ceo" && !!instagramKind(p.format) &&
              p.status !== "published" && !p.igMediaId && !byPiece.has(p.id) &&
              (!p.assignedCaseId || p.consentSigned),
            testUrl: user.role==="ceo" && ["reel","value_reel"].includes(p.format) &&
              (p.status!=="published"||byPiece.has(p.id)) ?
              (byPiece.has(p.id) ? "organic="+byPiece.get(p.id)!.id : "testPiece="+p.id) : undefined,
          })),
        }))}
        events={[...events.map((e) => ({
          id: e.id,
          date: e.date.toISOString(),
          title: e.title,
          notes: e.notes,
          color: e.color,
        })), ...Array.from(perDay, ([day, count]) => ({
          id: "trials:"+day, date: day+"T00:00:00.000Z", title: count+" de prueba", notes: null, color: "amber", trialDay: day,
        }))]}
      />
    </main>
  );
}
