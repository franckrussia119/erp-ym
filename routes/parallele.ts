import { compteDe, compteBanque } from "../lib/plan";
import express from "express";
import path from "path";
import fs from "fs";
import multer from "multer";
import prisma, { notifyRoles, notifyUsers, messageClient } from "../lib/prismaClient";
import { requireAuth } from "./rbac";
import { TRAVAUX, TRAVAIL_BY_CLE, ETATS_TRAVAIL, DIRECTION_TRAVAUX, peutMarquer, marquerTravail, clesDuRole, ensureTravaux } from "../lib/travaux";
import { STATUTS_CTN, STATUT_BY_KEY, SUIVI_ROLES, SUIVI_LECTURE, REGLAGE_ROLES, pointer, tableauSuivi, setFranchiseDefaut, dossierUrgent, statutLabel , changerEta, pointeurs, setPointeurs, peutPointer, etatConteneurs } from "../lib/conteneurs";
import { natureLabel } from "../lib/bons";
import { ensureDefaultAccounts, postEcriture } from "../lib/accounting";

// Travail en parallèle (services), salle d'attente de la validation CAMCIS et suivi des conteneurs
const router = express.Router();

const flash = (req: any, kind: "success_msg" | "error_msg", msg: string) => { req.session[kind] = msg; };
const back = (req: any, fallback: string) => {
  const r = String(req.get("referer") || "");
  try { const u = new URL(r); return u.pathname + u.search + u.hash; } catch { return fallback; }
};
async function logActivity(userId: number, action: string, entity: string, entityId?: number | string) {
  try { await prisma.activityLog.create({ data: { user_id: userId, action, entity, entity_id: entityId != null ? String(entityId) : null } }); } catch {}
}
const nomDe = (u: any) => `${u?.prenom || ""} ${u?.nom || ""}`.trim();

// =====================================================================
// 1. Travail des services sur un dossier
// =====================================================================
router.post("/dossiers/:id/travaux/:cle", requireAuth, async (req: any, res: any) => {
  const id = parseInt(req.params.id);
  const cle = String(req.params.cle || "").toUpperCase();
  const user = req.session.user;
  const etat = ["A_FAIRE", "EN_COURS", "FAIT"].includes(req.body.etat) ? req.body.etat : null;
  if (!TRAVAIL_BY_CLE[cle] || !etat) { flash(req, "error_msg", "Action inconnue."); return res.redirect(`/dossiers/${id}#travaux`); }
  if (!peutMarquer(user?.role, cle)) { flash(req, "error_msg", `Seul le service ${TRAVAIL_BY_CLE[cle].service} (ou la direction) met à jour ce travail.`); return res.redirect(`/dossiers/${id}#travaux`); }
  const d = await prisma.dossier.findUnique({ where: { id }, select: { pipeline_status: true } });
  if (!d || d.pipeline_status === "ARCHIVE") { flash(req, "error_msg", "Dossier archivé."); return res.redirect(`/dossiers/${id}`); }
  await marquerTravail(id, cle, etat, user, { note: req.body.note !== undefined ? String(req.body.note) : undefined });
  await logActivity(req.session.userId, `TRAVAIL_${cle}_${etat}`, "Dossier", id);
  flash(req, "success_msg", `${TRAVAIL_BY_CLE[cle].label} : ${ETATS_TRAVAIL[etat].label.toLowerCase()}.${etat === "FAIT" ? " Les autres services sont prévenus." : ""}`);
  res.redirect(req.body.retour === "travaux" ? "/travaux" : `/dossiers/${id}#travaux`);
});

// Mon travail : les dossiers ouverts où mon service a encore quelque chose à faire
router.get("/travaux", requireAuth, async (req: any, res: any) => {
  const role = req.session.user?.role;
  const direction = DIRECTION_TRAVAUX.includes(role) || ["daf", "auditeur1", "auditeur2", "lecture", "analyste"].includes(role);
  const mesCles = clesDuRole(role);
  const cle = TRAVAIL_BY_CLE[String(req.query.service || "")] ? String(req.query.service) : (req.query.service === "tous" ? "" : mesCles[0] || "");
  const dossiers = await prisma.dossier.findMany({
    where: { pipeline_status: { not: "ARCHIVE" } },
    include: { client: { select: { nom: true } }, travaux: true, conteneurs: { select: { statut: true } } },
    orderBy: { created_at: "desc" }, take: 300,
  });
  for (const d of dossiers.filter((x) => x.travaux.length < TRAVAUX.length)) { d.travaux = await ensureTravaux(d.id) as any; }
  const rows = dossiers.map((d) => {
    const t = (k: string) => d.travaux.find((x) => x.cle === k);
    const faits = d.travaux.filter((x) => x.etat === "FAIT").length;
    return { ...d, t, faits, urgent: dossierUrgent(d), mien: cle ? t(cle) : null };
  }).filter((d) => !cle || req.query.tout === "1" || d.mien?.etat !== "FAIT")
    .sort((a, b) => Number(b.urgent) - Number(a.urgent) || Number(b.mien?.etat === "EN_COURS") - Number(a.mien?.etat === "EN_COURS") || a.faits - b.faits);
  res.render("travaux/index", { title: "Travail des services", rows, cle, mesCles, direction, TRAVAUX, ETATS_TRAVAIL, peutMarquer, tout: req.query.tout === "1" });
});

// =====================================================================
// 2. Salle d'attente : bons et factures préparés avant la validation CAMCIS
// =====================================================================
const APPROUVE_FACTURE = ["pdg", "dg", "dga", "daf", "super_admin"];
const LIBERE_BON = ["pdg", "dg", "super_admin"];

router.get("/attente-validation", requireAuth, async (req: any, res: any) => {
  const [bons, factures] = await Promise.all([
    prisma.bonProvisoir.findMany({ where: { etat: "ATTENTE_CAMCIS" }, include: { dossier: { select: { id: true, numero: true, numero_ordre: true, bl: true, pipeline_status: true, client: { select: { nom: true } } } }, demandeur: { select: { nom: true, prenom: true } } }, orderBy: [{ urgent: "desc" }, { created_at: "asc" }] }),
    prisma.document.findMany({ where: { attente: { not: null } }, include: { client: { select: { nom: true } }, dossier: { select: { id: true, numero: true, bl: true } } }, orderBy: { created_at: "asc" } }),
  ]);
  // Regroupés par dossier : ce qui partira ensemble à la validation
  const parDossier = new Map<number, any>();
  for (const b of bons) {
    const d = b.dossier!; if (!d) continue;
    if (!parDossier.has(d.id)) parDossier.set(d.id, { dossier: d, bons: [], factures: [] });
    parDossier.get(d.id).bons.push(b);
  }
  for (const f of factures.filter((x) => x.attente === "CAMCIS")) {
    const d: any = f.dossier; if (!d) continue;
    if (!parDossier.has(d.id)) parDossier.set(d.id, { dossier: { ...d, client: f.client }, bons: [], factures: [] });
    parDossier.get(d.id).factures.push(f);
  }
  res.render("attente/index", {
    title: "En attente de validation",
    groupes: [...parDossier.values()],
    aApprouver: factures.filter((f) => f.attente === "DIRECTION"),
    total: bons.reduce((s, b) => s + b.montant_demande, 0),
    canApprouver: APPROUVE_FACTURE.includes(req.session.user?.role),
    canLiberer: LIBERE_BON.includes(req.session.user?.role),
    natureLabel,
  });
});

// Le PDG ou le DG envoie un bon aux visas sans attendre la validation CAMCIS
router.post("/bons/:id/liberer", requireAuth, async (req: any, res: any) => {
  const id = parseInt(req.params.id);
  const user = req.session.user;
  if (!LIBERE_BON.includes(user?.role)) { flash(req, "error_msg", "Seuls le PDG et le DG peuvent libérer un bon avant la validation CAMCIS."); return res.redirect(`/bons/${id}`); }
  const bon = await prisma.bonProvisoir.findUnique({ where: { id }, include: { dossier: { select: { numero: true } } } });
  if (!bon || bon.etat !== "ATTENTE_CAMCIS") { flash(req, "error_msg", "Ce bon n'est pas en attente de validation."); return res.redirect(`/bons/${id}`); }
  await prisma.bonProvisoir.update({ where: { id }, data: { etat: "EN_ATTENTE", libere_at: new Date(), libere_par: `${nomDe(user)} (avant la validation)`, reminder_at: new Date() } });
  await logActivity(req.session.userId, "BON_LIBERE_AVANT_CAMCIS", "BonProvisoir", id);
  await notifyRoles(["pdg", "dg", "dga", "daf", "auditeur1", "auditeur2"], `${bon.urgent ? "🔴 URGENT · " : ""}Bon ${bon.numero} à viser`,
    `Libéré par ${nomDe(user)} avant la validation CAMCIS (dossier ${bon.dossier?.numero || ""}). ${Math.round(bon.montant_demande).toLocaleString("fr-FR")} F · ${bon.objet}.`, "/bons/visas");
  flash(req, "success_msg", `Bon ${bon.numero} envoyé aux visas.`);
  res.redirect(back(req, `/bons/${id}`));
});

// La direction approuve une facture préparée en avance : elle est émise (écriture comptable, message au client)
router.post("/facturation/:id/approuver", requireAuth, async (req: any, res: any) => {
  const id = parseInt(req.params.id);
  const user = req.session.user;
  if (!APPROUVE_FACTURE.includes(user?.role)) { flash(req, "error_msg", "Seule la direction (PDG, DG, DGA, DAF) approuve une facture préparée en avance."); return res.redirect(`/facturation/${id}`); }
  const doc = await prisma.document.findUnique({ where: { id }, include: { client: true, dossier: true } });
  if (!doc || doc.attente !== "DIRECTION") {
    flash(req, "error_msg", doc?.attente === "CAMCIS" ? "Cette facture attend encore la validation CAMCIS du dossier." : "Cette facture n'est pas à approuver.");
    return res.redirect(`/facturation/${id}`);
  }
  const claimed = await prisma.document.updateMany({ where: { id, attente: "DIRECTION" }, data: { attente: null, etat: "EMIS", approuve_par: nomDe(user), approuve_at: new Date() } });
  if (!claimed.count) return res.redirect(`/facturation/${id}`);
  await prisma.$transaction(async (tx: any) => {
    await ensureDefaultAccounts(tx, doc.societe);
    const c411 = { id: await compteDe(tx, "CLIENTS") }, c706 = { id: await compteDe(tx, "VENTES") }, c445 = { id: await compteDe(tx, "TVA_COLLECTEE") };
    {
      await postEcriture(tx, {
        journal: "VTE", piece_ref: doc.numero, libelle: `Facture ${doc.numero} — ${doc.client.nom}`, societe: doc.societe,
        created_by: req.session.userId, date: new Date(),
        lignes: [
          { compte_id: c411.id, debit: doc.total_ttc, credit: 0 },
          { compte_id: c706.id, debit: 0, credit: doc.total_ht },
          ...(doc.total_ttc - doc.total_ht > 0 ? [{ compte_id: c445.id, debit: 0, credit: doc.total_ttc - doc.total_ht }] : []),
        ],
      });
    }
  });
  await logActivity(req.session.userId, "FACTURE_APPROUVEE", "Document", id);
  if (doc.dossier_id) messageClient(doc.dossier_id, "Votre facture", [`La facture ${doc.numero} de ${Math.round(doc.total_ttc).toLocaleString("fr-FR")} FCFA a été émise pour votre dossier.`]).catch(() => {});
  await notifyRoles(["facturation", "comptable", "comptable_ops"], `✅ Facture ${doc.numero} approuvée`, `Approuvée par ${nomDe(user)} : elle est émise et peut être envoyée au client.`, `/facturation/${id}`);
  flash(req, "success_msg", `Facture ${doc.numero} approuvée et émise.`);
  res.redirect(back(req, `/facturation/${id}`));
});

// =====================================================================
// 5. Suivi des conteneurs
// =====================================================================
const photoUpload = multer({
  storage: multer.diskStorage({
    destination: (req: any, _f, cb) => { const d = path.join(process.cwd(), "uploads", "dossiers", String(parseInt(req.params.id) || 0)); fs.mkdirSync(d, { recursive: true }); cb(null, d); },
    filename: (_req, file, cb) => cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}-${file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, "_")}`),
  }),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, /pdf|jpe?g|png|webp|heic/i.test(file.mimetype)),
}).single("photo");

router.get("/conteneurs", requireAuth, async (req: any, res: any) => {
  const role = req.session.user?.role;
  if (!SUIVI_LECTURE.includes(role)) { flash(req, "error_msg", "Le suivi des conteneurs est réservé aux services du transit, à la caisse et à la direction."); return res.redirect("/dashboard"); }
  const { rows, franchise } = await tableauSuivi();
  const q = String(req.query.q || "").trim().toUpperCase();
  const filtre = String(req.query.f || "");
  let liste = rows;
  if (q) liste = liste.filter((r: any) => [r.numero, r.numero_ordre, r.bl, r.client?.nom, r.navire, ...r.ctns.map((c: any) => c.numero)].some((x) => String(x || "").toUpperCase().includes(q)));
  if (filtre === "port") liste = liste.filter((r: any) => r.urgent);
  if (filtre === "mer") liste = liste.filter((r: any) => r.actifs.some((c: any) => !c.statut || c.statut === "EN_MER"));
  if (filtre === "pointer") liste = liste.filter((r: any) => r.aPointer > 0);
  if (filtre === "sorti") liste = liste.filter((r: any) => r.actifs.some((c: any) => ["SORTI_PORT", "SUR_CAMION", "CHEZ_CLIENT"].includes(c.statut)));
  const tous = rows.flatMap((r: any) => r.actifs);
  const stats = {
    mer: tous.filter((c: any) => !c.statut || c.statut === "EN_MER").length,
    port: tous.filter((c: any) => c.statut === "ARRIVE_PORT").length,
    route: tous.filter((c: any) => ["SORTI_PORT", "SUR_CAMION", "CHEZ_CLIENT"].includes(c.statut)).length,
    pointer: tous.filter((c: any) => !c.pointe).length,
    surestaries: tous.filter((c: any) => c.statut === "ARRIVE_PORT" && (c.rebours.jours ?? 0) < 0).length,
  };
  const ptIds = await pointeurs();
  const [agents, equipe] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: ptIds } }, select: { id: true, nom: true, prenom: true, role: true } }),
    REGLAGE_ROLES.includes(role) ? prisma.user.findMany({ where: { actif: true }, select: { id: true, nom: true, prenom: true, role: true }, orderBy: [{ role: "asc" }, { nom: "asc" }] }) : Promise.resolve([]),
  ]);
  res.render("conteneurs/index", { title: "Suivi des conteneurs", rows: liste.map((r: any) => ({ ...r, etatCtn: etatConteneurs(r, franchise) })), stats, franchise, q, filtre, STATUTS_CTN, statutLabel,
    canPointer: await peutPointer(req.session.user), canReglage: REGLAGE_ROLES.includes(role), agents, equipe, ptIds });
});

// Pointage : statut, position, photo (un ou plusieurs conteneurs du dossier). Marche aussi hors ligne (file d'attente).
router.post("/dossiers/:id/conteneurs/pointer", requireAuth, (req: any, res: any, next: any) => {
  photoUpload(req, res, (err: any) => { if (err) { flash(req, "error_msg", "Photo refusée : " + err.message); return res.redirect(back(req, `/dossiers/${req.params.id}#suivi-conteneurs`)); } next(); });
}, async (req: any, res: any) => {
  const id = parseInt(req.params.id);
  const user = req.session.user;
  if (!(await peutPointer(user))) { flash(req, "error_msg", (await pointeurs()).length ? "Le suivi des conteneurs est fait par l'agent de suivi nommé par la direction." : "Seuls les agents de terrain, le secrétariat et la direction pointent les conteneurs."); return res.redirect(back(req, `/dossiers/${id}`)); }
  const ids = ([] as any[]).concat(req.body.ctn || []).map((x: any) => parseInt(x)).filter((x: number) => x > 0);
  const statut = String(req.body.statut || "");
  let photo: string | null = null;
  if (req.file) {
    photo = req.file.filename;
    await prisma.dossierFile.create({ data: { dossier_id: id, user_id: req.session.userId, filename: req.file.filename, original: req.file.originalname, stage: "SUIVI", category: "AUTRE", comment: `Photo conteneur · ${STATUT_BY_KEY[statut]?.label || statut}`, path: req.file.path } }).catch(() => {});
  }
  const quand = req.body.saisi_at ? new Date(req.body.saisi_at) : req.body.date ? new Date(`${req.body.date}T${new Date().toTimeString().slice(0, 8)}`) : null;
  const r = await pointer(id, ids, statut, user, { position: req.body.position, note: req.body.note, photo, date: quand, eta: req.body.eta ? new Date(req.body.eta) : null });
  if (r.ok) await logActivity(req.session.userId, `CONTENEUR_${statut}`, "Dossier", `${id} - ${ids.length} conteneur(s)`);
  flash(req, r.ok ? "success_msg" : "error_msg", r.message);
  res.redirect(back(req, `/dossiers/${id}#suivi-conteneurs`));
});

// Navire, date d'arrivée prévue (ETA) et franchise du dossier
router.post("/dossiers/:id/arrivee", requireAuth, async (req: any, res: any) => {
  const id = parseInt(req.params.id);
  if (!(await peutPointer(req.session.user))) { flash(req, "error_msg", "Seul l'agent de suivi des conteneurs (ou la direction) modifie l'arrivée prévue."); return res.redirect(`/dossiers/${id}`); }
  const eta = req.body.eta && !isNaN(new Date(req.body.eta).getTime()) ? new Date(req.body.eta) : null;
  const fr = parseInt(req.body.franchise_jours);
  await prisma.dossier.update({ where: { id }, data: { navire: String(req.body.navire || "").trim().slice(0, 80) || null, franchise_jours: fr > 0 ? Math.min(90, fr) : null } });
  await changerEta(id, eta, req.session.user, req.body.motif_eta);
  await logActivity(req.session.userId, "DOSSIER_ARRIVEE_MAJ", "Dossier", id);
  flash(req, "success_msg", eta ? `Arrivée prévue le ${eta.toLocaleDateString("fr-FR")} : le compte à rebours est à jour.` : "Informations d'arrivée enregistrées.");
  res.redirect(back(req, `/dossiers/${id}#suivi-conteneurs`));
});

router.post("/conteneurs/reglage", requireAuth, async (req: any, res: any) => {
  if (!REGLAGE_ROLES.includes(req.session.user?.role)) { flash(req, "error_msg", "Réservé à la direction."); return res.redirect("/conteneurs"); }
  if (req.body.agents !== undefined) {
    const ids = ([] as any[]).concat(req.body.agents || []).map((x) => parseInt(x)).filter((x) => x > 0);
    const v = await setPointeurs(ids);
    const noms = (await prisma.user.findMany({ where: { id: { in: v } }, select: { nom: true, prenom: true } })).map((u) => `${u.prenom || ""} ${u.nom}`.trim());
    if (v.length) await notifyUsers(v, "📍 Vous êtes l'agent de suivi des conteneurs", "Chaque jour, indiquez où est chaque conteneur (Suivi des conteneurs). Le rappel arrive à 8 h ; la direction est alertée à midi s'il en manque.", "/conteneurs").catch(() => null);
    await logActivity(req.session.userId, "CONTENEURS_AGENTS", "Parametre", v.join(","));
    flash(req, "success_msg", v.length ? `Agent(s) de suivi : ${noms.join(", ")}. Eux seuls pointent les conteneurs (la direction reste en secours).` : "Plus d'agent nommé : les agents de terrain pointent les conteneurs, comme avant.");
    return res.redirect("/conteneurs");
  }
  const j = parseInt(req.body.franchise_jours);
  if (!(j > 0 && j <= 90)) { flash(req, "error_msg", "Indiquez un nombre de jours entre 1 et 90."); return res.redirect("/conteneurs"); }
  await setFranchiseDefaut(j);
  await logActivity(req.session.userId, "FRANCHISE_DEFAUT", "Parametre", j);
  flash(req, "success_msg", `Franchise par défaut : ${j} jours (les dossiers qui ont leur propre franchise la gardent).`);
  res.redirect("/conteneurs");
});

export default router;
