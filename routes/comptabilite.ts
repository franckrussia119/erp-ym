import multer from "multer";
import express from "express";
import prisma from "../lib/prismaClient";
import { requireAuth } from "./rbac";
import { LABELS } from "./caisse";
import { dossierFinance } from "../lib/pipeline";
import { categorieLabel, natureLabel } from "../lib/bons";

// Espace Comptabilité : ce que fait la comptabilité dans l'ERP, au même endroit.
//  1. À contrôler : chaque pièce qui fait bouger l'argent (bon payé, facture émise, règlement client,
//     mouvement de caisse, sortie sur ordre du PDG) arrive ici toute seule. Le comptable la vérifie,
//     choisit le compte et la marque « comptabilisée » (ou signale une anomalie).
//  2. Banque : rapprochement des opérations bancaires avec le relevé (n° de ligne du relevé).
//  3. Clôture du mois : caisse, facturé, encaissé, impayés, dépenses et marge par dossier, puis verrouillage.
//  4. Exports : pièces du mois, journal de caisse, factures (Excel / logiciel comptable).
import { affectations, AFFECTATIONS, CLASSES, setAffectations, importerPlan, compteId, typeDeCode } from "../lib/plan";
import { soldes, NATURES } from "../lib/banqueJournal";
const router = express.Router();
async function soldeCompteCode(code: string) {
  const c = await prisma.compteComptable.findUnique({ where: { code } });
  if (!c) return 0;
  const a = await prisma.ecritureComptable.aggregate({ where: { compte_id: c.id }, _sum: { debit: true, credit: true } });
  return (a._sum.debit || 0) - (a._sum.credit || 0);
}

export const COMPTA_ROLES = ["comptable", "comptable_ops", "finances", "daf", "super_admin"];
const COMPTA_LECTURE = [...COMPTA_ROLES, "pdg", "dg", "dga", "auditeur1", "auditeur2"];
const CLOTURE_ROLES = ["comptable", "daf", "pdg", "super_admin"];

export const COMPTES_PROPOSES: [string, string][] = [
  ["622", "622 · Débours et frais sur dossiers"], ["638", "638 · Dépenses internes"], ["658", "658 · Charges diverses"],
  ["421", "421 · Personnel (avances)"], ["462", "462 · Compte courant de la direction"], ["411", "411 · Clients"],
  ["706", "706 · Prestations facturées"], ["512", "512 · Banque"], ["571", "571 · Caisse"], ["585", "585 · Virements de fonds"], ["758", "758 · Produits divers"],
];
const SOURCES: Record<string, { label: string; icon: string; color: string }> = {
  BON: { label: "Bon payé", icon: "bi-cash-coin", color: "#16a34a" },
  FACTURE: { label: "Facture émise", icon: "bi-receipt", color: "#0d9488" },
  REGLEMENT: { label: "Règlement client", icon: "bi-arrow-down-left-circle", color: "#0891b2" },
  CAISSE: { label: "Mouvement de caisse", icon: "bi-safe2", color: "#059669" },
  ORDRE: { label: "Sortie sur ordre du PDG", icon: "bi-person-badge", color: "#7c3aed" },
  BANQUE: { label: "Opération de banque", icon: "bi-bank", color: "#0369a1" },
};
const flash = (req: any, kind: "success_msg" | "error_msg", msg: string) => { req.session[kind] = msg; };
const nomDe = (u: any) => `${u?.prenom || ""} ${u?.nom || ""}`.trim();
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
// Mouvements de caisse qui ont déjà leur propre pièce (bon, ordre du PDG, règlement de facture)
const CAISSE_DEJA_PIECE = ["ORDRE_PDG"];

function moisDe(q: any) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(q || ""));
  const now = new Date();
  const debut = m ? new Date(+m[1], +m[2] - 1, 1) : new Date(now.getFullYear(), now.getMonth(), 1);
  return { debut, fin: new Date(debut.getFullYear(), debut.getMonth() + 1, 1), cle: `${debut.getFullYear()}-${String(debut.getMonth() + 1).padStart(2, "0")}` };
}

// Toutes les pièces d'une période, avec leur état de contrôle
async function pieces(debut: Date, fin: Date) {
  const aff = await affectations();
  const banquesL = await prisma.banque.findMany();
  const codeBanque = (nom?: string | null, id?: number | null) => (banquesL.find((b) => (id && b.id === id) || (nom && b.nom.toUpperCase() === String(nom).toUpperCase()))?.compte_code) || aff.BANQUE_DEFAUT;
  const bqMvts = await prisma.banqueMouvement.findMany({ where: { etat: "VALIDE", date: { gte: debut, lt: fin }, payment_id: null }, orderBy: { date: "asc" } });
  const [bons, factures, reglements, caisse, ordres, pointages] = await Promise.all([
    prisma.bonProvisoir.findMany({ where: { etat: "APPROUVE", paye_at: { gte: debut, lt: fin } }, include: { dossier: { select: { id: true, numero: true } }, bon_reel: { select: { montant_reel: true } }, demandeur: { select: { nom: true, prenom: true } } }, orderBy: { paye_at: "asc" } }),
    prisma.document.findMany({ where: { type: "FACTURE", etat: { notIn: ["BROUILLON", "ANNULE"] }, attente: null, created_at: { gte: debut, lt: fin } }, include: { client: { select: { nom: true } }, dossier: { select: { id: true, numero: true } } }, orderBy: { created_at: "asc" } }),
    prisma.payment.findMany({ where: { date_paiement: { gte: debut, lt: fin } }, include: { document: { select: { id: true, numero: true, client: { select: { nom: true } } } } }, orderBy: { date_paiement: "asc" } }),
    prisma.caisseMouvement.findMany({ where: { date: { gte: debut, lt: fin }, bon_id: null, categorie: { notIn: CAISSE_DEJA_PIECE }, NOT: { categorie: "REGLEMENT_CLIENT", libelle: { startsWith: "Règlement facture" } } }, include: { dossier: { select: { id: true, numero: true } } }, orderBy: { date: "asc" } }),
    prisma.ordreSortie.findMany({ where: { etat: "PAYE", paye_at: { gte: debut, lt: fin } }, orderBy: { paye_at: "asc" } }),
    prisma.comptaPointage.findMany({ where: { created_at: { gte: new Date(debut.getTime() - 400 * 864e5) } } }),
  ]);
  const pt = new Map(pointages.map((p) => [`${p.source}:${p.source_id}`, p]));
  const out: any[] = [];
  const add = (source: string, id: number, date: Date, libelle: string, detail: string, montant: number, sens: "D" | "R", compte: string, lien: string | null) =>
    out.push({ key: `${source}:${id}`, source, id, date, libelle, detail, montant, sens, compte, lien, pointage: pt.get(`${source}:${id}`) || null, src: SOURCES[source] });
  for (const b of bons) add("BON", b.id, b.paye_at!, `${b.dossier ? natureLabel(b) : "Dépense interne"} ${b.numero}`,
    `${b.dossier ? "Dossier " + b.dossier.numero : categorieLabel(b.categorie)} · ${b.objet} · ${nomDe(b.demandeur)}${b.bon_reel ? ` · justifié ${Math.round(b.bon_reel.montant_reel).toLocaleString("fr-FR")} F` : " · pas encore justifié"}${b.recu_numero ? " · reçu " + b.recu_numero : ""}`,
    b.montant_demande, "D", b.dossier ? aff.DEBOURS : aff.CHARGES_INTERNES, `/bons/${b.id}`);
  for (const f of factures) add("FACTURE", f.id, f.created_at, `Facture ${f.numero}${f.phase === "DROITS" ? " (droits)" : ""}`, `${f.client?.nom || ""}${f.dossier ? " · dossier " + f.dossier.numero : ""}${f.approuve_par ? " · approuvée par " + f.approuve_par : ""}`, f.total_ttc, "R", aff.CLIENTS, `/facturation/${f.id}`);
  for (const p of reglements) add("REGLEMENT", p.id, p.date_paiement, `Règlement ${p.document?.numero || ""}`, `${p.document?.client?.nom || ""} · ${p.moyen}${p.banque ? " · " + p.banque : ""}${p.reference ? " · n° " + p.reference : ""}`, p.montant, "R", p.banque ? codeBanque(p.banque) : ["VIREMENT", "CHEQUE", "VERSEMENT"].includes(p.moyen) ? aff.BANQUE_DEFAUT : /MOBILE|OM|MOMO/.test(p.moyen) ? aff.MOBILE_MONEY : aff.CAISSE, p.document ? `/facturation/${p.document.id}` : null);
  for (const m of caisse) add("CAISSE", m.id, m.date, LABELS[m.categorie] || m.categorie, `${m.libelle}${m.tiers ? " · " + m.tiers : ""}${m.dossier ? " · dossier " + m.dossier.numero : ""}${m.banque ? " · " + m.banque : ""}`, m.montant, m.sens === "ENTREE" ? "R" : "D", ["APPROVISIONNEMENT", "VERSEMENT_BANQUE"].includes(m.categorie) ? aff.VIREMENTS : m.dossier_id ? aff.DEBOURS : aff.CHARGES_DIVERSES, null);
  for (const o of ordres) add("ORDRE", o.id, o.paye_at!, `Ordre du PDG ${o.numero}`, `${o.beneficiaire} · ${o.motif} · ${o.description || ""}`, o.montant, "D", aff.DIRECTION, `/caisse/ordres#ordre-${o.id}`);
  for (const m of bqMvts) add("BANQUE", m.id, m.date, `${NATURES[m.nature]?.label || m.nature} ${m.numero}`, `${banquesL.find((b) => b.id === m.banque_id)?.nom || ""} · ${m.libelle}${m.tiers ? " · " + m.tiers : ""}${m.reference ? " · n° " + m.reference : ""}${m.decide_par ? " · validé par " + m.decide_par : ""}`, m.montant, m.sens === "ENTREE" ? "R" : "D", codeBanque(null, m.banque_id), `/banques/${m.banque_id}?mois=${ymd(m.date).slice(0, 7)}#m${m.id}`);
  return out.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
}

router.get("/comptabilite", requireAuth, async (req: any, res: any) => {
  const role = req.session.user?.role;
  if (!COMPTA_LECTURE.includes(role)) { flash(req, "error_msg", "L'espace Comptabilité est réservé à la comptabilité, au DAF, à la direction et à l'audit."); return res.redirect("/dashboard"); }
  const onglet = ["controle", "banque", "cloture", "exports", "plan"].includes(String(req.query.o)) ? String(req.query.o) : "controle";
  const { debut, fin, cle } = moisDe(req.query.mois);
  const toutes = await pieces(debut, fin);
  const aff0 = await affectations();
  const filtreSrc = SOURCES[String(req.query.src)] ? String(req.query.src) : "";
  const vue = String(req.query.vue || "a_faire");
  let liste = toutes.filter((p) => !filtreSrc || p.source === filtreSrc);
  if (vue === "a_faire") liste = liste.filter((p) => !p.pointage);
  if (vue === "anomalies") liste = liste.filter((p) => p.pointage?.etat === "ANOMALIE");
  const stats = {
    total: toutes.length, faites: toutes.filter((p) => p.pointage?.etat === "COMPTABILISE").length,
    anomalies: toutes.filter((p) => p.pointage?.etat === "ANOMALIE").length, aFaire: toutes.filter((p) => !p.pointage).length,
    parSource: Object.keys(SOURCES).map((k) => ({ k, ...SOURCES[k], n: toutes.filter((p) => p.source === k && !p.pointage).length })),
  };

  let banque: any = null, cloture: any = null;
  if (onglet === "banque") {
    // Journal de chaque banque : opérations du mois, rapprochées ou non avec le relevé
    const bs = await soldes();
    const mv = await prisma.banqueMouvement.findMany({ where: { etat: "VALIDE", date: { gte: debut, lt: fin } }, select: { banque_id: true, sens: true, montant: true, releve_ref: true, ecrit: true } });
    banque = { banques: bs.filter((x) => x.actif || mv.some((m) => m.banque_id === x.id)).map((x) => {
      const l = mv.filter((m) => m.banque_id === x.id);
      return { ...x, n: l.length, rapproches: l.filter((m) => m.releve_ref).length, sansEcriture: l.filter((m) => !m.ecrit).length,
        entreesMois: l.filter((m) => m.sens === "ENTREE").reduce((t, m) => t + m.montant, 0), sortiesMois: l.filter((m) => m.sens === "SORTIE").reduce((t, m) => t + m.montant, 0) };
    }), transit: await soldeCompteCode(aff0.VIREMENTS), aRepartir: await soldeCompteCode(aff0.BANQUE_DEFAUT) };
  }
  let plan: any = null;
  if (onglet === "plan") {
    const comptes = await prisma.compteComptable.findMany({ orderBy: { code: "asc" } });
    const totaux = await prisma.ecritureComptable.groupBy({ by: ["compte_id"], _sum: { debit: true, credit: true }, _count: true });
    const t = new Map(totaux.map((x) => [x.compte_id, x]));
    const liste = comptes.map((c) => ({ ...c, debit: t.get(c.id)?._sum.debit || 0, credit: t.get(c.id)?._sum.credit || 0, n: t.get(c.id)?._count || 0 }));
    const r521 = comptes.find((c) => c.code === aff0.BANQUE_DEFAUT);
    plan = {
      classes: Object.keys(CLASSES).map((k) => ({ k, label: CLASSES[k], comptes: liste.filter((c) => c.code.startsWith(k)) })).filter((x) => x.comptes.length),
      affectations: AFFECTATIONS.map((a) => ({ ...a, code: aff0[a.cle] })),
      banques: await prisma.banque.findMany({ where: { actif: true }, orderBy: { nom: "asc" } }),
      aRepartir: r521 ? await prisma.ecritureComptable.findMany({ where: { compte_id: r521.id }, orderBy: { date: "desc" }, take: 100 }) : [],
    };
  }
  if (onglet === "cloture") {
    const [avant, mvts, factures, payes, bonsReels, dossiers, periode] = await Promise.all([
      prisma.caisseMouvement.groupBy({ by: ["sens"], where: { date: { lt: debut } }, _sum: { montant: true } }),
      prisma.caisseMouvement.groupBy({ by: ["sens"], where: { date: { gte: debut, lt: fin } }, _sum: { montant: true } }),
      prisma.document.findMany({ where: { type: "FACTURE", etat: { notIn: ["BROUILLON", "ANNULE"] }, attente: null, created_at: { gte: debut, lt: fin } }, select: { total_ttc: true, total_ht: true } }),
      prisma.payment.aggregate({ where: { date_paiement: { gte: debut, lt: fin } }, _sum: { montant: true } }),
      prisma.bonReel.aggregate({ where: { created_at: { gte: debut, lt: fin } }, _sum: { montant_reel: true } }),
      prisma.dossier.findMany({ where: { OR: [{ bons_reel: { some: { created_at: { gte: debut, lt: fin } } } }, { documents: { some: { created_at: { gte: debut, lt: fin } } } }] },
        include: { client: { select: { nom: true } }, bons_provisoir: { include: { bon_reel: true } }, bons_reel: true, documents: { include: { payments: true } } }, take: 200 }),
      prisma.periodeComptable.findFirst({ where: { mois: debut.getMonth() + 1, annee: debut.getFullYear() } }),
    ]);
    const s = (g: any[], k: string) => g.find((x) => x.sens === k)?._sum.montant || 0;
    const impayes = await prisma.document.findMany({ where: { type: "FACTURE", etat: { notIn: ["BROUILLON", "ANNULE", "PAYE"] }, attente: null, created_at: { lt: fin } }, include: { client: { select: { nom: true } }, payments: { select: { montant: true } } }, orderBy: { created_at: "asc" } });
    const impayesListe = impayes.map((f) => ({ id: f.id, numero: f.numero, client: f.client?.nom || "", date: f.created_at, reste: f.total_ttc - f.payments.reduce((t, p) => t + p.montant, 0) })).filter((f) => f.reste > 1);
    const ordres = await prisma.ordreSortie.aggregate({ where: { etat: "PAYE", paye_at: { gte: debut, lt: fin } }, _sum: { montant: true }, _count: true });
    cloture = {
      caisse: { ouverture: s(avant, "ENTREE") - s(avant, "SORTIE"), entrees: s(mvts, "ENTREE"), sorties: s(mvts, "SORTIE") },
      facture: factures.reduce((t, f) => t + f.total_ttc, 0), factureHT: factures.reduce((t, f) => t + f.total_ht, 0), nbFactures: factures.length,
      encaisse: payes._sum.montant || 0, depenses: bonsReels._sum.montant_reel || 0, ordres: { total: ordres._sum.montant || 0, n: ordres._count },
      impayes: impayesListe, totalImpayes: impayesListe.reduce((t, f) => t + f.reste, 0),
      dossiers: dossiers.map((d) => ({ id: d.id, numero: d.numero, client: d.client?.nom, ...dossierFinance(d) })).sort((a, b) => a.marge - b.marge),
      periode,
    };
  }
  const moisListe = Array.from({ length: 12 }, (_, i) => { const d = new Date(new Date().getFullYear(), new Date().getMonth() - i, 1); return { cle: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, label: d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }) }; });
  res.render("comptabilite/index", {
    title: "Comptabilité", onglet, liste, stats, vue, filtreSrc, mois: cle, moisListe, moisLabel: debut.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }),
    banque, cloture, plan, SOURCES, COMPTES_PROPOSES: (await prisma.compteComptable.findMany({ where: { actif: true }, orderBy: { code: "asc" }, select: { code: true, nom: true } })).map((c) => [c.code, `${c.code} · ${c.nom}`]), canEcrire: COMPTA_ROLES.includes(role), canCloturer: CLOTURE_ROLES.includes(role),
    moisCourant: debut.getFullYear() === new Date().getFullYear() && debut.getMonth() === new Date().getMonth(),
  });
});

// Contrôle d'une ou plusieurs pièces : comptabilisée (avec son compte) ou anomalie (avec une note)
router.post("/comptabilite/pointer", requireAuth, async (req: any, res: any) => {
  const user = req.session.user;
  const retour = `/comptabilite?mois=${encodeURIComponent(String(req.body.mois || ""))}&vue=${encodeURIComponent(String(req.body.vue || "a_faire"))}${req.body.src ? "&src=" + encodeURIComponent(req.body.src) : ""}`;
  if (!COMPTA_ROLES.includes(user?.role)) { flash(req, "error_msg", "Réservé à la comptabilité."); return res.redirect(retour); }
  const keys = ([] as any[]).concat(req.body.piece || []).map(String).filter((k) => /^(BON|FACTURE|REGLEMENT|CAISSE|ORDRE|BANQUE):\d+$/.test(k));
  if (!keys.length) { flash(req, "error_msg", "Cochez au moins une pièce."); return res.redirect(retour); }
  const etat = req.body.action === "anomalie" ? "ANOMALIE" : req.body.action === "annuler" ? null : "COMPTABILISE";
  const note = String(req.body.note || "").trim().slice(0, 500) || null;
  if (etat === "ANOMALIE" && !note) { flash(req, "error_msg", "Décrivez l'anomalie (ce qui ne va pas sur la pièce)."); return res.redirect(retour); }
  let n = 0;
  for (const k of keys) {
    const [source, sid] = k.split(":"); const source_id = parseInt(sid);
    if (!etat) { n += (await prisma.comptaPointage.deleteMany({ where: { source, source_id } })).count; continue; }
    const compte = String(req.body[`compte_${source}_${source_id}`] || req.body.compte || "").trim().slice(0, 10) || null;
    await prisma.comptaPointage.upsert({ where: { source_source_id: { source, source_id } }, create: { source, source_id, etat, compte, note, user_id: req.session.userId, par: nomDe(user) }, update: { etat, compte: compte ?? undefined, note, user_id: req.session.userId, par: nomDe(user), created_at: new Date() } });
    n++;
  }
  if (etat === "ANOMALIE") {
    const { notifyRoles } = await import("../lib/prismaClient");
    await notifyRoles(["daf"], `⚠️ Anomalie comptable (${n} pièce(s))`, `${nomDe(user)} : ${note}`, "/comptabilite?vue=anomalies");
  }
  flash(req, "success_msg", etat === "ANOMALIE" ? `${n} pièce(s) signalée(s) en anomalie (le DAF est prévenu).` : etat ? `${n} pièce(s) comptabilisée(s).` : `${n} contrôle(s) annulé(s).`);
  res.redirect(retour);
});

// Rapprochement bancaire : n° de la ligne du relevé
router.post("/comptabilite/banque", requireAuth, async (req: any, res: any) => {
  const user = req.session.user;
  const mois = String(req.body.mois || "");
  if (!COMPTA_ROLES.includes(user?.role)) { flash(req, "error_msg", "Réservé à la comptabilité."); return res.redirect(`/comptabilite?o=banque&mois=${mois}`); }
  let n = 0;
  for (const [k, v] of Object.entries(req.body)) {
    const m = /^ref_(CAISSE|REGLEMENT|DROITS)_(\d+)$/.exec(k);
    if (!m) continue;
    const source = m[1], source_id = parseInt(m[2]), ref = String(v || "").trim().slice(0, 60) || null;
    const ex = await prisma.comptaPointage.findUnique({ where: { source_source_id: { source, source_id } } });
    if ((ex?.banque_ref || null) === ref) continue;
    if (ex) await prisma.comptaPointage.update({ where: { id: ex.id }, data: { banque_ref: ref } });
    else if (ref) await prisma.comptaPointage.create({ data: { source, source_id, etat: "COMPTABILISE", compte: "512", banque_ref: ref, user_id: req.session.userId, par: nomDe(user) } });
    n++;
  }
  flash(req, "success_msg", `${n} ligne(s) de relevé enregistrée(s).`);
  res.redirect(`/comptabilite?o=banque&mois=${mois}`);
});

// ===== Plan comptable : comptes du cabinet, import de sa liste, compte de chaque opération =====
const PLAN_ROLES = COMPTA_ROLES;
const planUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } }).single("fichier");
const retourPlan = "/comptabilite?o=plan";

router.post("/comptabilite/plan/compte", requireAuth, async (req: any, res: any) => {
  if (!PLAN_ROLES.includes(req.session.user?.role)) { flash(req, "error_msg", "Le plan comptable est tenu par le comptable et le DAF."); return res.redirect(retourPlan); }
  const code = String(req.body.code || "").trim(), nom = String(req.body.nom || "").trim().slice(0, 120);
  if (!/^\d{2,12}$/.test(code) || !nom) { flash(req, "error_msg", "Numéro (chiffres) et libellé obligatoires."); return res.redirect(retourPlan); }
  const ex = await prisma.compteComptable.findUnique({ where: { code } });
  const actif = req.body.actif !== "0";
  if (ex) {
    await prisma.compteComptable.update({ where: { id: ex.id }, data: { nom, actif, note: String(req.body.note || "").trim().slice(0, 200) || null } });
    flash(req, "success_msg", `Compte ${code} mis à jour.`);
  } else {
    await compteId(prisma, code, nom);
    flash(req, "success_msg", `Compte ${code} · ${nom} ajouté (${typeDeCode(code).type.toLowerCase()}).`);
  }
  res.redirect(`${retourPlan}#c${code}`);
});

router.post("/comptabilite/plan/import", requireAuth, planUpload, async (req: any, res: any) => {
  if (!PLAN_ROLES.includes(req.session.user?.role)) { flash(req, "error_msg", "Réservé au comptable et au DAF."); return res.redirect(retourPlan); }
  const texte = req.file ? req.file.buffer.toString("utf8").replace(/^\ufeff/, "") : String(req.body.texte || "");
  if (!texte.trim()) { flash(req, "error_msg", "Collez la liste des comptes ou choisissez un fichier CSV."); return res.redirect(retourPlan); }
  const r = await importerPlan(texte);
  flash(req, "success_msg", `Plan importé : ${r.crees} compte(s) ajouté(s), ${r.maj} renommé(s)${r.ignores ? `, ${r.ignores} ligne(s) ignorée(s) (sans numéro)` : ""}.`);
  res.redirect(retourPlan);
});

router.post("/comptabilite/plan/affectations", requireAuth, async (req: any, res: any) => {
  if (!PLAN_ROLES.includes(req.session.user?.role)) { flash(req, "error_msg", "Réservé au comptable et au DAF."); return res.redirect(retourPlan); }
  const v: Record<string, string> = {};
  for (const a of AFFECTATIONS) { const c = String(req.body[a.cle] || "").trim(); if (/^\d{2,12}$/.test(c)) { v[a.cle] = c; await compteId(prisma, c); } }
  await setAffectations(v);
  flash(req, "success_msg", "Comptes des opérations enregistrés : les prochaines écritures les utilisent.");
  res.redirect(`${retourPlan}#affectations`);
});

// Lignes passées sur « Banque non précisée » : rangées dans le compte de la bonne banque
router.post("/comptabilite/plan/reclasser", requireAuth, async (req: any, res: any) => {
  if (!PLAN_ROLES.includes(req.session.user?.role)) { flash(req, "error_msg", "Réservé au comptable et au DAF."); return res.redirect(retourPlan); }
  const b = await prisma.banque.findUnique({ where: { id: parseInt(req.body.banque_id) || 0 } });
  const ids = ([] as any[]).concat(req.body.ligne || []).map((x) => parseInt(x)).filter((x) => x > 0);
  if (!b || !b.compte_code || !ids.length) { flash(req, "error_msg", "Cochez les lignes et choisissez la banque."); return res.redirect(`${retourPlan}#repartir`); }
  const cid = await compteId(prisma, b.compte_code, `Banque ${b.nom}`);
  const r = await prisma.ecritureComptable.updateMany({ where: { id: { in: ids }, locked: false }, data: { compte_id: cid } });
  flash(req, "success_msg", `${r.count} ligne(s) rangée(s) dans le compte ${b.compte_code} (${b.nom}).`);
  res.redirect(`${retourPlan}#repartir`);
});

// Clôture du mois : verrouille la période (plus aucune écriture datée de ce mois)
router.post("/comptabilite/cloture", requireAuth, async (req: any, res: any) => {
  const user = req.session.user;
  const { debut, cle } = moisDe(req.body.mois);
  if (!CLOTURE_ROLES.includes(user?.role)) { flash(req, "error_msg", "Réservé au comptable, au DAF et au PDG."); return res.redirect(`/comptabilite?o=cloture&mois=${cle}`); }
  const now = new Date();
  if (debut.getFullYear() === now.getFullYear() && debut.getMonth() === now.getMonth()) { flash(req, "error_msg", "Le mois en cours ne se clôture qu'une fois terminé."); return res.redirect(`/comptabilite?o=cloture&mois=${cle}`); }
  const rouvrir = req.body.rouvrir === "1";
  if (rouvrir && !["daf", "pdg", "super_admin"].includes(user.role)) { flash(req, "error_msg", "Seuls le DAF et le PDG rouvrent un mois clôturé."); return res.redirect(`/comptabilite?o=cloture&mois=${cle}`); }
  const societe = user.societe || "YM-TRANSIT";
  const mois = debut.getMonth() + 1, annee = debut.getFullYear();
  await prisma.periodeComptable.upsert({ where: { mois_annee_societe: { mois, annee, societe } }, create: { mois, annee, societe, locked: !rouvrir }, update: { locked: !rouvrir } });
  await prisma.activityLog.create({ data: { user_id: req.session.userId, action: rouvrir ? "MOIS_ROUVERT" : "MOIS_CLOTURE", entity: "PeriodeComptable", entity_id: cle } }).catch(() => {});
  flash(req, "success_msg", rouvrir ? `Mois ${cle} rouvert.` : `Mois ${cle} clôturé : plus aucune écriture ne peut être datée de ce mois.`);
  res.redirect(`/comptabilite?o=cloture&mois=${cle}`);
});

// Export des pièces du mois (Excel, séparateur « ; »)
router.get("/comptabilite/export", requireAuth, async (req: any, res: any) => {
  if (!COMPTA_LECTURE.includes(req.session.user?.role)) return res.redirect("/dashboard");
  const { debut, fin, cle } = moisDe(req.query.mois);
  const liste = await pieces(debut, fin);
  const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [["Date", "Type", "Pièce", "Détail", "Sens", "Montant", "Compte", "Contrôle", "Contrôlé par", "Note"].join(";"),
    ...liste.map((p) => [ymd(new Date(p.date)), p.src.label, p.libelle, p.detail, p.sens === "D" ? "Dépense" : "Recette", Math.round(p.montant), p.pointage?.compte || p.compte,
      p.pointage ? (p.pointage.etat === "ANOMALIE" ? "Anomalie" : "Comptabilisée") : "À contrôler", p.pointage?.par || "", p.pointage?.note || ""].map(esc).join(";"))];
  res.set("Content-Type", "text/csv; charset=utf-8");
  res.set("Content-Disposition", `attachment; filename="pieces-comptables-${cle}.csv"`);
  res.send("﻿" + rows.join("\r\n"));
});

export default router;
