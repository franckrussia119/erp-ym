import express from "express";
import path from "path";
import fs from "fs";
import multer from "multer";
import prisma, { notifyRoles, notifyUsers } from "../lib/prismaClient";
import { requireAuth } from "./rbac";
import { NATURES, ETATS_BQ, BANQUE_SAISIE, BANQUE_VERSEMENT, BANQUE_TRANSFERT, BANQUE_LECTURE, creer, creerMouvement, ecrire, soldes, encaisserFacture } from "../lib/banqueJournal";
import { syncJournalCaisse } from "../lib/journalCaisse";
import { compteId, compteDe, codeDe } from "../lib/plan";

// Banques : un compte et un journal par banque. Versements des clients, transferts avec la caisse
// (les deux jambes ensemble, via 585), paiements faits directement par la banque (validés par le PDG),
// frais bancaires, virements entre nos banques, solde d'ouverture et rapprochement avec le relevé.
const router = express.Router();

const flash = (req: any, kind: "success_msg" | "error_msg", msg: string) => { req.session[kind] = msg; };
const num = (v: any) => { const n = parseFloat(String(v ?? "").replace(/[\s  ]/g, "").replace(",", ".")); return isNaN(n) ? 0 : n; };
const nomDe = (u: any) => `${u?.prenom || ""} ${u?.nom || ""}`.trim();
const f = (n: number) => Math.round(n || 0).toLocaleString("fr-FR");
const jour = (v: any) => { if (!v) return new Date(); const d = new Date(`${v}T${new Date().toTimeString().slice(0, 8)}`); return isNaN(d.getTime()) ? new Date() : d; };
const peut = (u: any, roles: string[]) => roles.includes(u?.role);
async function logActivity(userId: number, action: string, entity: string, entityId?: number | string) {
  try { await prisma.activityLog.create({ data: { user_id: userId, action, entity, entity_id: entityId != null ? String(entityId) : null } }); } catch {}
}
async function soldeCaisse() {
  const g = await prisma.caisseMouvement.groupBy({ by: ["sens"], _sum: { montant: true } });
  return (g.find((x) => x.sens === "ENTREE")?._sum.montant || 0) - (g.find((x) => x.sens === "SORTIE")?._sum.montant || 0);
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (_r, _f, cb) => { const d = path.join(process.cwd(), "uploads", "banques"); fs.mkdirSync(d, { recursive: true }); cb(null, d); },
    filename: (_r, file, cb) => cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}-${file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, "_")}`),
  }),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_r, file, cb) => cb(null, /pdf|jpe?g|png|webp|heic/i.test(file.mimetype)),
}).single("piece");

function lecture(req: any, res: any) {
  if (peut(req.session.user, BANQUE_LECTURE)) return true;
  res.status(403).render("errors/403", { message: "Les banques sont réservées à la comptabilité, à la caisse, à la facturation et à la direction." });
  return false;
}

async function listeComptes() {
  return prisma.compteComptable.findMany({ where: { actif: true }, orderBy: { code: "asc" }, select: { code: true, nom: true } });
}

router.get("/banques", requireAuth, async (req: any, res: any) => {
  if (!lecture(req, res)) return;
  await syncJournalCaisse().catch(() => null); // jambes banque des transferts saisis à la caisse
  const user = req.session.user;
  const [banques, attente, aExecuter, recents, factures, clients, dossiers, comptes, caisse] = await Promise.all([
    soldes(),
    prisma.banqueMouvement.findMany({ where: { etat: "EN_ATTENTE" }, orderBy: { created_at: "asc" } }),
    prisma.banqueMouvement.findMany({ where: { etat: "APPROUVE" }, orderBy: { decide_at: "asc" } }),
    prisma.banqueMouvement.findMany({ where: { etat: { in: ["VALIDE", "REFUSE"] } }, orderBy: [{ date: "desc" }, { id: "desc" }], take: 25 }),
    prisma.document.findMany({ where: { type: "FACTURE", etat: { in: ["EMIS", "PARTIEL"] }, attente: null }, include: { client: { select: { nom: true } }, payments: { select: { montant: true } } }, orderBy: { created_at: "desc" }, take: 300 }),
    prisma.client.findMany({ select: { id: true, nom: true }, orderBy: { nom: "asc" } }),
    prisma.dossier.findMany({ where: { pipeline_status: { not: "ARCHIVE" } }, select: { id: true, numero: true, client: { select: { nom: true } } }, orderBy: { id: "desc" }, take: 300 }),
    listeComptes(),
    soldeCaisse(),
  ]);
  const nomsBanques = Object.fromEntries(banques.map((b) => [b.id, b.nom]));
  const impayees = factures.map((d) => ({ id: d.id, numero: d.numero, client: d.client?.nom || "", client_id: d.client_id, reste: d.total_ttc - d.payments.reduce((s, p) => s + p.montant, 0) })).filter((d) => d.reste > 0.5);
  const total = banques.filter((b) => b.actif).reduce((s, b) => s + b.solde, 0);
  res.render("banques/index", {
    title: "Banques", banques, attente, aExecuter, recents, nomsBanques, impayees, clients, dossiers, comptes, caisse, total, NATURES, ETATS_BQ, f,
    can: { saisie: peut(user, BANQUE_SAISIE), versement: peut(user, BANQUE_VERSEMENT), transfert: peut(user, BANQUE_TRANSFERT), pdg: ["pdg", "super_admin"].includes(user.role) },
    compteDefaut: { PAIEMENT: await codeDe("FOURNISSEURS"), FRAIS: await codeDe("FRAIS_BANCAIRES"), AUTRE_ENTREE: await codeDe("PRODUITS_DIVERS"), DEBOURS: await codeDe("DEBOURS") },
    ouvre: String(req.query.op || ""),
  });
});

// Journal d'une banque (mois choisi), solde progressif, rapprochement, export
router.get("/banques/:id", requireAuth, async (req: any, res: any) => {
  if (!lecture(req, res)) return;
  const id = parseInt(req.params.id);
  const b = (await soldes()).find((x) => x.id === id);
  if (!b) return res.redirect("/banques");
  const m = /^\d{4}-\d{2}$/.test(String(req.query.mois || "")) ? String(req.query.mois) : new Date().toISOString().slice(0, 7);
  const debut = new Date(`${m}-01T00:00:00`), fin = new Date(debut.getFullYear(), debut.getMonth() + 1, 1);
  const base: any = { banque_id: id, etat: "VALIDE" };
  if (b.solde_date) base.date = { gte: b.solde_date };
  const avantWhere: any = { ...base, date: { ...(b.solde_date ? { gte: b.solde_date } : {}), lt: debut } };
  const [ae, as, mvts] = await Promise.all([
    prisma.banqueMouvement.aggregate({ where: { ...avantWhere, sens: "ENTREE" }, _sum: { montant: true } }),
    prisma.banqueMouvement.aggregate({ where: { ...avantWhere, sens: "SORTIE" }, _sum: { montant: true } }),
    prisma.banqueMouvement.findMany({ where: { banque_id: id, date: { gte: debut, lt: fin } }, orderBy: [{ date: "asc" }, { id: "asc" }] }),
  ]);
  const ouverture = !b.solde_date || b.solde_date < debut ? (b.solde_initial || 0) + (ae._sum.montant || 0) - (as._sum.montant || 0) : b.solde_initial || 0;
  let cumul = ouverture;
  const lignes = mvts.map((x) => { const compte = x.etat === "VALIDE" && (!b.solde_date || x.date >= b.solde_date); if (compte) cumul += x.sens === "ENTREE" ? x.montant : -x.montant; return { ...x, cumul: compte ? cumul : null }; });
  if (req.query.format === "csv") {
    const esc = (s: any) => `"${String(s ?? "").replace(/"/g, '""')}"`;
    const d2 = (d: Date) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
    const rows = [["Date", "N°", "Nature", "Libellé", "Référence", "Tiers", "Entrée", "Sortie", "Solde", "État", "Relevé"].join(";")];
    for (const l of lignes) rows.push([d2(l.date), l.numero, NATURES[l.nature]?.label || l.nature, esc(l.libelle), esc(l.reference), esc(l.tiers), l.sens === "ENTREE" ? Math.round(l.montant) : "", l.sens === "SORTIE" ? Math.round(l.montant) : "", l.cumul != null ? Math.round(l.cumul) : "", ETATS_BQ[l.etat] || l.etat, esc(l.releve_ref)].join(";"));
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="banque-${b.compte_code || b.id}-${m}.csv"`);
    return res.send("﻿" + rows.join("\r\n"));
  }
  const user = req.session.user;
  res.render("banques/journal", { title: `Banque ${b.nom}`, b, mois: m, lignes, ouverture, cloture: cumul, NATURES, ETATS_BQ, f,
    can: { saisie: peut(user, BANQUE_SAISIE), reglage: ["comptable", "daf", "pdg", "super_admin"].includes(user.role) } });
});

// Une opération de banque
router.post("/banques/operation", requireAuth, (req: any, res: any, next: any) => upload(req, res, (err: any) => { if (err) { flash(req, "error_msg", "Pièce refusée (PDF ou photo, 20 Mo au plus)."); return res.redirect("/banques"); } next(); }), async (req: any, res: any) => {
  const user = req.session.user;
  const b = req.body;
  const nature = String(b.nature || "");
  const N = NATURES[nature];
  const retour = b.retour && String(b.retour).startsWith("/banques") ? String(b.retour) : "/banques";
  if (!N) { flash(req, "error_msg", "Opération inconnue."); return res.redirect(retour); }
  const roles = nature === "VERSEMENT_CLIENT" ? BANQUE_VERSEMENT : ["VERS_CAISSE", "DEPUIS_CAISSE"].includes(nature) ? BANQUE_TRANSFERT : BANQUE_SAISIE;
  if (!peut(user, roles)) { flash(req, "error_msg", "Votre rôle ne permet pas cette opération de banque."); return res.redirect(retour); }
  const banque = await prisma.banque.findUnique({ where: { id: parseInt(b.banque_id) || 0 } });
  if (!banque) { flash(req, "error_msg", "Choisissez la banque."); return res.redirect(retour); }
  const montant = num(b.montant);
  if (!(montant > 0)) { flash(req, "error_msg", "Indiquez le montant."); return res.redirect(retour); }
  const date = jour(b.date);
  const reference = String(b.reference || "").trim().slice(0, 60) || null;
  const piece = req.file ? `/uploads/banques/${req.file.filename}` : null;
  const dossier_id = parseInt(b.dossier_id) || null;
  const compte = /^\d{2,12}$/.test(String(b.compte || "")) ? String(b.compte) : null;
  if (compte) await compteId(prisma, compte);
  const base = { banque_id: banque.id, date, montant, reference, piece, demandeur_id: req.session.userId };

  try {
    if (nature === "VERSEMENT_CLIENT") {
      const docId = parseInt(b.document_id) || 0;
      if (docId) {
        const r = await encaisserFacture({ docId, montant, moyen: String(b.moyen || "VERSEMENT"), banque: banque.nom, reference, date, userId: req.session.userId });
        if (!r.ok) { flash(req, "error_msg", r.message); return res.redirect(retour); }
        if (piece && r.payment) await prisma.banqueMouvement.updateMany({ where: { payment_id: r.payment.id }, data: { piece } });
        await notifyRoles(["facturation", "comptable"], `🏦 Versement client · ${banque.nom}`, `${f(montant)} F reçus pour la facture ${r.doc?.numero}.`, `/facturation/${docId}`).catch(() => null);
        flash(req, "success_msg", r.message);
        return res.redirect(retour);
      }
      const client = await prisma.client.findUnique({ where: { id: parseInt(b.client_id) || 0 } });
      if (!client) { flash(req, "error_msg", "Choisissez la facture réglée, ou au moins le client (avance sans facture)."); return res.redirect(retour); }
      await creer({ ...base, sens: "ENTREE", nature, libelle: `Versement de ${client.nom}${b.libelle ? " · " + String(b.libelle).trim() : " · avance sans facture"}`.slice(0, 200), tiers: client.nom, client_id: client.id, dossier_id, etat: "VALIDE" });
      flash(req, "success_msg", `Versement de ${f(montant)} F enregistré sur ${banque.nom} (avance du client, à affecter à sa facture).`);
      return res.redirect(retour);
    }

    if (nature === "VERS_CAISSE" || nature === "DEPUIS_CAISSE") {
      const versCaisse = nature === "VERS_CAISSE";
      if (!versCaisse && (await soldeCaisse()) < montant) { flash(req, "error_msg", `La caisse n'a que ${f(await soldeCaisse())} F.`); return res.redirect(retour); }
      await prisma.$transaction(async (tx: any) => {
        const cm = await tx.caisseMouvement.create({ data: {
          date, sens: versCaisse ? "ENTREE" : "SORTIE", montant, categorie: versCaisse ? "APPROVISIONNEMENT" : "VERSEMENT_BANQUE",
          libelle: versCaisse ? `Retrait ${banque.nom} pour la caisse` : `Versement ${banque.nom}`, mode: "ESPECES", reference, tiers: banque.nom, banque: banque.nom, user_id: req.session.userId,
        } });
        await creerMouvement(tx, { ...base, sens: versCaisse ? "SORTIE" : "ENTREE", nature, libelle: versCaisse ? "Retrait pour la caisse" : "Dépôt des espèces de la caisse", tiers: "Caisse", caisse_mvt_id: cm.id, etat: "VALIDE" });
      });
      await syncJournalCaisse().catch(() => null);
      await notifyRoles(versCaisse ? ["agent_payeur", "caisse", "comptable"] : ["comptable", "daf"], versCaisse ? `💵 ${f(montant)} F de ${banque.nom} pour la caisse` : `🏦 ${f(montant)} F de la caisse déposés à ${banque.nom}`, "Inscrit au journal de la banque et de la caisse.", "/banques").catch(() => null);
      flash(req, "success_msg", versCaisse ? `${f(montant)} F sortis de ${banque.nom} et entrés en caisse.` : `${f(montant)} F sortis de la caisse et entrés à ${banque.nom}.`);
      return res.redirect(retour);
    }

    if (nature === "VIREMENT_INTERNE") {
      const dest = await prisma.banque.findUnique({ where: { id: parseInt(b.banque_dest) || 0 } });
      if (!dest || dest.id === banque.id) { flash(req, "error_msg", "Choisissez la banque qui reçoit le virement."); return res.redirect(retour); }
      await prisma.$transaction(async (tx: any) => {
        const s = await creerMouvement(tx, { ...base, sens: "SORTIE", nature, libelle: `Virement vers ${dest.nom}`, tiers: dest.nom, etat: "VALIDE" });
        const e = await creerMouvement(tx, { ...base, banque_id: dest.id, sens: "ENTREE", nature, libelle: `Virement depuis ${banque.nom}`, tiers: banque.nom, lien_id: s.id, etat: "VALIDE" });
        await tx.banqueMouvement.update({ where: { id: s.id }, data: { lien_id: e.id } });
      });
      flash(req, "success_msg", `Virement de ${f(montant)} F de ${banque.nom} vers ${dest.nom} enregistré.`);
      return res.redirect(retour);
    }

    const libelle = String(b.libelle || "").trim().slice(0, 200);
    const tiers = String(b.tiers || "").trim().slice(0, 120) || null;
    if (nature === "PAIEMENT") {
      if (!libelle || !tiers) { flash(req, "error_msg", "Indiquez à qui et pour quoi la banque paie."); return res.redirect(retour); }
      const parPdg = ["pdg", "super_admin"].includes(user.role);
      const m = await creer({ ...base, sens: "SORTIE", nature, libelle, tiers, compte, dossier_id, etat: parPdg ? "APPROUVE" : "EN_ATTENTE", ...(parPdg ? { decide_par: nomDe(user), decide_at: new Date() } : {}) });
      if (!parPdg) await notifyRoles(["pdg"], `🏦 Paiement par la banque à valider`, `${tiers} · ${f(montant)} F · ${libelle} (${banque.nom}). Demandé par ${nomDe(user)}.`, "/banques#a-valider").catch(() => null);
      flash(req, "success_msg", parPdg ? `Paiement ${m.numero} validé : à exécuter (indiquez le n° du virement ou du chèque).` : `Paiement ${m.numero} envoyé au PDG pour validation.`);
      return res.redirect(retour);
    }
    // Frais bancaires, autre entrée : passés tout de suite
    await creer({ ...base, sens: N.sens, nature, libelle: libelle || N.label, tiers: tiers || (nature === "FRAIS" ? banque.nom : null), compte, dossier_id, etat: "VALIDE" });
    flash(req, "success_msg", `${N.label} de ${f(montant)} F enregistré(e) sur ${banque.nom}.`);
    return res.redirect(retour);
  } catch (e: any) {
    console.error("[BANQUE]", e);
    flash(req, "error_msg", /clôturée/.test(e?.message || "") ? "Ce mois est clôturé en comptabilité : choisissez une date du mois ouvert." : "L'opération n'a pas pu être enregistrée.");
    return res.redirect(retour);
  }
});

// Le PDG valide ou refuse un paiement par la banque
router.post("/banques/mvt/:id/decision", requireAuth, async (req: any, res: any) => {
  const user = req.session.user;
  const id = parseInt(req.params.id);
  if (!["pdg", "super_admin"].includes(user?.role)) { flash(req, "error_msg", "Seul le PDG valide un paiement par la banque."); return res.redirect("/banques"); }
  const refuser = req.body.decision === "refuser";
  const motif = String(req.body.motif || "").trim().slice(0, 300) || null;
  if (refuser && !motif) { flash(req, "error_msg", "Indiquez le motif du refus."); return res.redirect("/banques#a-valider"); }
  const r = await prisma.banqueMouvement.updateMany({ where: { id, etat: "EN_ATTENTE" }, data: { etat: refuser ? "REFUSE" : "APPROUVE", decide_par: nomDe(user), decide_at: new Date(), motif_refus: refuser ? motif : null } });
  const m = await prisma.banqueMouvement.findUnique({ where: { id } });
  if (r.count && m) {
    await notifyUsers([m.demandeur_id], refuser ? `❌ Paiement ${m.numero} refusé` : `✅ Paiement ${m.numero} validé par le PDG`, refuser ? `Motif : ${motif}` : `${m.tiers} · ${f(m.montant)} F : faites le virement ou le chèque puis indiquez son n°.`, "/banques").catch(() => null);
    await logActivity(req.session.userId, refuser ? "BANQUE_PAIEMENT_REFUSE" : "BANQUE_PAIEMENT_VALIDE", "BanqueMouvement", id);
  }
  flash(req, r.count ? "success_msg" : "error_msg", r.count ? (refuser ? "Paiement refusé." : "Paiement validé : la comptabilité peut l'exécuter.") : "Ce paiement n'attend plus de décision.");
  res.redirect("/banques#a-valider");
});

// Paiement validé exécuté à la banque : n° du virement ou du chèque, écriture passée
router.post("/banques/mvt/:id/executer", requireAuth, (req: any, res: any, next: any) => upload(req, res, () => next()), async (req: any, res: any) => {
  const id = parseInt(req.params.id);
  if (!peut(req.session.user, BANQUE_SAISIE)) { flash(req, "error_msg", "Réservé à la comptabilité et au DAF."); return res.redirect("/banques"); }
  const reference = String(req.body.reference || "").trim().slice(0, 60);
  if (!reference) { flash(req, "error_msg", "Indiquez le n° du virement ou du chèque."); return res.redirect("/banques"); }
  const data: any = { etat: "VALIDE", reference, date: jour(req.body.date) };
  if (req.file) data.piece = `/uploads/banques/${req.file.filename}`;
  const r = await prisma.banqueMouvement.updateMany({ where: { id, etat: "APPROUVE" }, data });
  if (!r.count) { flash(req, "error_msg", "Ce paiement n'est pas à exécuter."); return res.redirect("/banques"); }
  try { await prisma.$transaction(async (tx: any) => ecrire(tx, await tx.banqueMouvement.findUnique({ where: { id } }))); }
  catch (e: any) { if (!/clôturée/.test(e?.message || "")) throw e; }
  flash(req, "success_msg", "Paiement exécuté : il est au journal de la banque et en comptabilité.");
  res.redirect("/banques");
});

router.post("/banques/mvt/:id/annuler", requireAuth, async (req: any, res: any) => {
  const id = parseInt(req.params.id);
  const user = req.session.user;
  const m = await prisma.banqueMouvement.findUnique({ where: { id } });
  if (!m) return res.redirect("/banques");
  const ok = ["EN_ATTENTE", "APPROUVE"].includes(m.etat) && (m.demandeur_id === req.session.userId || peut(user, BANQUE_SAISIE));
  if (!ok) { flash(req, "error_msg", "Seule une demande pas encore exécutée peut être annulée. Une opération passée se corrige par une opération inverse."); return res.redirect("/banques"); }
  await prisma.banqueMouvement.update({ where: { id }, data: { etat: "ANNULE" } });
  flash(req, "success_msg", `Demande ${m.numero} annulée.`);
  res.redirect("/banques");
});

// Rapprochement avec le relevé bancaire
router.post("/banques/mvt/:id/releve", requireAuth, async (req: any, res: any) => {
  const id = parseInt(req.params.id);
  if (!["comptable", "comptable_ops", "finances", "daf", "super_admin"].includes(req.session.user?.role)) { flash(req, "error_msg", "Réservé à la comptabilité."); return res.redirect("/banques"); }
  const m = await prisma.banqueMouvement.update({ where: { id }, data: { releve_ref: String(req.body.releve_ref || "").trim().slice(0, 60) || null } });
  res.redirect(`/banques/${m.banque_id}?mois=${m.date.toISOString().slice(0, 7)}#m${id}`);
});

// Réglages d'une banque : solde d'ouverture (relevé) et compte comptable
router.post("/banques/:id/reglage", requireAuth, async (req: any, res: any) => {
  const id = parseInt(req.params.id);
  if (!["comptable", "daf", "pdg", "super_admin"].includes(req.session.user?.role)) { flash(req, "error_msg", "Réservé au comptable, au DAF et au PDG."); return res.redirect(`/banques/${id}`); }
  const b = await prisma.banque.findUnique({ where: { id } });
  if (!b) return res.redirect("/banques");
  const data: any = { solde_initial: num(req.body.solde_initial), solde_date: req.body.solde_date ? new Date(`${req.body.solde_date}T00:00:00`) : null };
  const cc = String(req.body.compte_code || "").trim();
  if (/^\d{3,12}$/.test(cc) && cc !== b.compte_code) {
    if (await prisma.banque.findFirst({ where: { compte_code: cc, id: { not: id } } })) { flash(req, "error_msg", `Le compte ${cc} est déjà celui d'une autre banque.`); return res.redirect(`/banques/${id}`); }
    await compteId(prisma, cc, `Banque ${b.nom}`);
    data.compte_code = cc;
  }
  if (req.body.numero_compte !== undefined) data.numero_compte = String(req.body.numero_compte || "").trim() || null;
  await prisma.banque.update({ where: { id }, data });
  await logActivity(req.session.userId, "BANQUE_REGLAGE", "Banque", id);
  flash(req, "success_msg", `${b.nom} : solde d'ouverture ${f(data.solde_initial)} F${data.solde_date ? " au " + data.solde_date.toLocaleDateString("fr-FR") : ""}${data.compte_code ? ", compte " + data.compte_code : ""}.`);
  res.redirect(`/banques/${id}`);
});

export default router;
