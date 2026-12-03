import prisma, { basePrisma } from "./prismaClient";
import { postEcriture } from "./accounting";
import { compteDe } from "./plan";
import { jambesBanque } from "./banqueJournal";

// Livre journal : chaque mouvement de caisse y passe (journal CAI), rattaché à son dossier, son client,
// son représentant et l'employé concerné. Les règlements de factures et la paie ont déjà leur écriture.
// Les écritures des factures et de leurs règlements reçoivent aussi leur dossier, client et représentant.

const DEJA_EN_COMPTA = ["REGLEMENT_CLIENT", "PAIE"];

// Compte en face de la caisse, selon la nature du mouvement (type d'opération → compte : Comptabilité › Plan comptable)
function contrepartie(m: any): string {
  const surDossier = !!m.dossier_id;
  if (m.categorie === "AVANCE_DIRECTION") return m.sens === "ENTREE" ? "DIRECTION" : "DEBOURS";
  // Sortie sur ordre du PDG : compte courant de la direction (la comptabilité peut la reclasser)
  if (m.categorie === "ORDRE_PDG") return "DIRECTION";
  // Argent qui vient de la banque ou qui y part : virement de fonds (l'autre jambe est au journal de la banque)
  if (m.categorie === "APPROVISIONNEMENT" || m.categorie === "VERSEMENT_BANQUE") return "VIREMENTS";
  if (m.categorie === "DEPOT_COMPTE" || m.categorie === "PAIEMENT_COMPTE") return m.representant_id ? "CLIENTS" : "PERSONNEL";
  if (m.categorie === "AUTRE_ENTREE") return "PRODUITS_DIVERS";
  if (m.categorie === "AUTRE_SORTIE") return surDossier ? "DEBOURS" : "CHARGES_DIVERSES";
  // Bons de dossier, compléments, droits, reliquats rendus : frais du dossier ; sinon dépense interne ou avance au personnel
  if (surDossier) return "DEBOURS";
  if (m.sens === "ENTREE") return m.personne_id ? "PERSONNEL" : "CHARGES_INTERNES";
  return "CHARGES_INTERNES";
}

let enCours: Promise<number> | null = null;
export function syncJournalCaisse() {
  if (!enCours) enCours = faire().finally(() => { enCours = null; });
  return enCours;
}

async function faire() {
  // 1. Factures et règlements : dossier, client et représentant d'après le n° de la pièce
  await basePrisma.$executeRawUnsafe(`
    UPDATE "EcritureComptable" e SET client_id = d.client_id, dossier_id = d.dossier_id, representant_id = ds.representant_id
    FROM "Document" d LEFT JOIN "Dossier" ds ON ds.id = d.dossier_id
    WHERE e.piece_ref = d.numero AND e.client_id IS NULL AND e.mouvement_id IS NULL`);
  // 2. Mouvements de caisse pas encore passés
  const list = await basePrisma.$queryRawUnsafe<any[]>(`
    SELECT m.*, ds.client_id AS d_client, ds.representant_id AS d_rep, b.demandeur_id AS b_dem, b.numero AS b_num, ds.numero AS d_num, ds.numero_ordre AS d_ordre
    FROM "CaisseMouvement" m
    LEFT JOIN "Dossier" ds ON ds.id = m.dossier_id
    LEFT JOIN "BonProvisoir" b ON b.id = m.bon_id
    WHERE m.categorie NOT IN (${DEJA_EN_COMPTA.map((c) => `'${c}'`).join(",")})
      AND NOT EXISTS (SELECT 1 FROM "EcritureComptable" e WHERE e.mouvement_id = m.id)
    ORDER BY m.date, m.id`);
  await jambesBanque().catch((e) => console.error("[BANQUE] jambes", e?.message));
  if (!list.length) return 0;
  const admin = await basePrisma.user.findFirst({ where: { role: "super_admin" }, select: { id: true, societe: true } });
  const societe = admin?.societe || "YM-TRANSIT";
  const caisse = await compteDe(basePrisma, "CAISSE");
  let n = 0;
  for (const m of list) {
    const autre = await compteDe(basePrisma, contrepartie(m));
    const lignes = m.sens === "ENTREE"
      ? [{ compte_id: caisse, debit: m.montant, credit: 0 }, { compte_id: autre, debit: 0, credit: m.montant }]
      : [{ compte_id: autre, debit: m.montant, credit: 0 }, { compte_id: caisse, debit: 0, credit: m.montant }];
    try {
      await basePrisma.$transaction(async (tx: any) => {
        await postEcriture(tx, {
          journal: "CAI", piece_ref: m.b_num || m.reference || `CM-${m.id}`, libelle: m.libelle, societe, created_by: m.user_id, date: m.date, lignes,
          liens: { dossier_id: m.dossier_id, client_id: m.d_client, representant_id: m.representant_id || m.d_rep, personne_id: m.personne_id || m.b_dem, mouvement_id: m.id },
        });
      });
      n++;
    } catch (e: any) {
      // Période clôturée : le mouvement reste hors journal, la comptabilité le passera à la main
      if (!/clôturée/.test(e?.message || "")) console.error("[JOURNAL] mouvement", m.id, e?.message);
    }
  }
  if (n) console.log(`[JOURNAL] ${n} mouvement(s) de caisse passé(s) au livre journal.`);
  return n;
}
