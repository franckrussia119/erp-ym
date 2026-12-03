import prisma, { notifyRoles, notifyUsers } from "./prismaClient";
import { syncJournalCaisse } from "./journalCaisse";
import { CAISSE_ROLES } from "./bons";

// Argent de la direction pour un dossier : la direction remet de l'argent pour payer la douane ou une
// personne sur un dossier. La facturation le déclare avec une explication, il suit les 5 visas
// habituels (Audit, DAF, DGA, DG, PDG ; la caisse et la comptabilité sont informées). Validé, il passe
// en caisse en entrée et en sortie au même moment : le solde ne bouge pas, mais la dépense est tracée,
// comptée sur le dossier et refacturée au client.
// Autre dépense de dossier : même circuit, mais c'est la caisse qui paie une fois les visas obtenus.

export const CATEGORIE_AVANCE = "AVANCE_DIRECTION";
export const CATEGORIE_DEPENSE = "DEPENSE_DOSSIER_VISEE";
export const NATURES: Record<string, string> = { DIRECTION: "Argent de la direction", CAISSE: "Dépense payée par la caisse" };
export const natureDe = (d: { donnees_json?: string | null }) => { try { return JSON.parse(d.donnees_json || "{}").nature === "CAISSE" ? "CAISSE" : "DIRECTION"; } catch { return "DIRECTION"; } };
const F = (n: number) => Math.round(n).toLocaleString("fr-FR");

async function dossierRef(id: number) {
  const ds = await prisma.dossier.findUnique({ where: { id }, select: { id: true, numero: true, numero_ordre: true } });
  return ds ? { ...ds, ref: ds.numero_ordre ? `N° ${ds.numero_ordre}` : ds.numero } : null;
}

// Après les visas : l'argent de la direction est enregistré ; une autre dépense attend la caisse
export async function apresValidation(demandeId: number, userId: number) {
  const d = await prisma.demande.findUnique({ where: { id: demandeId } });
  if (!d || d.type !== "AVANCE_DOSSIER" || d.etat !== "APPROUVEE") return;
  if (natureDe(d) === "DIRECTION") return enregistrerAvance(demandeId, userId);
  const ds = d.dossier_id ? await dossierRef(d.dossier_id) : null;
  await notifyRoles(CAISSE_ROLES, `💸 Dépense de dossier à payer : ${d.numero}`, `${F(d.montant || 0)} F · ${d.titre}${ds ? " · dossier " + ds.ref : ""}. Tous les visas sont obtenus.`, `/demandes/${d.id}`).catch(() => {});
}

// Dépense de dossier validée, pas encore payée
export async function depensesAPayer() {
  const list = await prisma.demande.findMany({ where: { type: "AVANCE_DOSSIER", etat: "APPROUVEE" }, include: { demandeur: { select: { nom: true, prenom: true } } }, orderBy: { decided_at: "asc" } });
  const caisse = list.filter((d) => natureDe(d) === "CAISSE");
  if (!caisse.length) return [];
  const payees = new Set((await prisma.caisseMouvement.findMany({ where: { categorie: CATEGORIE_DEPENSE, reference: { in: caisse.map((d) => d.numero) } }, select: { reference: true } })).map((m) => m.reference));
  return caisse.filter((d) => !payees.has(d.numero)).map((d) => ({ ...d, donnees: JSON.parse(d.donnees_json || "{}") }));
}

export async function mouvementDepense(numero: string) {
  return prisma.caisseMouvement.findFirst({ where: { categorie: CATEGORIE_DEPENSE, reference: numero } });
}

// La caisse paie une dépense de dossier validée
export async function payerDepense(demandeId: number, user: { id: number; role: string }, mode = "ESPECES") {
  if (![...CAISSE_ROLES, "super_admin"].includes(user.role)) return { ok: false, msg: "Seule la caisse paie les dépenses." };
  const d = await prisma.demande.findUnique({ where: { id: demandeId } });
  if (!d || d.type !== "AVANCE_DOSSIER" || natureDe(d) !== "CAISSE") return { ok: false, msg: "Dépense introuvable." };
  if (d.etat !== "APPROUVEE") return { ok: false, msg: "Tous les visas ne sont pas encore obtenus." };
  if (!d.dossier_id || !(d.montant && d.montant > 0)) return { ok: false, msg: "Dépense incomplète." };
  const ds = await dossierRef(d.dossier_id);
  if (!ds) return { ok: false, msg: "Dossier introuvable." };
  const x = JSON.parse(d.donnees_json || "{}");
  const ok = await prisma.$transaction(async (tx: any) => {
    // Verrou sur la demande : deux clics ne paient pas deux fois
    await tx.$queryRawUnsafe(`SELECT id FROM "Demande" WHERE id = $1 FOR UPDATE`, d.id);
    if (await tx.caisseMouvement.count({ where: { categorie: CATEGORIE_DEPENSE, reference: d.numero } })) return "deja";
    const g = await tx.caisseMouvement.groupBy({ by: ["sens"], _sum: { montant: true } });
    const solde = (g.find((y: any) => y.sens === "ENTREE")?._sum.montant || 0) - (g.find((y: any) => y.sens === "SORTIE")?._sum.montant || 0);
    if (d.montant! > solde) return "solde";
    await tx.caisseMouvement.create({ data: {
      sens: "SORTIE", montant: d.montant, categorie: CATEGORIE_DEPENSE, mode: ["ESPECES", "CHEQUE", "VIREMENT", "MOBILE_MONEY"].includes(mode) ? mode : "ESPECES",
      reference: d.numero, dossier_id: ds.id, user_id: user.id, tiers: x.beneficiaire || null,
      libelle: `${d.titre} · dossier ${ds.ref}${x.beneficiaire ? " · payé à " + x.beneficiaire : ""}`,
    } });
    return "ok";
  });
  if (ok === "deja") return { ok: false, msg: "Cette dépense est déjà payée." };
  if (ok === "solde") return { ok: false, msg: "Paiement impossible : le solde de la caisse est insuffisant." };
  await syncJournalCaisse().catch((e) => console.error("[JOURNAL] dépense", e));
  await notifyUsers([d.demandeur_id], `✅ Dépense payée par la caisse : ${d.numero}`, `${F(d.montant)} F sur le dossier ${ds.ref}, à refacturer au client.`, `/dossiers/${ds.id}#compte`).catch(() => {});
  return { ok: true, msg: `Dépense ${d.numero} payée : ${F(d.montant)} F sortis de la caisse sur le dossier ${ds.ref}.` };
}

export async function enregistrerAvance(demandeId: number, userId: number) {
  const d = await prisma.demande.findUnique({ where: { id: demandeId } });
  if (!d || d.type !== "AVANCE_DOSSIER" || d.etat !== "APPROUVEE" || !d.dossier_id || !(d.montant && d.montant > 0)) return;
  // Une seule fois, même si la validation est rejouée
  if (await prisma.caisseMouvement.count({ where: { categorie: CATEGORIE_AVANCE, reference: d.numero } })) return;
  const x = JSON.parse(d.donnees_json || "{}");
  const dossier = await prisma.dossier.findUnique({ where: { id: d.dossier_id }, select: { id: true, numero: true, numero_ordre: true } });
  if (!dossier) return;
  const ref = dossier.numero_ordre ? `N° ${dossier.numero_ordre}` : dossier.numero;
  const base = { montant: d.montant, categorie: CATEGORIE_AVANCE, mode: "ESPECES", reference: d.numero, dossier_id: dossier.id, user_id: userId };
  await prisma.$transaction([
    prisma.caisseMouvement.create({ data: { ...base, sens: "ENTREE", tiers: x.donne_par || "Direction", libelle: `Argent de la direction pour le dossier ${ref}${x.donne_par ? " · remis par " + x.donne_par : ""}` } }),
    prisma.caisseMouvement.create({ data: { ...base, sens: "SORTIE", tiers: x.beneficiaire || null, libelle: `${d.titre} · dossier ${ref}${x.beneficiaire ? " · payé à " + x.beneficiaire : ""}` } }),
  ]);
  await syncJournalCaisse().catch((e) => console.error("[JOURNAL] avance", e));
  await notifyRoles(["facturation"], `💵 Argent de la direction validé : ${d.numero}`, `${Math.round(d.montant).toLocaleString("fr-FR")} F sur le dossier ${ref}, à refacturer au client.`, `/dossiers/${dossier.id}#compte`).catch(() => {});
}
