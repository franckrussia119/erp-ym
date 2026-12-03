import { AFFECTATIONS, compteDe, compteBanque } from "./plan";

export async function postEcriture(
  prisma: any,
  {
    journal,
    piece_ref,
    libelle,
    societe,
    created_by,
    date,
    lignes,
    liens
  }: {
    journal: string;
    piece_ref: string;
    libelle: string;
    societe: string;
    created_by: number;
    date: Date | string;
    lignes: Array<{ compte_id: number; debit: number; credit: number }>;
    // dossier, client, représentant, employé et mouvement de caisse liés : filtres du livre journal
    liens?: { dossier_id?: number | null; client_id?: number | null; representant_id?: number | null; personne_id?: number | null; mouvement_id?: number | null };
  }
) {
  const total_debit = lignes.reduce((s, l) => s + (l.debit || 0), 0);
  const total_credit = lignes.reduce((s, l) => s + (l.credit || 0), 0);
  if (Math.abs(total_debit - total_credit) > 0.01) {
    throw new Error('Écriture déséquilibrée: débit ' + total_debit + ' ≠ crédit ' + total_credit);
  }
  const dateObj = new Date(date);
  const mois = dateObj.getMonth() + 1;
  const annee = dateObj.getFullYear();
  const periode = await prisma.periodeComptable.findFirst({
    where: { mois, annee, societe }
  });
  if (periode?.locked) {
    throw new Error('Période ' + periode.mois + '/' + periode.annee + ' est clôturée');
  }
  return prisma.ecritureComptable.createMany({
    data: lignes.map(l => ({
      journal,
      piece_ref,
      libelle,
      societe,
      created_by,
      date: dateObj,
      compte_id: l.compte_id,
      debit: l.debit || 0,
      credit: l.credit || 0,
      dossier_id: liens?.dossier_id ?? null,
      client_id: liens?.client_id ?? null,
      representant_id: liens?.representant_id ?? null,
      personne_id: liens?.personne_id ?? null,
      mouvement_id: liens?.mouvement_id ?? null
    }))
  });
}

export async function getSoldeCompte(prisma: any, compte_id: number) {
  const agg = await prisma.ecritureComptable.aggregate({
    where: { compte_id },
    _sum: { debit: true, credit: true }
  });
  return (agg._sum.debit || 0) - (agg._sum.credit || 0);
}

// Comptes utilisés par les opérations (plan SYSCOHADA, numéros choisis par la comptabilité)
export async function ensureDefaultAccounts(prisma: any, _societe: string) {
  for (const a of AFFECTATIONS) await compteDe(prisma, a.cle);
}

export async function postPaymentEcriture(
  prisma: any,
  {
    userId,
    societe,
    documentNumero,
    clientNom,
    montant,
    date,
    moyen,
    banque,
    liens
  }: {
    userId: number;
    societe: string;
    documentNumero: string;
    clientNom: string;
    montant: number;
    date: Date | string;
    moyen: string;
    banque?: string | number | null;
    liens?: { dossier_id?: number | null; client_id?: number | null; representant_id?: number | null };
  }
) {
  // Espèces : caisse ; virement, chèque, versement : le compte de la banque qui a reçu l'argent
  const isCash = moyen === "ESPECES" || moyen === "CASH" || moyen === "CAISSE";
  const moneyCompte = isCash ? await compteDe(prisma, "CAISSE") : /MOBILE|OM|MOMO/i.test(moyen || "") ? await compteDe(prisma, "MOBILE_MONEY") : banque ? await compteBanque(prisma, banque) : await compteDe(prisma, "BANQUE_DEFAUT");
  const c411 = await compteDe(prisma, "CLIENTS");

  await postEcriture(prisma, {
    journal: isCash ? 'CAI' : 'BNQ',
    piece_ref: documentNumero,
    libelle: `Règlement ${documentNumero} — ${clientNom}`,
    societe,
    created_by: userId,
    date,
    liens,
    lignes: [
      { compte_id: moneyCompte, debit: montant, credit: 0 },
      { compte_id: c411, debit: 0, credit: montant }
    ]
  });
}


