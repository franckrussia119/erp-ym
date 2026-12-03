import { basePrisma } from "./prismaClient";
import { postEcriture } from "./accounting";
import { compteBanque, compteDe, compteId, banqueParNom } from "./plan";

// Journal de chaque banque. Chaque franc a une entrée et une sortie reliées :
//  - versement d'un client à la banque : banque / client (la facture est réglée)
//  - banque → caisse : banque / 585 puis caisse / 585 (les deux jambes sont créées ensemble)
//  - paiement fait directement par la banque : charge ou fournisseur / banque, validé par le PDG
//  - droits de douane payés par la banque : débours / banque (automatique depuis le dossier)

export const NATURES: Record<string, { label: string; sens: "ENTREE" | "SORTIE"; icon: string; aide: string }> = {
  VERSEMENT_CLIENT: { label: "Versement d'un client", sens: "ENTREE", icon: "bi-person-down", aide: "Le client a versé ou viré l'argent sur notre compte" },
  DEPUIS_CAISSE: { label: "Dépôt depuis la caisse", sens: "ENTREE", icon: "bi-box-arrow-in-down", aide: "Espèces de la caisse déposées à la banque" },
  AUTRE_ENTREE: { label: "Autre entrée", sens: "ENTREE", icon: "bi-plus-circle", aide: "Intérêts, remboursement, apport…" },
  VERS_CAISSE: { label: "Retrait pour la caisse", sens: "SORTIE", icon: "bi-box-arrow-up", aide: "Argent retiré et apporté à la caisse" },
  PAIEMENT: { label: "Paiement par la banque", sens: "SORTIE", icon: "bi-send", aide: "Virement ou chèque à un fournisseur, une compagnie, l'État…" },
  DROITS: { label: "Droits de douane", sens: "SORTIE", icon: "bi-bank2", aide: "Droits payés par la banque pour un dossier" },
  FRAIS: { label: "Frais bancaires", sens: "SORTIE", icon: "bi-percent", aide: "Agios, commissions, tenue de compte" },
  VIREMENT_INTERNE: { label: "Virement entre nos banques", sens: "SORTIE", icon: "bi-arrow-left-right", aide: "D'un de nos comptes vers un autre" },
};

export const BANQUE_SAISIE = ["comptable", "comptable_ops", "finances", "daf", "super_admin", "pdg"];
export const BANQUE_VERSEMENT = [...BANQUE_SAISIE, "facturation", "agent_payeur"];
export const BANQUE_TRANSFERT = [...BANQUE_SAISIE, "agent_payeur"];
export const BANQUE_LECTURE = [...BANQUE_VERSEMENT, "dg", "dga", "auditeur1", "auditeur2"];
export const ETATS_BQ: Record<string, string> = { EN_ATTENTE: "À valider par le PDG", APPROUVE: "Validé · à exécuter", VALIDE: "Passé", REFUSE: "Refusé", ANNULE: "Annulé" };

async function numero(db: any) {
  const an = new Date().getFullYear();
  const n = await db.banqueMouvement.count({ where: { numero: { startsWith: `BQ-${an}-` } } });
  for (let i = n + 1; ; i++) {
    const num = `BQ-${an}-${String(i).padStart(4, "0")}`;
    if (!(await db.banqueMouvement.findUnique({ where: { numero: num } }))) return num;
  }
}

async function societe() {
  const a = await basePrisma.user.findFirst({ where: { role: "super_admin" }, select: { societe: true } });
  return a?.societe || "YM-TRANSIT";
}

// Écriture comptable d'un mouvement de banque (une seule fois)
export async function ecrire(db: any, m: any) {
  if (m.ecrit || m.etat !== "VALIDE") return;
  const bq = await compteBanque(db, m.banque_id);
  let autre: number;
  if (m.nature === "VERSEMENT_CLIENT") autre = await compteDe(db, "CLIENTS");
  else if (m.nature === "VERS_CAISSE" || m.nature === "DEPUIS_CAISSE" || m.nature === "VIREMENT_INTERNE") autre = await compteDe(db, "VIREMENTS");
  else if (m.nature === "DROITS") autre = m.compte ? await compteId(db, m.compte) : await compteDe(db, "DROITS");
  else if (m.nature === "FRAIS") autre = m.compte ? await compteId(db, m.compte) : await compteDe(db, "FRAIS_BANCAIRES");
  else if (m.nature === "AUTRE_ENTREE") autre = m.compte ? await compteId(db, m.compte) : await compteDe(db, "PRODUITS_DIVERS");
  else autre = m.compte ? await compteId(db, m.compte) : await compteDe(db, m.dossier_id ? "DEBOURS" : "FOURNISSEURS");
  const lignes = m.sens === "ENTREE"
    ? [{ compte_id: bq, debit: m.montant, credit: 0 }, { compte_id: autre, debit: 0, credit: m.montant }]
    : [{ compte_id: autre, debit: m.montant, credit: 0 }, { compte_id: bq, debit: 0, credit: m.montant }];
  const d = m.dossier_id ? await db.dossier.findUnique({ where: { id: m.dossier_id }, select: { client_id: true, representant_id: true } }) : null;
  await postEcriture(db, {
    journal: "BNQ", piece_ref: m.reference ? `${m.numero} · ${m.reference}` : m.numero, libelle: m.libelle, societe: await societe(), created_by: m.demandeur_id, date: m.date, lignes,
    liens: { dossier_id: m.dossier_id, client_id: m.client_id || d?.client_id || null, representant_id: d?.representant_id || null },
  });
  await db.banqueMouvement.update({ where: { id: m.id }, data: { ecrit: true } });
}

export async function creerMouvement(db: any, data: any) {
  const m = await db.banqueMouvement.create({ data: { ...data, numero: await numero(db) } });
  if (m.etat === "VALIDE") await ecrire(db, m);
  return m;
}

// Mouvement passé dans une transaction ; une période clôturée laisse le mouvement sans écriture (signalé à la comptabilité)
export async function creer(data: any) {
  try {
    return await basePrisma.$transaction(async (tx: any) => creerMouvement(tx, data));
  } catch (e: any) {
    if (!/clôturée/.test(e?.message || "")) throw e;
    return basePrisma.$transaction(async (tx: any) => tx.banqueMouvement.create({ data: { ...data, numero: await numero(tx) } }));
  }
}

// Début du journal des banques : les mouvements de caisse plus anciens ne reçoivent pas de jambe banque
async function debut(): Promise<Date> {
  const p = await basePrisma.parametre.findUnique({ where: { cle: "banques_debut" } });
  if (p) return new Date(p.valeur);
  const d = new Date();
  await basePrisma.parametre.create({ data: { cle: "banques_debut", valeur: d.toISOString() } }).catch(() => null);
  return d;
}

// Caisse ↔ banque saisi à la caisse : la jambe banque est créée seule (l'argent ne peut ni disparaître ni compter deux fois)
export async function jambesBanque() {
  const depuis = await debut();
  const mvts = await basePrisma.caisseMouvement.findMany({
    where: { created_at: { gte: depuis }, OR: [{ categorie: "VERSEMENT_BANQUE" }, { categorie: "APPROVISIONNEMENT", banque: { not: null } }] },
  });
  if (!mvts.length) return 0;
  const faits = new Set((await basePrisma.banqueMouvement.findMany({ where: { caisse_mvt_id: { in: mvts.map((m) => m.id) } }, select: { caisse_mvt_id: true } })).map((x) => x.caisse_mvt_id));
  let n = 0;
  for (const m of mvts) {
    if (faits.has(m.id) || !m.banque) continue;
    const b = await banqueParNom(basePrisma, m.banque);
    if (!b) continue;
    const versBanque = m.categorie === "VERSEMENT_BANQUE";
    await creer({
      banque_id: b.id, date: m.date, sens: versBanque ? "ENTREE" : "SORTIE", montant: m.montant, nature: versBanque ? "DEPUIS_CAISSE" : "VERS_CAISSE",
      libelle: versBanque ? `Dépôt des espèces de la caisse` : `Retrait pour la caisse`, reference: m.reference, tiers: "Caisse", caisse_mvt_id: m.id,
      demandeur_id: m.user_id, etat: "VALIDE",
    }).then(() => n++).catch((e: any) => { if (!/Unique/i.test(e?.message || "")) console.error("[BANQUE] jambe", m.id, e?.message); });
  }
  return n;
}

// Droits de douane payés par la société à la banque : sortie de la banque du dossier (une seule fois)
export async function droitsParBanque(dossierId: number, userId: number) {
  const d = await basePrisma.dossier.findUnique({ where: { id: dossierId } });
  if (!d || d.droits_mode !== "BANQUE" || d.droits_paye_par !== "SOCIETE" || !d.droits_banque) return null;
  const montant = (d.droits_paye_montant || 0) + (d.droits_frais || 0);
  if (!(montant > 0)) return null;
  const source = `DROITS:${d.id}`;
  if (await basePrisma.banqueMouvement.findUnique({ where: { source } })) return null;
  const b = await banqueParNom(basePrisma, d.droits_banque);
  if (!b) return null;
  return creer({
    banque_id: b.id, date: d.droits_paye_date || new Date(), sens: "SORTIE", montant, nature: "DROITS", source,
    libelle: `Droits de douane · dossier ${d.numero}`, reference: d.camcis_quittance, tiers: "Douane (Trésor public)", dossier_id: d.id, client_id: d.client_id,
    demandeur_id: userId, etat: "VALIDE",
  }).catch((e: any) => { if (!/Unique/i.test(e?.message || "")) console.error("[BANQUE] droits", e?.message); return null; });
}

// Solde d'une banque : solde d'ouverture + mouvements passés depuis cette date
export async function soldes() {
  const banques = await basePrisma.banque.findMany({ orderBy: [{ actif: "desc" }, { ordre: "asc" }, { nom: "asc" }] });
  const out: any[] = [];
  for (const b of banques) {
    const where: any = { banque_id: b.id, etat: "VALIDE" };
    if (b.solde_date) where.date = { gte: b.solde_date };
    const [e, s, n, attente] = await Promise.all([
      basePrisma.banqueMouvement.aggregate({ where: { ...where, sens: "ENTREE" }, _sum: { montant: true } }),
      basePrisma.banqueMouvement.aggregate({ where: { ...where, sens: "SORTIE" }, _sum: { montant: true } }),
      basePrisma.banqueMouvement.count({ where: { banque_id: b.id } }),
      basePrisma.banqueMouvement.count({ where: { banque_id: b.id, etat: { in: ["EN_ATTENTE", "APPROUVE"] } } }),
    ]);
    out.push({ ...b, entrees: e._sum.montant || 0, sorties: s._sum.montant || 0, solde: (b.solde_initial || 0) + (e._sum.montant || 0) - (s._sum.montant || 0), nb: n, attente });
  }
  return out;
}

// Règlement d'une facture : espèces (caisse), Mobile Money, ou banque (le versement entre au journal de la banque choisie)
export const MOYENS_BANQUE = ["VIREMENT", "CHEQUE", "VERSEMENT", "BANQUE"];
export async function encaisserFacture(o: { docId: number; montant: number; moyen: string; banque?: string | null; reference?: string | null; date?: Date; userId: number }) {
  const doc = await basePrisma.document.findUnique({ where: { id: o.docId }, include: { payments: true, client: true, dossier: { select: { id: true, representant_id: true } } } });
  if (!doc) return { ok: false, message: "Facture introuvable." };
  if (doc.attente) return { ok: false, message: "Cette facture n'est pas encore émise : elle attend la validation CAMCIS ou l'approbation de la direction." };
  const reste = doc.total_ttc - doc.payments.reduce((s, p) => s + p.montant, 0);
  if (!(o.montant > 0)) return { ok: false, message: "Montant invalide." };
  if (o.montant > reste + 0.5) return { ok: false, message: `Le montant dépasse le reste à payer (${Math.round(reste).toLocaleString("fr-FR")} F).` };
  const parBanque = MOYENS_BANQUE.includes(o.moyen);
  if (parBanque && !o.banque) return { ok: false, message: "Choisissez la banque qui a reçu l'argent." };
  const b = parBanque ? await banqueParNom(basePrisma, o.banque) : null;
  const date = o.date && !isNaN(o.date.getTime()) ? o.date : new Date();
  const pay = await basePrisma.$transaction(async (tx: any) => {
    const p = await tx.payment.create({ data: { document_id: doc.id, montant: o.montant, moyen: o.moyen, banque: b?.nom || null, reference: o.reference || null, date_paiement: date } });
    const { postPaymentEcriture } = await import("./accounting");
    await postPaymentEcriture(tx, { userId: o.userId, societe: doc.societe || "YM-TRANSIT", documentNumero: doc.numero, clientNom: doc.client?.nom || "Client", montant: o.montant, date, moyen: o.moyen, banque: b?.id || null,
      liens: { dossier_id: doc.dossier_id, client_id: doc.client_id, representant_id: doc.dossier?.representant_id || null } });
    if (b) await tx.banqueMouvement.create({ data: { numero: await numero(tx), banque_id: b.id, date, sens: "ENTREE", montant: o.montant, nature: "VERSEMENT_CLIENT", libelle: `Règlement ${doc.numero} · ${doc.client?.nom || ""}`.trim(),
      reference: o.reference || null, tiers: doc.client?.nom || null, client_id: doc.client_id, document_id: doc.id, payment_id: p.id, dossier_id: doc.dossier_id, demandeur_id: o.userId, etat: "VALIDE", ecrit: true } });
    await tx.document.update({ where: { id: doc.id }, data: { etat: Math.abs(reste - o.montant) < 1 ? "PAYE" : "EMIS" } });
    return p;
  });
  return { ok: true, message: `Règlement de ${Math.round(o.montant).toLocaleString("fr-FR")} F enregistré${b ? ` sur ${b.nom}` : ""}.`, payment: pay, doc };
}
