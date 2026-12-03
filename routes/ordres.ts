import express from "express";
import path from "path";
import fs from "fs";
import multer from "multer";
import prisma, { notifyRoles, notifyUsers } from "../lib/prismaClient";
import { requireAuth } from "./rbac";
import { enLettres } from "../lib/recus";
import { LABELS } from "./caisse";

// Sortie de caisse sur ordre du PDG : l'agent payeur la demande (bénéficiaire, montant, motif),
// le PDG seul la valide (un appui sur le téléphone), la caisse paie et imprime le reçu signé.
// Elle apparaît dans le journal de caisse et dans le rapport X / Z de la journée.
const router = express.Router();

export const ORDRE_DEMANDE = ["agent_payeur", "caisse", "super_admin", "pdg"];
export const ORDRE_PAYE = ["agent_payeur", "caisse", "super_admin"];
export const ORDRE_LECTURE = [...ORDRE_DEMANDE, "dg", "dga", "daf", "comptable", "comptable_ops", "auditeur1", "auditeur2", "finances"];
export const MOTIFS_ORDRE = ["Remise d'argent sur ordre du PDG", "Aide ou don", "Avance personnelle", "Mission ou déplacement", "Frais de représentation", "Autre"];
const MODES: Record<string, string> = { ESPECES: "Espèces", MOBILE_MONEY: "Mobile money", CHEQUE: "Chèque", VIREMENT: "Virement" };
const ETATS: Record<string, [string, string]> = { EN_ATTENTE: ["À valider par le PDG", "warn"], APPROUVE: ["Validé · à payer", "ok"], PAYE: ["Payé", "done"], REFUSE: ["Refusé", "late"], ANNULE: ["Annulé", "muted"] };

const flash = (req: any, kind: "success_msg" | "error_msg", msg: string) => { req.session[kind] = msg; };
const num = (v: any) => { const n = parseFloat(String(v ?? "").replace(/[\s  ]/g, "").replace(",", ".")); return isNaN(n) ? 0 : n; };
const nomDe = (u: any) => `${u?.prenom || ""} ${u?.nom || ""}`.trim();
const f = (n: number) => Math.round(n || 0).toLocaleString("fr-FR");
async function logActivity(userId: number, action: string, entity: string, entityId?: number | string) {
  try { await prisma.activityLog.create({ data: { user_id: userId, action, entity, entity_id: entityId != null ? String(entityId) : null } }); } catch {}
}
async function solde() {
  const g = await prisma.caisseMouvement.groupBy({ by: ["sens"], _sum: { montant: true } });
  return (g.find((x) => x.sens === "ENTREE")?._sum.montant || 0) - (g.find((x) => x.sens === "SORTIE")?._sum.montant || 0);
}
async function numero() {
  const an = new Date().getFullYear();
  const last = await prisma.ordreSortie.findFirst({ where: { numero: { startsWith: `OS-${an}-` } }, orderBy: { numero: "desc" }, select: { numero: true } });
  const n = last ? parseInt(last.numero.split("-")[2], 10) + 1 : 1;
  return `OS-${an}-${String(n).padStart(4, "0")}`;
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (_r, _f, cb) => { const d = path.join(process.cwd(), "uploads", "ordres"); fs.mkdirSync(d, { recursive: true }); cb(null, d); },
    filename: (_r, file, cb) => cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}-${file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, "_")}`),
  }),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_r, file, cb) => cb(null, /pdf|jpe?g|png|webp/i.test(file.mimetype)),
}).single("piece");

router.get("/caisse/ordres", requireAuth, async (req: any, res: any) => {
  const role = req.session.user?.role;
  if (!ORDRE_LECTURE.includes(role)) { flash(req, "error_msg", "Réservé à la caisse, au PDG et à la direction financière."); return res.redirect("/dashboard"); }
  const ordres = await prisma.ordreSortie.findMany({ orderBy: [{ created_at: "desc" }], take: 300 });
  const users = await prisma.user.findMany({ where: { id: { in: [...new Set(ordres.map((o) => o.demandeur_id))] } }, select: { id: true, nom: true, prenom: true } });
  const list = ordres.map((o) => ({ ...o, demandeur: users.find((u) => u.id === o.demandeur_id) }));
  const debutMois = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  res.render("ordres/index", {
    title: "Sorties sur ordre du PDG",
    aValider: list.filter((o) => o.etat === "EN_ATTENTE"),
    aPayer: list.filter((o) => o.etat === "APPROUVE"),
    historique: list.filter((o) => ["PAYE", "REFUSE", "ANNULE"].includes(o.etat)),
    totalMois: list.filter((o) => o.etat === "PAYE" && o.paye_at && o.paye_at >= debutMois).reduce((s, o) => s + o.montant, 0),
    canDemander: ORDRE_DEMANDE.includes(role), canPayer: ORDRE_PAYE.includes(role), isPdg: role === "pdg",
    MOTIFS_ORDRE, MODES, ETATS, soldeCaisse: await solde(),
  });
});

router.post("/caisse/ordres", requireAuth, (req: any, res: any, next: any) => {
  upload(req, res, (err: any) => { if (err) { flash(req, "error_msg", "Pièce refusée : " + err.message); return res.redirect("/caisse/ordres"); } next(); });
}, async (req: any, res: any) => {
  const user = req.session.user;
  if (!ORDRE_DEMANDE.includes(user?.role)) { flash(req, "error_msg", "Seule la caisse demande une sortie sur ordre du PDG."); return res.redirect("/caisse/ordres"); }
  const b = req.body;
  const montant = num(b.montant);
  const beneficiaire = String(b.beneficiaire || "").trim().slice(0, 120);
  const motif = MOTIFS_ORDRE.includes(b.motif) ? b.motif : "Autre";
  const description = String(b.description || "").trim().slice(0, 1000);
  if (!(montant > 0) || !beneficiaire || description.length < 5) { flash(req, "error_msg", "Indiquez le bénéficiaire, le montant et la description de la sortie (ce que le PDG a ordonné)."); return res.redirect("/caisse/ordres#nouveau"); }
  const parPdg = user.role === "pdg";
  const o = await prisma.ordreSortie.create({
    data: { numero: await numero(), beneficiaire, telephone: String(b.telephone || "").trim().slice(0, 30) || null, montant, motif, description,
      mode: MODES[b.mode] ? b.mode : "ESPECES", piece: req.file?.filename || null, demandeur_id: req.session.userId,
      ...(parPdg ? { etat: "APPROUVE", decide_par: nomDe(user), decide_at: new Date() } : {}) },
  });
  await logActivity(req.session.userId, parPdg ? "ORDRE_PDG_DONNE" : "ORDRE_PDG_DEMANDE", "OrdreSortie", o.id);
  if (parPdg) {
    await notifyRoles(["agent_payeur", "caisse"], `💵 Ordre du PDG ${o.numero} : à payer`, `${f(montant)} F à ${beneficiaire} · ${motif}.`, `/caisse/ordres#ordre-${o.id}`, { skipActor: false });
    flash(req, "success_msg", `Ordre ${o.numero} donné : la caisse est prévenue.`);
  } else {
    await notifyRoles(["pdg"], `🖊️ Sortie à valider : ${f(montant)} F`, `${o.numero} · ${beneficiaire} · ${motif}. ${description.slice(0, 120)}`, `/caisse/ordres#ordre-${o.id}`, { skipActor: false });
    flash(req, "success_msg", `Demande ${o.numero} envoyée au PDG pour validation.`);
  }
  res.redirect(`/caisse/ordres#ordre-${o.id}`);
});

// Décision du PDG, et de lui seul
router.post("/caisse/ordres/:id/decision", requireAuth, async (req: any, res: any) => {
  const id = parseInt(req.params.id);
  const user = req.session.user;
  if (user?.role !== "pdg") { flash(req, "error_msg", "Seul le PDG valide une sortie sur son ordre."); return res.redirect("/caisse/ordres"); }
  const ok = req.body.decision === "valider";
  const motifRefus = String(req.body.motif_refus || "").trim().slice(0, 300);
  if (!ok && !motifRefus) { flash(req, "error_msg", "Indiquez pourquoi la sortie est refusée."); return res.redirect(`/caisse/ordres#ordre-${id}`); }
  const r = await prisma.ordreSortie.updateMany({ where: { id, etat: "EN_ATTENTE" }, data: ok ? { etat: "APPROUVE", decide_par: nomDe(user), decide_at: new Date() } : { etat: "REFUSE", decide_par: nomDe(user), decide_at: new Date(), motif_refus: motifRefus } });
  if (!r.count) { flash(req, "error_msg", "Cette demande a déjà été traitée."); return res.redirect("/caisse/ordres"); }
  const o = (await prisma.ordreSortie.findUnique({ where: { id } }))!;
  await logActivity(req.session.userId, ok ? "ORDRE_PDG_VALIDE" : "ORDRE_PDG_REFUSE", "OrdreSortie", id);
  await notifyUsers([o.demandeur_id], ok ? `✅ ${o.numero} validé par le PDG` : `❌ ${o.numero} refusé`, ok ? `${f(o.montant)} F à ${o.beneficiaire} : vous pouvez payer.` : `Motif : ${motifRefus}`, `/caisse/ordres#ordre-${id}`);
  if (ok) await notifyRoles(["agent_payeur", "caisse"], `💵 ${o.numero} validé : à payer`, `${f(o.montant)} F à ${o.beneficiaire}.`, `/caisse/ordres#ordre-${id}`);
  flash(req, "success_msg", ok ? `${o.numero} validé : la caisse peut payer ${f(o.montant)} F à ${o.beneficiaire}.` : `${o.numero} refusé.`);
  res.redirect(String(req.body.retour || "") === "pilotage" ? "/pilotage" : "/caisse/ordres");
});

// Paiement par la caisse : sortie inscrite au journal (catégorie « Sortie sur ordre du PDG »)
router.post("/caisse/ordres/:id/payer", requireAuth, async (req: any, res: any) => {
  const id = parseInt(req.params.id);
  const user = req.session.user;
  if (!ORDRE_PAYE.includes(user?.role)) { flash(req, "error_msg", "Seule la caisse paie."); return res.redirect("/caisse/ordres"); }
  const o = await prisma.ordreSortie.findUnique({ where: { id } });
  if (!o || o.etat !== "APPROUVE") { flash(req, "error_msg", "Cette sortie n'est pas validée par le PDG (ou déjà payée)."); return res.redirect("/caisse/ordres"); }
  if (o.mode === "ESPECES" && o.montant > await solde()) { flash(req, "error_msg", "Solde de la caisse insuffisant."); return res.redirect("/caisse/ordres"); }
  const claim = await prisma.ordreSortie.updateMany({ where: { id, etat: "APPROUVE" }, data: { etat: "PAYE", paye_par: nomDe(user), paye_at: new Date(), recu_papier: String(req.body.recu_papier || "").trim() || null } });
  if (!claim.count) { flash(req, "error_msg", "Déjà payée."); return res.redirect("/caisse/ordres"); }
  const m = await prisma.caisseMouvement.create({
    data: { sens: "SORTIE", montant: o.montant, categorie: "ORDRE_PDG", libelle: [o.motif, o.description].filter(Boolean).join(" · ").slice(0, 250), mode: o.mode,
      reference: o.numero, tiers: o.beneficiaire, user_id: req.session.userId, date: new Date() },
  });
  await prisma.ordreSortie.update({ where: { id }, data: { mouvement_id: m.id } });
  await logActivity(req.session.userId, "ORDRE_PDG_PAYE", "OrdreSortie", id);
  await notifyRoles(["pdg"], `💵 ${o.numero} payé`, `${f(o.montant)} F remis à ${o.beneficiaire} par ${nomDe(user)}.`, `/caisse/ordres#ordre-${id}`);
  await notifyRoles(["comptable", "comptable_ops"], `🧾 Sortie sur ordre du PDG ${o.numero}`, `${f(o.montant)} F · ${o.beneficiaire}. À contrôler dans Comptabilité.`, "/comptabilite");
  flash(req, "success_msg", `${o.numero} payé : ${f(o.montant)} F à ${o.beneficiaire}. Faites signer le reçu.`);
  res.redirect(`/caisse/ordres/${id}/recu`);
});

router.post("/caisse/ordres/:id/annuler", requireAuth, async (req: any, res: any) => {
  const id = parseInt(req.params.id);
  const r = await prisma.ordreSortie.updateMany({ where: { id, etat: { in: ["EN_ATTENTE", "APPROUVE"] }, OR: [{ demandeur_id: req.session.userId }, { id: req.session.user?.role === "pdg" ? id : -1 }] }, data: { etat: "ANNULE" } });
  flash(req, r.count ? "success_msg" : "error_msg", r.count ? "Demande annulée." : "Impossible d'annuler cette demande.");
  res.redirect("/caisse/ordres");
});

router.get("/caisse/ordres/:id/recu", requireAuth, async (req: any, res: any) => {
  if (!ORDRE_LECTURE.includes(req.session.user?.role)) return res.redirect("/dashboard");
  const o = await prisma.ordreSortie.findUnique({ where: { id: parseInt(req.params.id) } });
  if (!o) return res.redirect("/caisse/ordres");
  res.render("ordres/recu", { layout: false, o, enLettres, MODES, title: `Reçu ${o.numero}` });
});

router.get("/caisse/ordres/:id/piece", requireAuth, async (req: any, res: any) => {
  if (!ORDRE_LECTURE.includes(req.session.user?.role)) return res.status(403).end();
  const o = await prisma.ordreSortie.findUnique({ where: { id: parseInt(req.params.id) } });
  if (!o?.piece) return res.status(404).end();
  res.sendFile(path.join(process.cwd(), "uploads", "ordres", path.basename(o.piece)));
});

// =====================================================================
// Rapport X (journée en cours) / Z (journée clôturée) de la caisse
// =====================================================================
router.get("/caisse/z", requireAuth, async (req: any, res: any) => {
  if (!ORDRE_LECTURE.includes(req.session.user?.role)) return res.redirect("/dashboard");
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(req.query.jour || ""));
  const jour = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
  const fin = new Date(jour.getTime() + 864e5);
  const [avant, mvts, cloture, ordres] = await Promise.all([
    prisma.caisseMouvement.groupBy({ by: ["sens"], where: { date: { lt: jour } }, _sum: { montant: true } }),
    prisma.caisseMouvement.findMany({ where: { date: { gte: jour, lt: fin } }, orderBy: [{ date: "asc" }, { id: "asc" }], include: { user: { select: { nom: true, prenom: true } } } }),
    prisma.caisseCloture.findFirst({ where: { date: { gte: jour, lt: fin } }, orderBy: { date: "desc" }, include: { user: { select: { nom: true, prenom: true } } } }),
    prisma.ordreSortie.findMany({ where: { etat: "PAYE", paye_at: { gte: jour, lt: fin } }, orderBy: { paye_at: "asc" } }),
  ]);
  const ouverture = (avant.find((x) => x.sens === "ENTREE")?._sum.montant || 0) - (avant.find((x) => x.sens === "SORTIE")?._sum.montant || 0);
  const parCat = new Map<string, { label: string; sens: string; n: number; total: number }>();
  for (const x of mvts) {
    const k = `${x.sens}:${x.categorie}`;
    const c = parCat.get(k) || { label: LABELS[x.categorie] || x.categorie, sens: x.sens, n: 0, total: 0 };
    c.n++; c.total += x.montant; parCat.set(k, c);
  }
  const parMode = new Map<string, { e: number; s: number }>();
  for (const x of mvts) { const c = parMode.get(x.mode) || { e: 0, s: 0 }; if (x.sens === "ENTREE") c.e += x.montant; else c.s += x.montant; parMode.set(x.mode, c); }
  const entrees = mvts.filter((x) => x.sens === "ENTREE").reduce((s, x) => s + x.montant, 0);
  const sorties = mvts.filter((x) => x.sens === "SORTIE").reduce((s, x) => s + x.montant, 0);
  res.render("caisse/z", {
    layout: false, title: `${cloture ? "Z" : "X"} de caisse`, jour, mvts, cloture, ordres, ouverture, entrees, sorties, fermeture: ouverture + entrees - sorties,
    cats: [...parCat.values()].sort((a, b) => a.sens.localeCompare(b.sens) || b.total - a.total), modes: [...parMode.entries()], MODES, LABELS,
    imprime_par: nomDe(req.session.user),
  });
});

export default router;
