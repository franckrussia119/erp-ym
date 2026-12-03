import express from "express";
import prisma from "../lib/prismaClient";
import { requireAuth } from "./rbac";
import { STEPS, stepOf, hoursLate, DOC_CATEGORIES } from "../lib/pipeline";
import { VISA_KEY_BY_ROLE, VISA_LABELS, visaProgress, payable, bonTitle } from "../lib/bons";
import { nbAValider } from "../lib/approbations";

// Écrans pensés pour le téléphone :
//   /pilotage   tableau de bord de la direction (caisse, dossiers ouverts, alertes) ;
//   /m/photo    photographier un reçu ou une pièce et l'envoyer dans un dossier.
const router = express.Router();

export const PILOTAGE_ROLES = ["pdg", "dg", "dga", "daf", "super_admin"];
// Mêmes rôles que l'import de pièces sur la fiche du dossier (POST /dossiers/:id/upload)
export const PHOTO_ROLES = ["super_admin", "secretaire", "secretariat", "guce", "validation", "validation_role", "pdg", "dg", "dga", "daf", "acconage", "enlevement", "operationnel", "facturation", "comptable", "comptable_ops"];

const JUSTIF_DAYS = parseInt(process.env.JUSTIFICATION_DAYS || "7", 10);
const dayStart = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

async function soldeCaisse() {
  const g = await prisma.caisseMouvement.groupBy({ by: ["sens"], _sum: { montant: true } });
  return (g.find((x) => x.sens === "ENTREE")?._sum.montant || 0) - (g.find((x) => x.sens === "SORTIE")?._sum.montant || 0);
}

router.get("/pilotage", requireAuth, async (req: any, res: any) => {
  const user = res.locals.user || req.session.user;
  if (!PILOTAGE_ROLES.includes(user?.role)) {
    req.session.error_msg = "Le pilotage est réservé à la direction.";
    return res.redirect("/dashboard");
  }
  const now = new Date();
  const today = dayStart(now);
  const month = new Date(now.getFullYear(), now.getMonth(), 1);
  const myKey = VISA_KEY_BY_ROLE[user.role] || null;

  const [solde, jour, lastCloture, bons, dossiers, factures, avances, demandes, encaisseMois, factureMois, ouvertsMois] = await Promise.all([
    soldeCaisse(),
    prisma.caisseMouvement.groupBy({ by: ["sens"], where: { date: { gte: today } }, _sum: { montant: true }, _count: true }),
    prisma.caisseCloture.findFirst({ orderBy: { date: "desc" } }),
    prisma.bonProvisoir.findMany({ where: { etat: "EN_ATTENTE" }, include: { dossier: { select: { id: true, numero: true, client: { select: { nom: true } } } }, demandeur: { select: { nom: true, prenom: true } } }, orderBy: [{ urgent: "desc" }, { created_at: "asc" }] }),
    prisma.dossier.findMany({ where: { pipeline_status: { notIn: ["ARCHIVE"] }, etat: { not: "ARCHIVE" } }, select: { id: true, numero: true, pipeline_status: true, stage_entered_at: true, created_at: true, client: { select: { nom: true } } } }),
    prisma.document.findMany({ where: { type: "FACTURE", etat: { notIn: ["ANNULE", "PAYE", "BROUILLON"] } }, select: { id: true, numero: true, total_ttc: true, created_at: true, client: { select: { nom: true } }, payments: { select: { montant: true } } } }),
    prisma.bonProvisoir.findMany({ where: { etat: "APPROUVE", bon_reel: null, paye_at: { lt: new Date(Date.now() - JUSTIF_DAYS * 864e5) } }, select: { montant_demande: true } }),
    nbAValider(user),
    prisma.payment.aggregate({ where: { date_paiement: { gte: month } }, _sum: { montant: true } }),
    prisma.document.aggregate({ where: { type: "FACTURE", etat: { notIn: ["ANNULE", "BROUILLON"] }, created_at: { gte: month } }, _sum: { total_ttc: true } }),
    prisma.dossier.count({ where: { created_at: { gte: month } } }),
  ]);

  const sum = (a: any[], f: (x: any) => number) => a.reduce((t, x) => t + (f(x) || 0), 0);
  const entreesJour = jour.find((x) => x.sens === "ENTREE")?._sum.montant || 0;
  const sortiesJour = jour.find((x) => x.sens === "SORTIE")?._sum.montant || 0;

  // Bons : ceux qui attendent mon visa, ceux prêts à payer
  const attendMoi = myKey ? bons.filter((b: any) => !payable(b) && visaProgress(b).missing.includes(myKey) && !(b.type === "INTERNE" && myKey === "pdg" && !b.tick_daf)) : [];
  const prets = bons.filter((b) => payable(b));

  // Dossiers ouverts par étape, et en retard
  const actifs = dossiers.filter((d) => d.pipeline_status !== "CLOTURE");
  const parEtape = STEPS.filter((s) => !["ARCHIVE"].includes(s.key)).map((s) => ({ key: s.key, label: s.label, icon: s.icon, n: dossiers.filter((d) => d.pipeline_status === s.key).length })).filter((s) => s.n);
  const retards = dossiers.map((d: any) => ({ ...d, late: hoursLate(d) })).filter((d) => d.late > 0).sort((a, b) => b.late - a.late);

  // Factures non réglées
  const impayees = factures.map((f) => ({ ...f, reste: Math.round(f.total_ttc - sum(f.payments, (p) => p.montant)), jours: Math.floor((Date.now() - f.created_at.getTime()) / 864e5) })).filter((f) => f.reste > 0);
  const vieilles = impayees.filter((f) => f.jours > 30);

  // Alertes, de la plus grave à la moins grave
  const F = (n: number) => Math.round(n).toLocaleString("fr-FR");
  const alertes: { niveau: "rouge" | "ambre"; icon: string; texte: string; lien: string }[] = [];
  if (solde < 0) alertes.push({ niveau: "rouge", icon: "bi-safe2", texte: `Solde de la caisse négatif : ${F(solde)} F.`, lien: "/caisse" });
  const urgents = attendMoi.filter((b) => b.urgent);
  if (urgents.length) alertes.push({ niveau: "rouge", icon: "bi-lightning-charge-fill", texte: `${urgents.length} bon(s) urgent(s) attendent votre visa.`, lien: "/bons/visas" });
  if (retards.length) alertes.push({ niveau: retards.some((d) => d.late >= 48) ? "rouge" : "ambre", icon: "bi-alarm", texte: `${retards.length} dossier(s) en retard sur le délai prévu.`, lien: "#retards" });
  if (lastCloture && Math.abs(lastCloture.ecart) >= 1) alertes.push({ niveau: "ambre", icon: "bi-exclamation-triangle", texte: `Écart de ${F(lastCloture.ecart)} F à la dernière clôture de caisse (${lastCloture.date.toLocaleDateString("fr-FR")}).`, lien: "/caisse" });
  if (lastCloture && Date.now() - lastCloture.date.getTime() > 2 * 864e5) alertes.push({ niveau: "ambre", icon: "bi-calendar-x", texte: `Caisse non clôturée depuis le ${lastCloture.date.toLocaleDateString("fr-FR")}.`, lien: "/caisse" });
  if (vieilles.length) alertes.push({ niveau: "ambre", icon: "bi-receipt", texte: `${vieilles.length} facture(s) impayée(s) depuis plus de 30 jours : ${F(sum(vieilles, (f) => f.reste))} F.`, lien: "/facturation" });
  if (avances.length) alertes.push({ niveau: "ambre", icon: "bi-hourglass-split", texte: `${avances.length} avance(s) non justifiée(s) après ${JUSTIF_DAYS} jours : ${F(sum(avances, (b) => b.montant_demande))} F.`, lien: "/caisse/bons-payes" });
  if (demandes) alertes.push({ niveau: "ambre", icon: "bi-inbox", texte: `${demandes} demande(s) attendent votre décision.`, lien: "/demandes" });
  // Sorties sur ordre du PDG à valider, conteneurs au port, factures préparées à approuver
  const [ordresPdg, ctnPort, facturesAApprouver] = await Promise.all([
    prisma.ordreSortie.findMany({ where: { etat: "EN_ATTENTE" }, select: { montant: true } }),
    prisma.conteneur.count({ where: { statut: "ARRIVE_PORT", dossier: { pipeline_status: { not: "ARCHIVE" } } } }),
    prisma.document.count({ where: { attente: "DIRECTION" } }),
  ]);
  if (ordresPdg.length && user.role === "pdg") alertes.unshift({ niveau: "rouge", icon: "bi-person-badge", texte: `${ordresPdg.length} sortie(s) de caisse attendent votre validation : ${F(sum(ordresPdg, (o) => o.montant))} F.`, lien: "/caisse/ordres" });
  const paiementsBanque = await prisma.banqueMouvement.findMany({ where: { etat: "EN_ATTENTE" }, select: { montant: true } });
  if (paiementsBanque.length && user.role === "pdg") alertes.unshift({ niveau: "rouge", icon: "bi-bank", texte: `${paiementsBanque.length} paiement(s) par la banque attendent votre validation : ${F(sum(paiementsBanque, (o) => o.montant))} F.`, lien: "/banques#a-valider" });
  if (ctnPort) alertes.push({ niveau: "rouge", icon: "bi-geo-alt-fill", texte: `${ctnPort} conteneur(s) au port : la franchise court.`, lien: "/conteneurs?f=port" });
  if (facturesAApprouver && ["pdg", "dg", "dga", "daf"].includes(user.role)) alertes.push({ niveau: "ambre", icon: "bi-receipt", texte: `${facturesAApprouver} facture(s) préparée(s) à approuver.`, lien: "/attente-validation" });

  res.render("pilotage/index", {
    title: "Pilotage",
    myKey, myLabel: myKey ? VISA_LABELS[myKey] : null,
    solde, entreesJour, sortiesJour, nbMvtJour: sum(jour, (x) => x._count), lastCloture,
    attendMoi, attendMoiTotal: sum(attendMoi, (b) => b.montant_demande),
    enVisa: bons.length - prets.length, prets, pretsTotal: sum(prets, (b) => b.montant_demande),
    ouverts: actifs.length, parEtape, retards: retards.slice(0, 8), nbRetards: retards.length,
    impayeesTotal: sum(impayees, (f) => f.reste), nbImpayees: impayees.length,
    encaisseMois: encaisseMois._sum.montant || 0, factureMois: factureMois._sum.total_ttc || 0, ouvertsMois,
    alertes, bonTitle, stepOf, majA: now,
  });
});

// Photographier une pièce et l'envoyer dans un dossier
router.get("/m/photo", requireAuth, async (req: any, res: any) => {
  const role = (res.locals.user?.role || req.session.user?.role || "").trim().toLowerCase();
  if (!PHOTO_ROLES.includes(role)) {
    req.session.error_msg = "Votre rôle ne permet pas de joindre des pièces aux dossiers.";
    return res.redirect("/dashboard");
  }
  const dossiers = await prisma.dossier.findMany({
    where: { pipeline_status: { notIn: ["ARCHIVE"] }, etat: { not: "ARCHIVE" } },
    select: { id: true, numero: true, bl: true, pipeline_status: true, client: { select: { nom: true } } },
    orderBy: { created_at: "desc" }, take: 400,
  });
  const pre = parseInt(String(req.query.dossier || "")) || null;
  res.render("mobile/photo", { title: "Photo vers un dossier", dossiers, pre, categories: DOC_CATEGORIES, stepOf });
});

export default router;
